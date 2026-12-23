"""
Treina o detector do nome "Ultron" com vozes geradas no próprio PC.

O QUE FAZ
    1. gerar    quatro vozes do Piper leem frases com e sem o nome.
    2. treinar  mistura eco de sala, ruído e gente falando ao fundo, e treina a rede.
                Antes, faz a prova: esconde uma voz por vez e testa justamente nela.

COMO USAR (dentro da pasta teste_ultron)
    modelos\\treino\\venv\\Scripts\\python treinar_nome.py gerar
    modelos\\treino\\venv\\Scripts\\python treinar_nome.py treinar
    Depois, para medir com a sua voz:
    .venv\\Scripts\\python comparar_regras.py

PERGUNTAS RÁPIDAS
    Usa a minha voz?            Não. O treino é só com vozes geradas. A sua fica para a prova.
    O Ultron vai falar assim?   Não. Estas vozes só ensinam o ouvido. A voz dele é o William.
    Por que esconder uma voz?   Para saber como ele se sai com alguém que nunca ouviu.
    A prova usa frases do treino?  Não. As 45 frases do teste ficam fora do treino. Palavras
                                como "ultra" e "outro" aparecem nos dois, em frases diferentes.
    O resultado vale pra mim?   É só um indício: voz gerada é mais limpa que voz real.
                                Quem decide é o comparar_regras.py, com você falando.
    Onde fica tudo?             Em modelos/treino/, fora do git.
"""

import argparse
import io
import re
import sys
import time
import zipfile
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from scipy.io import wavfile
from scipy.signal import fftconvolve, resample_poly

import detector_nome as dn

PASTA, TAXA = dn.PASTA, dn.TAXA
CLIPES = PASTA / "clipes"
VOZES = ["faber", "cadu", "jeff", "edresson"]
POR_VOZ = {"nome": 500, "geral": 700, "parecida": 500}  # frases geradas por voz
COPIAS = {"nome": 5, "geral": 2, "parecida": 3}         # misturas diferentes de cada frase
CLIPE = 4 * TAXA                                        # todo exemplo tem 4 s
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


def abrir_voz(voz):
    """Devolve {tipo: [áudio, áudio, ...]} de uma voz já gerada."""
    with np.load(CLIPES / f"{voz}.npz", allow_pickle=False) as d:
        return {t: np.split(d[t], np.cumsum(d[f"{t}_tamanhos"])[:-1])
                for t in [*POR_VOZ, "prova_nome", "prova_parecida"]}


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

    Resposta 1 = o nome acabou de ser dito. quem = posição em VOZES de quem fala ao fundo,
    ou -1 se ninguém fala. A prova usa isso para tirar do treino a voz escondida.
    """
    sorteio = np.random.default_rng(200 + VOZES.index(voz))
    minha = vozes[voz]
    # A conversa de fundo vem das outras vozes e nunca tem o nome.
    outras = [i for i, v in enumerate(VOZES) if v != voz]
    xs, ys, quem = [], [], []
    for tipo, copias in COPIAS.items():
        for audio in minha[tipo]:
            for _ in range(copias):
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
                conversa = vozes[VOZES[fala]]["geral"] if fala >= 0 else []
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
    partes = [(x[quem != VOZES.index(fora)], y[quem != VOZES.index(fora)])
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
    vozes = {v: abrir_voz(v) for v in VOZES}
    # Mesmo volume para todas as frases antes de misturar.
    for tipos in vozes.values():
        for tipo, audios in tipos.items():
            tipos[tipo] = [a * 0.1 / forca(a) for a in audios]
    ruidos = abrir_ruidos(np.random.default_rng(1))
    exemplos = {}
    for v in VOZES:
        exemplos[v] = exemplos_da_voz(v, ouvido, vozes, ruidos)
        print(f"exemplos de {v}: {len(exemplos[v][1])} ({time.time() - inicio:.0f} s)", flush=True)

    # Prova: treina com três vozes e testa na quarta, uma vez para cada voz.
    provas, guardar, segundos = {}, {"prova_nome": [], "prova_parecida": []}, 0
    for fora in VOZES:
        rede = treinar_rede(*juntar_sem(exemplos, fora))
        provas[fora], s = notas_da_prova(rede, fora, ouvido, vozes, ruidos, guardar)
        segundos += s
        print(f"prova com {fora} pronta ({time.time() - inicio:.0f} s)", flush=True)
    limite = escolher_limite([n for p in provas.values() for n in p["comum"]], segundos)

    print(f"\nLimite {limite:.8f}, escolhido em {segundos / 3600:.1f} h de fala sem o nome")
    print(f"{'voz escondida':<15}{'acertos':>9}{'falsos':>9}")
    total = np.zeros(4, int)
    for voz, p in provas.items():
        linha = [sum(n >= limite for n in p["prova_nome"]), len(p["prova_nome"]),
                 sum(n >= limite for n in p["prova_parecida"]), len(p["prova_parecida"])]
        total += linha
        print(f"{voz:<15}{linha[0]:>6}/{linha[1]}{linha[2]:>6}/{linha[3]}")
    print(f"{'total':<15}{total[0]:>5}/{total[1]}{total[2]:>6}/{total[3]}")

    # Versão final: aprende com as quatro vozes.
    rede = treinar_rede(*(np.concatenate([exemplos[v][i] for v in VOZES]) for i in (0, 1)))
    np.savez(dn.REDE, limite=np.array(limite), **rede)
    # Guarda o áudio da prova, para passar o mesmo som pela regra atual.
    np.savez(PASTA / "prova.npz", **{
        k: np.concatenate(v) for k, v in guardar.items()}, **{
        f"{k}_tamanhos": np.array([len(a) for a in v]) for k, v in guardar.items()})
    print(f"\nRede salva em {dn.REDE.relative_to(PASTA.parent.parent)} "
          f"({time.time() - inicio:.0f} s no total)")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description='Treina o detector do nome "Ultron".')
    ap.add_argument("passo", choices=["gerar", "treinar"])
    if ap.parse_args().passo == "treinar":
        treinar()
        return
    CLIPES.mkdir(exist_ok=True)
    with ProcessPoolExecutor(len(VOZES)) as grupo:  # uma voz por processo
        for aviso in grupo.map(gerar_voz, VOZES):
            print(aviso, flush=True)


if __name__ == "__main__":
    main()
