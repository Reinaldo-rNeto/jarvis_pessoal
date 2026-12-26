"""
Testes da folga: o que o Ultron solta quando outro programa ocupa a tela inteira.

O QUE FAZ
    Usa uma tela, um relógio e um Ollama de mentira. Confere quando ele solta os modelos e quando espera.

COMO USAR (dentro da pasta voz)
    .venv\\Scripts\\python testes_folga.py

PERGUNTAS RÁPIDAS
    Mexe no Ollama de verdade? Não. Nenhum pedido sai deste teste.
"""
import json
import time
import unittest

import httpx

import modelos
from folga import REPETIR, Folga
from testes_servico import Janela


class Cena:
    def __init__(self):
        self.tela, self.uso, self.hora, self.feito = False, False, 1000.0, []
        self.folga = Folga(lambda: self.tela, lambda: self.uso, lambda: self.feito.append("soltou"),
                           lambda cheia: self.feito.append(cheia), lambda: self.hora)

    def passos(self, n=1, segundos=2):
        for _ in range(n):
            self.hora += segundos
            self.folga.passo()
        return self.feito


class Tela(unittest.TestCase):
    def test_jogo_aberto_avisa_e_solta_uma_vez(self):
        c = Cena()
        self.assertEqual(c.passos(3), [])
        c.tela = True
        self.assertEqual(c.passos(5), [True, "soltou"])

    def test_um_instante_so_nao_conta(self):
        c = Cena()
        c.tela = True
        c.passos(1)
        c.tela = False
        self.assertEqual(c.passos(3), [])

    def test_espera_a_resposta_terminar(self):
        c = Cena()
        c.tela = c.uso = True
        self.assertEqual(c.passos(5), [True])
        c.uso = False
        self.assertEqual(c.passos(1), [True, "soltou"])

    def test_com_o_jogo_aberto_limpa_de_novo_depois(self):
        c = Cena()
        c.tela = True
        c.passos(2)
        c.passos(1, REPETIR)
        self.assertEqual(c.feito, [True, "soltou", "soltou"])

    def test_fechou_o_jogo_avisa_e_o_proximo_solta_na_hora(self):
        c = Cena()
        c.tela = True
        c.passos(2)
        c.tela = False
        c.passos(1)
        c.tela = True
        self.assertEqual(c.passos(2), [True, "soltou", False, True, "soltou"])


class Ollama(unittest.TestCase):
    def cliente(self, carregados, falha=None):
        self.pedidos = []

        def atender(pedido):
            if falha:
                raise falha
            corpo = json.loads(pedido.content) if pedido.content else None
            self.pedidos.append((pedido.url.path, corpo))
            return httpx.Response(200, json={"models": [{"name": n} for n in carregados]})
        return httpx.Client(transport=httpx.MockTransport(atender))

    def test_solta_so_os_modelos_do_ultron(self):
        modelos.soltar(self.cliente(["qwen3.5:4b", "de-outro-programa:7b"]), modelos.MODELOS_LOCAIS)
        self.assertEqual(self.pedidos, [("/api/ps", None), ("/api/generate", {"model": "qwen3.5:4b", "keep_alive": 0, "stream": False})])

    def test_sem_nada_carregado_nao_pede_nada(self):
        modelos.soltar(self.cliente([]), modelos.MODELOS_LOCAIS)
        self.assertEqual(self.pedidos, [("/api/ps", None)])

    def test_ollama_fechado_nao_da_erro(self):
        modelos.soltar(self.cliente([], httpx.ConnectError("fechado")), modelos.MODELOS_LOCAIS)


class NoServico(unittest.TestCase):
    def test_ocupado_enquanto_usa_e_um_pouco_depois(self):
        j = Janela()
        self.assertFalse(j.servico.ocupado())
        j.mandar("ouvir", 1)
        j.servico.usado = float("-inf")
        self.assertTrue(j.servico.ocupado())  # o microfone do botão está aberto
        j.servico.ouvido.avisar(1, "ouvi", valor="oi", certo=True)
        self.assertFalse(j.servico.ocupado())
        j.mandar("falar", 2, "Oi.")
        self.assertTrue(j.servico.ocupado())  # acabou de receber um pedido

    def test_pensando_conta_como_ocupado(self):
        j, visto = Janela(), []

        def responder(_texto):
            j.servico.usado = float("-inf")
            visto.append(j.servico.ocupado())
            yield "origem", "local"
        j.c.responder = responder
        j.mandar("pedir", 1, "oi")
        j.esperar(1)
        time.sleep(0.05)
        self.assertEqual(visto, [True])
        self.assertFalse(j.servico.pensando)

    def test_solta_o_whisper_se_estiver_carregado(self):
        j, feito = Janela(), []
        j.servico.ouvido = type("O", (), {"escritor": type("E", (), {"modelo": object(), "soltar": lambda _: feito.append("whisper")})()})()
        j.servico.soltar_modelos()
        self.assertEqual(feito, ["whisper"])

    def test_a_janela_fica_sabendo_sem_id(self):
        j = Janela()
        j.servico.tela_mudou(True)
        self.assertEqual(j.recebido, [{"tipo": "tela", "cheia": True}])


if __name__ == "__main__":
    unittest.main()
