"""
Mede quanto a voz do Ultron demora para começar, neste PC.

O QUE FAZ
    Liga o serviço de voz de verdade (cérebro, William, Faber, efeito e saída de som), faz pedidos iguais aos da
    janela e marca o tempo de cada etapa até o primeiro som. No lugar da fala, a caixa de som recebe silêncio.

COMO USAR (dentro da pasta voz)
    .venv\\Scripts\\python medir.py              tudo, em cerca de 1 minuto
    .venv\\Scripts\\python medir.py --sem-ia     só as respostas prontas
    .venv\\Scripts\\python medir.py --preparado  carrega o Faber antes, como o Ultron faz ao abrir
    .venv\\Scripts\\python medir.py --travado    finge que o William travou, para ver quanto o Faber demora a assumir
    .venv\\Scripts\\python medir.py --chamado    do fim da sua fala em "Ultron, está aí?" até o primeiro som da resposta

O QUE É CADA COLUNA, em segundos
    texto     do pedido até o texto ficar pronto (na resposta pronta é zero)
    1ª frase  do pedido até a primeira frase inteira ir para a voz
    voz       baixar do William ou gerar no Faber
    efeito    deixar grave e metálico
    fila      o resto: espera entre as etapas e a abertura da saída de som
    1º som    do pedido até o primeiro som sair

PERGUNTAS RÁPIDAS
    Faz barulho?                Não. Só silêncio vai para a caixa de som.
    Usa a internet?             Sim, como no uso normal: o William e o modelo da nuvem. As frases são genéricas, sem dado seu.
    Guarda alguma coisa?        Não. Os números só aparecem no terminal.
    E se o William falhar?      A linha conta a espera e diz em quantas o Faber assumiu.
    Por que há "1ª vez"?        A primeira frase depois de abrir ainda carrega bibliotecas e o modelo da voz.
    E o --chamado me ouve?      Não abre o microfone. Quem diz a frase é a voz Faber, entregue ao vigia do nome no ritmo de uma
                                fala de verdade. O detector, o Whisper e o resto são os mesmos do uso normal.
    E o caminho até a tela?     Não entra na conta: são poucos milésimos entre os dois processos.
"""
import statistics
import sys
import threading
import time

import numpy as np
from scipy.signal import resample_poly

import cerebro
import fala
import nome
import ouvir
from servico import Servico

ESPERA = 15  # segundos até desistir de um pedido

# (nome, tipo de pedido, frases, frase comum?, só o modelo do PC?)
PRONTAS = [
    ("Pronta, William", "falar", ["O volume está em quarenta.", "O céu está limpo agora.", "A música está pausada.", "Tudo certo com a memória."], True, False),
    ("Pronta, fixa", "falar", ["Modo bruto ativado.", "Totalmente calmo.", "As notícias estão na tela.", "Já estou no modo normal."], True, False),
    ("Pronta, Faber", "falar", ["Nada marcado para hoje.", "Você tem um lembrete.", "Não achei essa correção.", "Achei duas. Qual?"], False, False),
]
IA = [
    ("IA da nuvem, William", "pedir", ["por que o céu é azul?", "por que o mar é salgado?", "como nasce um arco-íris?"], False, False),
    ("IA do PC, Faber", "pedir", ["por que o céu é azul?", "por que o mar é salgado?"], False, True),
]


class Medidor:
    """O serviço de voz com um relógio em cada etapa. Só a primeira marca de cada etapa conta."""

    def __init__(self):
        self.marcas, self.caixa, self.tocou, self.primeira = {}, fala.CaixaDeSom(), threading.Event(), None
        efeito = fala.efeito

        def cronometrar(nome, funcao):
            def medida(*dados):
                inicio = time.perf_counter()
                try:
                    return funcao(*dados)
                finally:
                    if nome == "efeito" or dados[0] == self.primeira:  # as outras frases são baixadas junto
                        self.marcas.setdefault(nome, time.perf_counter() - inicio)
            return medida

        fala.efeito = cronometrar("efeito", efeito)
        self.servico = Servico(
            cerebro.montar_cerebro(), self.receber, tocar=self.tocar,
            criar_locutor=lambda **o: fala.Locutor(william=cronometrar("william", fala.voz_william),
                                                   faber=cronometrar("faber", fala.voz_faber), prontas=fala.Prontas(), **o))
        falar = self.servico.locutor.falar

        def primeira(frase, *dados):
            if "frase" not in self.marcas:
                self.marcar("frase")
                self.primeira = fala.pronunciar(frase)
            falar(frase, *dados)
        self.servico.locutor.falar = primeira

    def marcar(self, nome):
        self.marcas.setdefault(nome, time.perf_counter() - self.inicio)

    def tocar(self, bloco):
        self.caixa(bloco * 0)
        if "som" not in self.marcas:
            self.marcar("som")
            self.tocou.set()

    def receber(self, m):
        if m["tipo"] in ("texto", "origem"):
            self.marcar(m["tipo"])
            if m["tipo"] == "origem":
                self.marcas.setdefault("quem", m["valor"])
        elif m["tipo"] == "acabou":
            self.tocou.set()  # terminou sem som: não espera à toa

    def pedir(self, id_, tipo, texto, comum, local):
        c = self.servico.c
        c.limpar()
        self.servico.locutor.travadas, self.servico.locutor.sem_william_ate = 0, 0.0  # uma falha não pode fazer o Faber responder pelas próximas medidas
        antes, c.so_local = c.so_local, c.so_local or local
        self.marcas, self.inicio = {}, time.perf_counter()
        self.tocou.clear()
        self.servico.receber({"tipo": tipo, "id": id_, "texto": texto, "comum": comum})
        self.tocou.wait(ESPERA)
        marcas = self.marcas
        self.servico.receber({"tipo": "calar", "id": id_ + 1})
        self.servico.perguntas.join()
        self.servico.locutor.esperar()
        self.servico.locutor.downloads.submit(time.sleep, 0).result()
        c.so_local = antes
        time.sleep(.3)
        return marcas


def linha(nome, medidas):
    """Uma linha da tabela, com a mediana de cada etapa."""
    def meio(etapa):
        valores = [m[etapa] for m in medidas if isinstance(m.get(etapa), float)]
        return statistics.median(valores) if valores else 0.0
    voz = [m.get("william", 0) + m.get("faber", 0) for m in medidas]
    fila = [m["som"] - m.get("frase", 0) - v - m.get("efeito", 0) for m, v in zip(medidas, voz)]
    colunas = [meio("texto"), meio("frase"), statistics.median(voz), meio("efeito"), statistics.median(fila), meio("som")]
    pior = max(m["som"] for m in medidas)
    print(f"{nome:<32}" + "".join(f"{v:>10.2f}" for v in colunas) + f"{pior:>10.2f}")


def travado(texto):
    """O William de mentira do --travado: prende bem mais que o limite e só então responde."""
    time.sleep(fala.ESPERA_PRIMEIRO_SOM + 2)
    return np.zeros(fala.TAXA, np.float32) + .1


class MicrofoneFalso:
    """Entrega a frase ao vigia no ritmo de uma fala, com chiado baixo antes e depois."""

    def __init__(self, som):
        self.som, self.fim, self.aberto = som, 0.0, True

    def abrir(self, receber):
        threading.Thread(target=self.tocar, args=(receber,), daemon=True).start()
        return self

    def close(self):
        self.aberto = False

    def tocar(self, receber):
        passo, chiado = ouvir.TAXA // 20, np.random.default_rng(1)
        som = np.concatenate([np.zeros(2 * ouvir.TAXA), self.som, np.zeros(15 * ouvir.TAXA)]).astype(np.float32)
        som += chiado.normal(0, .0005, len(som)).astype(np.float32)
        comeco, fim = time.perf_counter(), 2 * ouvir.TAXA + len(self.som)
        for i in range(0, len(som) - passo, passo):
            if not self.aberto:
                return
            time.sleep(max(0, comeco + (i + passo) / ouvir.TAXA - time.perf_counter()))
            receber(som[i:i + passo])
            if i < fim <= i + passo:
                self.fim = time.perf_counter()


def uma_vez(som, resposta, escritor, detector):
    """Um chamado do começo ao fim, com um serviço novo. Devolve as marcas e o microfone, que sabe quando a frase acabou."""
    marcas, tocou, mic, caixa = {}, threading.Event(), MicrofoneFalso(som), fala.CaixaDeSom()

    def receber(m):
        if m["tipo"] == "pediu" and "pediu" not in marcas:
            marcas["pediu"], marcas["texto"] = time.perf_counter(), m.get("valor", "")
            pedido = {"tipo": "falar", "id": 1, "texto": resposta, "comum": True, "chamado": m.get("so_nome") is True}
            threading.Thread(target=servico.receber, args=(pedido,), daemon=True).start()   # a janela responde de outro processo

    def tocar(bloco):
        marcas.setdefault("som", time.perf_counter())
        caixa(bloco * 0)
        tocou.set()

    def criar_vigia(avisar, **o):
        return nome.Vigia(avisar, abrir=mic.abrir, detector=detector, tela_cheia=lambda: False, **{**o, "escritor": escritor})
    servico = Servico(cerebro.montar_cerebro(), receber, tocar=tocar, criar_vigia=criar_vigia,
                      criar_locutor=lambda **o: fala.Locutor(prontas=fala.Prontas(), **o))
    servico.receber({"tipo": "vigiar", "id": 0, "ligado": True})
    tocou.wait(12)
    servico.vigia.desligar()
    servico.locutor.parar()
    servico.locutor.esperar()
    return marcas, mic


def chamar(frase, resposta, vezes=4):
    """Mede do fim da frase até o primeiro som. Faz o papel da janela: ao receber o pedido, manda a resposta pronta."""
    som = resample_poly(fala.voz_faber(frase), 2, 3)   # de 24 para 16 mil amostras
    com_voz = np.flatnonzero(np.abs(som) > .024 * np.abs(som).max())
    som, medidas = som[:com_voz[-1]], []                # sem o silêncio do fim, que não é fala
    escritor, detector = ouvir.Escritor(), nome.criar_detector()
    escritor.preparar()
    for vez in range(vezes):
        marcas, mic = uma_vez(som, resposta, escritor, detector)
        if "som" not in marcas:
            print(f"  {frase} vez {vez + 1}: sem resposta ({marcas.get('texto', 'não ouviu o nome')})")
            continue
        medidas.append((marcas["pediu"] - mic.fim, marcas["som"] - marcas["pediu"], marcas["som"] - mic.fim))
        print(f"  {frase} vez {vez + 1}: entendeu \"{marcas['texto']}\" em {medidas[-1][0]:.2f} s, som em {medidas[-1][2]:.2f} s")
    if medidas:
        ate_entender, ate_soar, total = (statistics.median(c) for c in zip(*medidas))
        print(f"{frase:<20} mediana: {total:.2f} s = {ouvir.SILENCIO:.2f} s de silêncio que encerra a fala + "
              f"{ate_entender - ouvir.SILENCIO:.2f} s para entender + {ate_soar:.2f} s até o som. Pior: {max(m[2] for m in medidas):.2f} s\n")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    if "--chamado" in sys.argv:
        prontas = fala.Prontas()
        prontas.preparar()   # as frases do chamado já ficam em disco, como depois de o Ultron abrir
        fala.aquecer()
        chamar("Ultron, está aí?", "Estou aqui.")
        chamar("Ultron.", "Oi?", 3)
        return
    if "--travado" in sys.argv:
        fala.voz_william = travado
    if "--preparado" in sys.argv:
        inicio = time.perf_counter()
        fala.aquecer()
        print(f"Carregar o Faber ao abrir: {time.perf_counter() - inicio:.2f} s, fora do caminho da janela\n")
    m, id_ = Medidor(), 1
    print(f"{'':<32}" + "".join(f"{c:>10}" for c in ("texto", "1ª frase", "voz", "efeito", "fila", "1º som", "pior")))
    for nome, tipo, frases, comum, local in PRONTAS + ([] if "--sem-ia" in sys.argv else IA):
        medidas = []
        for texto in frases:
            medidas.append(m.pedir(id_, tipo, texto, comum, local))
            id_ += 2
        com_som = [x for x in medidas if "som" in x]
        if len(com_som) < len(medidas):
            print(f"{nome:<32} {len(medidas) - len(com_som)} de {len(medidas)} sem som")
        if medidas[0] in com_som:
            linha(f"{nome} (1ª vez)", medidas[:1])
        if com_som[1:]:
            linha(f"{nome} ({len(com_som) - 1} seguintes)", com_som[1:])
        trocas = sum("faber" in x and "william" in x for x in medidas)
        if trocas:
            print(f"{'':<32} o William falhou em {trocas} de {len(medidas)}, e o Faber assumiu")
        if tipo == "pedir":
            print(f"{'':<32} quem respondeu: {', '.join(x.get('quem', 'ninguém, só o aviso') for x in medidas)}")


if __name__ == "__main__":
    main()
