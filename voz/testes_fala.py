"""
Testes da fala, sem internet, sem caixa de som e sem baixar voz.

O QUE FAZ
    Troca o William, o Faber e a caixa de som por versões de mentira e confere qual voz recebe
    cada frase, em que ordem o som sai e se ele para na hora. O efeito metálico é o de verdade,
    aplicado num som inventado.

COMO USAR (dentro da pasta voz)
    .venv\\Scripts\\python testes_fala.py
    .venv\\Scripts\\python testes_fala.py Sigilo     só um grupo

PERGUNTAS RÁPIDAS
    Faz barulho?                Não. O som vai para uma lista na memória.
    Manda texto pra Microsoft?  Não. Nenhum pedido sai deste PC.
"""
import asyncio
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

import httpx
import numpy as np

import cerebro
import fala
from testes import Rede, conversar, criar, ollama, sse


def tom(segundos=0.5, hz=130):
    """Som com cara de voz: uma nota com harmônicos."""
    t = np.arange(int(segundos * fala.TAXA)) / fala.TAXA
    return sum(np.sin(2 * np.pi * hz * n * t) / n for n in range(1, 8)) * 0.2


class Vozes:
    """Faz o papel das duas vozes e da caixa de som, e anota o que cada uma recebeu."""

    def __init__(self, william=None, faber=None, tocar=None):
        self.pedidos, self.som, self.avisos = [], [], []
        self.erros = {"william": william, "faber": faber}
        self.locutor = fala.Locutor(william=self.voz("william"), faber=self.voz("faber"),
                                    tocar=tocar or self.som.append, avisar=self.avisos.append)

    def voz(self, nome):
        def falar(texto):
            self.pedidos.append((nome, texto))
            if self.erros[nome]:
                raise self.erros[nome]
            return tom()
        return falar

    def quem(self):
        return [nome for nome, _ in self.pedidos]


def dizer(c, frase, vozes, **extra):
    """Uma pergunta inteira, do cérebro até a caixa de som de mentira."""
    eventos = list(fala.acompanhar(c, c.responder(frase, **extra), vozes.locutor))
    vozes.locutor.esperar()
    return eventos


class Frases(unittest.TestCase):
    def cortar(self, *pedacos):
        f = fala.Frases()
        return [x for p in pedacos for x in f.juntar(p)] + f.resto()

    def test_corta_no_fim_da_frase_mesmo_em_pedacos(self):
        self.assertEqual(self.cortar("Vocês guar", "dam tudo", ". E não", " acham nada! Por", " quê?"),
                         ["Vocês guardam tudo.", "E não acham nada!", "Por quê?"])

    def test_entrega_a_primeira_frase_sem_esperar_o_resto(self):
        self.assertEqual(fala.Frases().juntar("Abrindo a Steam. Você cons"), ["Abrindo a Steam."])

    def test_ponto_que_nao_termina_frase(self):
        self.assertEqual(self.cortar("O qwen3.5 custa 2.500 reais. O Dr. Silva sabe."),
                         ["O qwen3.5 custa 2.500 reais.", "O Dr. Silva sabe."])

    def test_nome_ou_numero_nunca_vai_sozinho(self):
        self.assertEqual(self.cortar("Reynas. Acorde.\n1. Levante."), ["Reynas. Acorde.", "1. Levante."])

    def test_linha_nova_corta_e_sobra_sem_palavra_some(self):
        self.assertEqual(self.cortar("Primeira\nSegunda\n...\n"), ["Primeira", "Segunda"])


class PrimeiraFraseLonga(unittest.TestCase):
    LONGA = "A luz do sol parece branca para nós aqui, mas carrega todas as cores misturadas dentro dela. Fim."

    def cortar(self, texto, tamanho=1, **opcoes):
        f = fala.Frases()
        return [x for i in range(0, len(texto), tamanho) for x in f.juntar(texto[i:i + tamanho], **opcoes)] + f.resto()

    def test_corta_na_virgula_letra_por_letra_ou_de_uma_vez(self):
        for tamanho in (1, 7, 500):
            with self.subTest(tamanho):
                self.assertEqual(self.cortar(self.LONGA, tamanho, na_pausa=True), [
                    "A luz do sol parece branca para nós aqui,", "mas carrega todas as cores misturadas dentro dela.", "Fim."])

    def test_sem_pedir_nao_corta(self):
        self.assertEqual(len(self.cortar(self.LONGA)), 2)

    def test_so_a_primeira_frase(self):
        self.assertEqual(self.cortar("Certo. " + self.LONGA, na_pausa=True), ["Certo.", self.LONGA[:-5], "Fim."])

    def test_nao_picota(self):
        casos = {
            "curta": "A luz do sol parece branca para nós, mas não é.",
            "vírgula cedo demais": "Sim, a luz do sol parece branca para nós aqui embaixo e carrega todas as cores misturadas dentro dela.",
            "sobra pequena": "A luz do sol parece branca para nós aqui embaixo e carrega todas as cores misturadas dentro, sim.",
            "número": "O pacote de dados do experimento inteiro pesa cerca de 2,5 gigabytes e o de imagens chega perto de 14:30 minutos.",
            "parênteses": "A luz do sol parece branca (mas carrega vermelho, verde, azul e violeta misturados dentro dela o tempo todo).",
        }
        for nome, texto in casos.items():
            for tamanho in (1, 500):
                with self.subTest(nome, tamanho=tamanho):
                    self.assertEqual(self.cortar(texto, tamanho, na_pausa=True), [texto])


class FrasesProntas(unittest.TestCase):
    def setUp(self):
        pasta = tempfile.TemporaryDirectory()
        self.addCleanup(pasta.cleanup)
        self.prontas = fala.Prontas(Path(pasta.name) / "prontas")

    def falar(self, frase, sigiloso, modo="normal"):
        v = Vozes()
        v.locutor.prontas = self.prontas
        v.locutor.falar(frase, sigiloso, modo)
        v.locutor.fim()
        v.locutor.esperar()
        return v

    def test_guardada_toca_sem_pedir_voz_e_com_o_mesmo_som(self):
        antes, tamanho = fala.efeito(tom(), "normal")
        self.prontas.guardar("Ouvindo.", "normal", antes, tamanho)
        v = self.falar("Ouvindo.", False)
        self.assertEqual(v.pedidos, [])
        np.testing.assert_allclose(np.concatenate(v.som), antes, atol=1e-4)
        self.assertEqual(self.falar("Ouvindo.", False, "bruto").quem(), ["william"])  # o outro modo ainda não existe

    def test_sensivel_continua_no_faber_mesmo_com_a_frase_guardada(self):
        self.prontas.guardar("Ouvindo.", "normal", *fala.efeito(tom(), "normal"))
        self.assertEqual(self.falar("Ouvindo.", True).quem(), ["faber"])

    def test_frase_fora_da_lista_nunca_vai_para_o_disco(self):
        with self.assertRaises(ValueError):
            self.prontas.guardar("Hoje você tem médico.", "normal", *fala.efeito(tom(), "normal"))
        self.falar("Hoje você tem médico.", False)
        self.assertFalse(self.prontas.pasta.exists())

    def test_preparar_baixa_so_o_que_falta_nos_dois_modos(self):
        pedidos = []

        def william(texto):
            pedidos.append(texto)
            return tom(.2)
        self.prontas.preparar(william)
        self.assertEqual(len(pedidos), len(self.prontas.frases))
        self.assertTrue(all(self.prontas.ler(f, m) for f in self.prontas.frases for m in fala.EFEITOS))
        self.prontas.preparar(william)
        self.assertEqual(len(pedidos), len(self.prontas.frases))

    def test_sem_internet_desiste_logo(self):
        pedidos = []

        def william(texto):
            pedidos.append(texto)
            raise OSError("sem internet")
        self.prontas.preparar(william)
        self.assertEqual(len(pedidos), 3)

    def test_arquivo_quebrado_segue_pelo_caminho_comum(self):
        self.prontas.guardar("Ouvindo.", "normal", *fala.efeito(tom(), "normal"))
        self.prontas._arquivo("Ouvindo.", "normal").write_bytes(b"lixo")
        self.assertEqual(self.falar("Ouvindo.", False).quem(), ["william"])

    def test_frases_iguais_as_da_janela(self):
        janela = Path(fala.__file__).parent.parent / "janela"
        codigo = "".join(p.read_text(encoding="utf-8") for p in [*janela.glob("*.js"), *(janela / "tela").glob("*.js")])
        # "Estou aqui." também é o texto de quem descansa; "Ouvindo." é o começo da resposta ao ligar a escuta
        for frase in fala.FIXAS:
            self.assertIn(frase, codigo)


class Pronuncia(unittest.TestCase):
    def test_troca_so_a_palavra_inteira(self):
        self.assertEqual(fala.pronunciar("Reynas, abra a steam."), "Rêinas, abra a Istíme.")
        self.assertEqual(fala.pronunciar("Steampunk"), "Steampunk")


class Efeito(unittest.TestCase):
    def test_som_limpo_com_sobra_para_o_eco(self):
        for modo in ("normal", "bruto"):
            y, tamanho = fala.efeito(tom(), modo)
            self.assertTrue(np.isfinite(y).all())
            self.assertLessEqual(np.abs(y).max(), 1)
            self.assertGreater(np.abs(y).max(), 0.1)
            self.assertEqual(len(y) - tamanho, fala.CAUDA)

    def test_bruto_e_mais_grave(self):
        def altura(modo):
            y, n = fala.efeito(tom(1.0), modo)
            return fala.medir_altura(y[:n])
        self.assertLess(altura("bruto"), altura("normal"))

    def test_silencio_vira_erro_claro(self):
        with self.assertRaises(ValueError):
            fala.efeito(np.zeros(fala.TAXA), "normal")


class Sigilo(unittest.TestCase):
    """O texto do William vai para a Microsoft: assunto sensível só pode sair pelo Faber."""

    def test_conversa_comum_usa_o_william(self):
        v = Vozes()
        dizer(criar(Rede(nuvem=lambda: sse("O céu espalha o azul. Fascinante."))), "por que o céu é azul", v)
        self.assertEqual(v.pedidos, [("william", "O céu espalha o azul."), ("william", "Fascinante.")])

    def test_assunto_sensivel_so_usa_o_faber(self):
        for frase in ("quanto eu devo no cartão", "estou com dor de cabeça", "minha senha do wifi"):
            v = Vozes()
            dizer(criar(Rede()), frase, v)
            self.assertEqual(v.quem(), ["faber"], frase)

    def test_nota_do_vault_so_usa_o_faber(self):
        v = Vozes()
        dizer(criar(Rede()), "resuma", v, externo="Comprar parafusos.", do_vault=True)
        self.assertEqual(v.quem(), ["faber"])

    def test_sem_faber_o_sensivel_fica_mudo(self):
        v = Vozes(faber=OSError("sem voz"))
        dizer(criar(Rede()), "quanto eu devo no cartão", v)
        self.assertNotIn("william", v.quem())
        self.assertEqual(v.som, [])
        self.assertEqual(len(v.avisos), 1)

    def test_modelo_local_que_lembra_de_assunto_sensivel(self):
        # sem nuvem, o modelo do PC vê o histórico inteiro e pode repetir o que era sensível
        c = criar(Rede(nuvem=lambda: httpx.ConnectError("sem internet")))
        conversar(c, "quanto eu devo no cartão de crédito este mês")
        conversar(c, "por que o céu é azul durante o dia inteiro")
        v = Vozes()
        dizer(c, "por que o mar parece ser azul também", v)
        self.assertEqual(v.quem(), ["faber"])

    def test_modelo_local_com_historico_limpo_usa_o_william(self):
        v = Vozes()
        dizer(criar(Rede(nuvem=lambda: httpx.ConnectError("sem internet"))), "por que o céu é azul", v)
        self.assertEqual(v.quem(), ["william"])

    def test_opcao_local_nunca_usa_o_william(self):
        v = Vozes()
        c = criar(Rede(), so_local=True)
        dizer(c, "por que o céu é azul", v)
        dizer(c, "volume em 30", v)
        dizer(c, "modo normal", v)
        self.assertEqual(set(v.quem()), {"faber"})

    def test_nome_de_pasta_site_ou_rotina_nao_sai(self):
        v = Vozes()
        dizer(criar(Rede()), "abre a pasta fotos", v)
        self.assertEqual(v.pedidos, [("faber", "Abrindo Fotos da família.")])
        v = Vozes()
        rede = Rede(nuvem=lambda: httpx.ConnectError("sem internet"),
                    local=lambda: ollama("Abro algumas. Uma é Fotos da Família. Só isso."))
        dizer(criar(rede), "o que você abre", v)
        self.assertEqual(v.quem(), ["william", "faber", "faber"])

    def test_comando_comum_usa_o_william(self):
        v = Vozes()
        dizer(criar(Rede()), "volume em 30", v)
        self.assertEqual(v.pedidos, [("william", "Volume em 30.")])


class Acompanhar(unittest.TestCase):
    def test_nao_muda_o_que_aparece_na_tela(self):
        rede = lambda: Rede(nuvem=lambda: sse("Oi. ", "Tudo certo."))
        self.assertEqual(dizer(criar(rede()), "por que o céu é azul", Vozes()),
                         list(criar(rede()).responder("por que o céu é azul")))

    def test_corte_na_virgula_so_quando_a_frase_e_de_uma_voz_so(self):
        longa = "Eu posso abrir algumas pastas suas agora mesmo, e entre elas está a que se chama Fotos da Família."
        v = Vozes()
        dizer(criar(Rede(nuvem=lambda: sse(longa))), "por que o céu é azul", v)
        self.assertEqual(v.quem(), ["william", "william"])
        v = Vozes()  # o modelo do PC sabe os nomes do cadastro: a frase inteira tem de ficar no Faber
        dizer(criar(Rede(nuvem=lambda: httpx.ConnectError("sem internet"), local=lambda: ollama(longa))), "o que você abre", v)
        self.assertEqual(v.pedidos, [("faber", longa)])

    def test_confirmacao_falsa_e_desmentida_em_voz_alta(self):
        v = Vozes()
        dizer(criar(Rede(nuvem=lambda: sse("Pronto, volume ajustado."))), "ajusta o volume aí para mim", v)
        self.assertEqual(" ".join(t for _, t in v.pedidos[1:]), cerebro.NADA_FEITO)

    def test_aviso_tecnico_fica_so_na_tela(self):
        v = Vozes()
        eventos = dizer(criar(Rede()), "quanto eu devo no cartão", v)
        self.assertIn("aviso", [tipo for tipo, _ in eventos])
        self.assertEqual([t for _, t in v.pedidos], ["Do PC."])


class Som(unittest.TestCase):
    def test_sem_internet_troca_para_o_faber_e_nao_insiste(self):
        v = Vozes(william=OSError("sem internet"))
        for frase in ("Uma.", "Duas."):      # as duas podem ter sido pedidas juntas, antes da falha
            v.locutor.falar(frase, False, "normal")
        v.locutor.esperar()
        v.locutor.falar("Três.", False, "normal")
        v.locutor.fim()
        v.locutor.esperar()
        self.assertEqual([t for nome, t in v.pedidos if nome == "faber"], ["Uma.", "Duas.", "Três."])
        self.assertNotIn(("william", "Três."), v.pedidos)
        self.assertEqual(len(v.avisos), 1)
        self.assertTrue(v.som)

    def test_pede_a_proxima_frase_sem_esperar_a_anterior(self):
        juntas = threading.Barrier(2)        # só abre se as duas frases estiverem sendo baixadas ao mesmo tempo

        def william(texto):
            juntas.wait(5)
            return tom(.5 if texto == "Uma." else 1)

        avisos, som = [], []
        locutor = fala.Locutor(william=william, faber=None, tocar=som.append, avisar=avisos.append)
        for frase in ("Uma.", "Duas."):
            locutor.falar(frase, False, "normal")
        locutor.fim()
        locutor.esperar()
        self.assertEqual(avisos, [])
        self.assertTrue(som)

    def test_download_preso_ganha_uma_segunda_tentativa(self):
        tentativas = []

        async def baixar():
            tentativas.append(1)
            if len(tentativas) == 1:
                await asyncio.sleep(30)
            return b"som"

        self.assertEqual(asyncio.run(fala.com_reforco(baixar, .05)), b"som")
        self.assertEqual(len(tentativas), 2)

    def test_download_rapido_nao_repete_e_erro_tenta_ate_o_limite(self):
        tentativas = []

        def baixar(certo_na):
            async def um():
                tentativas.append(1)
                if len(tentativas) != certo_na:
                    raise OSError("sem internet")
                return b"som"
            return um

        for certo_na, usadas in ((1, 1), (2, 2), (fala.TENTATIVAS, fala.TENTATIVAS)):
            tentativas.clear()
            self.assertEqual(asyncio.run(fala.com_reforco(baixar(certo_na), 1)), b"som")
            self.assertEqual(len(tentativas), usadas)
        tentativas.clear()
        with self.assertRaises(OSError):
            asyncio.run(fala.com_reforco(baixar(0), 1))
        self.assertEqual(len(tentativas), fala.TENTATIVAS)

    def test_pausa_entre_frases_e_eco_no_fim(self):
        v = Vozes()
        for frase in ("Uma.", "Duas."):
            v.locutor.falar(frase, False, "normal")
        v.locutor.fim()
        v.locutor.esperar()
        _, voz = fala.efeito(tom(), "normal")
        total = sum(map(len, v.som))
        self.assertEqual(total, 2 * voz + int(fala.PAUSA_CURTA * fala.TAXA) + fala.CAUDA)

    def test_parar_cala_na_hora_e_a_proxima_resposta_sai(self):
        comecou, tocados = threading.Event(), []

        def tocar(bloco):
            tocados.append(len(bloco))
            comecou.set()
            time.sleep(0.02)

        v = Vozes(tocar=tocar)
        for _ in range(3):
            v.locutor.falar("Uma frase qualquer.", False, "normal")
        self.assertTrue(comecou.wait(10))
        v.locutor.parar()
        v.locutor.esperar()
        antes = len(tocados)
        self.assertLess(sum(tocados), fala.TAXA)  # três frases dariam bem mais que 1 segundo
        v.locutor.falar("Outra.", False, "normal")
        v.locutor.fim()
        v.locutor.esperar()
        self.assertGreater(len(tocados), antes)

    def test_caixa_de_som_com_defeito_nao_trava(self):
        def quebrada(_):
            raise OSError("sem saída de som")
        v = Vozes(tocar=quebrada)
        v.locutor.falar("Uma.", False, "normal")
        v.locutor.fim()
        v.locutor.esperar()
        self.assertEqual(len(v.avisos), 1)


class WilliamTravado(unittest.TestCase):
    """O William não dá erro, só demora. Cada frase com "trava" fica presa até soltar()."""

    def setUp(self):
        self.preso = threading.Event()
        self.addCleanup(self.preso.set)
        espera = mock.patch.object(fala, "ESPERA_PRIMEIRO_SOM", .25)
        espera.start()
        self.addCleanup(espera.stop)
        self.v = Vozes()
        self.terminou = []

        def william(texto):
            self.v.pedidos.append(("william", texto))
            if "trava" in texto:
                self.preso.wait(20)
                self.terminou.append(texto)
            return tom()
        self.v.locutor.william = william

    def responder(self, *frases, esperar=True):
        for frase in frases:
            self.v.locutor.falar(frase, False, "normal")
        self.v.locutor.fim()
        if esperar:
            self.v.locutor.esperar()

    def do(self, nome):
        return [t for n, t in self.v.pedidos if n == nome]

    def test_a_resposta_inteira_sai_pelo_faber(self):
        inicio = time.monotonic()
        self.responder("Uma trava.", "Duas.", "Três.")
        self.assertLess(time.monotonic() - inicio, 5)
        self.assertEqual(self.do("faber"), ["Uma trava.", "Duas.", "Três."])

    def test_o_download_atrasado_e_descartado(self):
        self.responder("Uma trava.")
        antes = sum(map(len, self.v.som))
        self.preso.set()
        limite = time.monotonic() + 5
        while not self.terminou and time.monotonic() < limite:
            time.sleep(.01)
        self.v.locutor.esperar()
        self.assertEqual(self.terminou, ["Uma trava."])
        self.assertEqual(sum(map(len, self.v.som)), antes)

    def test_o_pedido_seguinte_tenta_o_william_de_novo(self):
        self.responder("Uma trava.")
        self.responder("Outra.")
        self.assertIn("Outra.", self.do("william"))
        self.assertNotIn("Outra.", self.do("faber"))
        self.assertEqual(self.v.avisos, [])

    def test_os_presos_nao_ocupam_o_lugar_do_pedido_seguinte(self):
        self.responder(*[f"Frase {i} trava." for i in range(fala.JUNTAS + 1)])
        self.responder("Outra.")
        self.assertNotIn("Outra.", self.do("faber"))

    def test_duas_travadas_seguidas_bloqueiam_por_um_minuto(self):
        self.responder("Uma trava.")
        self.responder("Duas trava.")
        self.responder("Três.")
        self.assertNotIn("Três.", self.do("william"))
        self.assertAlmostEqual(self.v.locutor.sem_william_ate - time.monotonic(), fala.PAUSA_WILLIAM, delta=10)
        self.assertEqual(len(self.v.avisos), 1)

    def test_uma_resposta_boa_no_meio_zera_a_conta(self):
        for frase in ("Uma trava.", "Boa.", "Duas trava.", "Três."):
            self.responder(frase)
        self.assertIn("Três.", self.do("william"))
        self.assertEqual(self.v.avisos, [])

    def test_se_ja_comecou_a_falar_espera_o_william_como_antes(self):
        self.responder("Uma.", "Duas trava.", esperar=False)
        time.sleep(1)                        # bem mais que o limite do primeiro som
        self.assertEqual(self.do("faber"), [])
        self.preso.set()
        self.v.locutor.esperar()
        self.assertEqual(self.do("faber"), [])

    def test_frase_pronta_nao_troca_a_voz_no_meio(self):
        with tempfile.TemporaryDirectory() as pasta:
            prontas = fala.Prontas(Path(pasta))
            prontas.guardar("Pronto.", "normal", *fala.efeito(tom(), "normal"))
            self.v.locutor.prontas = prontas
            self.responder("Uma trava.", "Pronto.")
        self.assertEqual(self.do("faber"), ["Uma trava.", "Pronto."])

    def test_calar_durante_a_espera_nao_conta_como_travada(self):
        with mock.patch.object(fala, "ESPERA_PRIMEIRO_SOM", 10):
            self.v.locutor.falar("Uma trava.", False, "normal")
            time.sleep(.1)
            self.v.locutor.parar()
            inicio = time.monotonic()
            self.responder("Outra.")
        self.assertLess(time.monotonic() - inicio, 5)
        self.assertEqual(self.do("faber"), [])
        self.assertEqual(self.v.locutor.travadas, 0)


if __name__ == "__main__":
    unittest.main()
