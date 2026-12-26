/*
  Chamar: o que o Ultron responde quando você só quer saber se ele está aí. Tudo local, sem IA.

  O que faz:
    entenderChamado(t)       true para "Ultron, está aí?", "tá aí?", "está me ouvindo?", "consegue me ouvir?" e parecidas,
                             ou só "Ultron". t: em minúsculas e sem acento
    resposta(tipo, bruto)    a próxima frase. tipo: 'nome', quando você só disse "Ultron", ou 'pergunta'
  Como testar:  npm test

  Perguntas rápidas:
  - Por que tão poucas frases? Porque estão gravadas em disco e saem na hora. São as mesmas da lista FIXAS, no voz/fala.py.
  - Como mudo ou acrescento uma? Aqui e na FIXAS, igual letra por letra. Um teste compara as duas listas.
  - Ele repete? Nunca a mesma duas vezes seguidas.
*/
'use strict';
const chamar = (() => {
  const RESPOSTAS = {
    nome: { normal: ['Oi?', 'Estou aqui.'], bruto: ['Oi?', 'Estou aqui.'] },
    pergunta: { normal: ['Estou aqui.', 'Sempre aqui.', 'Pode falar.'], bruto: ['Estou aqui.', 'Fala.', 'Ainda aqui.'] },
  };
  // Frase inteira, do começo ao fim: "está aí o arquivo que pedi?" não é um chamado
  const PERGUNTA = new RegExp('^(?:'
    + '(?:(?:voce|vc|ce|tu) )?(?:ainda )?(?:esta|ta|estas|tas) (?:ainda )?(?:por )?(?:ai|acordado|online|vivo|(?:me )?(?:ouvindo|escutando))(?: ainda| bem)?'
    + '|(?:(?:voce|vc|ce|tu) )?(?:(?:consegue|pode) )?me (?:ouve|escuta|ouvir|escutar)(?: bem)?'
    + '|(?:(?:voce|vc|ce|tu) )?(?:consegue|pode) (?:ouvir|escutar)(?: bem)?|tem alguem ai)$');
  function entenderChamado(t) {
    const f = t.replace(/[,.!?…]+/g, ' ').replace(/\s+/g, ' ').trim();
    const semNome = f.replace(/^(?:(?:oi|ei|ola|alo|e ai) )?ultron\b ?/, '').replace(/ ?\bultron$/, '').replace(/^(?:oi|ei|ola|alo) /, '');
    return semNome === '' ? f !== '' : PERGUNTA.test(semNome);
  }

  let ultima = '';
  function resposta(tipo, bruto, sorteio = Math.random) {
    const podem = RESPOSTAS[tipo][bruto ? 'bruto' : 'normal'].filter((f) => f !== ultima);
    ultima = podem[Math.floor(sorteio() * podem.length)];
    return ultima;
  }
  return { RESPOSTAS, entenderChamado, resposta };
})();

if (typeof module !== 'undefined') module.exports = chamar; // para o teste no Node
