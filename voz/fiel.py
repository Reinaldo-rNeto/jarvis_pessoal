"""
Confere se a resposta sobre uma notícia saiu mesmo das matérias, frase por frase, antes de aparecer e de ser falada.

O QUE FAZ
    conferir(eventos, material, pergunta) recebe o que o modelo está escrevendo e segura cada frase até ela acabar.
    A frase só passa se:
      1. todo número e todo nome próprio dela estiver nas matérias ou na sua pergunta;
      2. pelo menos metade das palavras de conteúdo também estiver.
    A que não passa é jogada fora. Se não sobrar nenhuma, sai "As notícias que achei não explicam isso."
    Num "por que...?", essa frase também entra no fim quando algo foi cortado: o corte costuma ser a causa inventada.

COMO USAR
    Quem chama é o cerebro.py, só nas notícias. Os testes estão em testes.py:
    .venv\\Scripts\\python testes.py Fidelidade

PERGUNTAS RÁPIDAS
    Por que existe, se a instrução já proíbe inventar?  Porque o modelo desobedece. Num teste de 26/12/2026, com uma manchete
                              que só dizia "Ações da Nvidia caem 4%", ele inventou dois motivos para a queda.
    Usa inteligência artificial? Não. Só compara palavras, então o resultado é sempre o mesmo.
    Pega tudo?                Não. Uma frase errada feita só com palavras das matérias passa: trocar quem ganhou de quem, por
                              exemplo. Por isso a lista fica na tela.
    E uma causa juntada?      Também pode passar, mais no modelo do PC: "o dólar subiu porque a Bolsa caiu", com os dois fatos nas
                              manchetes e a ligação inventada.
    Corta frase certa?        Às vezes, quando o modelo usa sinônimos demais. O erro vai para o lado de falar menos.
    Atrasa a voz?             Um pouco: a primeira frase precisa estar inteira. Para medir: medir.py --noticias
"""
import re

import privacidade

NAO_EXPLICAM = "As notícias que achei não explicam isso."
COMECO = 5  # letras comparadas: "goleou" e "goleia" contam como a mesma palavra

# Palavras da própria resposta, que não dizem nada sobre o fato: não contam nem a favor nem contra
NEUTRAS = {p[:COMECO] for p in """segundo noticia noticias materia materias fonte fontes titulo resumo jornal site portal hora horas
    minuto minutos agora mesmo ainda sobre contra entre outra outras outro outros tambem apenas depois antes quando porque enquanto
    publicou informa informou afirma afirmou disse conta contou explica explicam mostra aponta
    entao discordam discorda contradizem resultado""".split()}
# "A matéria não diz o motivo": falar do que falta não é inventar
FALTA = re.compile(r"\b(nao|nenhuma?|nada)\b.*\b(expli|diz|fala|inform|mostr|traz|confirm|detalh|respond|cit"
                   r"|(ha|tem|esta|estao)\b.*\b(materia|noticia|explica|motivo|informac|detalhe))")
FIM_DE_FRASE = re.compile(r"[.!?…]+[\"”’)]*\s+|\n+")


def _palavras(texto):
    return re.findall(r"[^\W_]+", privacidade.simples(texto))


def _base(material, pergunta):
    texto = f"{material} {pergunta}"
    if re.search(r"\b(eua|estados unidos)\b", privacidade.simples(texto)):
        texto += " EUA Estados Unidos"
    return {p[:COMECO] for p in _palavras(texto)}, set(re.findall(r"\d+", texto))


def fiel(frase, comecos, numeros):
    """Esta frase pode ter saído das matérias?"""
    if not set(re.findall(r"\d+", frase)) <= numeros:
        return False
    # maiúscula depois de outra palavra: nome próprio. A primeira da frase não diz nada
    nomes = re.findall(r"(?<=[\w,;:(\"“] )[A-ZÀ-Ý][\wÀ-ÿ]*|(?<=[(\"“])[A-ZÀ-Ý][\wÀ-ÿ]+", frase.strip())
    if any(p[:COMECO] not in comecos for n in nomes for p in _palavras(n) if len(p) > 1):
        return False
    if FALTA.search(privacidade.simples(frase)) and len(frase.split()) <= 20:
        return True
    conteudo = [p[:COMECO] for p in _palavras(frase) if len(p) >= COMECO and p[:COMECO] not in NEUTRAS]
    return sum(p in comecos for p in conteudo) * 2 >= len(conteudo)


def conferir(eventos, material, pergunta):
    """Repassa os eventos do cérebro, com o texto em frases inteiras e só as que passam."""
    comecos, numeros = _base(material, pergunta)
    preso, passou, cortou, disse_que_falta = "", False, False, False

    def julgar(frase):
        nonlocal passou, cortou, disse_que_falta
        if not frase.strip():
            return False
        if not fiel(frase, comecos, numeros):
            cortou = True
            return False
        passou, disse_que_falta = True, disse_que_falta or bool(FALTA.search(privacidade.simples(frase)))
        return True

    for tipo, valor in eventos:
        if tipo != "texto":
            yield tipo, valor
            continue
        preso += valor
        while m := FIM_DE_FRASE.search(preso):
            frase, preso = preso[:m.end()], preso[m.end():]
            if julgar(frase):
                yield "texto", frase
    if julgar(preso):
        yield "texto", preso.rstrip() + " "
    porque = re.match(r"\W*(ultron\W+)?(e )?por ?que\b", privacidade.simples(pergunta))
    if not passou or (cortou and porque and not disse_que_falta):
        yield "texto", NAO_EXPLICAM
