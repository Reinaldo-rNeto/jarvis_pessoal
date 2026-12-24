"""
Serviço de voz: liga o cérebro e a fala do Ultron à janela, por um canal direto entre os dois processos.

O QUE FAZ
    A janela abre este programa e conversa com ele pela entrada e pela saída padrão, uma linha de JSON por vez.
    Recebe da janela:
      {"tipo": "pedir", "id": 1, "texto": "...", "modo": "normal"}                  pergunta para o cérebro; pode ter
                                                                                    "estilo": "curto" (ver cerebro.py)
      {"tipo": "falar", "id": 2, "texto": "...", "modo": "normal", "comum": false}  frase pronta da janela
      {"tipo": "calar", "id": 3}                                                    silêncio, e esquece a resposta
      {"tipo": "ouvir", "id": 4, "dicas": ["Docker"]}                               abre o microfone; dicas é opcional
      {"tipo": "parar", "id": 4}                                                    terminei de falar (o id é o do ouvir)
    Devolve, com o "id" do pedido:
      pronto                    já pode receber (este vem sem id)
      origem, texto, acao       o que o cérebro respondeu (ver cerebro.py)
      aviso                     com "falado": true quando responde ao pedido
      volume                    de 0 a 1, vinte vezes por segundo enquanto a voz toca ou o microfone ouve
      acabou                    terminou de falar, ou foi calado
      ouvindo, transcrevendo    o microfone abriu; o microfone já fechou
      ouvi                      o texto e se é certo, ou o erro (ver ouvir.py)

COMO USAR
    Quem liga é a janela (janela/voz.js). Para ver um erro na mão, dentro da pasta voz:
    .venv\\Scripts\\python servico.py
    e cole uma das linhas acima. Ctrl+C encerra.
    Os testes ficam em testes_servico.py.

PERGUNTAS RÁPIDAS
    Abre alguma porta no PC?   Não. Só o programa que o ligou consegue falar com ele, então não precisa de senha.
    Executa ações?             Não. Manda o pedido para a janela, que confere, confirma e executa (janela/acoes.js).
    Com que voz fala a agenda? Com o Faber, neste PC. Frase da janela só vai para o William se ela disser que é
                               comum e o filtro de privacidade concordar.
    Um pedido novo interrompe? Sim. Só o último pedido vale: a voz para na hora e o resto do antigo é jogado fora.
    E quando a janela fecha?   A entrada fecha junto e este programa sai, mesmo se a janela cair.
    A conversa é gravada?      Não. Fica na memória RAM e some ao fechar.
    E o microfone?             Só abre com o "ouvir". Qualquer outro pedido, ou o "calar", fecha e joga o som fora.
                               O texto volta para a janela, que o trata como um pedido digitado.
"""
import json
import os
import queue
import threading

import numpy as np

import cerebro
import fala
import ouvir
import privacidade

VOLUME_CHEIO = 4  # a fala sai com força média de 0,14 (veja o efeito em fala.py); isto leva para perto de 0,6
TEXTO_MAXIMO = 2000
DICAS, LETRAS_DA_DICA = 20, 60  # palavras corrigidas que vão para o Whisper: quantas e de que tamanho


def limpar_dicas(dicas):
    """Só texto curto, no máximo vinte. O que veio fora do formato é ignorado."""
    if not isinstance(dicas, list):
        return []
    return [d for d in dicas if isinstance(d, str) and d.strip() and len(d) <= LETRAS_DA_DICA][:DICAS]


class VozDoPedido:
    """O locutor visto por um pedido só. Quando chega outro pedido, este não consegue falar mais nada."""

    def __init__(self, servico, id_):
        self.servico, self.id = servico, id_

    def falar(self, *frase):
        with self.servico.trava:
            if self.id == self.servico.id:
                self.servico.locutor.falar(*frase)

    def fim(self):
        with self.servico.trava:
            if self.id == self.servico.id:
                self.servico.locutor.fim()


def por_palavra(eventos):
    """O cérebro entrega o texto quase letra por letra. Para a janela, vai uma palavra de cada vez."""
    juntando = ""
    try:
        for tipo, valor in eventos:
            if tipo == "texto":
                juntando += valor
                if not juntando[-1:].isspace():
                    continue
                tipo, valor, juntando = "texto", juntando, ""
            elif juntando:
                yield "texto", juntando
                juntando = ""
            yield tipo, valor
        if juntando:
            yield "texto", juntando
    finally:
        eventos.close()


class Servico:
    """Recebe as mensagens da janela. "enviar" entrega um dicionário de volta para ela."""

    def __init__(self, c, enviar, criar_locutor=fala.Locutor, tocar=None, criar_ouvido=ouvir.Ouvido):
        self.c, self.enviar = c, enviar
        self.id = 0                       # o pedido que vale agora
        self.trava = threading.RLock()    # protege o id: ninguém fala em nome de um pedido que já foi trocado
        self.caixa = tocar or fala.CaixaDeSom()
        self.locutor = criar_locutor(tocar=self._tocar, avisar=lambda frase: self._mandar(self.id, "aviso", valor=frase, falado=False),
                                     acabou=lambda: self._mandar(self.id, "acabou"))
        self.ouvido = criar_ouvido(self._mandar)
        self.perguntas = queue.Queue()
        threading.Thread(target=self._pensar, daemon=True).start()

    def _mandar(self, id_, tipo, **dados):
        """Manda para a janela, se o pedido ainda vale. Devolve se valia."""
        with self.trava:
            if id_ != self.id:
                return False
            self.enviar({"tipo": tipo, "id": id_, **dados})
            return True

    def _tocar(self, bloco):
        self.caixa(bloco)
        forca = float(np.sqrt((bloco ** 2).mean())) if len(bloco) else 0.0
        self._mandar(self.id, "volume", valor=round(min(1.0, forca * VOLUME_CHEIO), 2))

    def receber(self, m):
        """Uma mensagem da janela. O que veio fora do formato é ignorado."""
        if not isinstance(m, dict) or type(m.get("id")) is not int or m.get("tipo") not in ("pedir", "falar", "calar", "ouvir", "parar"):
            return
        texto = m.get("texto")
        if m["tipo"] in ("pedir", "falar") and not (isinstance(texto, str) and texto.strip()):
            return
        modo = "bruto" if m.get("modo") == "bruto" else "normal"
        if m["tipo"] == "parar":
            self.ouvido.parar(m["id"])
            return
        self.ouvido.cancelar()  # qualquer pedido novo fecha o microfone
        with self.trava:
            self.id = m["id"]
            self.locutor.parar()
            if m["tipo"] == "calar":
                self._mandar(self.id, "acabou")
            elif m["tipo"] == "ouvir":
                self.ouvido.ouvir(self.id, limpar_dicas(m.get("dicas")))
            elif m["tipo"] == "pedir":
                estilo = m.get("estilo")
                if not isinstance(estilo, str) or estilo not in cerebro.ESTILOS:  # só nome da lista
                    estilo = None
                self.perguntas.put((self.id, texto[:TEXTO_MAXIMO], modo, estilo))
            else:
                self._falar(texto[:TEXTO_MAXIMO], modo, m.get("comum") is True)

    def _falar(self, texto, modo, comum):
        """Frase pronta da janela. Na dúvida, voz do PC."""
        sigiloso = (not comum or self.c.so_local or bool(privacidade.motivo(texto, self.c.nomes))
                    or self.c.cita_cadastro(texto))
        frases = fala.Frases()
        for frase in frases.juntar(texto) + frases.resto():
            self.locutor.falar(frase, sigiloso, modo)
        self.locutor.fim()

    def _pensar(self):
        """Um pedido por vez, em outra linha, para continuar ouvindo a janela enquanto o modelo responde."""
        while True:
            id_, texto, modo, estilo = self.perguntas.get()
            try:
                if id_ != self.id:
                    continue
                self.c.modo, self.c.estilo = modo, estilo
                eventos = por_palavra(fala.acompanhar(self.c, self.c.responder(texto), VozDoPedido(self, id_)))
                for tipo, valor in eventos:
                    extra = {"falado": valor in fala.AVISOS_FALADOS} if tipo == "aviso" else {}
                    if not self._mandar(id_, tipo, valor=valor, **extra):
                        eventos.close()  # trocaram de pedido: para de gerar
                        break
            except Exception as e:  # um pedido que deu errado não derruba o serviço
                self._mandar(id_, "aviso", valor=f"Não consegui responder ({type(e).__name__}).", falado=True)
                self._mandar(id_, "acabou")
            finally:
                self.perguntas.task_done()


def main():
    # Guarda o canal à parte. Assim, um print perdido de alguma biblioteca não se mistura com as mensagens,
    # e um programa filho não herda a entrada que estamos lendo (no Windows isso pode travar).
    entrada, saida = os.fdopen(os.dup(0), "rb"), os.fdopen(os.dup(1), "wb")
    vazio = os.open(os.devnull, os.O_RDWR)
    os.dup2(vazio, 0)
    os.dup2(vazio, 1)
    os.close(vazio)
    trava = threading.Lock()

    def enviar(mensagem):
        try:
            with trava:
                saida.write(json.dumps(mensagem).encode("ascii") + b"\n")
                saida.flush()
        except OSError:
            os._exit(0)  # a janela fechou

    servico = Servico(cerebro.montar_cerebro(), enviar)
    enviar({"tipo": "pronto"})
    try:
        for linha in entrada:
            try:
                servico.receber(json.loads(linha))
            except (ValueError, RecursionError):
                pass  # linha quebrada
    except (KeyboardInterrupt, OSError):
        pass
    os._exit(0)  # sai sem esperar o modelo nem a voz


if __name__ == "__main__":
    main()
