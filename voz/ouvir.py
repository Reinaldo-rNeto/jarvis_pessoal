"""
Ouvido do Ultron: abre o microfone por um pedido só, percebe quando você parou de falar e transforma a fala em texto.

O QUE FAZ
    1. abre o microfone e guarda o som na memória RAM, no máximo 30 segundos;
    2. termina com 1,2 s de silêncio, com outro clique no botão ou nos 30 segundos;
    3. FECHA o microfone e só então transcreve, com o Whisper, neste PC: o "large-v3-turbo" na placa de vídeo
       ou o "small" no processador;
    4. apaga o som.
    Devolve o texto e se dá para confiar nele. Quem decide o que fazer com o texto é a janela.

INSTALAR (dentro da pasta voz)
    .venv\\Scripts\\python -m pip install -r requirements.txt
    .venv\\Scripts\\python -c "from faster_whisper import download_model as d; [d(m, output_dir='../teste_ultron/modelos/' + m) for m in ('large-v3-turbo', 'small')]"

COMO USAR (dentro da pasta voz)
    .venv\\Scripts\\python ouvir.py          abre o microfone uma vez e mostra o texto
    Na janela, é o botão de microfone. Os testes ficam em testes_ouvir.py.

PERGUNTAS RÁPIDAS
    O som sai do PC?             Não. A transcrição é local e nada é gravado em disco. O TEXTO segue o caminho de um
                                 pedido digitado: passa pelo filtro de privacidade antes de poder ir para a nuvem.
    Ele fica ouvindo o tempo todo? Aqui, não: só entre o clique e o fim da fala. Cancelar fecha o microfone e apaga o som.
                                 Quem espera o nome, com "Ouvindo sempre" ligado, é o nome.py.
    Por que a primeira vez demora? O modelo é carregado no primeiro clique, enquanto você fala. Sai da memória após
                                 10 minutos sem uso.
    E sem placa de vídeo?        Usa o processador com o modelo "small": o grande levaria uns 7 s por frase ali.
    Por que o modelo grande?     Entende melhor de longe. Medido com voz sintética, eco e chiado: o small acertou 71% do
                                 texto e o grande, 91%. Custa 0,2 s a mais e ocupa quase a mesma memória da placa.
    Ainda não entende de longe?  Aumentar o volume não resolve: o que atrapalha é o eco da sala e o barulho. Chegue mais
                                 perto ou use um microfone de mesa ou fone.
    Troquei de microfone e ele não achou? Feche e abra o Ultron: a lista de aparelhos é lida ao ligar.
    Qual microfone ele usa?      O escolhido nos ajustes da janela. Sem escolha, ou se ele não estiver ligado, o padrão do Windows.
    Ele erra sempre o mesmo nome? Corrija na janela: "não falei X, falei Y". As palavras certas voltam para cá como dica
                                 ("dicas"), e o Whisper passa a preferi-las. A troca em si é feita pela janela.
    O que é texto duvidoso?      Quando a nota do Whisper é baixa. A janela mostra e espera o seu Enter. Uma palavra trocada
                                 com confiança ainda passa: as ações delicadas continuam pedindo o seu ok.
"""
import os
import sys
import threading
import time
from pathlib import Path

import numpy as np

TAXA = 16000          # amostras por segundo que o Whisper espera
MAXIMO = 30           # segundos de som guardados, no máximo
SILENCIO = 1.2        # segundos de silêncio que encerram a fala
SEM_FALA = 7          # ninguém falou nada em tantos segundos: desiste
PASSO = 0.05          # intervalo entre um volume e outro mandado para a janela
ANALISE = 4           # procura fala a cada tantos passos (0,2 s)
JANELA = 3            # segundos olhados em cada procura
FOLGA = 0.3           # sobra deixada antes e depois da fala, para não cortar sílaba
VOLUME_CHEIO = 8      # a voz no microfone é bem mais baixa que a do Ultron; isto a leva para perto de 0,5
DESCANSO = 600        # segundos sem uso até tirar o modelo da memória
CERTEZA_MINIMA = -0.55  # nota média do Whisper no trecho (0 é certeza total). Medido com a voz Faber: as frases certas ficam acima
MODELOS = Path(__file__).resolve().parent.parent / "teste_ultron" / "modelos"
# Do preferido para o reserva. Com um só baixado, vale o que tiver.
PREFERIDOS = {"cuda": ("large-v3-turbo", "small"), "cpu": ("small", "large-v3-turbo")}


escolhido = ""  # o nome do microfone escolhido nos ajustes; vazio é o padrão do Windows


def _entradas(som):
    """[(número, nome)] dos microfones da interface de som padrão. As outras repetem os mesmos aparelhos."""
    aparelhos, interface = som.query_devices(), som.query_hostapis(som.default.hostapi)
    numeros = [i for i in interface["devices"] if aparelhos[i]["max_input_channels"] > 0]
    if interface["name"] == "MME":
        numeros = numeros[1:]  # o primeiro é o "mapeador", que só repete o padrão do Windows
    return [(i, aparelhos[i]["name"]) for i in numeros]


def _som():
    import sounddevice
    return sounddevice


def microfones(som=None):
    """Os nomes para a lista dos ajustes. O Windows corta cada um em 31 letras."""
    return list(dict.fromkeys(nome for _, nome in _entradas(som or _som())))


def escolher_microfone(nome):
    """Vale na próxima vez que o microfone abrir. O que veio fora do formato volta ao padrão."""
    global escolhido
    escolhido = nome if isinstance(nome, str) and len(nome) <= 200 else ""


def aparelho_escolhido(som):
    """O número do microfone escolhido, ou None para o padrão do Windows."""
    return next((i for i, nome in _entradas(som) if nome == escolhido), None) if escolhido else None


def abrir_microfone(receber):
    """Liga o microfone escolhido. "receber" ganha cada pedaço de som. Fecha com .close()."""
    import sounddevice
    mic = sounddevice.InputStream(device=aparelho_escolhido(sounddevice), samplerate=TAXA, channels=1, dtype="float32", blocksize=TAXA // 20,
                                  callback=lambda som, *_: receber(som[:, 0]))
    try:
        mic.start()
    except Exception:
        mic.close()
        raise
    return mic


def achar_fala(som):
    """Trechos com voz humana, como [(começo, fim)] em amostras. Barulho não conta."""
    from faster_whisper.vad import VadOptions, get_speech_timestamps
    return [(t["start"], t["end"]) for t in get_speech_timestamps(som, VadOptions(min_silence_duration_ms=200, speech_pad_ms=0))]


def achar_modelo(aparelho, pasta=MODELOS):
    """A pasta do melhor modelo baixado para este aparelho, ou None."""
    return next((pasta / nome for nome in PREFERIDOS[aparelho] if (pasta / nome / "model.bin").exists()), None)


def carregar_whisper(aparelho, nome=None):
    """aparelho: "cuda" (placa de vídeo) ou "cpu". nome: um modelo certo, em vez do melhor baixado. Nunca usa a internet."""
    pasta = MODELOS / nome if nome else achar_modelo(aparelho)
    if pasta is None or not (pasta / "model.bin").exists():
        raise FileNotFoundError(nome or "modelo do Whisper")
    # As bibliotecas da placa vêm pelo pip e precisam estar no PATH antes de o modelo carregar
    for bibliotecas in (Path(sys.prefix) / "Lib" / "site-packages" / "nvidia").glob("*/bin"):
        if str(bibliotecas) not in os.environ["PATH"]:
            os.environ["PATH"] = f"{bibliotecas}{os.pathsep}{os.environ['PATH']}"
    from faster_whisper import WhisperModel
    modelo = WhisperModel(str(pasta), device=aparelho, compute_type="int8_float16" if aparelho == "cuda" else "int8", local_files_only=True)
    list(modelo.transcribe(np.zeros(TAXA, np.float32), language="pt")[0])  # a primeira transcrição é a mais lenta: gasta uma à toa
    return modelo


class Escritor:
    """O Whisper: carrega quando precisa, passa para o processador se a placa falhar e sai da memória sem uso."""

    def __init__(self, carregar=carregar_whisper, descanso=DESCANSO):
        self.carregar, self.descanso = carregar, descanso
        self.trava = threading.Lock()
        self.modelo = self.relogio = None
        self.aparelho = "cuda"

    def _pronto(self):
        """O modelo na memória, com o prazo de descanso renovado. Chamar com a trava."""
        if self.relogio:
            self.relogio.cancel()
        self.relogio = threading.Timer(self.descanso, self.soltar)
        self.relogio.daemon = True
        self.relogio.start()
        if self.modelo is None:
            try:
                self.modelo = self.carregar(self.aparelho)
            except Exception:
                if self.aparelho == "cpu":
                    raise
                self.aparelho = "cpu"  # sem placa, ou sem memória nela
                self.modelo = self.carregar("cpu")
        return self.modelo

    def preparar(self):
        """Carrega antes da hora, enquanto você ainda fala. Se der errado, escrever() tenta de novo e avisa."""
        try:
            with self.trava:
                self._pronto()
        except Exception:
            pass

    def soltar(self):
        with self.trava:
            self.modelo = None
            self.aparelho = "cuda"  # na próxima, a placa pode ter memória livre

    def _transcrever(self, som, dicas):
        trechos, _ = self._pronto().transcribe(som, language="pt", beam_size=5, temperature=0.0, condition_on_previous_text=False,
                                               hotwords=", ".join(["Ultron", *dicas]))
        return list(trechos)  # a conta só acontece ao percorrer os trechos

    def escrever(self, som, dicas=()):
        """Devolve (texto, dá para confiar?). dicas: palavras que você costuma dizer e ele já errou."""
        with self.trava:
            try:
                trechos = self._transcrever(som, dicas)
            except Exception:
                if self.aparelho == "cpu":
                    raise
                self.modelo, self.aparelho = None, "cpu"
                trechos = self._transcrever(som, dicas)
        texto = " ".join("".join(t.text for t in trechos).split())
        return texto, all(t.avg_logprob >= CERTEZA_MINIMA for t in trechos)


class Escuta:
    """O som de um pedido. O espaço é fixo: passou de 30 segundos, não entra mais nada."""

    def __init__(self, id_, dicas=()):
        self.id, self.dicas = id_, dicas
        self.som, self.usado = np.zeros(MAXIMO * TAXA, np.float32), 0
        self.acorda = threading.Event()  # parar ou cancelar: não espera o próximo passo
        self.cancelada = self.fechada = False

    def receber(self, bloco):
        if self.fechada or self.cancelada:
            return
        cabe = min(len(bloco), len(self.som) - self.usado)
        self.som[self.usado:self.usado + cabe] = bloco[:cabe]
        self.usado += cabe

    def ouvido(self):
        return self.som[:self.usado]

    def apagar(self):
        self.som.fill(0)
        self.usado = 0


class Ouvido:
    """Um microfone por vez. avisar(id, tipo, **dados) recebe:
        ouvindo        o microfone abriu
        volume         valor de 0 a 1
        transcrevendo  o microfone já fechou
        ouvi           valor (o texto) e certo; ou erro, com a frase para mostrar
    """

    def __init__(self, avisar, abrir=abrir_microfone, falas=achar_fala, escritor=None, tem_modelo=None):
        self.avisar, self.abrir, self.falas = avisar, abrir, falas
        self.escritor = escritor or Escritor()
        self.tem_modelo = tem_modelo or (lambda: achar_modelo("cuda") is not None)
        self.trava = threading.Lock()
        self.atual = None

    def ouvir(self, id_, dicas=()):
        self.cancelar()
        escuta = Escuta(id_, dicas)
        with self.trava:
            self.atual = escuta
        threading.Thread(target=self._rodar, args=(escuta,), daemon=True).start()

    def parar(self, id_):
        """Terminei de falar: fecha o microfone e transcreve."""
        with self.trava:
            if self.atual and self.atual.id == id_:
                self.atual.acorda.set()

    def cancelar(self):
        """Fecha o microfone e joga o som fora."""
        with self.trava:
            if self.atual:
                self.atual.cancelada = True
                self.atual.acorda.set()
                self.atual = None

    def _rodar(self, e):
        try:
            resultado = self._ouvir_e_escrever(e)
        except Exception as erro:
            resultado = {"erro": f"Não consegui entender o som ({type(erro).__name__})."}
        finally:
            e.apagar()
        if not e.cancelada:
            self.avisar(e.id, "ouvi", **resultado)

    def _ouvir_e_escrever(self, e):
        if not self.tem_modelo():
            return {"erro": "Falta baixar o modelo que me faz ouvir. O comando está no topo do voz/ouvir.py."}
        threading.Thread(target=self.escritor.preparar, daemon=True).start()
        try:
            mic = self.abrir(e.receber)
        except Exception:
            return {"erro": "Não consegui abrir o microfone. Confira se ele está ligado e liberado no Windows."}
        try:
            self._esperar_o_fim(e)
        finally:
            e.fechada = True
            mic.close()
        if e.cancelada:
            return {}
        self.avisar(e.id, "transcrevendo")
        som = e.ouvido()
        falas = self.falas(som)
        if not falas:
            return {"erro": "Não ouvi nada."}
        folga = int(FOLGA * TAXA)
        texto, certo = self.escritor.escrever(som[max(0, falas[0][0] - folga):falas[-1][1] + folga], e.dicas)
        return {"valor": texto, "certo": certo} if texto else {"erro": "Não entendi. Pode repetir?"}

    def _esperar_o_fim(self, e):
        """Volta quando a fala acabou. O relógio também conta, para um microfone que emudeceu não ficar aberto."""
        if e.cancelada:
            return
        self.avisar(e.id, "ouvindo")
        inicio, falou, passo = time.monotonic(), False, 0
        while not e.acorda.wait(PASSO):
            passo += 1
            som, tempo = e.ouvido(), time.monotonic() - inicio
            fim = som[-int(PASSO * TAXA):]
            forca = float(np.sqrt((fim ** 2).mean())) if len(fim) else 0.0
            self.avisar(e.id, "volume", valor=round(min(1.0, forca * VOLUME_CHEIO), 2))
            if len(som) >= len(e.som) or tempo >= MAXIMO + 1:
                return
            if passo % ANALISE:
                continue
            janela = som[-JANELA * TAXA:]
            falas = self.falas(janela)
            falou = falou or bool(falas)
            quieto = (len(janela) - falas[-1][1]) / TAXA if falas else JANELA
            if quieto >= SILENCIO if falou else tempo >= SEM_FALA:
                return


if __name__ == "__main__":
    acabou = threading.Event()

    def mostrar(_id, tipo, **dados):
        if tipo != "volume":
            print({"ouvindo": "Pode falar.", "transcrevendo": "Microfone fechado. Transcrevendo..."}.get(tipo, dados))
        if tipo == "ouvi":
            acabou.set()

    Ouvido(mostrar).ouvir(1)
    acabou.wait()
