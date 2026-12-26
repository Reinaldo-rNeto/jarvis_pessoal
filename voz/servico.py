"""
Serviço de voz: liga o cérebro e a fala do Ultron à janela, por um canal direto entre os dois processos.

O QUE FAZ
    A janela abre este programa e conversa com ele pela entrada e pela saída padrão, uma linha de JSON por vez.
    Recebe da janela:
      {"tipo": "pedir", "id": 1, "texto": "...", "modo": "normal"}                  pergunta para o cérebro; pode ter
                                                                                    "estilo": "curto" (ver cerebro.py) e
                                                                                    "externo": "...", as matérias de uma notícia
      {"tipo": "conferir", "id": 1, "texto": "..."}                                 este assunto pode ir ao Google Notícias? Não
                                                                                    cala a voz nem troca o pedido atual
      {"tipo": "falar", "id": 2, "texto": "...", "modo": "normal", "comum": false}  frase pronta da janela. Com "chamado": true, é
                                                                                    o "Oi?" a quem só disse o nome
      {"tipo": "calar", "id": 3}                                                    silêncio, e esquece a resposta
      {"tipo": "ouvir", "id": 4, "dicas": ["Docker"]}                               abre o microfone; dicas é opcional
      {"tipo": "parar", "id": 4}                                                    terminei de falar (o id é o do ouvir)
      {"tipo": "vigiar", "id": 0, "ligado": true, "dicas": ["Docker"], "conversa": 20}  "Ouvindo sempre": espera o nome (ver nome.py).
                                                                                    conversa: segundos sem o nome depois da resposta
      {"tipo": "microfones", "id": 0}                                               pede a lista de microfones
      {"tipo": "microfone", "id": 0, "nome": "Headset"}                             usa este; vazio é o padrão do Windows
    Devolve, com o "id" do pedido:
      pronto                    já pode receber (este vem sem id)
      origem, texto, acao       o que o cérebro respondeu (ver cerebro.py)
      aviso                     com "falado": true quando responde ao pedido
      volume                    de 0 a 1, vinte vezes por segundo enquanto a voz toca ou o microfone ouve. O primeiro de uma
                                resposta marca o primeiro som: é quando a janela mostra o texto (janela/tela/segurar.js)
      acabou                    terminou de falar, ou foi calado
      ouvindo, transcrevendo    o microfone abriu; o microfone já fechou
      ouvi                      o texto e se é certo, ou o erro (ver ouvir.py)
      microfones                a lista de nomes (este também vem sem id)
      conferido                 resposta ao "conferir": "motivo" é o que barrou (ver privacidade.py), ou nulo se pode sair
    Com o "Ouvindo sempre" ligado, também sem id:
      escuta, chamou, pediu, desistiu, parou       ver a classe Vigia, em nome.py
    E, sempre que mudar, também sem id:
      tela                      "cheia": true quando outro programa ocupa a tela inteira (ver folga.py)

COMO USAR
    Quem liga é a janela (janela/voz.js). Para ver um erro na mão, dentro da pasta voz:
    .venv\\Scripts\\python servico.py
    e cole uma das linhas acima. Ctrl+C encerra.
    Os testes ficam em testes_servico.py. Com --sem-preparo, ele não carrega o Faber nem baixa as frases fixas ao abrir.

PERGUNTAS RÁPIDAS
    Abre alguma porta no PC?   Não. Só o programa que o ligou consegue falar com ele, então não precisa de senha.
    Executa ações?             Não. Manda o pedido para a janela, que confere, confirma e executa (janela/acoes.js).
    Com que voz fala a agenda? Com o Faber, neste PC. Frase da janela só vai para o William se ela disser que é
                               comum e o filtro de privacidade concordar.
    Um pedido novo interrompe? Sim. Só o último pedido vale: a voz para na hora e o resto do antigo é jogado fora.
    E quando a janela fecha?   A entrada fecha junto e este programa sai, mesmo se a janela cair.
    E com um jogo aberto?      Os modelos saem da placa de vídeo e voltam quando você pedir algo (ver folga.py).
    A conversa é gravada?      Não. Fica na memória RAM e some ao fechar.
    O que ele faz ao abrir?    Depois de avisar que está pronto, carrega o Faber e baixa as frases fixas que faltam (ver FIXAS, em fala.py).
    E o microfone?             Só abre com o "ouvir" ou, se você ligar o "Ouvindo sempre", com o "vigiar". Qualquer outro pedido, ou o "calar", fecha e joga o som fora.
                               O texto volta para a janela, que o trata como um pedido digitado.
"""
import json
import os
import queue
import sys
import threading
import time
from functools import partial

import numpy as np

import cerebro
import fala
import folga
import modelos
import nome
import ouvir
import privacidade

VOLUME_CHEIO = 4  # a fala sai com força média de 0,14 (veja o efeito em fala.py); isto leva para perto de 0,6
TEXTO_MAXIMO = 2000
TOCANDO = 0.5  # segundos depois do último pedaço de som em que ele ainda conta como falando
SEM_USO = 30  # segundos sem pedido até os modelos poderem sair da memória, com um jogo aberto
AUDIVEL = 0.03  # força do som abaixo da qual só resta o eco da voz dele
VALE_CONVERSA = 60  # segundos: a resposta a um chamado abre a conversa sem o nome só até aqui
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

    def __init__(self, c, enviar, criar_locutor=fala.Locutor, tocar=None, criar_ouvido=ouvir.Ouvido, criar_vigia=nome.Vigia):
        self.c, self.enviar = c, enviar
        self.id = 0                       # o pedido que vale agora
        self.trava = threading.RLock()    # protege o id: ninguém fala em nome de um pedido que já foi trocado
        self.caixa = tocar or fala.CaixaDeSom()
        self.locutor = criar_locutor(tocar=self._tocar, avisar=lambda frase: self._mandar(self.id, "aviso", valor=frase, falado=False),
                                     acabou=self._acabou)
        self.ouvido = criar_ouvido(self._do_botao)
        self.no_botao = False             # o microfone do botão está em uso?
        self.criar_vigia, self.vigia = criar_vigia, None  # só existe depois que você liga o "Ouvindo sempre"
        self.tocou = self.chamado = float("-inf")  # quando saiu o último som e quando veio o último pedido pelo nome
        self.respondendo = False          # está dizendo "Oi?" a quem só chamou?
        self.pensando = False             # o cérebro está respondendo?
        self.usado = float("-inf")        # quando veio o último pedido, ou terminou a última resposta
        self.perguntas = queue.Queue()
        threading.Thread(target=self._pensar, daemon=True).start()

    def _mandar(self, id_, tipo, **dados):
        """Manda para a janela, se o pedido ainda vale. Devolve se valia."""
        with self.trava:
            if id_ != self.id:
                return False
            self.enviar({"tipo": tipo, "id": id_, **dados})
            return True

    def _acabou(self):
        self._mandar(self.id, "acabou")
        if self.vigia and time.monotonic() - self.chamado < VALE_CONVERSA:
            self.vigia.conversar()

    def _do_botao(self, id_, tipo, **dados):
        if tipo == "ouvi" and id_ == self.id:
            self.no_botao = False
        self._mandar(id_, tipo, **dados)

    # ---- "Ouvindo sempre" ----
    def _vigiar(self, m):
        if m.get("ligado") is not True:
            if self.vigia:
                self.vigia.desligar()
            return
        if self.vigia is None:
            # O mesmo modelo grande serve ao botão e ao nome: dois não cabem na placa
            self.vigia = self.criar_vigia(self._do_vigia, falando=lambda: time.monotonic() - self.tocou < TOCANDO,
                                          ocupado=lambda: self.no_botao, escritor=getattr(self.ouvido, "escritor", None))
        segundos = m.get("conversa")
        self.vigia.ligar(limpar_dicas(m.get("dicas")), segundos if type(segundos) is int and 1 <= segundos <= 60 else nome.CONVERSA)

    def _do_vigia(self, tipo, **dados):
        if tipo == "pediu":
            self.chamado = time.monotonic()
        if tipo == "parou":  # cala já, sem esperar a janela
            with self.trava:
                self.chamado = float("-inf")
                self.locutor.parar()
        self.enviar({"tipo": tipo, **dados})

    # ---- Outro programa em tela cheia (ver folga.py) ----
    def olhar_a_tela(self):
        folga.Folga(nome.outro_em_tela_cheia, self.ocupado, self.soltar_modelos, self.tela_mudou).comecar()

    def ocupado(self):
        return self.no_botao or self.pensando or not self.perguntas.empty() or time.monotonic() - self.usado < SEM_USO

    def soltar_modelos(self):
        escritor = getattr(self.ouvido, "escritor", None)
        if getattr(escritor, "modelo", None) is not None:
            escritor.soltar()
        # A lista inteira, e não só o do cérebro: o resumo dos e-mails (integracoes/resumo.js) usa o mesmo Ollama
        modelos.soltar(self.c.cliente, [self.c.modelo_local, *modelos.MODELOS_LOCAIS])

    def tela_mudou(self, cheia):
        self.enviar({"tipo": "tela", "cheia": cheia})

    # ---- Escolha do microfone ----
    def _listar_microfones(self):
        try:
            lista = ouvir.microfones()
        except Exception:  # sem nenhum aparelho de som, por exemplo
            lista = []
        self.enviar({"tipo": "microfones", "lista": lista})

    def _escolher_microfone(self, nome_):
        antes = ouvir.escolhido
        ouvir.escolher_microfone(nome_)
        if self.vigia and ouvir.escolhido != antes:
            self.vigia.reabrir()

    def _tocar(self, bloco):
        self.tocou, id_ = time.monotonic(), self.id   # o id de antes: se trocarem de pedido agora, este som não é do novo
        self.caixa(bloco)
        forca = float(np.sqrt((bloco ** 2).mean())) if len(bloco) else 0.0
        if self.respondendo and forca > AUDIVEL and self.vigia:
            self.vigia.soou()
        self._mandar(id_, "volume", valor=round(min(1.0, forca * VOLUME_CHEIO), 2))

    def receber(self, m):
        """Uma mensagem da janela. O que veio fora do formato é ignorado."""
        if not isinstance(m, dict) or type(m.get("id")) is not int or m.get("tipo") not in ("pedir", "falar", "calar", "ouvir", "parar", "vigiar", "microfones", "microfone", "conferir"):
            return
        if m["tipo"] == "vigiar":
            self._vigiar(m)
            return
        if m["tipo"] == "microfones":
            self._listar_microfones()
            return
        if m["tipo"] == "microfone":
            self._escolher_microfone(m.get("nome"))
            return
        texto = m.get("texto")
        if m["tipo"] == "conferir":  # texto fora do formato também barra
            motivo = privacidade.motivo_de_busca(texto, self.c.nomes) if isinstance(texto, str) and texto.strip() else "vazio"
            self.enviar({"tipo": "conferido", "id": m["id"], "motivo": motivo})
            return
        if m["tipo"] in ("pedir", "falar") and not (isinstance(texto, str) and texto.strip()):
            return
        modo = "bruto" if m.get("modo") == "bruto" else "normal"
        if m["tipo"] == "parar":
            self.ouvido.parar(m["id"])
            return
        # O "Oi?" não encerra a escuta: o que você disser junto dele ainda conta
        self.respondendo = m["tipo"] == "falar" and m.get("chamado") is True and self.vigia is not None
        if self.respondendo and not self.vigia.responder(texto):  # você já voltou a falar: ele só ouve
            self.respondendo = False
            with self.trava:
                self.id = m["id"]
                self._mandar(self.id, "acabou")
            return
        self.ouvido.cancelar()  # qualquer pedido novo fecha o microfone do botão
        self.no_botao = m["tipo"] == "ouvir"
        if m["tipo"] != "calar":
            self.usado = time.monotonic()
        if self.vigia and not self.respondendo:
            self.vigia.encerrar_conversa()
            if m["tipo"] in ("calar", "ouvir"):
                self.chamado = float("-inf")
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
                externo = m.get("externo")
                if not isinstance(externo, str) or not externo.strip():
                    externo = None
                self.perguntas.put((self.id, texto[:TEXTO_MAXIMO], modo, estilo, externo))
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
            id_, texto, modo, estilo, externo = self.perguntas.get()
            self.pensando = True
            try:
                if id_ != self.id:
                    continue
                self.c.modo, self.c.estilo = modo, estilo
                # da janela, texto de fora é sempre notícia: não gera ação nem fica no histórico
                resposta = self.c.responder(texto, externo, noticia=True) if externo else self.c.responder(texto)
                eventos = por_palavra(fala.acompanhar(self.c, resposta, VozDoPedido(self, id_)))
                for tipo, valor in eventos:
                    extra = {"falado": valor in fala.AVISOS_FALADOS} if tipo == "aviso" else {}
                    if not self._mandar(id_, tipo, valor=valor, **extra):
                        eventos.close()  # trocaram de pedido: para de gerar
                        break
            except Exception as e:  # um pedido que deu errado não derruba o serviço
                self._mandar(id_, "aviso", valor=f"Não consegui responder ({type(e).__name__}).", falado=True)
                self._mandar(id_, "acabou")
            finally:
                self.pensando, self.usado = False, time.monotonic()
                self.perguntas.task_done()


def preparar(servico, prontas, aquecer=fala.aquecer, dormir=time.sleep):
    """Roda à parte, com a janela já aberta. As frases fixas só são baixadas com ele parado e se o William puder ser usado."""
    aquecer()

    def vez():
        while servico.ocupado():
            dormir(1)
    if not servico.c.so_local:
        prontas.preparar(vez=vez)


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

    prontas = fala.Prontas()
    servico = Servico(cerebro.montar_cerebro(), enviar, partial(fala.Locutor, prontas=prontas))
    enviar({"tipo": "pronto"})
    servico.olhar_a_tela()
    if "--sem-preparo" not in sys.argv:
        threading.Thread(target=preparar, args=(servico, prontas), daemon=True).start()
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
