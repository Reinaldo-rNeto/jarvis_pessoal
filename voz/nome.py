"""
Vigia do nome: com "Ouvindo sempre" ligado, percebe quando você diz "Ultron" e entrega o pedido em texto.

O QUE FAZ
    1. mantém o microfone aberto e guarda na memória RAM só os últimos 30 segundos;
    2. procura o nome, neste PC (DetectorWhisper);
    3. achou: avisa a janela na hora, espera você terminar e transcreve o que veio antes e depois do nome;
    4. separa o pedido do nome e do assunto anterior, e entrega para a janela, que trata como um pedido escrito;
    5. depois que o Ultron responde, ouve mais um pouco sem precisar do nome (8, 20 ou 30 segundos, pelos ajustes da janela);
    6. enquanto ele fala, só atende "Ultron, para";
    7. se você disser só o nome, ele responde "Oi?" e ouve o pedido, sem perder o que você já começou a falar.

COMO USAR (dentro da pasta voz)
    .venv\\Scripts\\python nome.py             escuta pelo terminal e mostra o que entendeu, até o Ctrl+C
    .venv\\Scripts\\python testes_nome.py      testes, sem microfone
    Na janela, é a chave "Ouvindo sempre", na tela cheia ou na bandeja. Começa desligada.

PERGUNTAS RÁPIDAS
    O som sai do PC?             Não, e nada vai para o disco. Só o TEXTO de quando você o chama segue adiante, pelo filtro
                                 de privacidade. O que foi dito logo antes do nome vai junto, para ele entender o assunto.
    E o resto do que é dito?     Passa pela memória e some em 30 segundos, sem virar texto guardado.
    E a voz dele mesmo?          É ignorada: enquanto ele fala, só vale o nome junto com "para", "chega" ou "silêncio".
    E se eu falar junto do "Oi?"? Nada se perde: o som continua guardado enquanto ele responde. Só o "Oi?" dele é tirado do texto.
                                 Se você já voltou a falar antes do "Oi?", ele nem responde: só ouve.
    Falar confirma uma ação?     Não. A confirmação é só por clique ou teclado, na janela.
    E com um jogo aberto?        Com outro programa em tela cheia, o microfone fecha e o detector sai da placa. Volta depois.
    Disse o nome sem chamar?     "O Ultron fez isso" não é chamado: a barra aparece e ele não fala nada.
    E se ele não tiver certeza?  O modelo maior confere. Se ele não achar o nome no texto, a frase fica no campo e espera o Enter.
    Como troco o detector?       Escreva uma classe com os cinco métodos do DetectorWhisper e devolva ela em criar_detector.
    Por que não o detector treinado? Ainda perde para o Whisper (ver teste_ultron/treinar_nome.py).
"""
import ctypes
import re
import sys
import threading
import time
from collections import deque

import numpy as np

import ouvir
from ouvir import FOLGA, MODELOS, SILENCIO, TAXA

MEMORIA = 30          # segundos de som guardados
JANELA = 2.5          # segundos olhados em cada procura pelo nome
INTERVALO = 0.25      # segundos entre uma procura e outra
REPETICAO = 1.2       # o mesmo nome visto em procuras seguidas conta uma vez só
LEMBRADAS = 4         # o nome vale se aparecer em 2 destas últimas procuras
ANTES = 12            # segundos antes do nome que podem fazer parte do assunto
PAUSA_DO_ASSUNTO = 1.5  # silêncio maior que isto separa o assunto anterior
PEDIDO_MAXIMO = 18    # segundos esperando você terminar
CONVERSA = 20         # segundos ouvindo sem o nome, depois que ele responde. A janela manda o seu ajuste (janela/ajustes.js)
FALA_MINIMA = 0.3     # menos que isto não conta como fala, na conversa
ECO = 0.4             # o fim da voz dele ainda chega ao microfone por este tempo
RESPOSTA_MAXIMA = 12  # segundos esperando o fim do "Oi?". Passou, ele volta a ouvir de qualquer jeito
MUDO = 3              # segundos sem receber som: o microfone caiu
NOVA_TENTATIVA = 10   # segundos até tentar abrir o microfone de novo
OLHAR_A_TELA = 2      # segundos entre uma conferida e outra no programa em tela cheia

# Grafias que contam como "Ultron". "Ultra" fica de fora de propósito.
NOME = re.compile(r"\bh?ultro(?:n|m|ns|nn)\b", re.IGNORECASE)
# Depois que o detector já confirmou o nome, o modelo maior às vezes o escreve assim: "o tron, tira um print"
NOME_ESCRITO = re.compile(rf"{NOME.pattern}|\b(?:o\s?tron|outron|ultr[oô]n)\b", re.IGNORECASE)
# "o Ultron", "do Ultron": falou dele, não com ele
CITADO = re.compile(r"\b(?:o|do|no|ao|pro|pelo|com|que|sobre)\s+$", re.IGNORECASE)
PARE = re.compile(r"\b(?:para|pare|parou|chega|sil[eê]ncio|cala|quieto)\b", re.IGNORECASE)
SO_PARE = re.compile(rf"\W*(?:{PARE.pattern})\W*", re.IGNORECASE)   # o pedido inteiro é "para"


# ---- Texto ----
def _sem_nome(frase):
    """Tira o nome chamado e arruma a pontuação que sobrou."""
    frase = re.sub(rf"[\s,]*(?:{NOME_ESCRITO.pattern})[\s,]*", " ", frase, flags=re.IGNORECASE)
    frase = re.sub(r"\s+([.!?…,])", r"\1", frase)
    return " ".join(frase.split()).lstrip(" ,.;:!?…-")


def separar(texto):
    """Devolve (pedido, assunto anterior, como apareceu o nome): "chamou", "citou" ou None se o nome não está no texto.

    O pedido é a frase com o nome e o que veio depois. Se o nome estava sozinho no fim, é a frase de antes.
    """
    frases = [f for f in re.split(r"(?<=[.!?…])\s+", texto.strip()) if re.search(r"\w", f)]
    onde = [(i, m) for i, f in enumerate(frases) for m in NOME_ESCRITO.finditer(f)]
    if not onde:
        return texto.strip(), "", None
    chamados = [i for i, m in onde if not CITADO.search(frases[i][:m.start()])]
    if not chamados:
        return "", "", "citou"
    i = chamados[-1]
    antes = [_sem_nome(f) for f in frases[:i]]
    pedido = [p for p in (_sem_nome(f) for f in frases[i:]) if re.search(r"\w", p)]
    if not pedido and antes:
        pedido = [antes.pop()]
    return " ".join(pedido), " ".join(a for a in antes if re.search(r"\w", a)), "chamou"


def sem_a_resposta(texto, dita, no_fim=False):
    """Tira do texto o "Oi?" que o próprio Ultron disse e o microfone pegou. no_fim: você já falava quando ele começou."""
    dita = r"\W+".join(map(re.escape, re.findall(r"\w+", dita)))
    texto, tirou = re.subn(rf"^\W*{dita}\b\W*", "", texto, flags=re.IGNORECASE)
    if no_fim and not tirou:
        texto = re.sub(rf"[\s,]+{dita}\W*$", "", texto, flags=re.IGNORECASE)
    return texto


# ---- Som ----
class Memoria:
    """Os últimos segundos de som, num espaço fixo que dá a volta. As posições contam desde que ela foi criada."""

    def __init__(self, segundos=MEMORIA):
        self.som = np.zeros(int(segundos * TAXA), np.float32)
        self.total = 0
        self.trava = threading.Lock()

    def receber(self, bloco):
        with self.trava:
            bloco = np.asarray(bloco, np.float32)[-len(self.som):]
            i = self.total % len(self.som)
            cabe = min(len(bloco), len(self.som) - i)
            self.som[i:i + cabe] = bloco[:cabe]
            self.som[:len(bloco) - cabe] = bloco[cabe:]
            self.total += len(bloco)

    def trecho(self, inicio, fim=None):
        """Cópia do som entre duas posições. Devolve (posição em que começa de verdade, som)."""
        with self.trava:
            fim = self.total if fim is None else min(int(fim), self.total)
            inicio = min(max(int(inicio), self.total - len(self.som), 0), fim)
            return inicio, self.som[np.arange(inicio, fim) % len(self.som)]

    def apagar(self):
        with self.trava:
            self.som.fill(0)


class DetectorWhisper:
    """A regra escolhida em 23/12/2026: Whisper "small" com a dica do nome, em 2 das últimas 4 procuras.

    Para trocar de detector, basta ter estes cinco métodos.
    """

    def __init__(self, carregar=ouvir.carregar_whisper):
        self.carregar, self.modelo = carregar, None
        self.limpar()

    def limpar(self):
        """Esquece o que viu nas procuras anteriores."""
        self.vistos = deque(maxlen=LEMBRADAS - 1)

    def preparar(self):
        """Carrega o modelo, na placa ou, se não couber nela, no processador."""
        if self.modelo is None:
            try:
                self.modelo = self.carregar("cuda", "small")
            except Exception:
                self.modelo = self.carregar("cpu", "small")

    def soltar(self):
        self.modelo = None
        self.limpar()

    def sem_fala(self):
        """Ninguém falou neste trecho: conta como uma procura sem o nome."""
        self.vistos.append([])

    def procurar(self, som, inicio):
        """Devolve a posição do fim do nome, ou None. inicio: a posição em que este som começa."""
        self.preparar()
        try:
            trechos = list(self._transcrever(som))
        except Exception:  # a placa ficou sem memória no meio do caminho
            self.modelo = self.carregar("cpu", "small")
            trechos = list(self._transcrever(som))
        anteriores = [p for lista in self.vistos for p in lista]
        agora = [inicio + int(min(p.end, len(som) / TAXA) * TAXA) for t in trechos for p in (t.words or []) if NOME.search(p.word)]
        self.vistos.append(agora)
        return next((p for p in agora if any(abs(p - a) < REPETICAO * TAXA for a in anteriores)), None)

    def _transcrever(self, som):
        return self.modelo.transcribe(som, language="pt", beam_size=1, temperature=0.0, condition_on_previous_text=False,
                                      word_timestamps=True, hotwords="Ultron")[0]


def criar_detector():
    """O único lugar que escolhe o detector."""
    return DetectorWhisper()


def outro_em_tela_cheia():
    """Há um jogo, um vídeo ou outro programa em tela cheia, sem ser o Ultron? Só no Windows."""
    if sys.platform != "win32":
        return False
    try:
        situacao = ctypes.c_int()
        ctypes.windll.shell32.SHQueryUserNotificationState(ctypes.byref(situacao))
        if situacao.value not in (2, 3, 4):  # ocupado, jogo em 3D, apresentação
            return False
        titulo = ctypes.create_unicode_buffer(64)
        ctypes.windll.user32.GetWindowTextW(ctypes.windll.user32.GetForegroundWindow(), titulo, 64)
        return titulo.value != "Ultron"
    except Exception:
        return False


class Vigia:
    """Escuta sem parar enquanto estiver ligado. avisar(tipo, **dados) recebe:
        escuta     valor: "ligada", "pausada", "desligada" ou "falhou" (com a frase em motivo)
        chamou     ouviu o nome; ou, com conversa=True, você voltou a falar logo depois da resposta
        pediu      valor (o pedido, vazio se foi só o nome), contexto (o assunto anterior) e certo; ou erro. so_nome=True: você
                   só chamou e está calado, então cabe um "Oi?" (ver responder)
        desistiu   ninguém falou mais nada
        parou      você disse "Ultron, para"
    falando(): a voz do Ultron está tocando?   ocupado(): o microfone do botão está em uso?
    """

    def __init__(self, avisar, falando=lambda: False, ocupado=lambda: False, escritor=None, detector=None,
                 abrir=ouvir.abrir_microfone, falas=ouvir.achar_fala, tela_cheia=outro_em_tela_cheia):
        self.avisar, self.falando, self.ocupado = avisar, falando, ocupado
        self.escritor, self.detector = escritor or ouvir.Escritor(), detector or criar_detector()
        self.abrir, self.falas, self.tela_cheia = abrir, falas, tela_cheia
        self.memoria = Memoria()
        self.dicas = ()
        self.situacao = "desligada"
        self.sai = threading.Event()
        self.sai.set()
        self.trabalho = None
        self.trava = threading.Lock()
        self.quer_conversa = False
        self.conversa = CONVERSA  # segundos: vem dos ajustes da janela, pelo ligar()
        self.passando = threading.Lock()  # o responder() não pode entrar no meio de um passo()
        self.trocou = False       # escolheram outro microfone: fecha este e abre o novo
        self._recomecar()

    # ---- Ligar e desligar ----
    def ligar(self, dicas=(), conversa=CONVERSA):
        with self.trava:
            self.dicas, self.conversa = dicas, conversa
            if not self.sai.is_set():
                return
            self.sai = threading.Event()
            self.trabalho = threading.Thread(target=self._rodar, args=(self.sai,), daemon=True)
            self.trabalho.start()

    def desligar(self):
        with self.trava:
            if self.sai.is_set():
                return
            self.sai.set()
            trabalho = self.trabalho
        if trabalho is not threading.current_thread():
            trabalho.join(5)

    def reabrir(self):
        """Trocou o microfone nos ajustes: reabre com o novo, sem descarregar o modelo."""
        self.trocou = True

    def conversar(self):
        """Ele terminou de responder: ouve mais um pouco, sem o nome."""
        if self.resposta is not None:   # foi o "Oi?": o som dessa hora ainda vai ser olhado
            self.resposta_acabou = True
        else:
            self.quer_conversa = True

    def responder(self, frase):
        """Ele vai dizer "Oi?" a quem só chamou. Devolve False se você já voltou a falar: aí ele não diz nada."""
        with self.passando:
            if self.estado != "conversa":
                return False
            self.resposta, self.resposta_acabou = frase, False
            self.pediu_resposta, self.voz_de, self.voz_ate = self.memoria.total, None, None
            return True

    def soou(self):
        """Um pedaço do "Oi?" acabou de ir para a caixa de som."""
        if self.resposta is not None:
            self.voz_ate = self.memoria.total
            if self.voz_de is None:
                self.voz_de = self.voz_ate - int(FOLGA * TAXA)

    def encerrar_conversa(self):
        """Você mandou calar ou pediu outra coisa: só volta a ouvir com o nome."""
        self.quer_conversa, self.resposta = False, None
        if self.estado == "conversa":
            self._recomecar()

    # ---- O microfone ----
    def _situar(self, valor, motivo=""):
        if valor != self.situacao:
            self.situacao = valor
            self.avisar("escuta", valor=valor, motivo=motivo)

    def _rodar(self, sai):
        mic, espera, olhou, pausado, ultimo, mudo_desde = None, 0.0, 0.0, False, 0, 0.0

        def fechar():
            nonlocal mic
            if mic:
                try:
                    mic.close()
                except Exception:
                    pass
            mic = None
            self.memoria.apagar()
            self._recomecar()

        try:
            while not sai.is_set():
                inicio = agora = time.monotonic()
                if agora - olhou >= OLHAR_A_TELA:
                    olhou, pausado = agora, self.tela_cheia()
                if self.trocou:
                    self.trocou, espera = False, 0.0
                    fechar()
                if pausado:
                    if self.situacao != "pausada":
                        fechar()
                        self.detector.soltar()
                        self.escritor.soltar()  # a memória da placa fica para o jogo
                        self._situar("pausada")
                elif mic is None:
                    if agora >= espera:
                        try:
                            self.detector.preparar()
                            mic = self.abrir(self.memoria.receber)
                            ultimo, mudo_desde = self.memoria.total, agora
                            self._recomecar()
                            self._situar("ligada")
                        except Exception as e:
                            espera = time.monotonic() + NOVA_TENTATIVA
                            falta = "modelo" if isinstance(e, FileNotFoundError) else "microfone"
                            self._situar("falhou", "Falta baixar o modelo small. O comando está no topo do voz/ouvir.py." if falta == "modelo"
                                         else "Não consegui abrir o microfone. Confira se ele está ligado e liberado no Windows.")
                else:
                    if self.memoria.total != ultimo:
                        ultimo, mudo_desde = self.memoria.total, agora
                    if agora - mudo_desde > MUDO:
                        fechar()
                        espera = agora + NOVA_TENTATIVA
                        self._situar("falhou", "O microfone parou de responder. Vou tentar de novo.")
                    else:
                        try:
                            self.passo()
                        except Exception as e:  # um trecho ruim não derruba a escuta
                            self._recomecar()
                            print(f"vigia: {type(e).__name__}", file=sys.stderr)
                sai.wait(max(0.02, INTERVALO - (time.monotonic() - inicio)))
        finally:
            fechar()
            self.detector.soltar()
            self._situar("desligada")

    # ---- O que fazer com o som ----
    def _recomecar(self, desde=None):
        """Volta a procurar o nome. O som anterior a "desde" não é mais olhado."""
        self.estado = "procura"
        self.piso = self.memoria.total if desde is None else desde
        self.nome = None          # posição do nome no pedido em andamento; None na conversa sem o nome
        self.inicio = self.ate = self.piso
        self.parando = 0          # até onde esperar a palavra "para", depois do nome
        self.resposta = None      # o "Oi?" que ele está dizendo a quem só chamou
        self.resposta_acabou = False
        self.dita = None          # (o "Oi?", você já falava antes dele?), quando ele pode estar no mesmo som do pedido
        self.detector.limpar()

    def passo(self):
        """Uma volta: roda a cada INTERVALO com o microfone aberto."""
        with self.passando:
            self._passar()

    def _passar(self):
        if self.ocupado():
            self._recomecar()
        elif self.resposta is not None:
            self._passo_resposta()
        elif self.falando():
            self._passo_falando()
        elif self.quer_conversa:
            self.quer_conversa = False
            self._conversa(self.memoria.total + int(ECO * TAXA))
        elif self.estado == "falando":  # acabou de falar: o fim da voz dele não conta
            self._recomecar(self.memoria.total + int(ECO * TAXA))
        elif self.estado == "procura":
            self._passo_procura()
        elif self.estado == "conversa":
            self._passo_conversa()
        else:
            self._passo_pedido()

    def _achar_nome(self):
        inicio, som = self.memoria.trecho(max(self.memoria.total - JANELA * TAXA, self.piso))
        if len(som) < 0.4 * TAXA:
            return None
        if not self.falas(som):  # sem fala, nem chama o Whisper: economiza a placa e evita invenção
            self.detector.sem_fala()
            return None
        return self.detector.procurar(som, inicio)

    def _passo_procura(self):
        nome = self._achar_nome()
        if nome is None:
            return
        self.estado, self.nome, self.inicio = "pedido", nome, self.memoria.total
        threading.Thread(target=self.escritor.preparar, daemon=True).start()  # o modelo maior carrega enquanto você fala
        self.avisar("chamou", conversa=False)

    def _passo_falando(self):
        """Ele está falando. Só o nome junto com uma ordem de parar interrompe."""
        if self.estado != "falando":
            self._recomecar()
            self.estado = "falando"
        total = self.memoria.total
        if self._achar_nome() is not None:
            self.parando = total + int(2 * TAXA)  # a palavra "para" pode ainda estar chegando
        if total > self.parando:
            return
        _, som = self.memoria.trecho(max(total - JANELA * TAXA, self.piso))
        texto, _ = self.escritor.escrever(som, self.dicas)
        if NOME.search(texto) and PARE.search(texto):
            self._recomecar()
            self.avisar("parou")

    def _conversa(self, desde):
        self._recomecar(desde)
        self.estado, self.ate = "conversa", max(self.piso, self.memoria.total) + self.conversa * TAXA

    def _passo_resposta(self):
        """Ele está dizendo "Oi?". O som continua guardado; quando ele termina, decide o que ali é seu.

        É seu o que começou antes da voz dele ou continuou depois dela. O resto é só o "Oi?" voltando pelo microfone.
        """
        total = self.memoria.total
        if (self.falando() or not self.resposta_acabou) and total - self.pediu_resposta < RESPOSTA_MAXIMA * TAXA:
            return
        frase, de, ate = self.resposta, self.voz_de, self.voz_ate
        fim_dele = self.piso if ate is None else min(total, ate + int(ECO * TAXA))
        inicio, som = self.memoria.trecho(self.piso)
        minhas = [(inicio + a, inicio + b) for a, b in self.falas(som)]
        minhas = [(a, b) for a, b in minhas if b > fim_dele or (de is not None and a < de)]
        if not minhas:
            self._conversa(fim_dele)
            return
        comeco = minhas[0][0]
        self._recomecar(max(self.piso, comeco - int(FOLGA * TAXA)))
        self.estado, self.inicio = "pedido", total
        if comeco < fim_dele and de is not None:
            self.dita = (frase, comeco < de)
        self.avisar("chamou", conversa=True)

    def _passo_conversa(self):
        total = self.memoria.total
        if total <= self.piso:
            return
        inicio, som = self.memoria.trecho(max(total - 3 * TAXA, self.piso))
        falas = self.falas(som)
        if falas and falas[-1][1] - falas[0][0] >= FALA_MINIMA * TAXA:
            self.estado, self.nome, self.inicio, self.piso = "pedido", None, total, max(self.piso, inicio + falas[0][0] - int(FOLGA * TAXA))
            self.avisar("chamou", conversa=True)
        elif total > self.ate and not falas:
            self._recomecar()
            self.avisar("desistiu")

    def _passo_pedido(self):
        """Espera o fim da fala e transcreve."""
        total = self.memoria.total
        inicio, som = self.memoria.trecho(max(total - 3 * TAXA, self.piso))
        falas = self.falas(som)
        calado = total - (inicio + falas[-1][1] if falas else inicio)
        if calado < SILENCIO * TAXA and total - self.inicio < PEDIDO_MAXIMO * TAXA:
            return
        self._transcrever(total)

    def _transcrever(self, fim):
        com_nome, dita = self.nome is not None, self.dita
        inicio, som = self.memoria.trecho(max(self.piso, self.nome - ANTES * TAXA) if com_nome else self.piso, fim)
        falas = [(inicio + a, inicio + b) for a, b in self.falas(som)]
        if com_nome:  # vai para trás a partir do nome, enquanto a conversa for a mesma
            i = max((n for n, (a, _) in enumerate(falas) if a <= self.nome), default=0)
            while i and falas[i][0] - falas[i - 1][1] <= PAUSA_DO_ASSUNTO * TAXA:
                i -= 1
            falas = falas[i:]
        self._recomecar(fim)
        if not falas:
            self.avisar("desistiu")
            return
        folga = int(FOLGA * TAXA)
        _, som = self.memoria.trecho(max(falas[0][0] - folga, inicio), falas[-1][1] + folga)
        try:
            texto, certo = self.escritor.escrever(som, self.dicas)
        except Exception as e:
            self.avisar("pediu", erro=f"Não consegui entender o som ({type(e).__name__}).")
            return
        if dita:
            texto = sem_a_resposta(texto, *dita)
        pedido, contexto, nome = separar(texto)
        if not pedido:
            if nome == "chamou" or dita:  # espera você continuar, sem perder o que já começou a dizer
                self._conversa(fim)
            so_nome = nome == "chamou" and not self.falas(self.memoria.trecho(fim)[1])
            self.avisar("pediu", valor="", contexto="", certo=True, **({"so_nome": True} if so_nome else {}))
        elif nome == "chamou" and SO_PARE.fullmatch(pedido):  # "Ultron, para" com ele já calado: não é um pedido
            self.avisar("desistiu")
        else:
            # O modelo maior não viu o nome: pode ter sido engano, então não segue sozinho
            self.avisar("pediu", valor=pedido, contexto=contexto, certo=certo and (nome == "chamou" or not com_nome))
        if self.estado == "procura":
            self._recomecar()  # o que chegou enquanto transcrevia não é olhado de novo


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")

    def mostrar(tipo, **dados):
        print(time.strftime("%H:%M:%S"), tipo, dados or "", flush=True)

    vigia = Vigia(mostrar)
    print('Carregando. Depois do "ligada", diga "Ultron" em qualquer frase. Ctrl+C encerra.')
    vigia.ligar()
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        vigia.desligar()
