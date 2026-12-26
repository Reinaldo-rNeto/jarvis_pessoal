"""
Testes do ouvido, sem abrir o microfone de verdade e sem carregar o Whisper.

O QUE FAZ
    Troca o microfone por um som inventado e confere quando ele fecha, o que é apagado e o que volta para a janela.

COMO USAR (dentro da pasta voz)
    .venv\\Scripts\\python testes_ouvir.py

PERGUNTAS RÁPIDAS
    Ele me ouve durante o teste? Não. O microfone daqui é de mentira.
    Como testo com a minha voz?  .venv\\Scripts\\python ouvir.py
"""
import tempfile
import threading
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

import numpy as np

import ouvir

BLOCO = ouvir.TAXA // 20


def falas(som):
    """Aqui, fala é o que tem som. O detector de verdade é o do Whisper."""
    com_som = np.flatnonzero(som)
    return [(int(com_som[0]), int(com_som[-1]) + 1)] if len(com_som) else []


class Teste:
    """Um microfone de mentira, que entrega "fala" segundos de som e depois silêncio, vinte vezes mais rápido."""

    def __init__(self, fala=1.0, texto=("abre o spotify", True), **opcoes):
        self.eventos, self.fechado, self.acabou, self.recebeu = [], threading.Event(), threading.Event(), []
        self.fala = fala
        escritor = SimpleNamespace(preparar=lambda: None, escrever=self.escrever)
        self.texto = texto
        self.ouvido = ouvir.Ouvido(self.avisar, **{"abrir": self.abrir, "falas": falas, "escritor": escritor, "tem_modelo": lambda: True, **opcoes})

    def avisar(self, id_, tipo, **dados):
        if tipo != "volume":
            self.eventos.append((id_, tipo, dados, self.fechado.is_set()))
        if tipo == "ouvi":
            self.acabou.set()

    def escrever(self, som, dicas=()):
        self.dicas = dicas
        self.recebeu.append(len(som) / ouvir.TAXA)
        if isinstance(self.texto, Exception):
            raise self.texto
        return self.texto

    def abrir(self, receber):
        def tocar():
            for i in range(20 * 40):
                if self.fechado.is_set():
                    return
                receber(np.full(BLOCO, 0.1 if i < self.fala * 20 else 0, np.float32))
                time.sleep(0.0025)
        threading.Thread(target=tocar, daemon=True).start()
        return SimpleNamespace(close=self.fechado.set)

    def tipos(self):
        return [e[1] for e in self.eventos]


class Ouvir(unittest.TestCase):
    def test_silencio_encerra_e_o_microfone_fecha_antes_de_transcrever(self):
        t = Teste()
        t.ouvido.ouvir(1)
        self.assertTrue(t.acabou.wait(10))
        self.assertEqual(t.tipos(), ["ouvindo", "transcrevendo", "ouvi"])
        self.assertEqual([e[3] for e in t.eventos], [False, True, True])
        self.assertEqual(t.eventos[-1][2], {"valor": "abre o spotify", "certo": True})
        self.assertLess(t.recebeu[0], 1.5)  # o silêncio do fim não vai para o Whisper

    def test_dicas_chegam_ao_whisper(self):
        t = Teste()
        t.ouvido.ouvir(1, ["Docker"])
        self.assertTrue(t.acabou.wait(10))
        self.assertEqual(t.dicas, ["Docker"])

    def test_clique_encerra(self):
        t = Teste(fala=25)
        t.ouvido.ouvir(1)
        time.sleep(0.3)
        t.ouvido.parar(99)  # clique de um pedido antigo
        self.assertFalse(t.fechado.is_set())
        t.ouvido.parar(1)
        self.assertTrue(t.acabou.wait(5))
        self.assertEqual(t.tipos()[-1], "ouvi")

    def test_para_nos_trinta_segundos(self):
        t = Teste(fala=40)
        t.ouvido.ouvir(1)
        self.assertTrue(t.acabou.wait(20))
        self.assertEqual(t.recebeu, [ouvir.MAXIMO])

    def test_cancelar_fecha_apaga_e_nao_transcreve(self):
        t = Teste(fala=25)
        t.ouvido.ouvir(1)
        time.sleep(0.3)
        escuta = t.ouvido.atual
        self.assertTrue(escuta.som.any())
        t.ouvido.cancelar()
        self.assertTrue(t.fechado.wait(1))
        time.sleep(0.2)
        self.assertFalse(escuta.som.any())
        self.assertEqual((t.tipos(), t.recebeu), (["ouvindo"], []))

    def test_cancelar_enquanto_abre_tambem_fecha(self):
        liberar, fechou = threading.Event(), threading.Event()

        def abrir(_receber):
            liberar.wait(5)
            return SimpleNamespace(close=fechou.set)

        t = Teste(abrir=abrir)
        t.ouvido.ouvir(1)
        t.ouvido.cancelar()
        liberar.set()
        self.assertTrue(fechou.wait(2))
        self.assertEqual(t.eventos, [])

    def test_som_apagado_depois_de_transcrever(self):
        t = Teste()
        t.ouvido.ouvir(1)
        escuta = t.ouvido.atual
        self.assertTrue(t.acabou.wait(10))
        self.assertFalse(escuta.som.any())

    def test_erros_viram_uma_frase(self):
        def sem_microfone(_receber):
            raise OSError("ocupado")

        casos = [(Teste(abrir=sem_microfone), "microfone"), (Teste(tem_modelo=lambda: False), "Falta baixar"),
                 (Teste(texto=RuntimeError("x")), "RuntimeError"), (Teste(texto=("", False)), "Não entendi")]
        for t, frase in casos:
            with self.subTest(frase):
                t.ouvido.ouvir(1)
                self.assertTrue(t.acabou.wait(10))
                self.assertIn(frase, t.eventos[-1][2]["erro"])

    def test_sem_fala_fecha_sozinho(self):
        t = Teste(fala=0)
        ouvir.SEM_FALA, antes = 0.5, ouvir.SEM_FALA
        self.addCleanup(setattr, ouvir, "SEM_FALA", antes)
        t.ouvido.ouvir(1)
        self.assertTrue(t.acabou.wait(5))
        self.assertEqual((t.eventos[-1][2], t.recebeu, t.fechado.is_set()), ({"erro": "Não ouvi nada."}, [], True))


class EscolherMicrofone(unittest.TestCase):
    """Uma lista de aparelhos como a do Windows: o "mapeador" na frente e o mesmo microfone repetido em outra interface."""

    def setUp(self):
        aparelhos = [("Mapeador", 0, 2), ("Headset", 0, 1), ("Alto-falante", 0, 0), ("Grupo de microfones", 0, 2), ("Headset (nome inteiro)", 1, 1)]
        self.som = SimpleNamespace(
            default=SimpleNamespace(hostapi=0),
            query_devices=lambda: [{"name": n, "hostapi": h, "max_input_channels": c} for n, h, c in aparelhos],
            query_hostapis=lambda i: {"name": "MME", "devices": [0, 1, 2, 3]})
        self.addCleanup(ouvir.escolher_microfone, "")

    def test_lista_sem_repetir_e_sem_o_mapeador(self):
        self.assertEqual(ouvir.microfones(self.som), ["Headset", "Grupo de microfones"])

    def test_o_escolhido_vira_o_numero_do_aparelho(self):
        self.assertIsNone(ouvir.aparelho_escolhido(self.som))  # sem escolha: o padrão do Windows
        ouvir.escolher_microfone("Grupo de microfones")
        self.assertEqual(ouvir.aparelho_escolhido(self.som), 3)

    def test_escolhido_que_sumiu_usa_o_padrao(self):
        ouvir.escolher_microfone("Desconectado")
        self.assertIsNone(ouvir.aparelho_escolhido(self.som))

    def test_escolha_fora_do_formato_volta_ao_padrao(self):
        for ruim in (None, 3, ["Headset"], "x" * 201):
            ouvir.escolher_microfone("Headset")
            ouvir.escolher_microfone(ruim)
            self.assertEqual(ouvir.escolhido, "")


class CarregarWhisper(unittest.TestCase):
    def test_bibliotecas_da_placa_nao_trocam_a_pasta_do_modelo(self):
        """Com as pastas da NVIDIA instaladas, o Whisper ainda recebe a pasta do modelo. Já falhou de verdade."""
        with tempfile.TemporaryDirectory() as base:
            base = Path(base)
            nvidia = base / "Lib" / "site-packages" / "nvidia" / "cudnn" / "bin"
            modelo = base / "modelos" / "small"
            for p in (nvidia, modelo):
                p.mkdir(parents=True)
            (modelo / "model.bin").touch()
            pedidos = []

            def falso(pasta, **_):
                pedidos.append(pasta)
                return SimpleNamespace(transcribe=lambda *a, **k: ([], None))

            with mock.patch.object(ouvir, "MODELOS", base / "modelos"), mock.patch.object(ouvir.sys, "prefix", str(base)), \
                    mock.patch.dict("os.environ"), mock.patch.dict("sys.modules", faster_whisper=SimpleNamespace(WhisperModel=falso)):
                ouvir.carregar_whisper("cpu", "small")
                self.assertIn(str(nvidia), ouvir.os.environ["PATH"])
            self.assertEqual(pedidos, [str(modelo)])


class Escritor(unittest.TestCase):
    def modelo(self, nota=-0.2, erro=None):
        def transcribe(_som, **_opcoes):
            if erro:
                raise erro
            return iter([SimpleNamespace(text=" Bom dia.", avg_logprob=nota)]), None
        return SimpleNamespace(transcribe=transcribe)

    def test_nota_baixa_e_duvidosa(self):
        for nota, certo in ((-0.2, True), (-0.9, False)):
            e = ouvir.Escritor(lambda _aparelho, nota=nota: self.modelo(nota))
            self.assertEqual(e.escrever(np.zeros(10)), ("Bom dia.", certo))

    def test_palavras_corrigidas_vao_como_dica(self):
        usadas = []

        def transcribe(_som, **opcoes):
            usadas.append(opcoes["hotwords"])
            return iter([]), None

        e = ouvir.Escritor(lambda _aparelho: SimpleNamespace(transcribe=transcribe))
        e.escrever(np.zeros(10))
        e.escrever(np.zeros(10), ["Docker", "Jira"])
        self.assertEqual(usadas, ["Ultron", "Ultron, Docker, Jira"])

    def test_placa_falhou_vai_para_o_processador(self):
        usados = []

        def ao_carregar(aparelho):
            usados.append(aparelho)
            if aparelho == "cuda":
                raise RuntimeError("sem memória")
            return self.modelo()

        def ao_usar(aparelho):
            usados.append(aparelho)
            return self.modelo(erro=RuntimeError("sem memória") if aparelho == "cuda" else None)

        for carregar in (ao_carregar, ao_usar):
            usados.clear()
            self.assertEqual(ouvir.Escritor(carregar).escrever(np.zeros(10))[0], "Bom dia.")
            self.assertEqual(usados, ["cuda", "cpu"])

    def test_modelo_grande_na_placa_e_pequeno_no_processador(self):
        with tempfile.TemporaryDirectory() as pasta:
            pasta = Path(pasta)
            self.assertIsNone(ouvir.achar_modelo("cuda", pasta))
            for nome in ("small", "large-v3-turbo"):
                (pasta / nome).mkdir()
                (pasta / nome / "model.bin").touch()
                self.assertEqual(ouvir.achar_modelo("cuda", pasta).name, nome)  # sem o grande, serve o pequeno
            self.assertEqual(ouvir.achar_modelo("cpu", pasta).name, "small")

    def test_sai_da_memoria_sem_uso(self):
        e = ouvir.Escritor(lambda _aparelho: self.modelo(), descanso=0.1)
        e.preparar()
        self.assertIsNotNone(e.modelo)
        time.sleep(0.4)
        self.assertIsNone(e.modelo)


if __name__ == "__main__":
    unittest.main()
