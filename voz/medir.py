"""
Mede quanto a voz do Ultron demora para começar, neste PC.

O QUE FAZ
    Liga o serviço de voz de verdade (cérebro, William, Faber, efeito e saída de som), faz pedidos iguais aos da
    janela e marca o tempo de cada etapa até o primeiro som. No lugar da fala, a caixa de som recebe silêncio.

COMO USAR (dentro da pasta voz)
    .venv\\Scripts\\python medir.py              tudo, em cerca de 1 minuto
    .venv\\Scripts\\python medir.py --sem-ia     só as respostas prontas
    .venv\\Scripts\\python medir.py --preparado  carrega o Faber antes, como o Ultron faz ao abrir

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
    E o caminho até a tela?     Não entra na conta: são poucos milésimos entre os dois processos.
"""
import statistics
import sys
import threading
import time

import cerebro
import fala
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
        self.servico.locutor.sem_william_ate = 0.0  # uma falha não pode fazer o Faber responder pelas próximas medidas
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


def main():
    sys.stdout.reconfigure(encoding="utf-8")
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
