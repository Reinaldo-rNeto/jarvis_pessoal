"""
Teste da detecção do nome "Ultron".

O QUE FAZ
    Ouve o microfone, transcreve trechos curtos com o Whisper na placa de vídeo e
    procura a palavra "Ultron". Mede acertos, chamados falsos, tempo de resposta
    e uso de memória.

COMO USAR (dentro da pasta teste_ultron)
    .venv\\Scripts\\python teste_ultron.py conferir
    .venv\\Scripts\\python teste_ultron.py acertos --ambiente silencio
    .venv\\Scripts\\python teste_ultron.py acertos --ambiente barulho
    .venv\\Scripts\\python teste_ultron.py parecidas
    .venv\\Scripts\\python teste_ultron.py ambiente --minutos 60

    Opções: --mic N escolhe o microfone (o "conferir" mostra a lista);
            --dica avisa ao Whisper que "Ultron" pode aparecer (para comparar).

INSTALAR DO ZERO
    python -m venv .venv
    .venv\\Scripts\\python -m pip install -r requirements.txt
    .venv\\Scripts\\python -c "from faster_whisper import download_model; download_model('small', output_dir='modelos/small')"

PERGUNTAS RÁPIDAS
    Grava minha voz?          Não. O áudio fica na RAM, só os últimos segundos.
    Envia algo pra internet?  Não. O modelo é lido da pasta modelos/, em modo offline.
    O que vai pro disco?      Só números, em resultados/. Nunca áudio nem o texto ouvido.
    Como mede a resposta?     Do fim da palavra "Ultron" até o programa detectar.
                              O fim da palavra é estimado pelo Whisper.
    Quando ele aceita o nome? Quando o nome aparece em 2 das últimas 4 análises, no
                              mesmo ponto do áudio. Uma vez só costuma ser palavra
                              parecida cortada no meio ("último", "Elton"). Não
                              precisam ser seguidas: com barulho, o Whisper às
                              vezes erra uma análise no meio.
    Como parar?               Ctrl+C. No modo "ambiente", o resultado parcial é salvo.
"""

import argparse
import json
import os
import re
import statistics
import subprocess
import sys
import threading
import time
import unicodedata
from collections import deque
from datetime import datetime
from pathlib import Path

PASTA = Path(__file__).resolve().parent
PASTA_MODELO = PASTA / "modelos" / "small"
PASTA_RESULTADOS = PASTA / "resultados"

# Impede qualquer acesso à internet pela biblioteca que baixa modelos.
os.environ["HF_HUB_OFFLINE"] = "1"

# No Windows, as bibliotecas CUDA instaladas pelo pip precisam entrar no PATH
# antes de carregar o Whisper.
for _pasta in (Path(sys.prefix) / "Lib" / "site-packages" / "nvidia").glob("*/bin"):
    os.environ["PATH"] = f"{_pasta}{os.pathsep}{os.environ['PATH']}"

import numpy as np  # noqa: E402
import psutil  # noqa: E402
from faster_whisper import WhisperModel  # noqa: E402
from faster_whisper.vad import VadOptions, get_speech_timestamps  # noqa: E402

TAXA = 16000            # amostras por segundo que o Whisper espera
JANELA_S = 2.5          # tamanho do trecho analisado a cada volta
INTERVALO_S = 0.25      # espera mínima entre uma análise e outra
REPETICAO_S = 1.2       # mesma palavra vista em janelas seguidas conta uma vez só
ANALISES_LEMBRADAS = 4  # o nome vale se aparecer em 2 destas últimas análises
ESPERA_FINAL_S = 1.5    # tempo extra depois do Enter para terminar a análise

# Grafias que contam como "Ultron". "Ultra" fica de fora de propósito.
NOME = re.compile(r"^h?ultro(n|m|ns|nn)$")

FRASES_COM_NOME = {
    "começo": [
        "Ultron, que horas são?",
        "Ultron, abre o navegador pra mim.",
        "Ultron, como está o meu computador?",
        "Ultron, coloca uma música.",
        "Ultron, me lembra de beber água.",
        "Ultron, qual é a previsão do tempo?",
        "Ultron, preciso da sua ajuda.",
        "Ultron, abaixa o volume.",
        "Ultron, o que eu tenho pra hoje?",
        "Ultron.",
    ],
    "meio": [
        "Então, Ultron, o que você acha disso?",
        "Eu queria saber, Ultron, se vai chover amanhã.",
        "Bom dia, Ultron, vamos começar.",
        "Olha só, Ultron, deu erro de novo.",
        "Agora, Ultron, abre a pasta do projeto.",
        "Me diz uma coisa, Ultron, isso funciona?",
        "Tá bom, Ultron, pode continuar.",
        "Escuta, Ultron, preciso pensar em uma ideia.",
        "Espera, Ultron, não era isso.",
        "Acho que o Ultron consegue resolver isso.",
    ],
    "fim": [
        "Preciso fazer uma planilha nova, Ultron.",
        "Acho que eu quero desenvolver um aplicativo, Ultron.",
        "Abre o meu e-mail, Ultron.",
        "Pode fechar tudo, Ultron.",
        "O que você acha dessa ideia, Ultron?",
        "Hoje eu estou cansado, Ultron.",
        "Tira um print da tela, Ultron.",
        "Boa noite, Ultron.",
        "Me ajuda com esse código, Ultron.",
        "Valeu, Ultron.",
    ],
}

FRASES_PARECIDAS = [
    "Esse celular é ultra rápido.",
    "O último ônibus já passou.",
    "Quero o outro, não esse.",
    "O monitor é ultra wide.",
    "Ultimamente eu durmo tarde.",
    "O elétron tem carga negativa.",
    "Comprei um neutrônico de brinquedo.",
    "O Elton chegou atrasado.",
    "Ele ultrapassou o caminhão.",
    "O médico pediu um ultrassom.",
    "Isso é coisa de outro mundo.",
    "O trono do rei é de ouro.",
    "Vou ligar o som ultra alto.",
    "Encontrei o Milton no centro.",
    "Tem outro no armário.",
]


def normalizar(palavra):
    """Tira acentos, pontuação e maiúsculas: "Ultron," vira "ultron"."""
    sem_acento = unicodedata.normalize("NFD", palavra.lower())
    return re.sub(r"[^a-z0-9]", "", sem_acento)


def eh_nome(palavra):
    """Diz se a palavra transcrita conta como "Ultron"."""
    return bool(NOME.match(normalizar(palavra)))


def memoria_video_mb():
    """Memória de vídeo em uso na placa inteira, em MB (None se não der pra ler)."""
    try:
        saida = subprocess.run(
            ["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"],
            capture_output=True, text=True, timeout=10, check=True,
        ).stdout
        return int(saida.split()[0])
    except (OSError, subprocess.SubprocessError, ValueError, IndexError):
        return None


class Detector:
    """Guarda os últimos segundos de áudio na RAM e procura o nome neles."""

    def __init__(self, dica=False):
        self.dica = "Ultron" if dica else None
        self.trava = threading.Lock()
        self.parar = threading.Event()
        self.erro = None
        self.ultimo_texto = ""
        self.tempos_analise = []
        self.atraso_mic = 0.0
        self.limpar()

        video_antes = memoria_video_mb()
        self.modelo = WhisperModel(
            str(PASTA_MODELO), device="cuda", compute_type="int8_float16",
            local_files_only=True,
        )
        # A primeira transcrição é sempre lenta: roda uma vez antes de medir.
        self._transcrever(np.zeros(int(TAXA * JANELA_S), dtype=np.float32))
        video_depois = memoria_video_mb()
        self.video_mb = None
        if video_antes is not None and video_depois is not None:
            self.video_mb = video_depois - video_antes

    def limpar(self):
        """Esquece áudio e detecções anteriores (usado entre uma frase e outra)."""
        with self.trava:
            self.audio = np.zeros(0, dtype=np.float32)
            self.total = 0              # amostras recebidas desde a limpeza
            self.chegada = time.perf_counter()
            self.deteccoes = []         # cada item: (posição em s, resposta em s, texto)
            # onde cada uma das análises anteriores viu o nome, em s (a atual é a 4ª)
            self.vistos = deque(maxlen=ANALISES_LEMBRADAS - 1)
            self.geracao = getattr(self, "geracao", 0) + 1

    def receber(self, bloco):
        """Recebe um pedaço de áudio e descarta o que passa da janela."""
        with self.trava:
            self.audio = np.concatenate([self.audio, bloco])[-int(TAXA * JANELA_S):]
            self.total += len(bloco)
            self.chegada = time.perf_counter()

    def _transcrever(self, audio):
        segmentos, _ = self.modelo.transcribe(
            audio, language="pt", beam_size=1, temperature=0.0,
            condition_on_previous_text=False, word_timestamps=True,
            hotwords=self.dica,
        )
        return [p for s in segmentos for p in (s.words or [])]

    def analisar(self):
        """Analisa a janela atual uma vez."""
        with self.trava:
            audio, total = self.audio.copy(), self.total
            chegada, geracao = self.chegada, self.geracao
        if len(audio) < TAXA * 0.4:
            return
        # Sem fala no trecho, nem chama o Whisper: economiza placa e evita invenção.
        if not get_speech_timestamps(audio, VadOptions(min_silence_duration_ms=200)):
            with self.trava:
                if geracao == self.geracao:
                    self.vistos.append([])  # silêncio conta como análise sem o nome
            return

        inicio = time.perf_counter()
        palavras = self._transcrever(audio)
        agora = time.perf_counter()
        texto = "".join(p.word for p in palavras).strip()

        with self.trava:
            if geracao != self.geracao:
                return                  # a frase mudou durante a análise
            self.tempos_analise.append(agora - inicio)
            self.ultimo_texto = texto
            anteriores = [c for lista in self.vistos for c in lista]
            candidatos = []
            self.vistos.append(candidatos)  # preenchida no laço abaixo
            for p in palavras:
                if not eh_nome(p.word):
                    continue
                fim = min(p.end, len(audio) / TAXA)
                posicao = (total - len(audio)) / TAXA + fim
                candidatos.append(posicao)
                # Só vale se uma das 3 análises anteriores viu o nome no mesmo ponto.
                if not any(abs(posicao - c) < REPETICAO_S for c in anteriores):
                    continue
                if self.deteccoes and posicao - self.deteccoes[-1][0] < REPETICAO_S:
                    continue
                # tempo desde que o fim da palavra entrou no microfone
                resposta = (agora - chegada) + (len(audio) / TAXA - fim) + self.atraso_mic
                # float() troca o número do numpy por um comum, que o JSON aceita
                self.deteccoes.append((float(posicao), float(resposta), texto))

    def rodar(self):
        """Laço da análise, em uma thread própria."""
        try:
            while not self.parar.is_set():
                inicio = time.perf_counter()
                self.analisar()
                self.parar.wait(max(0.01, INTERVALO_S - (time.perf_counter() - inicio)))
        except Exception as erro:  # guardado para o programa principal mostrar
            self.erro = erro

    def conferir_erro(self):
        if self.erro:
            raise RuntimeError(f"A análise parou: {self.erro}") from self.erro

    def medidas(self):
        """Números de desempenho para o resultado."""
        memoria = psutil.Process().memory_info()
        tempos = self.tempos_analise
        return {
            "ram_pico_mb": round(getattr(memoria, "peak_wset", memoria.rss) / 1024**2),
            "video_mb": self.video_mb,
            "analise_media_s": round(statistics.mean(tempos), 3) if tempos else None,
            "dica": bool(self.dica),
            # separa estes resultados dos das regras antigas
            "regra": f"2 das últimas {ANALISES_LEMBRADAS} análises",
        }


def resumo_respostas(respostas):
    """Mediana e pior caso do tempo de resposta."""
    if not respostas:
        return {"resposta_mediana_s": None, "resposta_pior_s": None}
    return {
        "resposta_mediana_s": round(statistics.median(respostas), 2),
        "resposta_pior_s": round(max(respostas), 2),
        "respostas_abaixo_de_1s": sum(r < 1 for r in respostas),
    }


def salvar(modo, dados):
    """Mostra e grava o resultado: só números, sem áudio e sem texto ouvido."""
    PASTA_RESULTADOS.mkdir(exist_ok=True)
    agora = datetime.now()
    dados = {"modo": modo, "data": agora.isoformat(timespec="seconds"), **dados}
    arquivo = PASTA_RESULTADOS / f"{agora:%Y-%m-%d_%H%M%S}_{modo}.json"
    print("\nRESULTADO")
    for chave, valor in dados.items():
        print(f"  {chave}: {valor}")
    # Grava depois de mostrar: se a gravação falhar, o resultado já está na tela.
    arquivo.write_text(json.dumps(dados, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nSalvo em {arquivo}")


def modo_conferir(det):
    """Mostra o que está sendo ouvido por 20 segundos."""
    print('\nFale normalmente por 20 segundos. Diga "Ultron" algumas vezes.\n')
    fim, anterior, vistas, pico = time.time() + 20, "", 0, 0.0
    while time.time() < fim:
        det.conferir_erro()
        with det.trava:
            texto, deteccoes = det.ultimo_texto, list(det.deteccoes)
            if len(det.audio):
                pico = max(pico, float(np.abs(det.audio).max()))
        if texto != anterior:
            print(f"  ouvi: {texto}")
            anterior = texto
        for _, resposta, _ in deteccoes[vistas:]:
            print(f"  >>> ULTRON detectado em {resposta:.2f} s")
        vistas = len(deteccoes)
        time.sleep(0.1)
    print(f"\nVolume máximo do microfone: {pico:.2f} (de 0 a 1)")
    if pico < 0.02:
        print("Muito baixo: confira o microfone escolhido e o volume no Windows.")
    print(f"Detecções: {vistas}")
    print(f"Desempenho: {det.medidas()}")


def ler_frase(det, numero, total, frase):
    """Mostra uma frase, espera a leitura e devolve as detecções (None = sair)."""
    while True:
        print(f'\n[{numero}/{total}]  {frase}')
        det.limpar()
        comando = input("  Leia e aperte Enter (r = ler de novo, s = sair): ").strip().lower()
        if comando == "s":
            return None
        if comando == "r":
            continue
        time.sleep(ESPERA_FINAL_S)
        det.conferir_erro()
        with det.trava:
            return list(det.deteccoes)


def modo_acertos(det, ambiente):
    """30 frases com o nome: conta quantas foram percebidas."""
    frases = [(pos, f) for pos, lista in FRASES_COM_NOME.items() for f in lista]
    acertos = {pos: 0 for pos in FRASES_COM_NOME}
    lidas = {pos: 0 for pos in FRASES_COM_NOME}
    respostas = []
    for i, (posicao, frase) in enumerate(frases, 1):
        deteccoes = ler_frase(det, i, len(frases), frase)
        if deteccoes is None:
            break
        lidas[posicao] += 1
        if deteccoes:
            acertos[posicao] += 1
            respostas.append(deteccoes[0][1])
            print(f"  ACERTOU em {deteccoes[0][1]:.2f} s")
        else:
            print(f"  NÃO OUVIU. Último trecho entendido: {det.ultimo_texto!r}")
    total = sum(lidas.values())
    if total:
        salvar(f"acertos-{ambiente}", {
            "frases": total,
            "acertos": sum(acertos.values()),
            "acertos_pct": round(100 * sum(acertos.values()) / total, 1),
            "por_posicao": {p: f"{acertos[p]}/{lidas[p]}" for p in lidas},
            **resumo_respostas(respostas), **det.medidas(),
        })


def modo_parecidas(det):
    """Frases sem o nome, com palavras parecidas: qualquer detecção é erro."""
    lidas = falsos = 0
    for i, frase in enumerate(FRASES_PARECIDAS, 1):
        deteccoes = ler_frase(det, i, len(FRASES_PARECIDAS), frase)
        if deteccoes is None:
            break
        lidas += 1
        if deteccoes:
            falsos += 1
            print(f"  CHAMADO FALSO. Entendeu: {deteccoes[0][2]!r}")
        else:
            print("  Certo, não disparou.")
    if lidas:
        salvar("parecidas", {"frases": lidas, "chamados_falsos": falsos, **det.medidas()})


def modo_ambiente(det, minutos):
    """Escuta o som normal do ambiente e conta os disparos."""
    print(f'\nEscutando por {minutos:g} min. Não diga "Ultron". Ctrl+C encerra antes.\n')
    inicio, vistas, ultimo_aviso = time.time(), 0, 0
    try:
        while time.time() - inicio < minutos * 60:
            det.conferir_erro()
            with det.trava:
                deteccoes = list(det.deteccoes)
            for _, _, texto in deteccoes[vistas:]:
                print(f"  {datetime.now():%H:%M:%S}  CHAMADO FALSO. Entendeu: {texto!r}")
            vistas = len(deteccoes)
            passados = int((time.time() - inicio) // 300) * 5
            if passados > ultimo_aviso:
                ultimo_aviso = passados
                print(f"  {passados} min, {vistas} chamado(s) falso(s)")
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\nEncerrado antes do fim.")
    horas = (time.time() - inicio) / 3600
    salvar("ambiente", {
        "minutos": round(horas * 60, 1),
        "chamados_falsos": vistas,
        "falsos_por_hora": round(vistas / horas, 2),
        # quantos trechos tinham fala: perto de zero, o teste não provou nada
        "trechos_com_fala": len(det.tempos_analise),
        **det.medidas(),
    })


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description='Teste da detecção do nome "Ultron".')
    ap.add_argument("modo", choices=["conferir", "acertos", "parecidas", "ambiente"])
    ap.add_argument("--ambiente", choices=["silencio", "barulho"], default="silencio")
    ap.add_argument("--minutos", type=float, default=60)
    ap.add_argument("--mic", type=int, default=None)
    ap.add_argument("--dica", action="store_true")
    args = ap.parse_args()

    import sounddevice as sd  # só aqui, para o detector ser testável sem microfone

    if args.modo == "conferir":
        print("Microfones (use o número em --mic):")
        for i, d in enumerate(sd.query_devices()):
            if d["max_input_channels"] > 0:
                print(f"  {i}: {d['name']} ({sd.query_hostapis(d['hostapi'])['name']})")
    print("Microfone em uso:", sd.query_devices(args.mic, "input")["name"])
    print("Carregando o modelo...")
    det = Detector(dica=args.dica)

    def ao_receber(dados, _quadros, _tempo, _estado):
        det.receber(dados[:, 0].copy())

    analise = threading.Thread(target=det.rodar, daemon=True)
    try:
        with sd.InputStream(samplerate=TAXA, channels=1, dtype="float32",
                            blocksize=TAXA // 20, device=args.mic,
                            callback=ao_receber) as mic:
            det.atraso_mic = float(mic.latency)
            analise.start()
            if args.modo == "conferir":
                modo_conferir(det)
            elif args.modo == "acertos":
                modo_acertos(det, args.ambiente)
            elif args.modo == "parecidas":
                modo_parecidas(det)
            else:
                modo_ambiente(det, args.minutos)
    except KeyboardInterrupt:
        print("\nCancelado.")
    finally:
        det.parar.set()
        if analise.is_alive():
            analise.join(timeout=5)


if __name__ == "__main__":
    main()
