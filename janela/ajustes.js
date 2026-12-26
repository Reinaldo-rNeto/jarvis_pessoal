/*
  Ajustes que você muda pela janela: microfone, modo leve, tempo da conversa, e se a primeira abertura e a oferta do "Ouvindo sempre" já
  passaram. E o "Iniciar com o Windows".

  O que faz:
    criarAjustes({ arquivo })   ler() devolve tudo; mudar(nome, valor) confere, grava e devolve se deu certo
    criarInicio({ app })        ligado(), mudar(sim) e atualizar(), pela lista de programas que o próprio Windows abre no login
    ESCONDIDO                   o argumento que o Windows passa ao abrir o Ultron: com ele, começa só na bandeja
  Como testar:  npm test

  Perguntas rápidas:
  - Onde fica? No ajustes.json da pasta de dados do Ultron, fora do projeto e do git. O config.json continua só seu: nada aqui escreve nele.
  - Dá para ligar o modo real por aqui? Não. Só no config.json, à mão. A tela mostra como está, e não muda.
  - E se o arquivo estragar? Vale o padrão do campo errado, e os outros continuam.
  - Por que o "Iniciar com o Windows" não fica no arquivo? Porque quem manda é o Windows. Se você desligar no Gerenciador de
    Tarefas, a janela mostra desligado.
  - O que é a "conversa"? Os segundos que ele ouve sem o nome depois de responder. É o único lugar desse valor: o voz/nome.py e a tela
    recebem daqui.
  - Eu já tinha ligado o início com o Windows antes de ele começar escondido. E agora? O atualizar() acerta na próxima abertura.
  - Mudei a pasta do projeto de lugar. E agora? Ligue de novo: o Windows guarda o caminho antigo.
*/
'use strict';
const fs = require('node:fs');

const PADRAO = { microfone: '', leve: false, conversa: 20, apresentado: false, oferecido: false }; // microfone vazio: o padrão do Windows
const CONVERSAS = [8, 20, 30]; // segundos
const ESCONDIDO = '--escondido';
const simOuNao = (v) => typeof v === 'boolean';
const CERTO = { microfone: (v) => typeof v === 'string' && v.length <= 200 && !/\p{C}/u.test(v), leve: simOuNao, conversa: (v) => CONVERSAS.includes(v), apresentado: simOuNao, oferecido: simOuNao };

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
  const antigo = { path: programa, args: [`"${pasta}"`] }, item = { path: programa, args: [...antigo.args, ESCONDIDO] }; // antigo: o de antes de ele começar escondido
  function vale(qual) {
    try { const s = app.getLoginItemSettings(qual); return s.openAtLogin && s.executableWillLaunchAtLogin !== false; } catch { return false; }
  }
  const ligado = () => vale(item) || vale(antigo);
  return {
    ligado,
    mudar(sim) {
      try { app.setLoginItemSettings({ ...item, openAtLogin: sim }); } catch (e) { anotar('O Windows recusou a mudança:', e.message); return false; }
      return ligado() === sim;
    },
    atualizar() { if (!vale(item) && vale(antigo)) this.mudar(true); }, // só troca o que você já tinha ligado
  };
}

module.exports = { criarAjustes, criarInicio, CONVERSAS, ESCONDIDO };
