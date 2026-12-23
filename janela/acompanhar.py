"""Roda um script Python que termina junto com o Ultron.

O que faz:
  Executa o script pedido e, ao lado, vigia a entrada que o Ultron deixa aberta. Quando o Ultron fecha,
  ou cai, o Windows fecha essa entrada e este processo sai. Assim não sobra coletor rodando escondido.

Como usar:
  Quem chama é o observadores.js. Na mão não faz sentido: python acompanhar.py script.py --observar

Perguntas rápidas:
  - Por que não pôr isto dentro do gerar.py e do coletar.py? Porque eles também rodam sozinhos, sem o Ultron.
  - Sair de repente estraga os dados? Não. Os dois gravam num arquivo ao lado e trocam de uma vez.
"""
import os
import runpy
import sys
import threading

# Guarda a entrada vigiada à parte e deixa a padrão vazia. Sem isso, um programa filho (o git do coletar.py)
# herdaria a mesma entrada e poderia travar no Windows, esperando esta leitura terminar.
vigiada = os.dup(0)
vazia = os.open(os.devnull, os.O_RDONLY)
os.dup2(vazia, 0)
os.close(vazia)


def vigiar() -> None:
    """Espera a entrada fechar. O Ultron nunca escreve nela."""
    try:
        while os.read(vigiada, 64):
            pass
    except OSError:
        pass  # o cano quebrou: também quer dizer que o Ultron saiu
    os._exit(0)


threading.Thread(target=vigiar, daemon=True).start()
sys.argv = sys.argv[1:]
runpy.run_path(sys.argv[0], run_name="__main__")
