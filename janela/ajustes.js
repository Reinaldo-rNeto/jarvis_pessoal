/*
  Ajustes que você muda pela janela: microfone, modo leve e se a primeira abertura já passou. E o "Iniciar com o Windows".

  O que faz:
    criarAjustes({ arquivo })   ler() devolve tudo; mudar(nome, valor) confere, grava e devolve se deu certo
    criarInicio({ app })        ligado() e mudar(sim), pela lista de programas que o próprio Windows abre no login
  Como testar:  npm test

  Perguntas rápidas:
  - Onde fica? No ajustes.json da pasta de dados do Ultron, fora do projeto e do git. O config.json continua só seu: nada aqui escreve nele.
  - Dá para ligar o modo real por aqui? Não. Só no config.json, à mão. A tela mostra como está, e não muda.
  - E se o arquivo estragar? Vale o padrão do campo errado, e os outros continuam.
  - Por que o "Iniciar com o Windows" não fica no arquivo? Porque quem manda é o Windows. Se você desligar no Gerenciador de
    Tarefas, a janela mostra desligado.
  - Mudei a pasta do projeto de lugar. E agora? Ligue de novo: o Windows guarda o caminho antigo.
*/
'use strict';
const fs = require('node:fs');

const PADRAO = { microfone: '', leve: false, apresentado: false }; // microfone vazio: o padrão do Windows
const simOuNao = (v) => typeof v === 'boolean';
const CERTO = { microfone: (v) => typeof v === 'string' && v.length <= 200 && !/\p{C}/u.test(v), leve: simOuNao, apresentado: simOuNao };

function criarAjustes({ arquivo, anotar = console.warn }) {
  let atual = { ...PADRAO };
  try {
    const lido = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    for (const k of Object.keys(PADRAO)) if (lido && Object.hasOwn(lido, k) && CERTO[k](lido[k])) atual[k] = lido[k];
  } catch (e) { if (e.code !== 'ENOENT') anotar('Não consegui ler os ajustes. Usei o padrão:', e.message); }
  return {
    ler: () => ({ ...atual }),
    mudar(nome, valor) {
      if (typeof nome !== 'string' || !Object.hasOwn(CERTO, nome) || !CERTO[nome](valor)) return false;
      const novo = { ...atual, [nome]: valor };
      try { // grava ao lado e troca de uma vez: uma queda no meio não deixa o arquivo pela metade
        fs.writeFileSync(arquivo + '.novo', JSON.stringify(novo, null, 2));
        fs.renameSync(arquivo + '.novo', arquivo);
      } catch (e) { anotar('Não consegui gravar os ajustes:', e.message); return false; }
      atual = novo;
      return true;
    },
  };
}

// O Windows só reconhece o item com o mesmo programa e o mesmo argumento. As aspas são por causa dos espaços na pasta.
function criarInicio({ app, programa = process.execPath, pasta = __dirname, anotar = console.warn }) {
  const item = { path: programa, args: [`"${pasta}"`] };
  function ligado() {
    try { const s = app.getLoginItemSettings(item); return s.openAtLogin && s.executableWillLaunchAtLogin !== false; } catch { return false; }
  }
  return {
    ligado,
    mudar(sim) {
      try { app.setLoginItemSettings({ ...item, openAtLogin: sim }); } catch (e) { anotar('O Windows recusou a mudança:', e.message); return false; }
      return ligado() === sim;
    },
  };
}

module.exports = { criarAjustes, criarInicio };
