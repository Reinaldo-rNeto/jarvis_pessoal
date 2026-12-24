"""
Treina o detector do nome "Ultron" com vozes geradas por computador.

O QUE FAZ
    1. gerar      quatro vozes do Piper leem frases com e sem o nome.
    2. microsoft  oito vozes da Microsoft leem outras frases inventadas (usa a internet).
    3. treinar    varia o timbre, mistura eco de sala, ruído e gente falando ao fundo, e
                  treina a rede. Antes, faz a prova: esconde uma voz do Piper por vez e
                  testa justamente nela.

COMO USAR (dentro da pasta teste_ultron)
    modelos\\treino\\venv\\Scripts\\python treinar_nome.py gerar
    ..\\voz\\.venv\\Scripts\\python treinar_nome.py microsoft
    modelos\\treino\\venv\\Scripts\\python treinar_nome.py treinar
    O treino salva a rede nova em modelos/treino/ultron_candidato.npz. A rede em uso
    (ultron.npz) só muda se você copiar a nova por cima dela.
    Depois, para medir com a sua voz:
    .venv\\Scripts\\python comparar_regras.py

PERGUNTAS RÁPIDAS
    Usa a minha voz?            Não. O treino é só com vozes geradas. A sua fica para a prova.
    O que vai para a Microsoft?  Só as frases inventadas deste arquivo. Nenhum áudio seu e
                                nenhuma frase da prova.
    Por que outro Python no passo microsoft?  O edge-tts já está instalado no da pasta voz.
    O passo microsoft parou no meio?  Rode de novo: ele pula as vozes que já terminou.
    O Ultron vai falar assim?   Não. Estas vozes só ensinam o ouvido. A voz dele é o William.
    Por que esconder uma voz?   Para saber como ele se sai com alguém que nunca ouviu.
    A prova usa frases do treino?  Não. As 45 frases do teste ficam fora do treino. Palavras
                                como "ultra" e "outro" aparecem nos dois, em frases diferentes.
    O resultado vale pra mim?   É só um indício: voz gerada é mais limpa que voz real.
                                Quem decide é o comparar_regras.py, com você falando.
    Onde fica tudo?             Em modelos/treino/, fora do git.
"""

import argparse
import asyncio
import io
import re
import sys
import time
import zipfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

import numpy as np
from scipy.io import wavfile
from scipy.signal import fftconvolve, resample_poly

import detector_nome as dn

PASTA, TAXA = dn.PASTA, dn.TAXA
CLIPES = PASTA / "clipes"
CANDIDATO = PASTA / "ultron_candidato.npz"  # não troca sozinho a rede em uso
VOZES = ["faber", "cadu", "jeff", "edresson"]
POR_VOZ = {"nome": 500, "geral": 700, "parecida": 500}  # frases geradas por voz
COPIAS = {"nome": 5, "geral": 2, "parecida": 3}         # misturas diferentes de cada frase
CLIPE = 4 * TAXA                                        # todo exemplo tem 4 s
# Vozes da Microsoft: só treinam, nunca são a voz da prova. A pt-PT-RaquelNeural ficou de
# fora: o serviço derrubou a conexão em todas as tentativas (24/12).
MICROSOFT = ["pt-BR-FranciscaNeural", "pt-BR-AntonioNeural",
             "pt-PT-DuarteNeural", "en-AU-WilliamMultilingualNeural",
             "en-US-AndrewMultilingualNeural", "en-US-AvaMultilingualNeural",
             "en-US-BrianMultilingualNeural", "en-US-EmmaMultilingualNeural"]
TODAS = VOZES + MICROSOFT
# Menos frases por voz, para não pesar no serviço, e mais misturas de cada uma.
POR_VOZ_MICROSOFT = {"nome": 150, "geral": 150, "parecida": 150}
COPIAS_MICROSOFT = {"nome": 6, "geral": 3, "parecida": 4}
PEDIDOS_JUNTOS = 3                                      # mais que isso, o serviço recusa
FRASES_POR_PEDIDO = 10
FALSOS_POR_HORA = 1.0                                   # usado para escolher o limite

# --- Frases -----------------------------------------------------------------------------
# Peças combinadas ao acaso. Nenhuma frase do teste (teste_ultron.py) pode aparecer aqui:
# conferir_frases() garante isso.
ANTES_DO_NOME = [
    "", "", "", "", "Oi", "Ei", "Fala", "Então", "Bom", "Certo", "Beleza", "Obrigado", "Calma",
    "Boa tarde", "Tudo bem", "Vem cá", "Me ajuda aqui", "Não entendi", "Repete isso",
    "Fecha essa janela", "Aumenta o som", "Pausa o vídeo", "Procura esse arquivo",
    "Manda a mensagem", "Quanto falta para o almoço", "Marca uma reunião", "Lê o resumo",
    "Eu estava pensando", "Preciso terminar o relatório", "Deu tudo certo", "Abre o terminal",
    "Desliga a luz", "Qual é a capital do Peru", "Vou sair daqui a pouco", "Eu chamei o",
    "Fala com o", "Pergunta para o", "Quem é o", "Esse é o", "Eu gosto do", "Cadê o",
]
QUEM = ["Eu", "Ela", "Meu irmão", "A gente", "O professor", "Minha mãe", "O vizinho",
        "A equipe", "O rapaz", "Todo mundo", "A diretora", "Você"]
FEZ = ["comprou", "esqueceu", "encontrou", "levou", "mostrou", "guardou", "pediu", "perdeu",
       "trouxe", "arrumou", "vendeu", "quer"]
COISA = ["o carro", "a chave", "um livro", "o contrato", "duas camisas", "o computador",
         "a bicicleta", "o almoço", "uma cadeira", "o telefone", "os documentos", "a mochila"]
QUANDO = ["ontem", "hoje cedo", "na semana passada", "depois do trabalho", "em Recife",
          "antes da reunião", "sem avisar", "de novo", "no domingo", "durante a viagem"]
# Palavras que lembram "Ultron": o detector precisa aprender a ignorar.
PARECIDAS = [
    "outro", "outra", "outros", "ultra", "último", "última", "ultimato", "ultraje", "ultrassom",
    "ultrapassar", "ultravioleta", "elétron", "elétrons", "nêutron", "próton", "Elton", "Milton",
    "Nilton", "Wilson", "Dalton", "Hilton", "Airton", "Cleiton", "trono", "trovão", "tronco",
    "patrono", "estrondo", "altura", "cultura", "adulto", "consulta", "autor", "alto som",
    "futuro", "neutro", "metrô", "controle", "eletrônico", "mostrou", "encontrou", "entrou",
    "astro", "litro", "vidro", "quatro", "teatro", "centro", "um trem", "o tom", "ou então",
]
MOLDES = ["Ele falou {} de novo.", "Acho que {} não serve.", "Isso tem a ver com {}.",
          "Você disse {}?", "Eu li sobre {} ontem.", "{}.", "Não era {}, era diferente.",
          "Escreve {} no papel.", "Só falta {}.", "{}, por favor."]


def montar_frases(sorteio, tipo, quantas):
    """Combina as peças acima e devolve a lista de frases de um tipo."""
    frases = []
    for _ in range(quantas):
        if tipo == "nome":
            antes = sorteio.choice(ANTES_DO_NOME)
            # Depois de artigo ("o", "do") não existe pausa; nos outros casos, vírgula.
            liga = " " if antes.split(" ")[-1] in ("o", "do") else ", "
            frases.append(f"{antes}{liga}Ultron." if antes else "Ultron.")
        elif tipo == "geral":
            frases.append(" ".join(sorteio.choice(p) for p in (QUEM, FEZ, COISA, QUANDO)) + ".")
        else:
            frase = sorteio.choice(MOLDES).format(sorteio.choice(PARECIDAS))
            frases.append(frase[0].upper() + frase[1:])
    return frases


def frases_do_teste():
    """Lê as listas do teste_ultron.py sem importar o arquivo (ele exige o Whisper)."""
    texto = (dn.Path(__file__).parent / "teste_ultron.py").read_text(encoding="utf-8")
    com_nome = texto.split("FRASES_COM_NOME = {")[1].split("\n}")[0]
    parecidas = texto.split("FRASES_PARECIDAS = [")[1].split("\n]")[0]
    return (re.findall(r'^        "(.+)",$', com_nome, re.M),
            re.findall(r'^    "(.+)",$', parecidas, re.M))


def conferir_frases(frases):
    """Para tudo se uma frase da prova entrou no treino."""
    def limpa(f):
        return re.sub(r"\W+", " ", f.lower()).strip()

    com_nome, parecidas = frases_do_teste()
    assert len(com_nome) == 30 and len(parecidas) == 15, "não achei as 45 frases do teste"
    # "Ultron." sozinho não tem como ser diferente.
    prova = {limpa(f) for f in com_nome + parecidas} - {"ultron"}
    repetidas = prova & {limpa(f) for f in frases}
    assert not repetidas, f"frases da prova no treino: {repetidas}"


# --- Passo 1: gerar as vozes --------------------------------------------------------------
def aparar(audio):
    """Tira o silêncio das pontas: assim o fim do áudio é o fim da palavra."""
    alto = np.flatnonzero(np.abs(audio) > 0.02 * np.abs(audio).max())
    return audio[alto[0]:alto[-1] + 1]


def gerar_voz(voz):
    """Uma voz lê todas as frases, com velocidade, entonação e tom variados."""
    from piper_tts import PiperVoice, SynthesisConfig

    semente = VOZES.index(voz)
    sorteio = np.random.default_rng(100 + semente)
    modelo = PiperVoice.load(PASTA / "vozes" / f"pt_BR-{voz}-medium.onnx")
    com_nome, parecidas = frases_do_teste()
    listas = {t: montar_frases(sorteio, t, n) for t, n in POR_VOZ.items()}
    conferir_frases([f for lista in listas.values() for f in lista])
    listas |= {"prova_nome": com_nome, "prova_parecida": parecidas}

    dados = {}
    for tipo, frases in listas.items():
        audios = []
        for frase in frases:
            jeito = SynthesisConfig(length_scale=float(sorteio.uniform(0.8, 1.25)),
                                    noise_scale=float(sorteio.uniform(0.5, 0.9)),
                                    noise_w_scale=float(sorteio.uniform(0.6, 1.0)))
            partes = list(modelo.synthesize(frase, jeito))
            som = np.concatenate([p.audio_float_array for p in partes])
            # Mudar a taxa deixa a voz mais grave ou mais aguda, como outra pessoa.
            # Na prova a voz fica como é.
            tom = 1.0 if tipo.startswith("prova") else sorteio.uniform(0.88, 1.15)
            som = resample_poly(som, 160, round(partes[0].sample_rate / 100 * tom))
            audios.append(aparar(som).astype(np.float32))
        dados[tipo] = np.concatenate(audios)
        dados[f"{tipo}_tamanhos"] = np.array([len(a) for a in audios])
    np.savez(CLIPES / f"{voz}.npz", **dados)
    return f"{voz}: {sum(len(f) for f in listas.values())} frases"


async def gerar_microsoft(voz):
    """Uma voz da Microsoft lê as frases, com velocidade variada. O tom muda no treino.

    Vão várias frases em cada pedido, para fazer poucos pedidos. O serviço devolve o instante
    em que cada frase começa, e o áudio é cortado ali.
    """
    import edge_tts
    import soundfile

    sorteio = np.random.default_rng(400 + MICROSOFT.index(voz))
    listas = {t: montar_frases(sorteio, t, n) for t, n in POR_VOZ_MICROSOFT.items()}
    conferir_frases([f for lista in listas.values() for f in lista])
    vaga = asyncio.Semaphore(PEDIDOS_JUNTOS)

    async def baixar(frases, velocidade):
        mp3, inicios = b"", []
        async for p in edge_tts.Communicate(" ".join(frases), voz, rate=f"{velocidade:+d}%",
                                            boundary="SentenceBoundary").stream():
            if p["type"] == "audio":
                mp3 += p["data"]
            else:
                inicios.append(p["offset"] / 1e7)  # vem em décimos de microssegundo
        return mp3, inicios

    async def ler(frases, velocidade):
        """Baixa um grupo de frases, com até 5 tentativas, e devolve um áudio por frase."""
        async with vaga:
            for tentativa in range(5):
                try:
                    mp3, inicios = await asyncio.wait_for(baixar(frases, velocidade), 60)
                    break
                except Exception:
                    if tentativa == 4:
                        raise
                    await asyncio.sleep(5 * 2 ** tentativa)  # 5, 10, 20 e 40 s
        if len(inicios) != len(frases):
            return []  # o serviço juntou ou partiu frases: não dá para saber onde cortar
        som, taxa = soundfile.read(io.BytesIO(mp3), dtype="float32")
        partes = np.split(som, [int(s * taxa) for s in inicios])[1:]
        return [aparar(resample_poly(p, TAXA, taxa)).astype(np.float32) for p in partes]

    dados, prontas = {}, 0
    for tipo, frases in listas.items():
        grupos = [frases[i:i + FRASES_POR_PEDIDO]
                  for i in range(0, len(frases), FRASES_POR_PEDIDO)]
        lidos = await asyncio.gather(*(ler(g, int(sorteio.integers(-20, 26))) for g in grupos))
        audios = [a for grupo in lidos for a in grupo]
        dados[tipo] = np.concatenate(audios)
        dados[f"{tipo}_tamanhos"] = np.array([len(a) for a in audios])
        prontas += len(audios)
    np.savez(CLIPES / f"{voz}.npz", **dados)
    return f"{voz}: {prontas} de {sum(len(f) for f in listas.values())} frases"


def gerar_todas_microsoft():
    """Gera as vozes que faltam, uma por vez. Se uma falhar, segue para a próxima."""
    for voz in MICROSOFT:
        if (CLIPES / f"{voz}.npz").exists():
            print(f"{voz}: já existe", flush=True)
            continue
        inicio = time.time()
        try:
            print(asyncio.run(gerar_microsoft(voz)), f"({time.time() - inicio:.0f} s)", flush=True)
        except Exception as erro:
            print(f"{voz}: FALHOU, {type(erro).__name__} ({time.time() - inicio:.0f} s)", flush=True)


def abrir_voz(voz):
    """Devolve {tipo: [áudio, áudio, ...]} de uma voz já gerada."""
    with np.load(CLIPES / f"{voz}.npz", allow_pickle=False) as d:
        # As vozes da Microsoft não têm os tipos "prova_...".
        return {t: np.split(d[t], np.cumsum(d[f"{t}_tamanhos"])[:-1])
                for t in d.files if not t.endswith("_tamanhos")}


# --- Passo 2: misturar -------------------------------------------------------------------
def abrir_ruidos(sorteio, ecos=600):
    """Lê do zip os ruídos e uma amostra dos ecos de sala, já separando treino e prova."""
    def ler(nome):
        taxa, som = wavfile.read(io.BytesIO(z.read(nome)))
        assert taxa == TAXA, nome
        som = som.astype(np.float32) / 32768
        return som if som.ndim == 1 else som[:, 0]

    with zipfile.ZipFile(PASTA / "ruidos" / "rirs_noises.zip") as z:
        nomes = sorted(n for n in z.namelist() if n.endswith(".wav"))
        ruido = [n for n in nomes if "/pointsource_noises/" in n]
        eco = [n for n in nomes if "/simulated_rirs/" in n]
        grupos = {}
        for tipo, lista in (("ruido", ruido), ("eco", list(sorteio.choice(eco, ecos, False)))):
            lista = [lista[i] for i in sorteio.permutation(len(lista))]
            corte = int(len(lista) * 0.8)
            grupos[tipo] = {"treino": [ler(n) for n in lista[:corte]],
                            "prova": [ler(n) for n in lista[corte:]]}
    return grupos


def sortear(sorteio, lista):
    return lista[int(sorteio.integers(len(lista)))]


def encher(sorteio, lista, tamanho):
    """Emenda sons da lista até dar o tamanho pedido."""
    partes, total = [], 0
    while total < tamanho:
        partes.append(sortear(sorteio, lista))
        total += len(partes[-1])
    inicio = int(sorteio.integers(total - tamanho + 1))
    return np.concatenate(partes)[inicio:inicio + tamanho]


def forca(som):
    return float(np.sqrt(np.mean(som ** 2))) + 1e-6


def mudar_timbre(sorteio, som, faixa):
    """Faz a mesma voz soar como outra pessoa: muda o tom e o equilíbrio grave/agudo."""
    som = resample_poly(som, 160, round(160 * sorteio.uniform(*faixa)))
    # Ganho sorteado em seis pontos entre 0 e 8 kHz (até 6 dB), ligado por retas.
    espectro = np.fft.rfft(som)
    pontos = sorteio.uniform(-6, 6, 6)
    ganho = np.interp(np.linspace(0, 5, len(espectro)), np.arange(6), pontos)
    return np.fft.irfft(espectro * 10 ** (ganho / 20), len(som)).astype(np.float32)


def misturar(sorteio, voz, ruidos, conversa, grupo, faixa=(0, 20), dificil=False):
    """Põe eco de sala, ruído e gente falando por cima da voz.

    faixa: quantos dB a voz fica acima do fundo. dificil=True sempre põe conversa ao fundo.
    conversa: falas para o fundo. Lista vazia = ninguém falando ao fundo.
    """
    referencia = forca(voz[np.abs(voz) > 1e-4]) if np.any(np.abs(voz) > 1e-4) else 0.05
    som = voz
    if sorteio.random() < 0.7:
        eco = sortear(sorteio, ruidos["eco"][grupo])
        eco = eco[np.argmax(np.abs(eco)):]  # sem o atraso inicial, o fim do nome não se move
        som = fftconvolve(voz, eco)[:len(voz)]
        som *= referencia / forca(som[np.abs(voz) > 1e-4]) if np.any(voz) else 1
    fundo = np.zeros(len(voz), np.float32)
    if conversa and (dificil or sorteio.random() < 0.6):
        fundo += encher(sorteio, conversa, len(voz)) / 0.1
    if sorteio.random() < 0.6:
        ruido = encher(sorteio, ruidos["ruido"][grupo], len(voz))
        fundo += ruido / forca(ruido)
    if np.any(fundo):
        som = som + fundo / forca(fundo) * referencia / 10 ** (sorteio.uniform(*faixa) / 20)
    som = som + sorteio.normal(0, 10 ** sorteio.uniform(-4.5, -3), len(voz))
    # Volume variado, como falar perto ou longe do microfone.
    return (som / np.abs(som).max() * 10 ** sorteio.uniform(-1.3, -0.05)).astype(np.float32)


def exemplos_da_voz(voz, ouvido, vozes, ruidos):
    """Devolve (janelas, respostas, quem) de uma voz.

    Resposta 1 = o nome acabou de ser dito. quem = posição em TODAS de quem fala ao fundo,
    ou -1 se ninguém fala. A prova usa isso para tirar do treino a voz escondida.
    """
    sorteio = np.random.default_rng(200 + TODAS.index(voz))
    da_microsoft = voz in MICROSOFT
    copias_por_tipo = COPIAS_MICROSOFT if da_microsoft else COPIAS
    # As do Piper já tiveram o tom mudado ao gerar; aqui a mudança é menor.
    faixa_tom = (0.85, 1.18) if da_microsoft else (0.95, 1.05)
    minha = vozes[voz]
    # A conversa de fundo vem das outras vozes e nunca tem o nome.
    outras = [i for i, v in enumerate(TODAS) if v != voz]
    xs, ys, quem = [], [], []
    for tipo, copias in copias_por_tipo.items():
        for original in minha[tipo]:
            for _ in range(copias):
                audio = mudar_timbre(sorteio, original, faixa_tom)
                clipe = np.zeros(CLIPE, np.float32)
                if tipo == "nome":
                    fim = int(sorteio.integers(int(2.3 * TAXA), int(3.5 * TAXA)))
                    parte = audio[-fim:]
                    clipe[fim - len(parte):fim] = parte
                    if sorteio.random() < 0.6:  # a frase continua depois do nome
                        pausa = fim + int(sorteio.uniform(0.02, 0.3) * TAXA)
                        resto = sortear(sorteio, minha["geral"])[:CLIPE - pausa]
                        clipe[pausa:pausa + len(resto)] = resto
                else:
                    parte = encher(sorteio, [audio], CLIPE) if len(audio) >= CLIPE else audio
                    onde = int(sorteio.integers(CLIPE - len(parte) + 1))
                    clipe[onde:onde + len(parte)] = parte
                # Uma pessoa só ao fundo, em 60% dos exemplos.
                fala = int(sorteio.choice(outras)) if sorteio.random() < 0.6 else -1
                conversa = vozes[TODAS[fala]]["geral"] if fala >= 0 else []
                x = dn.janelas(ouvido.passos(
                    misturar(sorteio, clipe, ruidos, conversa, "treino", dificil=True)))
                if tipo == "nome":
                    # Distância entre o fim da janela e o fim do nome, em segundos.
                    d = dn.fim_das_janelas(len(x)) - fim / TAXA
                    certas = (d >= 0) & (d <= 0.4)
                    antes = d < -0.6  # o nome ainda não começou: conta como "não"
                    xs += [x[certas], x[antes][::3]]
                    ys += [np.ones(certas.sum()), np.zeros(len(x[antes][::3]))]
                else:
                    xs.append(x[::3])
                    ys.append(np.zeros(len(x[::3])))
                quem.append(np.full(sum(map(len, ys)) - sum(map(len, quem)), fala))
    return np.concatenate(xs).astype(np.float32), np.concatenate(ys), np.concatenate(quem)


def juntar_sem(exemplos, fora):
    """Junta os exemplos em que a voz "fora" não aparece: nem falando, nem ao fundo."""
    partes = [(x[quem != TODAS.index(fora)], y[quem != TODAS.index(fora)])
              for v, (x, y, quem) in exemplos.items() if v != fora]
    return np.concatenate([p[0] for p in partes]), np.concatenate([p[1] for p in partes])


def treinar_rede(x, y):
    """Treina a rede pequena e devolve só os números dela."""
    from sklearn.neural_network import MLPClassifier

    media, escala = x.mean(0), x.std(0) + 1e-6
    rede = MLPClassifier((128, 32), alpha=1e-3, batch_size=512, learning_rate_init=5e-4,
                         early_stopping=True, n_iter_no_change=5, max_iter=60, random_state=7)
    # Ajusta no próprio x (que é sempre uma cópia) para não gastar o dobro de memória.
    x -= media
    x /= escala
    rede.fit(x, y)
    dados = {"media": media, "escala": escala, "camadas": np.array(len(rede.coefs_))}
    for i, (peso, base) in enumerate(zip(rede.coefs_, rede.intercepts_)):
        dados[f"peso{i}"], dados[f"base{i}"] = peso.astype(np.float32), base.astype(np.float32)
    return dados


def maior_nota(rede, ouvido, audio):
    return float(dn.firmes(dn.aplicar(rede, dn.janelas(ouvido.passos(audio)))).max())


def notas_da_prova(rede, voz, ouvido, vozes, ruidos, guardar):
    """Prova com uma voz que a rede nunca ouviu, com conversa ao fundo."""
    sorteio = np.random.default_rng(300 + VOZES.index(voz))
    minha = vozes[voz]
    conversa = [a for v in VOZES if v != voz for a in vozes[v]["parecida"]]

    def preparar(audio):
        cheio = np.concatenate([np.zeros(dn.MINIMO), audio, np.zeros(TAXA)]).astype(np.float32)
        return misturar(sorteio, cheio, ruidos, conversa, "prova", faixa=(5, 12), dificil=True)

    notas = {}
    for tipo in ("prova_nome", "prova_parecida"):
        audios = [preparar(a) for a in minha[tipo]]
        guardar[tipo] += audios
        notas[tipo] = [maior_nota(rede, ouvido, a) for a in audios]
    # Fala comum, sem o nome: serve só para escolher o limite.
    notas["comum"], segundos = [], 0
    for tipo in ("geral", "parecida"):
        for audio in minha[tipo]:
            pronto = preparar(audio)
            segundos += len(pronto) / TAXA
            notas["comum"].append(maior_nota(rede, ouvido, pronto))
    return notas, segundos


def escolher_limite(comuns, segundos):
    """Menor limite que respeita FALSOS_POR_HORA na fala comum.

    Não tem teto: cortar o limite por cima deixaria passar mais falsos que o combinado.
    """
    permitidos = int(FALSOS_POR_HORA * segundos / 3600)
    # nextafter: o menor número acima da nota que não pode disparar.
    return max(0.3, float(np.nextafter(np.sort(comuns)[::-1][permitidos], 2)))


def treinar():
    inicio = time.time()
    ouvido = dn.Ouvido(nucleos=4)
    faltam = [v for v in TODAS if not (CLIPES / f"{v}.npz").exists()]
    if faltam:
        sys.exit(f"Faltam vozes: {', '.join(faltam)}. Rode os passos gerar e microsoft.")
    vozes = {v: abrir_voz(v) for v in TODAS}
    # Mesmo volume para todas as frases antes de misturar.
    for tipos in vozes.values():
        for tipo, audios in tipos.items():
            tipos[tipo] = [a * 0.1 / forca(a) for a in audios]
    ruidos = abrir_ruidos(np.random.default_rng(1))
    (PASTA / "exemplos").mkdir(exist_ok=True)

    ouvido_leve = dn.Ouvido(nucleos=1)  # seis vozes por vez, um núcleo para cada

    def preparar_voz(v):
        x, *resto = exemplos_da_voz(v, ouvido_leve, vozes, ruidos)
        # Os exemplos ficam em disco e são lidos aos poucos: juntos, não cabem na memória.
        arquivo = PASTA / "exemplos" / f"{v}.npy"
        np.save(arquivo, x)
        print(f"exemplos de {v}: {len(x)} ({time.time() - inicio:.0f} s)", flush=True)
        return np.load(arquivo, mmap_mode="r"), *resto

    # Cada voz tem o próprio sorteio, então a ordem não muda o resultado.
    with ThreadPoolExecutor(6) as grupo:
        exemplos = dict(zip(TODAS, grupo.map(preparar_voz, TODAS)))

    # Prova: esconde uma voz do Piper, treina com todas as outras e testa na escondida.
    # O som da prova é o mesmo do treino de 23/12, que só tinha o Piper: dá para comparar.
    provas, guardar, segundos = {}, {"prova_nome": [], "prova_parecida": []}, 0
    for fora in VOZES:
        rede = treinar_rede(*juntar_sem(exemplos, fora))
        provas[fora], s = notas_da_prova(rede, fora, ouvido, vozes, ruidos, guardar)
        segundos += s
        print(f"prova com {fora} pronta ({time.time() - inicio:.0f} s)", flush=True)
    limite = escolher_limite([n for p in provas.values() for n in p["comum"]], segundos)

    # Guarda as notas, para estudar o resultado sem treinar de novo.
    np.savez(PASTA / "notas_candidato.npz", **{
        f"{v}_{tipo}": np.array(n) for v, p in provas.items() for tipo, n in p.items()})

    print(f"\nLimite {limite:.8f}, escolhido em {segundos / 3600:.1f} h de fala sem o nome")
    print(f"{'voz escondida':<15}{'acertos':>9}{'falsos':>9}")
    total = np.zeros(4, int)
    for voz, p in provas.items():
        linha = [sum(n >= limite for n in p["prova_nome"]), len(p["prova_nome"]),
                 sum(n >= limite for n in p["prova_parecida"]), len(p["prova_parecida"])]
        total += linha
        print(f"{voz:<15}{linha[0]:>6}/{linha[1]}{linha[2]:>6}/{linha[3]}")
    print(f"{'total':<15}{total[0]:>5}/{total[1]}{total[2]:>6}/{total[3]}")

    # Versão final: aprende com todas as vozes.
    rede = treinar_rede(*(np.concatenate([exemplos[v][i] for v in TODAS]) for i in (0, 1)))
    np.savez(CANDIDATO, limite=np.array(limite), **rede)
    # Guarda o áudio da prova, para passar o mesmo som pela regra atual.
    np.savez(PASTA / "prova_candidato.npz", **{
        k: np.concatenate(v) for k, v in guardar.items()}, **{
        f"{k}_tamanhos": np.array([len(a) for a in v]) for k, v in guardar.items()})
    print(f"\nRede salva em {CANDIDATO.relative_to(PASTA.parent.parent)} "
          f"({time.time() - inicio:.0f} s no total)")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description='Treina o detector do nome "Ultron".')
    ap.add_argument("passo", choices=["gerar", "microsoft", "treinar"])
    passo = ap.parse_args().passo
    if passo == "treinar":
        treinar()
        return
    CLIPES.mkdir(exist_ok=True)
    if passo == "microsoft":
        gerar_todas_microsoft()
        return
    with ProcessPoolExecutor(len(VOZES)) as grupo:  # uma voz por processo
        for aviso in grupo.map(gerar_voz, VOZES):
            print(aviso, flush=True)


if __name__ == "__main__":
    main()
