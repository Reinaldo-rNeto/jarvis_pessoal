"""
Pedidos de ação: entende os simples no próprio PC e confere os que o modelo sugere.

O QUE FAZ
    regra_local(texto, catalogo)  entende pedido conhecido (abrir, volume, lembrete) sem modelo nenhum
    conferir(nome, p, catalogo)   aceita só ação da lista, com os parâmetros exatos
    faltou_pedido(frase, resposta, catalogo)  acusa quando o modelo diz que fez e não mandou a ação
    ler_catalogo(arquivo)         lê NOMES e apelidos do janela/config.json; nunca caminhos ou endereços

COMO USAR
    É usado pelo cerebro.py. Os testes ficam em testes.py.

PERGUNTAS RÁPIDAS
    Este arquivo executa algo?  Não. Só devolve {"acao", "parametros"}. Quem valida de novo, confirma e
                                executa é o processo principal da janela, em janela/acoes.js.
    Por que repetir a lista?    Para barrar cedo. O testes.py acusa se ela ficar diferente da janela.
    E concluir ou adiar aviso?  Não entram: dependem do número de um aviso que está na tela.
    E abrir aba, pesquisar, digitar? Também não: só valem para o que você pede, pela janela (janela/tela/navegar.js).
                                Senão, um texto de fora poderia fazer ele abrir um endereço com dados seus.
    E corrigir uma palavra?     Também não: o modelo não pode mudar o que o microfone aprendeu. Só você, pela janela.
"""
import json
import re
import time
import unicodedata
from datetime import datetime, timedelta
from pathlib import Path

from privacidade import simples

CONFIG_DA_JANELA = Path(__file__).resolve().parent.parent / "janela" / "config.json"
GRUPOS = {"programa": "programas", "pasta": "pastas", "site": "sites", "rotina": "rotinas"}
DEZ_ANOS = 10 * 366 * 24 * 60  # em minutos


def _inteiro(minimo, maximo):
    # type() em vez de isinstance: em Python, True também é int
    return lambda v, _: type(v) is int and minimo <= v <= maximo


def _chave(tipo):
    return lambda v, catalogo: isinstance(v, str) and v in catalogo[GRUPOS[tipo]]


def _assunto(v, _):
    """Uma linha só, curta e sem caractere de controle: igual ao que a janela exige."""
    return (isinstance(v, str) and v == v.strip() and 0 < len(v) <= 120
            and not any(unicodedata.category(c)[0] == "C" or c in "\u2028\u2029" for c in v))


# nome: (parâmetros, precisa de confirmação na janela)
ACOES = {
    "abrir_programa": ({"programa": _chave("programa")}, False),
    "abrir_pasta": ({"pasta": _chave("pasta")}, False),
    "abrir_site": ({"site": _chave("site")}, False),
    "volume_aumentar": ({}, False),
    "volume_baixar": ({}, False),
    "volume_definir": ({"nivel": _inteiro(0, 100)}, False),
    "volume_silenciar": ({}, False),
    "midia_tocar": ({}, False),
    "midia_pausar": ({}, False),
    "midia_proxima": ({}, False),
    "midia_anterior": ({}, False),
    "tirar_print": ({}, False),
    # O modelo diz daqui a quantos minutos; a hora exata ("quando") quem calcula é o conferir()
    "anotar_lembrete": ({"texto": _assunto, "em_minutos": _inteiro(1, DEZ_ANOS - 1)}, False),
    "guardar_preferencia": ({"texto": _assunto}, False),
    "esquecer_preferencia": ({"texto": _assunto}, True),
    "rodar_rotina": ({"rotina": _chave("rotina")}, False),
    "fechar_programa": ({"programa": _chave("programa")}, True),
    "bloquear_tela": ({}, True),
    "suspender": ({}, True),
}


def conferir(nome, parametros, catalogo, agora=time.time):
    """Devolve o pedido pronto para a janela, ou None se algo não bater."""
    if not isinstance(nome, str) or nome not in ACOES or not isinstance(parametros, dict):
        return None
    regras, confirma = ACOES[nome]
    if set(parametros) != set(regras) or not all(regras[k](v, catalogo) for k, v in parametros.items()):
        return None
    prontos = dict(parametros)
    if nome == "anotar_lembrete":
        prontos["quando"] = int((agora() + prontos.pop("em_minutos") * 60) * 1000)
    return {"acao": nome, "parametros": prontos, "confirmar": confirma}


def ler_catalogo(arquivo=CONFIG_DA_JANELA):
    """{grupo: {id: [nome, apelidos...]}}. Sem o config.json, devolve tudo vazio."""
    try:
        dados = json.loads(arquivo.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        dados = {}
    return {g: {id_: [i.get("nome", id_), *i.get("apelidos", []), *i.get("frases", [])]
                for id_, i in dados.get(g, {}).items()} for g in GRUPOS.values()}


def lista_para_o_modelo(catalogo, nuvem):
    """Texto com as ações. Para a nuvem vão só os programas: nome de pasta, site ou rotina pode ser pessoal."""
    ids = {t: ", ".join(catalogo[g]) for t, g in GRUPOS.items() if catalogo[g] and (t == "programa" or not nuvem)}
    exemplos = {"nivel": "0 a 100", "texto": "assunto curto", "em_minutos": "minutos a partir de agora", **ids}
    linhas = []
    for nome, (regras, _) in ACOES.items():
        if all(k in exemplos for k in regras):
            linhas.append(nome + "".join(f" | {k}: {exemplos[k]}" for k in regras))
    return "\n".join(linhas)


# ---- Regra local: frases inteiras, no mesmo espírito do janela/tela/entender.js ----
FRASES = [
    ("volume_aumentar", r"(aument|sob)\w* (o )?(volume|som)", "Aumentando."),
    ("volume_baixar", r"(abaix|baix|diminu|reduz)\w* (o )?(volume|som)", "Baixando."),
    ("volume_silenciar", r"(silenci\w*|mut(a|e|ar))( o (som|volume|pc))?|(tir|deslig|cort)\w* o (som|volume)", "Silêncio."),
    ("midia_tocar", r"play|(toc|continu|despaus)\w* (a |o )?(musica|som|video)", "Tocando."),
    ("midia_pausar", r"paus\w*( (a |o )?(musica|som|video))?|para (a |o )?(musica|som|video)", "Pausando."),
    ("midia_proxima", r"(proxim[ao]|pul(a|e|ar)( (a|essa|esta))?)( (musica|faixa))|passa\w* (a|de|essa) (musica|faixa)", "Próxima."),
    ("midia_anterior", r"(musica|faixa) anterior|volt\w* (a |uma )?(musica|faixa)( anterior)?", "Voltando."),
    ("tirar_print", r"((tir|faz|bat)\w* )?(um |uma |o )?(print|captura|screenshot)( (da|de) tela)?", "Tirando o print."),
    ("bloquear_tela", r"bloque\w* (a |o )?(tela|pc|computador|notebook)", "Bloquear a tela?"),
    ("suspender", r"suspend\w*( o (pc|computador|notebook))?", "Suspender o PC?"),
]
VOLUME = re.compile(r"(?:(?:coloc|bot|poe|deix|defin|aument|sob|abaix|baix|diminu)\w* )?(?:o )?(?:volume|som)\D{0,12}?(\d{1,4}) ?%?")
# Nível dito em palavras. "Pela metade" fica de fora: depende do volume atual, que aqui ninguém sabe.
VOLUME_FALADO = [
    (50, re.compile(r"(?:(?:coloc|bot|poe|deix|defin)\w* )?(?:o )?(?:volume|som) (?:na metade|no meio)")),
    (100, re.compile(r"(?:(?:coloc|bot|poe|deix|defin|aument|sob)\w* )?(?:o )?(?:volume|som) (?:no|ao|ate o) maximo")),
]
ABRIR_FECHAR = re.compile(r"(?:(abr[aei]\w*|inici[ae]\w*)|(?:fech|encerr)\w*)\s+(?:(?:o|a|os|as|um|uma)\s+)?(?:(programa|aplicativo|app|pasta|site)\s+(?:d[oae]s?\s+)?)?(.+)")
GENTILEZA = re.compile(r"[\s,.!?]*(?:\b(?:por favor|pra mim|para mim|agora)\b[\s,.!?]*)*$")
LEMBRAR = re.compile(r"(?:me )?lembr\w+\s+(.+)")
EM_TEMPO = re.compile(r"(?:em|daqui a)\s+(\d{1,4}|um|uma|meia)\s*(minutos?|min|horas?|h)(?!\w)")
AS_HORAS = re.compile(r"(?:(amanha|hoje)\s+)?(?:as|a)\s+(\d{1,2})(?:(?::|h)(\d{2})|h| horas)?(?!\w)(?:\s+(amanha|hoje))?")


def _lembrete(original, texto, catalogo, agora):
    m = LEMBRAR.fullmatch(texto)
    if not m:
        return None
    # simples() mantém o tamanho do texto já composto, então as posições valem no original
    achado = EM_TEMPO.search(texto)
    if achado:
        n = {"um": 1, "uma": 1, "meia": 0.5}.get(achado[1]) or int(achado[1])
        minutos = int(n * (60 if achado[2].startswith("h") else 1))
    else:
        achado = AS_HORAS.search(texto)
        if not achado or int(achado[2]) > 23 or int(achado[3] or 0) > 59:
            return None
        hoje = datetime.fromtimestamp(agora())
        alvo = hoje.replace(hour=int(achado[2]), minute=int(achado[3] or 0), second=0, microsecond=0)
        dia = achado[1] or achado[4]
        if dia == "amanha":
            alvo += timedelta(days=1)
        elif alvo <= hoje:
            return None  # a hora já passou: melhor o modelo perguntar do que adivinhar o dia
        minutos = round((alvo - hoje).total_seconds() / 60)
    sobra = original[m.start(1):achado.start()] + " " + original[achado.end():]
    assunto = re.sub(r"^(?:de|da|do|que|para|pra)\s+", "", " ".join(sobra.split()).strip(" ,.!?"), flags=re.I)
    return conferir("anotar_lembrete", {"texto": assunto, "em_minutos": minutos}, catalogo, agora)


def regra_local(frase, catalogo, agora=time.time):
    """(resposta, pedido) quando entende sozinho; None quando precisa do modelo."""
    original = unicodedata.normalize("NFC", " ".join(frase.split()))
    original = re.sub(r"^ultron[ ,]*", "", original, flags=re.I)
    texto = simples(original)
    if len(texto) != len(original):  # letra rara que muda de tamanho: não arrisca cortar errado
        return None
    if re.search(r"\b(deslig\w*|reinici\w*)\b.*\b(pc|computador|maquina|notebook)\b", texto):
        return "Desligar e reiniciar eu não faço.", None
    lembrete = _lembrete(original.rstrip(" .!?"), texto.rstrip(" .!?"), catalogo, agora)
    if lembrete:
        return "Lembrete anotado.", lembrete
    texto = GENTILEZA.sub("", texto)

    v = VOLUME.fullmatch(texto)
    if v:
        pedido = conferir("volume_definir", {"nivel": int(v[1])}, catalogo)
        return (f"Volume em {v[1]}.", pedido) if pedido else ("O volume vai de 0 a 100.", None)
    for nivel, padrao in VOLUME_FALADO:
        if padrao.fullmatch(texto):
            return f"Volume em {nivel}.", conferir("volume_definir", {"nivel": nivel}, catalogo)
    for nome, padrao, resposta in FRASES:
        if re.fullmatch(padrao, texto):
            return resposta, conferir(nome, {}, catalogo)

    for id_, nomes in catalogo["rotinas"].items():
        if texto in map(simples, nomes):
            return f"Rodando {nomes[0]}.", conferir("rodar_rotina", {"rotina": id_}, catalogo)

    m = ABRIR_FECHAR.fullmatch(texto)
    if not m:
        return None
    abrir, alvo = bool(m[1]), m[3]
    tipo = {"aplicativo": "programa", "app": "programa"}.get(m[2], m[2])
    tipos = [tipo] if abrir and tipo else ["programa", "pasta", "site"] if abrir else ["programa"]
    achados = [(t, id_, nomes[0]) for t in tipos for id_, nomes in catalogo[GRUPOS[t]].items()
               if alvo in map(simples, [id_, *nomes])]
    if len(achados) > 1:
        return "Qual deles: " + " ou ".join(f"{t} {n}" for t, _, n in achados) + "?", None
    if not achados:
        return None
    t, id_, nome = achados[0]
    return (f"Abrindo {nome}." if abrir else f"Fechar {nome}?",
            conferir(f"{'abrir' if abrir else 'fechar'}_{t}", {t: id_}, catalogo))


# ---- Confirmação falsa: o modelo diz "ajustei o volume" sem mandar a linha ACAO ----
# Começo de pedido, com ou sem "Ultron", "você pode"...
CHAMADO = r"(?:(?:ultron|por favor|agora|voce|pode|poderia|consegue)\W+)*"
FIM_DE_VERBO = r"(?:a|e|i|ar|er|ir|ia|ie)?"
# (verbos, alvos): o alvo precisa vir logo depois, com até 3 palavras no meio
PEDIDOS = [
    ("ajust|defin|coloc|coloqu|bot|poe|deix|aument|sob|sub|abaix|baix|diminu|reduz|silenci|mut|mud|cort|lig|deslig|paus|toc|toqu"
     "|continu|pul|abr|inici|fech|encerr|bloque|suspend|rod",
     "volume|som|musica|faixa|video|tela|pc|computador|notebook|programa|aplicativo|app|pasta|site|rotina"),
    ("tir|faz|bat", "print|captura|screenshot"),
    ("pass|volt", "musica|faixa"),
]
LEMBRETE = re.compile(CHAMADO + r"(?:me lembr\w*|anot(?:a|e|ar)) .+")
AFIRMA = re.compile(r"\b(?:ajust|defin|coloqu|coloc|deix|aument|abaix|baix|diminu|reduz|silenci|mut|mud|paus|toqu|toc|pul|pass|volt"
                    r"|abr|inici|fech|encerr|bloque|suspend|rod|tir|anot|agend|salv)(?:ei|i|ad[oa]|id[oa]|[aei]ndo)\b"
                    r"|\b(?:pronto|feito|aberto)\b")


def faltou_pedido(frase, resposta, catalogo):
    """True quando a frase pede ação no PC e a resposta, que veio sem ação, não é recusa nem pergunta.

    Não confia só no jeito de o modelo confirmar: ele varia muito ("ajustei", "volume em 50%").
    """
    texto = simples(" ".join(frase.split()))
    nomes = [re.escape(simples(n)) for grupo in catalogo.values() for lista in grupo.values() for n in lista]
    pediu = LEMBRETE.fullmatch(texto)
    for i, (verbos, alvos) in enumerate(PEDIDOS):
        if i == 0:  # abrir e fechar também valem para os nomes do config.json
            alvos = "|".join([alvos, *nomes])
        pediu = pediu or re.match(rf"{CHAMADO}(?:{verbos}){FIM_DE_VERBO}(?:\W+\w+){{0,3}}?\W+(?:{alvos})\b", texto)
    if not pediu:
        return False
    dito = simples(resposta)
    recusou_ou_perguntou = "?" in dito or re.search(r"\bnao\b", dito)
    return not recusou_ou_perguntou or bool(AFIRMA.search(dito))
