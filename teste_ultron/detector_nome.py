"""
Detector treinado do nome "Ultron": recebe áudio e diz em que instante ouviu o nome.

O QUE FAZ
    1. Transforma o som em números (dois modelos prontos do openWakeWord).
    2. Passa esses números por uma rede pequena, treinada só para o nome "Ultron".
    3. Avisa quando duas notas seguidas passam do limite.

COMO USAR
    Este arquivo é usado pelos outros (treinar_nome.py e comparar_regras.py):
        from detector_nome import DetectorNome
        instante = DetectorNome().quando_ouviu(audio)   # None se não ouviu
    Para criar ou refazer a rede: veja treinar_nome.py.

PERGUNTAS RÁPIDAS
    Precisa de internet ou placa de vídeo?  Não. Roda no processador.
    Ele transcreve a fala?                  Não. Só reconhece o nome; o Whisper transcreve.
    Posso vender?                           Não. Os modelos base do openWakeWord são de uso
                                            não comercial.
"""

from pathlib import Path

import numpy as np
import onnxruntime as ort

TAXA = 16000
PASTA = Path(__file__).parent / "modelos" / "treino"
REDE = PASTA / "ultron.npz"

QUADROS_JANELA = 16      # a rede olha 16 passos de som por vez (cerca de 2 s)
PASSO = 1280             # um passo novo a cada 80 ms
PRIMEIRO_FIM = 79 * 160  # amostra em que termina o primeiro passo
MINIMO = PRIMEIRO_FIM + (QUADROS_JANELA - 1) * PASSO  # áudio que enche uma janela


class Ouvido:
    """Converte áudio em números que descrevem o som (modelos prontos, sem treino)."""

    def __init__(self, nucleos=1):
        opcoes = ort.SessionOptions()
        opcoes.intra_op_num_threads = nucleos
        opcoes.inter_op_num_threads = 1

        def abrir(nome):
            return ort.InferenceSession(str(PASTA / "openwakeword" / nome), opcoes,
                                        providers=["CPUExecutionProvider"])

        self.mel, self.resumo = abrir("melspectrogram.onnx"), abrir("embedding_model.onnx")
        self.entrada_mel = self.mel.get_inputs()[0].name
        self.entrada_resumo = self.resumo.get_inputs()[0].name

    def passos(self, audio):
        """Áudio (-1 a 1, 16 kHz) vira uma linha de 96 números a cada 80 ms."""
        # Os modelos esperam a escala de 16 bits, e não a de -1 a 1.
        x = (np.clip(audio, -1, 1) * 32767).astype(np.float32)[None]
        mel = np.squeeze(self.mel.run(None, {self.entrada_mel: x})[0]) / 10 + 2
        blocos = np.stack([mel[i:i + 76] for i in range(0, len(mel) - 75, 8)])
        saida = self.resumo.run(None, {self.entrada_resumo: blocos[..., None].astype(np.float32)})
        return saida[0].reshape(-1, 96).astype(np.float32)


def janelas(passos):
    """Junta 16 passos seguidos em cada linha, no formato que a rede recebe."""
    n = len(passos) - QUADROS_JANELA + 1
    return np.stack([passos[i:i + QUADROS_JANELA].ravel() for i in range(n)])


def fim_das_janelas(quantas):
    """Instante, em segundos, em que cada janela termina."""
    return (MINIMO + np.arange(quantas) * PASSO) / TAXA


def firmes(notas):
    """Vale a menor de duas notas seguidas: um pico isolado não dispara."""
    return np.minimum(notas, np.concatenate([[0], notas[:-1]]))


def aplicar(rede, x):
    """Calcula a nota de 0 a 1 de cada janela."""
    x = (x - rede["media"]) / rede["escala"]
    camadas = int(rede["camadas"])
    for i in range(camadas):
        x = x @ rede[f"peso{i}"] + rede[f"base{i}"]
        if i < camadas - 1:
            x = np.maximum(x, 0)
    # float64: em float32 as notas altas viram todas 1.0 e o limite não separa mais nada.
    return 1 / (1 + np.exp(-np.clip(x[:, 0].astype(np.float64), -30, 30)))


class DetectorNome:
    """Ouvido + rede treinada."""

    def __init__(self, arquivo=REDE):
        # allow_pickle=False: o arquivo só pode conter números, nunca código.
        with np.load(arquivo, allow_pickle=False) as dados:
            self.rede = {k: dados[k] for k in dados.files}
        self.limite = float(self.rede["limite"])
        self.ouvido = Ouvido()

    def notas(self, audio):
        """Devolve (instantes, notas). O começo ganha silêncio para caber a primeira janela."""
        cheio = np.concatenate([np.zeros(MINIMO, np.float32), audio])
        notas = firmes(aplicar(self.rede, janelas(self.ouvido.passos(cheio))))
        return fim_das_janelas(len(notas)) - MINIMO / TAXA, notas

    def quando_ouviu(self, audio):
        """Segundo em que o nome foi reconhecido, ou None."""
        instantes, notas = self.notas(audio)
        acima = np.flatnonzero(notas >= self.limite)
        return float(instantes[acima[0]]) if len(acima) else None
