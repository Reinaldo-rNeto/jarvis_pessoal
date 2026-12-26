/*
  Quedas: avisa na bandeja quando uma parte do Ultron para, sem encher você de avisos repetidos.

  O que faz: criarQuedas() devolve:
    caiu(parte, frase)     avisa que a parte parou, se ainda não avisou há pouco
    voltou(parte, frase)   avisa que ela voltou, só se a queda tinha sido avisada
    podeReabrir()          a tela parou: vale abrir de novo? Não, se ela já parou há menos de 1 minuto
  Como testar:  npm test

  Perguntas rápidas:
  - Quem religa? Não é este arquivo. A voz se religa no voz.js, os coletores no observadores.js e a tela no main.js.
  - E se a voz ficar caindo e voltando? Um aviso a cada 30 minutos, no máximo.
  - Por que a tela não reabre sempre? Se ela para logo depois de abrir, reabrir sem fim travaria o PC.
  - Com um jogo aberto, o aviso aparece por cima? O Windows costuma segurar os avisos nessa hora.
*/
'use strict';
const DESCANSO = 30 * 60000; // ms sem repetir o aviso da mesma parte
const REPETIDA = 60000;      // ms: a tela que para de novo antes disso não é reaberta

function criarQuedas({ avisar, agora = Date.now }) {
  const partes = new Map(); // parte -> { quando: último aviso, aberta: falta dizer que voltou }
  let telaParou = -Infinity;
  return {
    caiu(parte, frase) {
      const p = partes.get(parte);
      if (p && agora() - p.quando < DESCANSO) return;
      partes.set(parte, { quando: agora(), aberta: true });
      avisar(frase);
    },
    voltou(parte, frase) {
      const p = partes.get(parte);
      if (!p?.aberta) return;
      p.aberta = false;
      avisar(frase);
    },
    podeReabrir() {
      const antes = telaParou;
      telaParou = agora();
      return telaParou - antes >= REPETIDA;
    },
  };
}

module.exports = { criarQuedas };
