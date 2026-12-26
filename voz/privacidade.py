"""
Filtro de privacidade: decide, neste PC, se um texto pode ir para a nuvem.

O QUE FAZ
    motivo(texto, nomes) devolve o assunto que prende o texto no PC ("saúde", "dinheiro"...)
    ou None, se ele pode sair. Não guarda nem registra nada.
    motivo_de_busca(texto, nomes) faz o mesmo com um assunto que vai ao Google Notícias.

COMO USAR (dentro da pasta voz)
    .venv\\Scripts\\python privacidade.py "quanto eu devo no cartão?"

PERGUNTAS RÁPIDAS
    E na dúvida?              Fica no PC. Por isso ele às vezes segura pedido inofensivo,
                              como "quem foi Santos Dumont?" (parece nome de pessoa).
    Usa inteligência artificial? Não. São listas de palavras e formatos: o resultado é sempre o mesmo.
    Pega tudo?                Não existe filtro perfeito. Assunto pessoal dito sem nenhuma palavra
                              da lista passa. Ponha seus nomes e clientes no privado.txt.
    O que é o privado.txt?    Uma lista só sua, fora do git: um nome ou palavra por linha.
    E um nome escrito errado? Também fica no PC, se for parecido: a transcrição da voz erra a grafia. Nome de até
                              3 letras precisa estar igual. Um nome trocado por palavra bem diferente ainda escapa.
"""
import re
import sys
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

PASTA = Path(__file__).resolve().parent


def simples(texto):
    """Minúsculas e sem acento, para comparar."""
    sem = unicodedata.normalize("NFD", texto)
    return "".join(c for c in sem if not unicodedata.combining(c)).lower()


# Cada assunto e os começos de palavra que o denunciam (já sem acento).
# "conta" só escapa em "me conta..." (verbo contar); em qualquer outro lugar é tratada como dinheiro.
ASSUNTOS = {
    "senha": r"senhas?|password|pin|tokens?|credencia\w*|chaves?|codigo de (acesso|verificacao|seguranca)|login|2fa|autenticador",
    "documento": r"cpf|cnpj|rg|cnh|passaporte|documentos?|identidade|certidao|titulo de eleitor|contratos?|assinatura",
    "dinheiro": r"dinheiro|grana|reais|real|r\$|pix|bancos?|bancari\w*|contas|(?<!\bme )conta|boletos?|cartao|cartoes|fatura\w*|salario\w*|divida\w*|dev(o|endo|e)|pag(o|a|ar|uei|ou|amento\w*)|receb(i|er|eu|o)|emprest\w*|investi\w*|poupanca|imposto\w*|aluguel|orcamento\w*|gast(o|os|ei|ar|ando)|comprei|vend(i|a|as)|saldo|renda|parcela\w*|juros|nubank|itau|bradesco|santander",
    "saúde": r"saude|remedio\w*|medic\w*|hospital|doente|doenca\w*|dor(es)?|doendo|exame\w*|consulta\w*|terapi\w*|psicolog\w*|psiquiatr\w*|ansi(edade|oso|osa)|depress\w*|deprimid\w*|febre|sintoma\w*|gravid\w*|cirurgia\w*|diagnostic\w*|pressao alta|diabet\w*|alergi\w*|tristeza|triste|luto|chor(o|ar|ei|ando)|morr\w*|suicid\w*|me matar|panico|dormi\w*|insonia|cansad\w*|peso|dieta|bebi|beb(er|endo) demais|drogas?",
    "cliente": r"clientes?|proposta\w*|leads?|prospec\w*|fornecedor\w*|processo judicial|advogad\w*",
    "vault": r"vault|obsidian|notas?|anotac\w*|anotei|diario|segundo cerebro|second brain|agenda|compromisso\w*|reunia\w*|reuniao|preferencia\w*",
    "pessoa": r"mae|pai|pais|irma|irmao\w*|filh\w*|espos\w*|marido|mulher|namorad\w*|noiv\w*|ex|chefe|amig\w*|colega\w*|vizinh\w*|avo|avos|ti[oa]|prim[oa]|famili\w*|sogr\w*|cunhad\w*",
    "contato": r"telefone|celular dele|celular dela|whatsapp|e-?mails?|endereco|rua|avenida|moro|mora em|cep",
}
PADROES = {assunto: re.compile(rf"(?<!\w)(?:{palavras})(?!\w)") for assunto, palavras in ASSUNTOS.items()}

# Formatos que denunciam dado pessoal mesmo sem palavra nenhuma por perto.
FORMATOS = [
    ("contato", re.compile(r"\S+@\S+")),
    ("contato", re.compile(r"(?i)\b(?:https?://|www\.)\S+")),  # link pode levar chave ou nome dentro
    ("documento", re.compile(r"(?:\d[ .\-/()]*){6,}")),  # CPF, telefone, cartão, código
    ("senha", re.compile(r"(?=\S*\d)(?=\S*[A-Za-z])[A-Za-z0-9_\-+/=]{14,}")),  # cara de chave ou token
    ("arquivo", re.compile(r"(?i)\b[a-z]:[\\/]|\\\\\w")),  # caminho deste PC
]

# Nomes comuns: a transcrição da voz pode vir sem maiúscula.
NOMES_COMUNS = set("""
ana maria joao jose antonio francisco carlos paulo pedro lucas luiz luis marcos gabriel rafael daniel
marcelo bruno eduardo felipe rodrigo gustavo andre fernando fabio leonardo guilherme mateus matheus
thiago tiago vinicius diego ricardo sergio roberto jorge renato leandro anderson alexandre caio igor
henrique samuel davi arthur artur miguel bernardo enzo juliana fernanda patricia aline camila amanda
bruna jessica leticia julia luciana vanessa mariana gabriela rafaela larissa beatriz carolina isabela
isabel natalia renata adriana sandra marcia claudia simone debora priscila tatiana helena alice sofia
laura giovanna giulia lorena emanuel emerson wellington everton cristiano
""".split())

# Maiúsculas no meio da frase que não são gente.
CONHECIDOS = set("""
ultron jarvis steam spotify discord chrome google youtube github windows linux python javascript java sql
excel word netflix whatsapp brasil recife pernambuco nordeste terra lua sol marte deus ia pc tv gpu cpu
ram usb wifi html css api nvidia microsoft apple amazon claude node docker git power bi
segunda terca quarta quinta sexta sabado domingo natal pascoa carnaval
""".split())


def ler_nomes(arquivo=PASTA / "privado.txt"):
    """Lê a lista pessoal. Devolve None se o arquivo não existe, para o programa avisar."""
    if not arquivo.exists():
        return None
    linhas = (l.strip() for l in arquivo.read_text(encoding="utf-8-sig").splitlines())
    return [simples(l) for l in linhas if l and not l.startswith("#")]


SEMELHANCA = 0.8  # de 0 a 1: a partir daqui, dois nomes contam como o mesmo

# Letras diferentes com o mesmo som viram uma só
SONS = [(r"ph", "f"), (r"ch|sh", "x"), (r"qu(?=[ei])|c(?=[aou]|\b|[^eihaou])|q", "k"), (r"c(?=[ei])|ss|z", "s"), (r"g(?=[ei])", "j"),
        (r"h", ""), (r"y", "i"), (r"w", "v"), (r"(.)\1+", r"\1")]


def pelo_som(texto):
    """O texto como se ouve, sem espaços: "Philippe" e "Felipe" ficam quase iguais."""
    for letras, som in SONS:
        texto = re.sub(letras, som, texto)
    return re.sub(r"\W", "", texto)


def parecido(nome, limpo):
    """O texto tem algo que soa como o nome? Compara grupos de palavras: o Whisper junta e separa nomes."""
    alvo = pelo_som(nome)
    if len(alvo) < 4:
        return False  # curto demais: qualquer palavra pareceria
    palavras, n = re.findall(r"\w+", limpo), len(nome.split())
    for quantas in {max(1, n - 1), n, n + 1}:
        for i in range(len(palavras) - quantas + 1):
            if SequenceMatcher(None, alvo, pelo_som(" ".join(palavras[i:i + quantas])), autojunk=False).ratio() >= SEMELHANCA:
                return True
    return False


def motivo(texto, nomes=()):
    # NFKC junta letras "disfarçadas"; os caracteres invisíveis partiriam uma palavra ao meio
    texto = "".join(c for c in unicodedata.normalize("NFKC", texto) if unicodedata.category(c) != "Cf")
    limpo = simples(texto)
    for nome in nomes or ():
        if re.search(rf"(?<!\w){re.escape(nome)}(?!\w)", limpo) or parecido(nome, limpo):
            return "nome da sua lista"
    for assunto, padrao in PADROES.items():
        if padrao.search(limpo):
            return assunto
    for assunto, padrao in FORMATOS:
        if padrao.search(texto):
            return assunto
    if NOMES_COMUNS & set(re.findall(r"\w+", limpo)):
        return "nome de pessoa"
    # Maiúscula que não abre frase: provável nome próprio
    for m in re.finditer(r"(?<![.!?\n])[ ,;:\"'(]+([A-ZÀ-Ý][\wÀ-ÿ]+)", texto):
        if simples(m[1]) not in CONHECIDOS:
            return "possível nome"
    return None


def motivo_de_busca(texto, nomes=()):
    """O mesmo filtro, para um assunto que vai ao Google Notícias. Só a regra "maiúscula é nome" não vale aqui.

    Notícia é quase sempre sobre um nome próprio: com aquela regra, "Sport" e "Petrobras" nunca seriam buscados.
    A sua lista, os nomes comuns, os assuntos e os formatos continuam barrando.
    """
    texto = texto.lower()
    achado = motivo(texto, nomes)
    # "São Paulo" é lugar e time, não o Paulo. A sua lista já conferiu o texto inteiro.
    return motivo(re.sub(r"\bs[aã]o paulo\b", "cidade", texto), nomes) if achado == "nome de pessoa" else achado


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit('Uso: python privacidade.py "frase"')
    achado = motivo(" ".join(sys.argv[1:]), ler_nomes())
    print(f"Fica no PC: {achado}" if achado else "Pode ir para a nuvem")
