"""
Conversa com os modelos: o da nuvem (NVIDIA) e o local (Ollama).

O QUE FAZ
    nuvem(...) e local(...) recebem as mensagens e entregam a resposta aos pedaços, conforme ela chega.
    Se algo der errado, levantam Falha com um motivo curto. Quem decide o que fazer é o cerebro.py.

COMO USAR
    É usado pelo cerebro.py e pelo comparar.py.

PERGUNTAS RÁPIDAS
    Onde fica a chave?         Só em voz/.env, que o git ignora. Ela nunca aparece em mensagem de erro.
    O que vai para a NVIDIA?   O que o cerebro.py mandar, já filtrado. Pelos termos do plano grátis, ela pode
                               usar as conversas para melhorar os produtos dela, e o uso é só de teste.
    O modelo local usa a internet? Não. O endereço é fixo neste PC, e modelo com "cloud" no nome é recusado.
    Como sai da placa?         Sozinho, 10 minutos depois do último uso, ou antes, com um jogo aberto (ver folga.py).
    Quanto espera a nuvem?     4 segundos pela primeira palavra (ESPERA). Depois disso, vale o modelo local.
"""
import json
import re
import time
from pathlib import Path

import httpx

PASTA = Path(__file__).resolve().parent
NVIDIA = "https://integrate.api.nvidia.com/v1/chat/completions"
OLLAMA = "http://127.0.0.1:11434/api/chat"
OLLAMA_CARREGADOS = "http://127.0.0.1:11434/api/ps"
OLLAMA_SOLTAR = "http://127.0.0.1:11434/api/generate"  # sem texto e com keep_alive 0, só descarrega
ESPERA = 4.0  # segundos até a primeira palavra da nuvem
MAXIMO = 300  # tamanho máximo da resposta, em tokens

MODELOS_NUVEM = [
    "nvidia/nemotron-3.5-lightning-30b-a3b",
    "nvidia/nemotron-3.5-super-vl-120b-a12b",
    "qwen/qwen4-35b-a3b",
]
MODELOS_LOCAIS = ["qwen3.5:4b", "qwen3.5:2b"]  # o primeiro é o padrão
TEMPERATURA = 0.7  # quanto a resposta varia; nas notícias o cérebro pede menos, para inventar menos


class Falha(Exception):
    """motivo: sem_chave, chave, cota, internet, demora, ollama, sem_modelo ou erro."""

    def __init__(self, motivo):
        super().__init__(motivo)
        self.motivo = motivo


def ler_env(arquivo=PASTA / ".env"):
    """Lê NOME=valor. Só deste arquivo: variável solta do Windows não entra."""
    if not arquivo.exists():
        return {}
    pares = (l.split("=", 1) for l in arquivo.read_text(encoding="utf-8-sig").splitlines()
             if "=" in l and not l.lstrip().startswith("#"))
    return {k.strip(): v.strip().strip("\"'") for k, v in pares}


def nuvem(cliente, chave, modelo, mensagens, espera=ESPERA, temperatura=TEMPERATURA):
    if not chave:
        raise Falha("sem_chave")
    if not re.fullmatch(r"[\x21-\x7e]+", chave):  # chave colada com acento ou espaço
        raise Falha("chave")
    corpo = {"model": modelo, "messages": mensagens, "stream": True, "max_tokens": MAXIMO,
             "temperature": temperatura, "top_p": 0.95,
             "chat_template_kwargs": {"enable_thinking": False}}  # sem raciocínio: responde mais rápido
    inicio, falou = time.monotonic(), False
    try:
        with cliente.stream("POST", NVIDIA, json=corpo, timeout=espera,
                            headers={"Authorization": f"Bearer {chave}"}) as r:
            if r.status_code != 200:  # 202 quer dizer "na fila"
                raise Falha({401: "chave", 403: "chave", 402: "cota", 429: "cota", 202: "demora"}.get(r.status_code, "erro"))
            for linha in r.iter_lines():
                if not falou and time.monotonic() - inicio > espera:
                    raise Falha("demora")
                if not linha.startswith("data:"):
                    continue
                dado = linha[5:].strip()
                if dado == "[DONE]":
                    break
                opcoes = json.loads(dado).get("choices") or [{}]
                pedaco = (opcoes[0].get("delta") or {}).get("content")
                if pedaco:
                    falou = True
                    yield pedaco
    except httpx.TimeoutException:
        raise Falha("demora") from None
    except httpx.TransportError:
        raise Falha("internet") from None
    except (ValueError, AttributeError, TypeError, KeyError):
        raise Falha("erro") from None
    if not falou:
        raise Falha("erro")


def local(cliente, modelo, mensagens, temperatura=TEMPERATURA):
    if "cloud" in modelo.lower():  # o Ollama também oferece modelos que rodam no servidor dele
        raise Falha("sem_modelo")
    corpo = {"model": modelo, "messages": mensagens, "stream": True, "think": False, "keep_alive": "10m",
             "options": {"num_ctx": 4096, "num_predict": MAXIMO, "temperature": temperatura}}
    falou = False
    try:
        # Espera longa: na primeira vez ele ainda carrega o modelo na placa de vídeo
        with cliente.stream("POST", OLLAMA, json=corpo, timeout=httpx.Timeout(120, connect=2)) as r:
            if r.status_code != 200:
                raise Falha("sem_modelo" if r.status_code == 404 else "erro")
            for linha in r.iter_lines():
                if not linha:
                    continue
                parte = json.loads(linha)
                if parte.get("error"):
                    raise Falha("erro")
                pedaco = (parte.get("message") or {}).get("content")
                if pedaco:
                    falou = True
                    yield pedaco
    except httpx.TransportError:
        raise Falha("ollama") from None
    except (ValueError, AttributeError, TypeError):
        raise Falha("erro") from None
    if not falou:
        raise Falha("erro")


def carregados(cliente, nomes):
    """Quais destes modelos estão na memória agora. Com o Ollama fechado, nenhum."""
    try:
        r = cliente.get(OLLAMA_CARREGADOS, timeout=3)
        na_memoria = {m.get("name") for m in r.json().get("models") or []}
    except (httpx.HTTPError, ValueError, AttributeError, TypeError):
        return []
    return [n for n in dict.fromkeys(nomes) if n in na_memoria]


def soltar(cliente, nomes):
    """Tira estes modelos da memória. Confere antes, porque pedir para soltar um que está fora poderia carregá-lo."""
    for nome in carregados(cliente, nomes):
        try:
            cliente.post(OLLAMA_SOLTAR, json={"model": nome, "keep_alive": 0, "stream": False}, timeout=10)
        except httpx.HTTPError:
            pass  # ele sai sozinho depois de 10 minutos
