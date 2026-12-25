"""
Testes do vigia do nome, sem abrir o microfone de verdade e sem carregar o Whisper.

O QUE FAZ
    Entrega sons inventados, volta por volta, e confere quando ele chama a janela, o que manda transcrever e o que ignora.

COMO USAR (dentro da pasta voz)
    .venv\\Scripts\\python testes_nome.py

PERGUNTAS RÁPIDAS
    Ele me ouve durante o teste? Não. O microfone daqui é de mentira.
    Como testo com a minha voz?  .venv\\Scripts\\python nome.py
"""
import time
import unittest
from types import SimpleNamespace

import numpy as np

import nome
from nome import TAXA, separar

VOLTA = int(nome.INTERVALO * TAXA)


def falas(som):
    """Aqui, fala é o que tem som. Um silêncio de 0,2 s separa duas falas."""
    com_som = np.flatnonzero(som)
    if not len(com_som):
        return []
    cortes = np.flatnonzero(np.diff(com_som) > 0.2 * TAXA)
    inicios, fins = [com_som[0], *com_som[cortes + 1]], [*com_som[cortes], com_som[-1]]
    return [(int(a), int(b) + 1) for a, b in zip(inicios, fins)]


class DetectorFalso:
    """O nome é o som com valor 0.5."""

    def __init__(self):
        self.solto = 0

    def procurar(self, som, inicio):
        onde = np.flatnonzero(som == 0.5)
        return inicio + int(onde[-1]) if len(onde) else None

    def soltar(self):
        self.solto += 1

    def preparar(self): pass
    def sem_fala(self): pass
    def limpar(self): pass


class Cena:
    """Um vigia sem linha própria: cada volta entrega um pedaço de som e chama o passo()."""

    def __init__(self, texto=("Ultron, abre o Spotify.", True)):
        self.avisos, self.transcritos, self.texto = [], [], texto
        self.ele_fala = self.botao = False
        escritor = SimpleNamespace(preparar=lambda: None, soltar=lambda: None, escrever=self.escrever)
        self.v = nome.Vigia(lambda tipo, **d: self.avisos.append((tipo, d)), lambda: self.ele_fala, lambda: self.botao,
                            escritor, DetectorFalso(), falas=falas, tela_cheia=lambda: False)

    def escrever(self, som, dicas=()):
        self.transcritos.append(som)
        if isinstance(self.texto, Exception):
            raise self.texto
        return self.texto

    def som(self, segundos, valor=0.1):
        for _ in range(round(segundos / nome.INTERVALO)):
            self.v.memoria.receber(np.full(VOLTA, valor, np.float32))
            self.v.passo()
        return self

    def nome(self):
        return self.som(0.5, 0.5)

    def silencio(self, segundos=1.5):
        return self.som(segundos, 0)

    def tipos(self):
        return [t for t, _ in self.avisos]


class Separar(unittest.TestCase):
    def test_pedido_em_qualquer_ponto_da_frase(self):
        casos = {
            "Ultron, abre o Spotify.": ("abre o Spotify.", ""),
            "Abre o meu e-mail, Ultron.": ("Abre o meu e-mail.", ""),
            "Eu queria saber, Ultron, se vai chover amanhã.": ("Eu queria saber se vai chover amanhã.", ""),
            "Preciso fazer uma planilha nova. Ultron.": ("Preciso fazer uma planilha nova.", ""),
            "Ultron. Abre o Spotify.": ("Abre o Spotify.", ""),
            "O deploy deu erro de novo. Ultron, o que eu faço?": ("o que eu faço?", "O deploy deu erro de novo."),
            "Ultron... Ultron, tira um print.": ("tira um print.", ""),
            "Tira um print da tela, o tron.": ("Tira um print da tela.", ""),
            "Bom dia, ultron! Tudo bem?": ("Bom dia! Tudo bem?", ""),
        }
        for texto, (pedido, assunto) in casos.items():
            with self.subTest(texto):
                self.assertEqual(separar(texto), (pedido, assunto, "chamou"))

    def test_so_o_nome_citado_ou_ausente(self):
        self.assertEqual(separar("Ultron."), ("", "", "chamou"))
        self.assertEqual(separar("Acho que o Ultron consegue resolver isso."), ("", "", "citou"))
        self.assertEqual(separar("Esse celular é ultra rápido."), ("Esse celular é ultra rápido.", "", None))
        self.assertIsNone(separar("O trono do rei é de ouro.")[2])
        self.assertEqual(separar("O Ultron é bom. Ultron, abre o Spotify.")[0], "abre o Spotify.")


class Memoria(unittest.TestCase):
    def test_guarda_so_os_ultimos_segundos_e_na_ordem(self):
        m = nome.Memoria(1)
        for i in range(5):
            m.receber(np.full(7000, i, np.float32))
        inicio, som = m.trecho(0)
        self.assertEqual((inicio, len(som), len(m.som)), (35000 - TAXA, TAXA, TAXA))
        self.assertEqual(som.tolist(), sorted(som.tolist()))
        self.assertEqual((som[0], som[-1]), (2, 4))
        m.apagar()
        self.assertFalse(m.trecho(0)[1].any())


class Chamar(unittest.TestCase):
    def test_avisa_na_hora_e_entrega_o_pedido_quando_voce_termina(self):
        c = Cena().silencio(1).nome()
        self.assertEqual(c.avisos, [("chamou", {"conversa": False})])
        c.som(1.5)
        self.assertEqual(len(c.avisos), 1)  # ainda falando
        c.silencio()
        self.assertEqual(c.avisos[1:], [("pediu", {"valor": "abre o Spotify.", "contexto": "", "certo": True})])

    def test_o_que_foi_dito_antes_vai_junto_mas_so_o_mesmo_assunto(self):
        c = Cena().som(2).silencio(4).som(3).silencio(1).som(1).nome().silencio()
        self.assertAlmostEqual(len(c.transcritos[0]) / TAXA, 3 + 1 + 1 + 0.5 + 2 * nome.FOLGA, delta=0.3)

    def test_o_mesmo_nome_nao_chama_duas_vezes(self):
        c = Cena().nome().silencio(6)
        self.assertEqual(c.tipos(), ["chamou", "pediu"])

    def test_sem_o_nome_nada_e_transcrito(self):
        c = Cena().som(20).silencio(3)
        self.assertEqual((c.avisos, c.transcritos), ([], []))

    def test_modelo_maior_nao_viu_o_nome_espera_o_enter(self):
        c = Cena(("Esse celular é ultra rápido.", True)).nome().silencio()
        self.assertEqual(c.avisos[-1], ("pediu", {"valor": "Esse celular é ultra rápido.", "contexto": "", "certo": False}))

    def test_so_o_nome_espera_o_pedido_sem_perder_o_comeco(self):
        c = Cena(("Ultron.", True)).nome().silencio(1.5)
        self.assertEqual(c.avisos[-1][1]["valor"], "")
        c.texto = ("Abre o Spotify.", True)
        c.som(1).silencio()
        self.assertEqual(c.tipos()[2:], ["chamou", "pediu"])
        self.assertEqual(c.avisos[-1][1], {"valor": "Abre o Spotify.", "contexto": "", "certo": True})

    def test_citar_nao_abre_conversa(self):
        c = Cena(("Acho que o Ultron consegue.", True)).nome().silencio()
        self.assertEqual(c.avisos[-1][1]["valor"], "")
        c.som(1).silencio()
        self.assertEqual(len(c.avisos), 2)

    def test_quem_nao_para_de_falar_tem_limite(self):
        c = Cena().nome().som(25)
        self.assertEqual(c.tipos(), ["chamou", "pediu"])
        self.assertLess(len(c.transcritos[0]) / TAXA, 22)

    def test_erro_ao_transcrever_vira_uma_frase_e_ele_continua(self):
        c = Cena(RuntimeError("x")).nome().silencio()
        self.assertIn("RuntimeError", c.avisos[-1][1]["erro"])
        c.texto = ("Ultron, tira um print.", True)
        c.nome().silencio()
        self.assertEqual(c.avisos[-1][1]["valor"], "tira um print.")


class Conversa(unittest.TestCase):
    def test_depois_da_resposta_ouve_sem_o_nome(self):
        c = Cena(("E amanhã?", True))
        c.v.conversar()
        c.silencio(2).som(1).silencio()
        self.assertEqual(c.avisos, [("chamou", {"conversa": True}), ("pediu", {"valor": "E amanhã?", "contexto": "", "certo": True})])

    def test_ninguem_falou_desiste(self):
        c = Cena()
        c.v.conversar()
        c.silencio(7)
        self.assertEqual(c.avisos, [])
        c.silencio(3).som(2)  # passou do prazo: volta a precisar do nome
        self.assertEqual(c.tipos(), ["desistiu"])

    def test_calar_encerra_a_conversa(self):
        c = Cena()
        c.v.conversar()
        c.silencio(1)
        c.v.encerrar_conversa()
        c.som(2).silencio()
        self.assertEqual(c.avisos, [])


class EleFalando(unittest.TestCase):
    def test_a_propria_voz_e_o_nome_sozinho_nao_contam(self):
        c = Cena(("Ultron, abre o Spotify.", True))
        c.ele_fala = True
        c.som(3).nome().som(3)
        self.assertEqual(c.avisos, [])
        c.ele_fala = False
        c.silencio(3)  # o que ele disse não é olhado depois
        self.assertEqual(c.avisos, [])

    def test_ultron_para(self):
        c = Cena(("Ultron, para.", True))
        c.ele_fala = True
        c.som(1).nome()
        self.assertEqual(c.tipos(), ["parou"])

    def test_botao_em_uso_suspende(self):
        c = Cena()
        c.botao = True
        c.nome().silencio()
        c.botao = False
        c.silencio(3)
        self.assertEqual(c.avisos, [])


class Microfone(unittest.TestCase):
    def ligar(self, **opcoes):
        self.avisos, self.fechados = [], []
        microfone = SimpleNamespace(close=lambda: self.fechados.append(1))
        v = nome.Vigia(lambda tipo, **d: self.avisos.append((tipo, d)), escritor=SimpleNamespace(preparar=lambda: None, soltar=lambda: None),
                       detector=DetectorFalso(), falas=falas, **{"abrir": lambda receber: microfone, "tela_cheia": lambda: False, **opcoes})
        self.addCleanup(v.desligar)
        v.ligar()
        return v

    def esperar(self, valor, segundos=5):
        fim = time.monotonic() + segundos
        while time.monotonic() < fim:
            if any(d.get("valor") == valor for _, d in list(self.avisos)):
                return
            time.sleep(0.01)
        raise AssertionError(f"não ficou {valor}: {self.avisos}")

    def test_trocar_o_microfone_reabre_sem_desligar(self):
        abertos = []

        def abrir(receber):
            abertos.append(1)
            return SimpleNamespace(close=lambda: self.fechados.append(1))
        v = self.ligar(abrir=abrir)
        self.esperar("ligada")
        v.reabrir()
        fim = time.monotonic() + 5
        while len(abertos) < 2 and time.monotonic() < fim:
            time.sleep(0.01)
        self.assertEqual((len(abertos), self.fechados), (2, [1]))
        self.assertNotIn("desligada", [d.get("valor") for _, d in self.avisos])

    def test_liga_e_desliga_fechando_o_microfone(self):
        v = self.ligar()
        self.esperar("ligada")
        v.memoria.receber(np.ones(100))
        v.ligar(["Docker"])  # ligar de novo só troca as dicas
        self.assertEqual(v.dicas, ["Docker"])
        v.desligar()
        self.assertEqual((self.fechados, self.avisos[-1][1]["valor"], v.memoria.som.any()), ([1], "desligada", False))

    def test_sem_microfone_avisa_uma_vez(self):
        def sem(_receber):
            raise OSError("ocupado")
        self.ligar(abrir=sem)
        self.esperar("falhou")
        time.sleep(0.6)
        self.assertEqual(len(self.avisos), 1)
        self.assertIn("microfone", self.avisos[0][1]["motivo"])

    def test_microfone_que_emudece_e_fechado(self):
        antes, nome.MUDO = nome.MUDO, 0.5
        self.addCleanup(setattr, nome, "MUDO", antes)
        self.ligar()
        self.esperar("falhou")
        self.assertEqual(self.fechados, [1])

    def test_jogo_em_tela_cheia_pausa_e_depois_volta(self):
        antes, nome.OLHAR_A_TELA = nome.OLHAR_A_TELA, 0
        self.addCleanup(setattr, nome, "OLHAR_A_TELA", antes)
        jogo = [False]
        v = self.ligar(tela_cheia=lambda: jogo[0])
        self.esperar("ligada")
        jogo[0] = True
        self.esperar("pausada")
        self.assertEqual((self.fechados, v.detector.solto), ([1], 1))
        self.avisos.clear()
        jogo[0] = False
        self.esperar("ligada")


class Detector(unittest.TestCase):
    def modelo(self, falhar=False):
        def transcribe(som, **_):
            if falhar:
                raise RuntimeError("sem memória")
            fim = 1.0 if som[0] else None
            return [SimpleNamespace(words=[SimpleNamespace(word=" Ultron,", end=fim)] if fim else [])], None
        return SimpleNamespace(transcribe=transcribe)

    def test_vale_na_segunda_vez_mesmo_com_uma_falha_no_meio(self):
        d = nome.DetectorWhisper(lambda *_: self.modelo())
        com, sem = np.ones(2 * TAXA), np.zeros(2 * TAXA)
        passo = TAXA // 4
        self.assertIsNone(d.procurar(com, 0))
        self.assertIsNone(d.procurar(sem, passo))
        self.assertEqual(d.procurar(com, 2 * passo), 2 * passo + TAXA)
        d.limpar()
        self.assertIsNone(d.procurar(com, 0))
        for i in range(3):
            d.sem_fala()
        self.assertIsNone(d.procurar(com, passo))  # longe demais da primeira vez

    def test_placa_cheia_vai_para_o_processador(self):
        usados = []

        def carregar(aparelho, qual):
            usados.append((aparelho, qual))
            return self.modelo(falhar=aparelho == "cuda")

        self.assertIsNone(nome.DetectorWhisper(carregar).procurar(np.ones(TAXA), 0))
        self.assertEqual(usados, [("cuda", "small"), ("cpu", "small")])


if __name__ == "__main__":
    unittest.main()
