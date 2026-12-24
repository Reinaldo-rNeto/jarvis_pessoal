/*
  Entende quando você corrige o que o Ultron ouviu e troca a palavra no pedido. Não lê nem grava; isso é com o correcoes.js.

  O que entenderCorrecao devolve:
    { de, para }           "não falei doquer, falei Docker"
    { de: null, para }     "não falei isso, falei abre o Spotify": troca o pedido inteiro
    { desfazer: true }     "desfaz a última correção"
    { esquecer: termo }    "apaga a correção do Docker"
    { lista: true }        "quais são as correções?"
    null                   não era uma correção
  trocar(texto, regras) devolve o texto com as trocas, ou null se nenhuma palavra bateu.
  aplicar(texto, itens) faz sozinho as trocas que você já ensinou duas vezes.
  diferenca(antes, depois) descobre o que você mudou no campo, para o botão do lápis.

  Como testar:  npm test

  Perguntas rápidas:
  - Por que só na segunda vez? Um erro isolado do microfone não pode estragar uma palavra comum para sempre.
  - "Doquer" troca dentro de "doquerzinho"? Não. Só a palavra inteira, sem ligar para acento e maiúscula.
  - E palavra pequena, como "o" e "de"? É trocada na hora, mas não é aprendida: aparece em quase toda frase.
  - A correção vai para o cérebro de IA? Não. Ela é resolvida aqui, e só o pedido já corrigido segue.
*/
'use strict';
const corrigir = (() => {
  const MAXIMO = 60, SOZINHA = 2; // letras de uma palavra aprendida e quantas correções iguais até trocar sozinho
  const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  // As palavras do texto, com o lugar de cada uma
  const partes = (s) => [...s.matchAll(/[\p{L}\p{N}\p{M}]+/gu)].map((m) => ({ p: semAcento(m[0]), inicio: m.index, fim: m.index + m[0].length }));
  const palavras = (s) => partes(s).map((x) => x.p);
  const igual = (a, b) => palavras(a).join(' ') === palavras(b).join(' ');
  // Tira aspas, pontuação das pontas e quebras de linha
  const limpar = (s) => s.replace(/[\s\p{C}\u2028\u2029]+/gu, ' ').replace(/^[\s"'“”‘’,.;:]+|[\s"'“”‘’,.;:!?]+$/g, '');

  // ---- Pedidos ----
  const DISSE = '(?:falei|disse|pedi|quis dizer)';
  const TROCA = new RegExp(`^(?:ultron[\\s,]+)?(?:eu )?n[ãa]o ${DISSE}[\\s,:]+(?<de>.+?)(?:[\\s,.;:]+(?:(?:e|mas|sim)[\\s,]+)*(?:eu )?${DISSE}|[\\s,.;:]+(?:e|mas) sim|[,.;:]\\s*foi)[\\s,:]+(?<para>.+)$`, 'iu');
  const TUDO = /^(?:isso|isso ai|nada disso)$/;
  const DESFAZ = /^(?:ultron[ ,]+)?(?:desfaz|desfaca|apaga|esquece|remove) (?:a |essa |minha |a minha )?(?:ultima )?correcao$/;
  const ESQUECE = /^(?:ultron[ ,]+)?(?:apaga|esquece|remove) (?:a )?correcao (?:de |d[oa] |para )(?<termo>.+)$/;
  const LISTA = /^(?:ultron[ ,]+)?(?:(?:quais(?: sao)?|mostra|me mostra|lista|ve) (?:as )?(?:minhas |suas )?correcoes|o que voce corrigiu)$/;

  function entenderCorrecao(texto) {
    const original = texto.normalize('NFC').trim(), m = TROCA.exec(original);
    if (m) {
      const de = limpar(m.groups.de), para = limpar(m.groups.para);
      return palavras(de).length && palavras(para).length ? { de: TUDO.test(semAcento(de)) ? null : de, para } : null;
    }
    const frase = semAcento(limpar(original));
    if (DESFAZ.test(frase)) return { desfazer: true };
    if (LISTA.test(frase)) return { lista: true };
    const esquece = ESQUECE.exec(frase);
    return esquece ? { esquecer: esquece.groups.termo } : null;
  }

  // ---- Troca. Uma passada só, da esquerda para a direita: o que entrou não é trocado de novo ----
  function trocar(texto, regras) {
    const tem = partes(texto), bate = (lista, i) => lista.every((p, k) => tem[i + k]?.p === p);
    const lista = regras.map((r) => ({ de: palavras(r.de), para: r.para, certo: palavras(r.para) })).filter((r) => r.de.length).sort((a, b) => b.de.length - a.de.length);
    // "dock" vira "dock station": se "dock station" já está escrito, não repete
    const jaCerto = (r, i) => r.certo.some((_, k) => r.de.every((p, n) => r.certo[k + n] === p) && bate(r.certo, i - k));
    let saida = '', fim = 0, i = 0, trocou = false;
    while (i < tem.length) {
      const r = lista.find((x) => bate(x.de, i) && !jaCerto(x, i));
      if (!r) { i++; continue; }
      saida += texto.slice(fim, tem[i].inicio) + r.para;
      i += r.de.length; fim = tem[i - 1].fim; trocou = true;
    }
    return trocou ? saida + texto.slice(fim) : null;
  }
  function aplicar(texto, itens) {
    if (entenderCorrecao(texto)) return texto; // aqui a palavra errada precisa chegar como foi ouvida
    return trocar(texto, itens.filter((i) => i.vezes >= SOZINHA)) ?? texto;
  }

  // ---- O que mudou entre o que ele ouviu e o que você escreveu no campo ----
  function diferenca(antes, depois) {
    const a = partes(antes), b = partes(depois), menor = Math.min(a.length, b.length);
    let comeco = 0, final = 0;
    while (comeco < menor && a[comeco].p === b[comeco].p) comeco++;
    while (final < menor - comeco && a[a.length - 1 - final].p === b[b.length - 1 - final].p) final++;
    const sobrouA = a.length - comeco - final, sobrouB = b.length - comeco - final;
    if (!sobrouA || !sobrouB || sobrouA > 4 || sobrouB > 4) return null; // só acrescentou, só tirou, ou mudou demais
    if (!comeco && !final && a.length > 1) return null; // nada em comum: é outro pedido
    const trecho = (texto, p) => limpar(texto.slice(p[comeco].inicio, final ? p[p.length - final].inicio : texto.length)); // até a palavra seguinte, para "C++" não perder o "++"
    return { de: trecho(antes, a), para: trecho(depois, b) };
  }

  // ---- O que vale a pena aprender ----
  const LIGACAO = new Set(['que', 'com', 'por', 'pra', 'para', 'uma', 'dos', 'das', 'nos', 'nas', 'meu', 'minha', 'seu', 'sua', 'isso', 'esse', 'essa', 'este', 'esta', 'nao', 'sim', 'mais', 'mas']);
  const temPeso = (s) => palavras(s).some((p) => p.length > 2 && !LIGACAO.has(p)); // tem alguma palavra que não aparece em toda frase
  const aprendivel = (de, para) => de.length <= MAXIMO && para.length <= MAXIMO && !igual(de, para) && palavras(para).length > 0 && temPeso(de);

  // Junta a contagem das correções e dos atalhos à frase das preferências. Com os dois, soma, para caber na barra
  function comCorrecoes(frase, quantas, temPreferencias, atalhos = 0) {
    if (!quantas && !atalhos) return frase;
    if (quantas && atalhos && temPreferencias) return `${frase} E mais ${quantas + atalhos}.`;
    const n = [quantas && `${quantas} ${quantas > 1 ? 'correções' : 'correção'}`, atalhos && `${atalhos} ${atalhos > 1 ? 'atalhos' : 'atalho'}`].filter(Boolean).join(' e ');
    return temPreferencias ? `${frase} E ${n}.` : `Aprendi ${n}.`;
  }
  return { SOZINHA, entenderCorrecao, trocar, aplicar, diferenca, aprendivel, igual, limpar, temPeso, semAcento, comCorrecoes };
})();

if (typeof module !== 'undefined') module.exports = corrigir; // para o correcoes.js, o atalhar.js e o teste no Node
