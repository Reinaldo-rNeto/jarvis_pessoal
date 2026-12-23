/*
  Executores do Ultron: a parte que abre de verdade programas, pastas e sites.

  O que faz: recebe um pedido já conferido pelo acoes.js e abre o que está no cadastro do config.json.
  Só roda no modo real e com o pânico desligado; quem garante isso é o acoes.js, antes de chamar aqui.
  Como testar:  npm test

  Perguntas rápidas:
  - Dá para o pedido trazer um caminho ou um comando? Não. Ele traz só a chave, e o resto sai do cadastro.
  - Por que sem shell? Um shell interpretaria sinais como & e %. Sem ele, os argumentos chegam iguais ao cadastro.
  - Fechar o Ultron fecha o que ele abriu? Não. O programa fica independente.
  - E programa que pede administrador? Não abre, e o Ultron avisa que não conseguiu.
  - "Pronto" garante que o programa está funcionando? Garante que o Windows o iniciou. Depois disso é com ele.
*/
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');

// shell: o do Electron, com openPath e openExternal. Vem de fora para o teste poder usar um de mentira.
function criarExecutores({ shell }) {
  return {
    abrir_programa: ({ programa }, { programas }) => new Promise((certo, errado) => {
      const { caminho, argumentos } = programas[programa];
      // Sem windowsHide: no Windows ele esconderia também a janela do programa aberto
      const filho = spawn(caminho, argumentos, { cwd: path.dirname(caminho), shell: false, detached: true, stdio: 'ignore' });
      filho.once('error', errado); // não existe, sem permissão ou pede administrador
      filho.once('spawn', () => { filho.unref(); certo(); });
    }),

    async abrir_pasta({ pasta }, { pastas }) {
      const { caminho } = pastas[pasta];
      // O openPath executa arquivos (.bat, .exe). Por isso só passa o que é pasta mesmo.
      if (!(await fs.stat(caminho)).isDirectory()) throw new Error('o caminho cadastrado não é uma pasta');
      const erro = await shell.openPath(caminho); // devolve o texto do erro, ou vazio se abriu
      if (erro) throw new Error(erro);
    },

    // O endereço já foi conferido ao ler o config: só https, sem usuário nem senha
    abrir_site: ({ site }, { sites }) => shell.openExternal(sites[site].endereco),
  };
}

module.exports = { criarExecutores };
