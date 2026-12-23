/*
  Registro local das ações: o que o Ultron foi pedido a fazer e o que aconteceu.

  O que faz: grava uma linha por pedido, com data, ação e resultado, e apaga o que passar de 30 dias.
  Como testar:  npm test

  Perguntas rápidas:
  - Onde fica? Na pasta de dados do app (%APPDATA%\Ultron\acoes.jsonl), fora do projeto e do git.
  - Guarda o texto do meu pedido? Não. Nem o nome do programa, da pasta ou do site.
  - E se não conseguir gravar? Avisa no terminal e segue. O registro não derruba o Ultron.
*/
'use strict';
const fs = require('node:fs');

const DIA = 86400000, PRAZO = 30 * DIA; // em milissegundos

// Devolve a função registrar(acao, resultado). agora: relógio, trocado só nos testes.
function criarRegistro(arquivo, agora = Date.now) {
  let limpoEm = 0;

  // Reescreve o arquivo só com o que ainda vale. Grava ao lado e troca, para não perder tudo se faltar luz.
  function limpar() {
    limpoEm = agora();
    let linhas;
    try { linhas = fs.readFileSync(arquivo, 'utf8').split('\n').filter(Boolean); } catch { return; } // ainda não existe
    const valem = linhas.filter((l) => { try { return Date.parse(JSON.parse(l).data) >= limpoEm - PRAZO; } catch { return false; } });
    if (valem.length === linhas.length) return;
    try {
      fs.writeFileSync(arquivo + '.novo', valem.map((l) => l + '\n').join(''));
      fs.renameSync(arquivo + '.novo', arquivo);
    } catch (e) { console.warn('Não consegui limpar o registro:', e.message); }
  }

  limpar();
  return (acao, resultado) => {
    if (agora() - limpoEm >= DIA) limpar(); // o Ultron pode ficar aberto por semanas
    try {
      fs.appendFileSync(arquivo, JSON.stringify({ data: new Date(agora()).toISOString(), acao, resultado }) + '\n');
      return true;
    } catch (e) {
      console.warn('Não consegui registrar a ação:', e.message);
      return false;
    }
  };
}

module.exports = { criarRegistro };
