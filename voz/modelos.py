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
ESPERA = 4.0  # segundos até a primeira palavra da nuvem
MAXIMO = 300  # tamanho máximo da resposta, em tokens

MODELOS_NUVEM = [
    "nvidia/nemotron-3.5-lightning-30b-a3b",
    "nvidia/nemotron-3.5-super-vl-120b-a12b",
    "qwen/qwen4-35b-a3b",
]
MODELOS_LOCAIS = ["qwen3.5:4b", "qwen3.5:2b"]  # o primeiro é o padrão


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


def nuvem(cliente, chave, modelo, mensagens, espera=ESPERA):
    if not chave:
        raise Falha("sem_chave")
    if not re.fullmatch(r"[\x21-\x7e]+", chave):  # chave colada com acento ou espaço
        raise Falha("chave")
    corpo = {"model": modelo, "messages": mensagens, "stream": True, "max_tokens": MAXIMO,
             "temperature": 0.7, "top_p": 0.95,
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


def local(cliente, modelo, mensagens):
    if "cloud" in modelo.lower():  # o Ollama também oferece modelos que rodam no servidor dele
        raise Falha("sem_modelo")
    corpo = {"model": modelo, "messages": mensagens, "stream": True, "think": False, "keep_alive": "10m",
             "options": {"num_ctx": 4096, "num_predict": MAXIMO, "temperature": 0.7}}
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
