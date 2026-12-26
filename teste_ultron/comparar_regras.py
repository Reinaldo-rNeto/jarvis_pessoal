"""
Compara várias formas de reconhecer o nome "Ultron" usando a MESMA gravação.

O QUE FAZ
    1. Você lê 30 frases com o nome e 15 frases parecidas, uma vez só, com barulho.
    2. O programa repassa esse áudio por 4 formas de ouvir e 3 regras de decisão.
    3. Passa o mesmo áudio pelo detector treinado do nome (treinar_nome.py), se ele existir.
    4. Mostra uma tabela: acertos, chamados falsos e tempo de resposta de cada uma.

COMO USAR (dentro da pasta teste_ultron)
    .venv\\Scripts\\python comparar_regras.py
    .venv\\Scripts\\python comparar_regras.py --ambiente silencio
    Opção: --mic N escolhe o microfone (teste_ultron.py conferir mostra a lista).

PERGUNTAS RÁPIDAS
    Grava minha voz?          Só na RAM, enquanto o programa está aberto. Fechou, sumiu.
    Envia algo pra internet?  Não.
    O que vai pro disco?      Só números, em resultados/.
    Por que ler uma vez só?   Com o mesmo áudio, a diferença vem da regra, e não de
                              você ter falado mais alto ou mais baixo.
    O tempo é real?           O tempo de análise é medido de verdade. O atraso do
                              microfone entra somado no fim.
    A melhor da tabela vence? Ainda não: com 13 opções, uma pode ganhar por sorte.
                              A escolhida precisa repetir o resultado em outra leitura.
"""

import argparse
import re
import statistics
import sys
import time

import numpy as np

import detector_nome as dn
import teste_ultron as base  # reaproveita as frases, o modelo e a gravação dos números

TAXA = base.TAXA
CERTEZA_MINIMA = 0.85  # com esta certeza do Whisper, uma análise só já basta

# Grafias próximas que o Whisper pode escrever no lugar de "Ultron".
# "outro", "ultra", "elétron" e "neutron" continuam de fora.
NOME_AMPLO = re.compile(r"^(h?ul|h?u|ou|al|au|ol)tr(on|om|ons|onn|ao|un|um)$")

# Formas de ouvir: tamanho da janela, cuidado na busca e redução de ruído.
FORMAS = {
    "atual": {"janela": base.JANELA_S, "busca": 1, "limpar": False},
    "busca cuidadosa": {"janela": base.JANELA_S, "busca": 5, "limpar": False},
    "janela de 4 s": {"janela": 4.0, "busca": 1, "limpar": False},
    "menos ruído": {"janela": base.JANELA_S, "busca": 1, "limpar": True},
}
REGRAS = ["2 de 4", "2 de 4 ou certeza", "2 de 4, grafia ampla"]


def reduzir_ruido(audio):
    """Abaixa o som constante do fundo (ventilador, chiado). Não separa outras vozes."""
    n, passo = 512, 128
    if len(audio) < n * 2:
        return audio
    janela = np.hanning(n + 1)[:-1].astype(np.float32)
    cheio = np.pad(audio, (n, n + passo))
    inicios = range(0, len(cheio) - n + 1, passo)
    espectro = np.fft.rfft(np.stack([cheio[i:i + n] * janela for i in inicios]), axis=1)
    forca = np.abs(espectro)
    fundo = np.percentile(forca, 20, axis=0)  # o que está sempre presente é o fundo
    ganho = np.clip(1 - 1.5 * fundo / np.maximum(forca, 1e-8), 0.15, 1)
    quadros = np.fft.irfft(espectro * ganho, n=n, axis=1) * janela
    saida, peso = np.zeros(len(cheio)), np.zeros(len(cheio))
    for i, quadro in zip(inicios, quadros):
        saida[i:i + n] += quadro
        peso[i:i + n] += janela ** 2
    saida /= np.maximum(peso, 1e-3)
    return saida[n:n + len(audio)].astype(np.float32)


def ouvir(modelo, audio, forma):
    """Repassa uma frase como se fosse ao vivo.

    Devolve uma lista de análises: (instante em que ficou pronta, [(posição, palavra, certeza)]).
    """
    analises, agora, duracao = [], 0.4, len(audio) / TAXA
    while agora <= duracao:
        fim = int(agora * TAXA)
        trecho = audio[max(0, fim - int(forma["janela"] * TAXA)):fim]
        comeco = (fim - len(trecho)) / TAXA
        inicio = time.perf_counter()
        vistas = []
        # Mesma ordem do teste original: sem fala, nem chama o Whisper.
        if base.get_speech_timestamps(trecho, base.VadOptions(min_silence_duration_ms=200)):
            limpo = reduzir_ruido(trecho) if forma["limpar"] else trecho
            segmentos, _ = modelo.transcribe(
                limpo, language="pt", beam_size=forma["busca"], temperature=0.0,
                condition_on_previous_text=False, word_timestamps=True, hotwords="Ultron",
            )
            for s in segmentos:
                for p in s.words or []:
                    posicao = comeco + min(p.end, len(trecho) / TAXA)
                    vistas.append((float(posicao), p.word, float(p.probability)))
        gasto = time.perf_counter() - inicio
        analises.append((agora + gasto, vistas))
        agora += max(base.INTERVALO_S, gasto)
    return analises


def decidir(analises, regra):
    """Aplica uma regra e devolve o tempo de resposta, ou None se não reconheceu."""
    anteriores = []
    for pronta, vistas in analises:
        if regra == "2 de 4, grafia ampla":
            nomes = [v for v in vistas if NOME_AMPLO.match(base.normalizar(v[1]))]
        else:
            nomes = [v for v in vistas if base.eh_nome(v[1])]
        recentes = [p for lista in anteriores[-(base.ANALISES_LEMBRADAS - 1):] for p in lista]
        for posicao, _, certeza in nomes:
            repetiu = any(abs(posicao - r) < base.REPETICAO_S for r in recentes)
            if repetiu or (regra == "2 de 4 ou certeza" and certeza >= CERTEZA_MINIMA):
                return max(0.0, pronta - posicao)
        anteriores.append([posicao for posicao, _, _ in nomes])
    return None


def comparar(modelo, com_nome, parecidas, atraso=0.0):
    """Roda todas as combinações e devolve uma linha de números por combinação."""
    linhas = []
    fins = [[] for _ in com_nome]  # onde o Whisper viu o nome terminar, em cada frase
    for nome_forma, forma in FORMAS.items():
        print(f"  analisando: {nome_forma}...", flush=True)
        certas = [ouvir(modelo, a, forma) for a in com_nome]
        falsas = [ouvir(modelo, a, forma) for a in parecidas]
        for lista, analises in zip(fins, certas):
            lista += [v[0] for _, vistas in analises for v in vistas
                      if NOME_AMPLO.match(base.normalizar(v[1]))]
        for regra in REGRAS:
            tempos = [t + atraso for a in certas if (t := decidir(a, regra)) is not None]
            linhas.append({
                "forma": nome_forma, "regra": regra,
                "acertos": len(tempos), "frases": len(com_nome),
                "falsos": sum(decidir(a, regra) is not None for a in falsas),
                "parecidas": len(parecidas),
                "mediana_s": round(statistics.median(tempos), 2) if tempos else None,
                "pior_s": round(max(tempos), 2) if tempos else None,
            })
    if dn.REDE.exists():
        print("  analisando: detector treinado...", flush=True)
        linhas.append(comparar_detector(com_nome, parecidas, fins, atraso))
    else:
        print("  detector treinado: ainda não existe (rode treinar_nome.py)")
    return linhas


def comparar_detector(com_nome, parecidas, fins, atraso):
    """Mede o detector treinado. O tempo só sai nas frases em que o Whisper também viu o nome."""
    detector = dn.DetectorNome()
    # Custo de uma análise ao vivo: calcular uma janela inteira.
    inicio = time.perf_counter()
    for _ in range(10):
        detector.ouvido.passos(np.zeros(dn.MINIMO, np.float32))
    gasto = (time.perf_counter() - inicio) / 10

    instantes = [detector.quando_ouviu(a) for a in com_nome]
    tempos = []
    for instante, vistos in zip(instantes, fins):
        perto = [f for f in vistos if instante is not None and abs(instante - f) < 1.5]
        if perto:
            tempos.append(max(0.0, instante - statistics.median(perto)) + gasto + atraso)
    return {
        "forma": "detector treinado", "regra": "2 notas seguidas",
        "acertos": sum(i is not None for i in instantes), "frases": len(com_nome),
        "falsos": sum(detector.quando_ouviu(a) is not None for a in parecidas),
        "parecidas": len(parecidas),
        "mediana_s": round(statistics.median(tempos), 2) if tempos else None,
        "pior_s": round(max(tempos), 2) if tempos else None,
    }


def mostrar(linhas):
    """Imprime a tabela, da melhor para a pior (acertos menos chamados falsos)."""
    print(f"\n{'forma de ouvir':<19}{'regra':<23}{'acertos':>9}{'falsos':>9}{'mediana':>9}{'pior':>7}")

    def nota(x):
        return x["acertos"] / max(1, x["frases"]) - x["falsos"] / max(1, x["parecidas"])

    for x in sorted(linhas, key=nota, reverse=True):
        acertos, falsos = f"{x['acertos']}/{x['frases']}", f"{x['falsos']}/{x['parecidas']}"
        print(f"{x['forma']:<19}{x['regra']:<23}{acertos:>9}{falsos:>9}"
              f"{x['mediana_s'] or '-':>9}{x['pior_s'] or '-':>7}")


def contraste_db(audios):
    """Diferença entre os momentos altos e baixos, em dB. Quanto menor, mais barulho."""
    valores = []
    for a in audios:
        quadros = a[:len(a) // 800 * 800].reshape(-1, 800)
        if len(quadros):
            v = np.sqrt((quadros ** 2).mean(axis=1)) + 1e-6
            valores.append(20 * np.log10(np.percentile(v, 90) / np.percentile(v, 10)))
    return round(float(statistics.median(valores)), 1) if valores else None


def gravar(frases, blocos, titulo):
    """Mostra cada frase e guarda a leitura na RAM. "r" repete a frase, "s" encerra a lista."""
    print(f"\n=== {titulo} ===")
    audios, i = [], 0
    while i < len(frases):
        print(f"\n[{i + 1}/{len(frases)}]  {frases[i]}")
        blocos.clear()
        comando = input("  Leia e aperte Enter (r = ler de novo, s = encerrar): ").strip().lower()
        if comando == "s":
            break
        if comando == "r":
            continue
        time.sleep(base.ESPERA_FINAL_S)  # as últimas análises precisam deste resto
        audios.append(np.concatenate(list(blocos)))
        i += 1
    return audios


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description='Compara regras para o nome "Ultron".')
    ap.add_argument("--ambiente", choices=["silencio", "barulho"], default="barulho")
    ap.add_argument("--mic", type=int, default=None)
    args = ap.parse_args()

    import sounddevice as sd

    print("Microfone em uso:", sd.query_devices(args.mic, "input")["name"])
    print("Carregando o modelo...")
    modelo = base.Detector(dica=True).modelo
    if args.ambiente == "barulho":
        input("\nLigue o barulho (vídeo com gente falando) e deixe até o fim. Enter para começar.")

    blocos = []
    com_nome = [f for lista in base.FRASES_COM_NOME.values() for f in lista]
    try:
        with sd.InputStream(samplerate=TAXA, channels=1, dtype="float32",
                            blocksize=TAXA // 20, device=args.mic,
                            callback=lambda d, *_: blocos.append(d[:, 0].copy())) as mic:
            atraso = float(mic.latency)
            certas = gravar(com_nome, blocos, "FRASES COM O NOME")
            falsas = gravar(base.FRASES_PARECIDAS, blocos, "FRASES PARECIDAS")
        # Aqui o microfone já está fechado.
        if not certas and not falsas:
            print("\nNada foi lido.")
            return
        print("\nPode desligar o barulho. A comparação leva alguns minutos.")
        linhas = comparar(modelo, certas, falsas, atraso)
    except KeyboardInterrupt:
        print("\nCancelado. O áudio foi descartado.")
        return
    mostrar(linhas)
    print()
    base.salvar(f"comparacao-{args.ambiente}", {
        "contraste_db": contraste_db(certas + falsas), "resultados": linhas,
    })


if __name__ == "__main__":
    main()
