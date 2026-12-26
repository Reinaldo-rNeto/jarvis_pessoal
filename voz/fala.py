"""
Fala do Ultron: transforma a resposta do cérebro em voz, frase por frase.

O QUE FAZ
    1. junta os pedaços do texto e corta em frases, para começar a falar antes de a resposta acabar;
    2. escolhe a voz: William (internet) na conversa comum, Faber (neste PC) no que é sensível;
    3. deixa a voz mais grave e aplica o efeito metálico, no modo normal ou bruto;
    4. toca, com uma pausa curta entre as frases, e para na hora quando mandam;
    5. guarda prontas em disco as frases fixas de FIXAS, para elas saírem na hora.

COMO USAR (dentro da pasta voz)
    .venv\\Scripts\\python cerebro.py --voz                       conversa por texto, resposta falada
    .venv\\Scripts\\python fala.py "Vocês guardam tudo."          fala uma frase
    .venv\\Scripts\\python fala.py "Três da manhã." --bruto       no modo bruto
    .venv\\Scripts\\python fala.py "Minha frase." --faber         sem internet
    .venv\\Scripts\\python fala.py "Minha frase." --salvar a.wav  grava em arquivo em vez de tocar

INSTALAR A VOZ FABER (63 MB, uma vez só)
    .venv\\Scripts\\python -m piper_tts.download_voices pt_BR-faber-medium --download-dir vozes

PERGUNTAS RÁPIDAS
    O que vai para a Microsoft? O texto das frases que o William fala. Assunto sensível, nota do vault e nome
                                de pasta, site ou rotina saem só pelo Faber.
    E se o Faber faltar?        A frase sensível fica só na tela. Nunca vai para o William.
    E sem internet?             O Faber assume, e o William só é tentado de novo depois de 1 minuto.
    E se o William demorar?     Passou de ESPERA_PRIMEIRO_SOM sem o primeiro som, a resposta inteira sai pelo Faber e o que o
                                William mandar depois é jogado fora. O pedido seguinte tenta o William de novo. Só depois de
                                2 demoras seguidas ele fica 1 minuto de fora. Se ele já começou a falar, a resposta espera.
    Onde mudo as pausas?        Em PAUSA_CURTA e PAUSA, em segundos. Maior = mais silêncio.
    Grava o que ele fala?       Só as frases fixas de FIXAS, na pasta prontas (fora do git). O resto fica na memória, a menos que você
                                use --salvar. Frase com dado seu não está na lista, então nunca é guardada.
    Como refaço as prontas?     Apague a pasta prontas. Elas voltam sozinhas na próxima abertura, com internet.
                                Mudou a conta dentro de efeito()? Some 1 em RECEITA, e todas são refeitas.
    E uma frase longa da IA?    A primeira começa a ser falada numa vírgula, se já houver bastante texto antes dela (ver PEDACO).
    Quanto ele demora?          Meça com: .venv\\Scripts\\python medir.py
    Onde mudo o tom?            Em EFEITOS. A pronúncia de uma palavra muda em PRONUNCIA.
    Copia a voz do filme?       Não. É uma voz pronta com efeito.

CRÉDITO
    Efeito adaptado de OpenUltron, src/ultron/ultron_voice.py
    (github.com/codeWithNitish01/OpenUltron), Apache 2.0.
"""
import asyncio
import hashlib
import io
import os
import queue
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, wait
from functools import lru_cache
from math import gcd
from pathlib import Path

import numpy as np
import parselmouth
from parselmouth.praat import call
from scipy.signal import butter, fftconvolve, lfilter, resample_poly

import cerebro
import privacidade

TAXA = 24000                 # amostras por segundo do som
CAUDA = int(1.1 * TAXA)      # sobra depois da voz, onde o eco termina
# Segundos somados depois de frase curta e das outras. Cada frase já traz uns 0,09 s de silêncio nas pontas,
# então -0.02 dá uns 0,07 s ouvidos. O negativo não corta a voz: o fim da frase toca por cima da próxima.
PAUSA_CURTA, PAUSA = -0.02, -0.02
BLOCO = TAXA // 20           # toca de 50 em 50 ms, para conseguir parar na hora
ESPERA_WILLIAM = 8           # segundos até desistir da internet
REFORCO_WILLIAM = 1.6        # segundos até pedir a mesma frase de novo: o normal é 1,3, mas às vezes o servidor prende
TENTATIVAS = 3               # quantas vezes pedir a mesma frase, no máximo
JUNTAS = 3                   # quantas frases baixar ao mesmo tempo
ESPERA_PRIMEIRO_SOM = 2.5    # segundos, do pedido até o William entregar a primeira frase. Passou, a resposta é do Faber
TRAVADAS = 2                 # quantas respostas seguidas podem passar desse limite antes da pausa
PAUSA_WILLIAM = 60           # segundos sem tentar o William depois de uma falha
WILLIAM = "en-AU-WilliamMultilingualNeural"
FABER = Path(__file__).resolve().parent / "vozes" / "pt_BR-faber-medium.onnx"
PRONTAS = Path(__file__).resolve().parent / "prontas"   # os sons das frases de FIXAS
RECEITA = 1                  # some 1 quando mudar a conta do efeito(): os sons guardados são refeitos
# A primeira frase da IA é cortada numa pausa natural se passar de LONGA letras. O pedaço que sai antes tem pelo menos
# PEDACO letras, para tocar por tempo bastante enquanto o resto é baixado, e o que fica tem pelo menos RESTO.
LONGA, PEDACO, RESTO = 90, 40, 25

# Altura em Hz, formante, variação, duração, força do efeito, segunda voz e eco.
# Os mesmos números de docs/personalidade-ultron.md.
EFEITOS = {
    "normal": (88, .93, .85, 1.04, .6, .05, .17),
    "bruto": (70, .86, .75, 1.09, 1.5, .42, .28),
}

# Troca só na hora de falar; na tela o texto continua escrito do jeito certo.
PRONUNCIA = {"Reynas": "Rêinas", "Steam": "Istíme"}

# As únicas frases que vão para o disco. São fixas, escritas aqui: nada que venha de você, da agenda ou da IA entra.
# Têm de ser iguais às da janela, letra por letra: um teste compara.
FIXAS = ("Estou aqui.", "Ouvindo.", "Modo bruto ativado.", "Modo normal. Voltei.", "Já estou no modo bruto.",
         "Já estou no modo normal.", "Instabilidade no máximo.", "Totalmente calmo.", "As notícias estão na tela.",
         "Pronto.", "Som desligado.", "Pesquisa aberta.", "Aba nova aberta.",
         "Oi?", "Sempre aqui.", "Pode falar.", "Fala.", "Ainda aqui.")   # estas respondem ao chamado (janela/tela/chamar.js)

# Avisos que respondem ao pedido e por isso são falados. Os outros são técnicos e ficam só na tela.
AVISOS_FALADOS = {cerebro.NADA_FEITO, cerebro.ACAO_DESCARTADA, cerebro.AVISOS["ollama"], cerebro.AVISOS["sem_modelo"]}


# ---- Texto ----
FIM_DE_FRASE = re.compile(r"(?<=[.!?…])[\"”')]*\s+|\n+")
# O ponto depois disto não termina a frase. Nome ou número sozinho também espera a frase seguinte:
# "Reynas." sem companhia sai com sotaque inglês.
NAO_TERMINA = re.compile(r"(?i)(?:^|\s)(?:sr|sra|dr|dra|prof|profa|etc|ex|av|n)\.$|^(?:reynas|\d+)[.!?…]+$")


PAUSA_NATURAL = re.compile(r"(?<=[,;:—–])\s+")   # com espaço depois: "2,5" e "14:30" não são pausa


class Frases:
    """Recebe o texto aos pedaços e devolve cada frase assim que ela fecha."""

    def __init__(self):
        self.texto = ""
        self.comecou = False     # a primeira frase já saiu?

    def juntar(self, pedaco, na_pausa=False):
        """na_pausa: a primeira frase, se for longa, pode sair em dois pedaços."""
        self.texto += pedaco
        prontas, inicio = [], 0
        if na_pausa and not self.comecou:
            inicio = self._pausa()
            if inicio:
                prontas.append(self.texto[:inicio].strip())
        for m in FIM_DE_FRASE.finditer(self.texto, inicio):
            frase = self.texto[inicio:m.end()].strip()
            if "\n" not in m[0] and NAO_TERMINA.search(frase):
                continue
            prontas.append(frase)
            inicio = m.end()
        self.texto = self.texto[inicio:]
        prontas = [f for f in prontas if re.search(r"\w", f)]
        self.comecou = self.comecou or bool(prontas)
        return prontas

    def _pausa(self):
        """Onde cortar a primeira frase, ou 0 se ela for curta ou não tiver uma pausa boa."""
        fim = next((m.end() for m in FIM_DE_FRASE.finditer(self.texto)
                    if "\n" in m[0] or not NAO_TERMINA.search(self.texto[:m.end()].strip())), len(self.texto))
        if fim < LONGA:
            return 0
        for m in PAUSA_NATURAL.finditer(self.texto, 0, fim):
            antes = self.texto[:m.end()]
            if m.end() >= PEDACO and fim - m.end() >= RESTO and antes.count("(") == antes.count(")"):
                return m.end()
        return 0

    def resto(self):
        frase, self.texto = self.texto.strip(), ""
        return [frase] if re.search(r"\w", frase) else []


def pronunciar(texto):
    for escrita, falada in PRONUNCIA.items():
        texto = re.sub(rf"(?i)\b{re.escape(escrita)}\b", falada, texto)
    return texto


# ---- Vozes: recebem texto e devolvem som em TAXA ----
def _na_taxa(som, taxa):
    d = gcd(TAXA, taxa)
    return som if taxa == TAXA else resample_poly(som, TAXA // d, taxa // d)


async def com_reforco(baixar, espera=REFORCO_WILLIAM):
    """Se o download demorar ou falhar, começa outro igual, até TENTATIVAS, e fica com o primeiro que der certo."""
    pedidos, erro = set(), None
    try:
        for tentativa in range(1, TENTATIVAS + 1):
            pedidos.add(asyncio.create_task(baixar()))
            ultima = tentativa == TENTATIVAS
            while pedidos:
                prontos, pedidos = await asyncio.wait(pedidos, timeout=None if ultima else espera,
                                                      return_when=asyncio.FIRST_COMPLETED)
                for pedido in prontos:
                    erro = pedido.exception()
                    if erro is None:
                        return pedido.result()
                if not ultima:
                    break
        raise erro
    finally:
        for pedido in pedidos:
            pedido.cancel()


def voz_william(texto):
    """Voz da Microsoft: o texto sai deste PC."""
    import edge_tts
    import soundfile

    async def baixar():
        partes = edge_tts.Communicate(texto, WILLIAM, rate="-8%").stream()
        return b"".join([p["data"] async for p in partes if p["type"] == "audio"])

    mp3 = asyncio.run(asyncio.wait_for(com_reforco(baixar), ESPERA_WILLIAM))
    return _na_taxa(*soundfile.read(io.BytesIO(mp3)))


@lru_cache(maxsize=1)
def _abrir_faber():
    from piper_tts import PiperVoice
    return PiperVoice.load(FABER)


_abrindo = threading.Lock()


def _faber():
    with _abrindo:   # uma frase que chegue durante o aquecer() espera, em vez de abrir a voz duas vezes
        return _abrir_faber()


def voz_faber(texto):
    """Voz do Piper: roda inteira neste PC."""
    from piper_tts import SynthesisConfig
    partes = list(_faber().synthesize(texto, SynthesisConfig(length_scale=1.08)))
    return _na_taxa(np.concatenate([p.audio_float_array for p in partes]), partes[0].sample_rate)


# ---- Efeito ----
def _filtro(som, corte, tipo="low"):
    b, a = butter(2, np.array(corte) / (TAXA / 2), tipo)
    return lfilter(b, a, som)


@lru_cache(maxsize=1)
def _salao():
    """O eco de um salão grande, sempre igual."""
    t = np.arange(int(1.5 * TAXA)) / TAXA
    eco = _filtro(np.random.default_rng(3).normal(size=len(t)) * np.exp(-t * 5.2), [180, 3400], "band")
    eco[:int(.028 * TAXA)] = 0
    return eco / np.sqrt((eco ** 2).sum())


def _mudar_voz(som, minimo, *numeros):
    """Muda a altura sem arrastar a fala (PSOLA, do Praat)."""
    return call(parselmouth.Sound(som.astype(float), TAXA), "Change gender", minimo, 320, *numeros).values[0]


def medir_altura(som):
    """Altura média da voz, em Hz."""
    hz = parselmouth.Sound(som.astype(float), TAXA).to_pitch(pitch_floor=50).selected_array["frequency"]
    return float(np.median(hz[hz > 0]))


def efeito(som, modo):
    """Devolve (som pronto, tamanho da voz). O que passa do tamanho é a cauda do eco."""
    pico = np.abs(som).max(initial=0)
    if pico < 1e-4:
        raise ValueError("a voz veio sem som")
    alto = np.flatnonzero(np.abs(som) > .024 * pico)   # tira o silêncio das pontas
    x = som[max(0, alto[0] - 600):alto[-1] + 1600]

    altura, formante, variacao, duracao, forca, segunda, sala = EFEITOS[modo]
    x = _mudar_voz(x, 60, formante, altura, variacao, duracao)
    n = len(x)

    # Ressonância de metal, cópia atrasada, grave, zumbido e corpo no médio
    d = int(TAXA * .0085)
    pente = np.zeros(d + 1)
    pente[0], pente[d] = 1, -.42
    atrasada = np.concatenate([np.zeros(int(TAXA * .019)), x])[:n]
    zumbido = x * np.sin(2 * np.pi * 46 * np.arange(n) / TAXA)
    y = (x + forca * (.26 * lfilter([1.], pente, x) + .22 * atrasada + .38 * _filtro(x, 240) + .05 * zumbido)
         + .45 * _filtro(x, [500, 1300], "band"))
    grave = _mudar_voz(x, 50, .84, 52, .7, 1)[:n]      # a segunda voz, por baixo
    y[:len(grave)] += segunda * grave

    y = np.pad(np.tanh(1.5 * y / np.abs(y).max()), (0, CAUDA))
    y = y + sala * fftconvolve(y, _salao())[:len(y)]
    # Mesmo volume em toda frase, sem estourar
    ganho = min(.14 / np.sqrt((y[:n] ** 2).mean()), .9 / np.abs(y).max())
    return (y * ganho).astype(np.float32), n


# ---- Deixar pronto antes do primeiro pedido ----
def aquecer():
    """Carrega o Faber e o que o efeito usa. Roda à parte, depois de abrir; se falhar, a frase tenta de novo na hora."""
    try:
        efeito(voz_faber("Pronto."), "normal")
    except Exception:
        pass   # sem o Faber instalado, por exemplo: quem avisa é o Locutor, quando precisar dele
    import edge_tts, soundfile   # noqa: E401,F401  o William usa os dois na primeira frase


class Prontas:
    """Os sons das frases de FIXAS, já com o efeito, em disco. Qualquer outra frase é recusada."""

    def __init__(self, pasta=PRONTAS):
        self.pasta = Path(pasta)
        self.frases = [f for fixa in FIXAS for f in self._cortar(fixa)]

    @staticmethod
    def _cortar(texto):
        frases = Frases()        # o mesmo corte da fala: "Modo normal. Voltei." são duas
        return frases.juntar(texto) + frases.resto()

    def _arquivo(self, frase, modo):
        # Mudou a voz, a pronúncia ou o efeito: o nome muda, e o som antigo deixa de valer
        receita = repr((RECEITA, WILLIAM, TAXA, CAUDA, EFEITOS[modo], pronunciar(frase)))
        return self.pasta / f"{hashlib.sha256(receita.encode()).hexdigest()[:20]}.npz"

    def ler(self, frase, modo):
        """(som, tamanho da voz), como o efeito() devolve, ou None."""
        if frase not in self.frases:
            return None
        try:
            with np.load(self._arquivo(frase, modo)) as d:
                som, tamanho = d["som"], int(d["tamanho"])
            if som.dtype != np.int16 or som.ndim != 1 or not 0 < tamanho <= len(som):
                return None
            return som.astype(np.float32) / 32767, tamanho
        except Exception:        # ainda não existe ou está quebrado: a frase segue pelo caminho comum
            return None

    def guardar(self, frase, modo, som, tamanho):
        if frase not in self.frases:
            raise ValueError("só frase fixa vai para o disco")
        self.pasta.mkdir(exist_ok=True)
        arquivo = self._arquivo(frase, modo)
        novo = arquivo.with_suffix(".tmp")
        with open(novo, "wb") as f:
            np.savez(f, som=(som * 32767).astype(np.int16), tamanho=tamanho)
        os.replace(novo, arquivo)   # nunca fica pela metade

    def preparar(self, william=voz_william, vez=lambda: None, falhas=3):
        """Baixa o que falta, uma frase por vez. vez: espera o Ultron ficar livre. Desiste depois de algumas falhas."""
        for frase in self.frases:
            faltam = [modo for modo in EFEITOS if self.ler(frase, modo) is None]
            if not faltam:
                continue
            vez()
            try:
                voz = william(pronunciar(frase))
                for modo in faltam:
                    self.guardar(frase, modo, *efeito(voz, modo))
            except Exception:
                falhas -= 1
                if not falhas:
                    return       # sem internet: tenta de novo na próxima abertura


# ---- Caixa de som ----
class CaixaDeSom:
    """Abre a saída de som só quando precisa e reabre se ela cair."""

    def __init__(self):
        self.saida = None

    def __call__(self, bloco):
        import sounddevice
        try:
            if self.saida is None:
                self.saida = sounddevice.OutputStream(samplerate=TAXA, channels=1, dtype="float32")
                self.saida.start()
            self.saida.write(bloco.reshape(-1, 1))
        except Exception:
            self.saida = None
            raise


class Locutor:
    """Fila de fala. As próximas frases são baixadas e preparadas enquanto a atual toca."""

    def __init__(self, william=voz_william, faber=voz_faber, tocar=None, avisar=print, acabou=lambda: None, prontas=None):
        self.prontas = prontas       # as frases fixas em disco (ver Prontas), ou None
        self.william, self.faber, self.avisar = william, faber, avisar
        self.acabou = acabou         # chamada quando a resposta inteira terminou de tocar
        self.tocar = tocar or CaixaDeSom()
        self.vez = 0                 # muda a cada parar(): o que é da vez antiga é jogado fora
        self.resposta = 0            # muda a cada resposta: a voz não troca no meio de uma
        self.no_faber = None         # a resposta que o William demorou a começar: ela sai inteira pelo Faber
        self.travadas = 0            # respostas seguidas em que isso aconteceu
        self.sem_william_ate = 0.0
        self.frases, self.sons = queue.Queue(), queue.Queue()
        self.downloads, self.trocando = ThreadPoolExecutor(JUNTAS), threading.Lock()
        for trabalho in (self._gerar, self._tocar):
            threading.Thread(target=trabalho, daemon=True).start()

    def _sem_william(self, resposta):
        return resposta == self.no_faber or time.monotonic() < self.sem_william_ate

    def falar(self, frase, sigiloso, modo):
        vez, resposta, download = self.vez, self.resposta, None
        pronta = self.prontas.ler(frase, modo) if self.prontas and not sigiloso else None
        if pronta is None and not sigiloso and not self._sem_william(resposta):   # frase sigilosa nunca chega no William
            with self.trocando:
                download = self.downloads.submit(self._baixar, vez, resposta, frase)
        self.frases.put((vez, resposta, time.monotonic(), frase, download, modo, pronta))

    def fim(self):
        """Acabou a resposta: deixa o eco da última frase terminar."""
        self.frases.put((self.vez, self.resposta, 0.0, None, None, "normal", None))
        self.resposta += 1

    def parar(self):
        self.vez += 1
        self.resposta += 1

    def esperar(self):
        self.frases.join()
        self.sons.join()

    def _baixar(self, vez, resposta, frase):
        """Roda à parte. Se mandaram calar ou o William falhou enquanto esperava na fila, a frase nem é enviada."""
        if vez != self.vez or self._sem_william(resposta):
            return None
        return self.william(pronunciar(frase))

    def _travou(self, resposta):
        """O William não começou a tempo. O que ele mandar depois não é lido por ninguém."""
        self.no_faber = resposta
        self.travadas += 1
        with self.trocando:          # os downloads presos ficam na fila velha, sem ocupar o lugar do próximo pedido
            self.downloads.shutdown(wait=False)
            self.downloads = ThreadPoolExecutor(JUNTAS)
        if self.travadas >= TRAVADAS:
            self.travadas = 0
            self.sem_william_ate = time.monotonic() + PAUSA_WILLIAM
            self.avisar("A voz William está demorando. Vou usar o Faber por 1 minuto.")

    def _voz(self, vez, resposta, pedida, frase, download, comecou):
        """O som da frase ou None. Sem download, a frase é do Faber. comecou: esta resposta já tem som saindo."""
        if download and not self._sem_william(resposta):
            limite = float("inf") if comecou else pedida + ESPERA_PRIMEIRO_SOM
            while not download.done() and vez == self.vez and time.monotonic() < limite:
                wait([download], timeout=max(0, min(.05, limite - time.monotonic())))   # curto, para calar na hora
            if vez != self.vez:
                return None
            if not download.done():
                self._travou(resposta)
            else:
                try:
                    som = download.result()
                    if som is not None:
                        self.travadas = 0
                        return som
                except Exception:
                    self.sem_william_ate = time.monotonic() + PAUSA_WILLIAM
                    self.avisar("A voz William não respondeu. Vou usar o Faber.")
        try:
            return self.faber(pronunciar(frase))
        except Exception:
            self.avisar("A voz Faber não funcionou. Esta frase fica só na tela.")
            return None

    def _gerar(self):
        vez_do_eco, eco = 0, np.zeros(0, np.float32)
        com_som = None               # a última resposta que já mandou som para a caixa
        while True:
            vez, resposta, pedida, frase, download, modo, pronta = self.frases.get()
            try:
                if vez != vez_do_eco:
                    vez_do_eco, eco = vez, eco[:0]
                if vez != self.vez:
                    continue
                if frase is None:
                    self.sons.put((vez, eco))
                    self.sons.put((vez, None))
                    eco = eco[:0]
                    continue
                if pronta is None or resposta == self.no_faber:   # a frase pronta é do William: não entra no meio do Faber
                    voz = self._voz(vez, resposta, pedida, frase, download, resposta == com_som)
                    if voz is None:
                        continue
                    pronta = efeito(voz, modo)
                som, tamanho = pronta
                som[:len(eco)] += eco[:len(som)]   # o eco da frase anterior termina por cima desta
                corte = tamanho + int((PAUSA_CURTA if len(frase) < 18 else PAUSA) * TAXA)
                self.sons.put((vez, som[:corte]))
                com_som = resposta
                eco = som[corte:]
            except Exception as e:
                self.avisar(f"Não consegui falar esta frase ({type(e).__name__}).")
            finally:
                self.frases.task_done()

    def _tocar(self):
        while True:
            vez, som = self.sons.get()
            try:
                if som is None:              # marca do fim da resposta
                    if vez == self.vez:
                        self.acabou()
                    continue
                for i in range(0, len(som), BLOCO):
                    if vez != self.vez:
                        break
                    self.tocar(som[i:i + BLOCO])
            except Exception:
                if vez == self.vez:
                    self.vez += 1        # sem caixa de som, o resto da resposta fica só na tela
                    self.avisar("Sem saída de som. A resposta fica só na tela.")
                    self.acabou()
            finally:
                self.sons.task_done()


def acompanhar(c, eventos, locutor):
    """Repassa os eventos do cérebro sem mudar nada e manda para a voz o que é para ser falado."""
    frases = Frases()

    def falar(lista):
        for frase in lista:
            locutor.falar(frase, c.sigiloso(frase), c.modo)

    for tipo, valor in eventos:
        if tipo == "texto":
            # Só corta na vírgula o que já é de uma voz só: a nuvem já viu a frase inteira, e a sigilosa é toda do Faber.
            # No resto, o segundo pedaço poderia ter um nome do cadastro, e o primeiro já teria ido para o William.
            falar(frases.juntar(valor, na_pausa=c.fonte == "nuvem" or c.sigilo))
        elif tipo == "aviso" and valor in AVISOS_FALADOS:
            falar(frases.resto() + frases.juntar(valor + "\n"))
        elif tipo == "aviso":
            frases = Frases()   # a nuvem caiu no meio: o pedaço de frase que sobrou não é falado
        yield tipo, valor
    falar(frases.resto())
    locutor.fim()


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    args = sys.argv[1:]
    arquivo = None
    if "--salvar" in args:
        i = args.index("--salvar")
        arquivo = args[i + 1] if i + 1 < len(args) else sys.exit("Falta o nome do arquivo depois de --salvar")
        del args[i:i + 2]
    texto = " ".join(a for a in args if not a.startswith("--"))
    if not texto:
        sys.exit('Uso: python fala.py "frase" [--bruto] [--faber] [--salvar arquivo.wav]')
    nomes = privacidade.ler_nomes()
    motivo = "sem privado.txt" if nomes is None else privacidade.motivo(texto, nomes)
    if motivo and "--faber" not in args:
        print(f"Voz Faber, sem internet: {motivo}.")
    guardado = []
    locutor = Locutor(tocar=guardado.append if arquivo else None, prontas=Prontas())
    frases = Frases()
    for frase in frases.juntar(texto) + frases.resto():
        locutor.falar(frase, bool(motivo) or "--faber" in args, "bruto" if "--bruto" in args else "normal")
    locutor.fim()
    locutor.esperar()
    if guardado:
        import soundfile
        soundfile.write(arquivo, np.concatenate(guardado), TAXA)
        print(f"Salvo em {arquivo}")


if __name__ == "__main__":
    main()
