"""
Folga: devolve a memória da placa de vídeo quando outro programa ocupa a tela inteira, como um jogo.

O QUE FAZ
    Olha a cada 2 segundos se há outro programa em tela cheia. Quando há:
      - avisa a janela, que desliga a câmera dos gestos;
      - tira da memória o modelo que responde (Ollama) e o que transcreve o microfone (Whisper).
    Enquanto o jogo continua aberto, confere de novo a cada 30 segundos: se você pediu algo no meio, o modelo
    carrega, responde e sai outra vez.

COMO USAR
    Quem liga é o servico.py. Para ver a situação deste PC, dentro da pasta voz:
    .venv\\Scripts\\python folga.py
    Os testes ficam em testes_folga.py.

PERGUNTAS RÁPIDAS
    Precisa do "Ouvindo sempre"?  Não. Ele tem a própria pausa (nome.py), que também fecha o microfone.
    Corta uma resposta no meio?   Não. Espera a resposta e o microfone terminarem, e mais 30 segundos sem pedidos.
    O Ultron em tela cheia conta? Não, só outro programa.
    Tira modelo de outro programa? Só os modelos que o Ultron usa. Se outro programa usar o mesmo, ele carrega de novo.
    A câmera volta sozinha?       Não. Ligar é sempre no clique, na página dos gestos.
    E com "voz": false?           Nada disto roda, porque quem olha a tela é o serviço de voz.
"""
import threading
import time

OLHAR = 2       # segundos entre uma olhada e outra na tela
FIRME = 2       # olhadas seguidas iguais: trocar de janela deixa a tela "sem dono" por um instante
REPETIR = 30    # segundos entre uma limpeza e outra, com o jogo aberto


class Folga:
    """tela_cheia(): há outro programa ocupando a tela?   ocupado(): o Ultron está usando os modelos?
    soltar(): tira os modelos da memória.                 avisar(cheia): a situação mudou."""

    def __init__(self, tela_cheia, ocupado, soltar, avisar, agora=time.monotonic):
        self.tela_cheia, self.ocupado, self.soltar, self.avisar, self.agora = tela_cheia, ocupado, soltar, avisar, agora
        self.cheia = False
        self.seguidas = 0                  # olhadas seguidas com tela cheia
        self.limpou = float("-inf")

    def passo(self):
        self.seguidas = self.seguidas + 1 if self.tela_cheia() else 0
        cheia = self.seguidas >= FIRME
        if cheia != self.cheia:
            self.cheia = cheia
            self.limpou = float("-inf")    # jogo novo: limpa já, sem esperar o intervalo
            self.avisar(cheia)
        if cheia and self.agora() - self.limpou >= REPETIR and not self.ocupado():
            self.limpou = self.agora()
            self.soltar()

    def _rodar(self):
        while True:
            try:
                self.passo()
            except Exception:              # uma olhada que falhou não derruba a voz
                pass
            time.sleep(OLHAR)

    def comecar(self):
        threading.Thread(target=self._rodar, daemon=True).start()


if __name__ == "__main__":
    import sys

    import httpx

    import modelos
    import nome

    sys.stdout.reconfigure(encoding="utf-8")
    print("Outro programa em tela cheia:", "sim" if nome.outro_em_tela_cheia() else "não")
    with httpx.Client(trust_env=False) as cliente:
        print("Modelos do Ultron carregados:", ", ".join(modelos.carregados(cliente, modelos.MODELOS_LOCAIS)) or "nenhum")
