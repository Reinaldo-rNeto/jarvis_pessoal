/*
  Estilos de fala: entende "fala mais curto" e afins. Não guarda nem aplica: isso é com o correcoes.js e com o voz/cerebro.py.

  O que entenderEstilo devolve:
    { estilo: 'curto' }   "fala mais curto"; os nomes estão em ESTILOS
    { normal: true }      "volta ao normal"
    { outro: true }       "fala como um pirata": é um estilo, mas não um dos que existem
    null                  não era com o estilo
  existe(nome) diz se o nome está na lista. É a conferência usada também pelo acoes.js, correcoes.js e voz.js.

  Como testar:  npm test

  Perguntas rápidas:
  - Posso juntar dois? Não. Vale um por vez, o último que você pediu.
  - "Explica mais sobre buracos negros" muda o estilo? Não. Só a frase inteira, sem nada depois.
  - O que muda? Só as respostas do cérebro. As frases prontas da tela (volume, agenda, confirmação) continuam iguais.
  - E o modo bruto? É outra coisa: "modo normal" não tira o estilo, e "volta ao normal" não tira o modo bruto.
  - O que vai para a internet? Uma instrução fixa, escrita no voz/cerebro.py. A sua frase, não.
  - Como entra um estilo novo? Uma linha aqui e outra, com o mesmo nome, no ESTILOS do voz/cerebro.py. Um teste compara as duas listas.
*/
'use strict';
const estilos = (() => {
  const { limpar, semAcento } = typeof module !== 'undefined' ? require('./corrigir') : corrigir;

  // nome: como aparece no painel. feito: a resposta ao pedido. frase: o que você diz
  const FALA = '(?:fal[ae]|respond[ae])', EXPLICA = '(?:explica|explique)', IRONIA = '(?:ironia|sarcasmo)';
  const ESTILOS = {
    curto: { nome: 'mais curto', feito: 'Certo. Vou falar mais curto.', frase: `${FALA} mais (?:curto|direto)` },
    detalhado: { nome: 'explicando mais', feito: 'Certo. Vou explicar mais.', frase: `${EXPLICA} mais|${FALA} (?:mais detalhado|com mais detalhes)` },
    simples: { nome: 'mais simples', feito: 'Certo. Vou falar mais simples.', frase: `(?:${FALA}|${EXPLICA}) (?:de (?:um )?(?:jeito|forma|modo) )?mais simples` },
    sem_ironia: { nome: 'sem ironia', feito: 'Certo. Sem ironia.', frase: `(?:${FALA} )?sem ${IRONIA}|para (?:com a |com o |de )${IRONIA}` },
  };
  const NORMAL = 'Certo. Voltei ao normal.';
  const QUAIS = 'Só tenho: curto, explicar, simples, sem ironia.';

  const inteira = (frase) => new RegExp(`^(?:${frase})$`);
  const PEDIDOS = Object.entries(ESTILOS).map(([estilo, { frase }]) => [estilo, inteira(frase)]);
  const VOLTA = inteira(`(?:volta|volte) ao normal|${FALA} normal`);
  // Lista fechada de palavras: "fala mais piadas" é um pedido comum, não um estilo
  const OUTRO = inteira(`${FALA} (?:mais (?:alto|baixo|devagar|lento|rapido|formal|informal|serio|engracado|tecnico|educado|calmo)|como (?:se fosse )?uma? [a-z]+)`);

  function entenderEstilo(texto) {
    // Tira o "Ultron" do começo e a gentileza do fim
    const t = semAcento(limpar(texto.normalize('NFC'))).replace(/^ultron[ ,]+/, '').replace(/[ ,.]+(?:por favor|pra mim|para mim)$/, '');
    const achado = PEDIDOS.find(([, frase]) => frase.test(t));
    if (achado) return { estilo: achado[0] };
    if (VOLTA.test(t)) return { normal: true };
    return OUTRO.test(t) ? { outro: true } : null;
  }

  const existe = (nome) => typeof nome === 'string' && Object.hasOwn(ESTILOS, nome);
  const linha = (nome) => `Estilo de fala: ${nome}`; // como aparece no painel "O que sei sobre você"
  return { ESTILOS, NORMAL, QUAIS, entenderEstilo, existe, linha };
})();

if (typeof module !== 'undefined') module.exports = estilos; // para o acoes.js, o correcoes.js, o voz.js e o teste no Node
