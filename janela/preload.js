/*
  Ponte entre a tela e o Electron. É a única porta que a página tem para fora.

  O que faz: oferece window.ultron com o mínimo: trocar o estado da janela, pedir o teclado e saber
  quando o estado mudou.

  Perguntas rápidas:
  - A tela consegue abrir programa ou ler arquivo por aqui? Não. Só existem os três itens abaixo.
  - Por que não entregar o ipcRenderer inteiro? Porque a página poderia mandar qualquer mensagem.
*/
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ultron', {
  estado: (nome) => ipcRenderer.send('estado', String(nome)), // 'barra', 'cheia' ou 'escondido'
  teclado: () => ipcRenderer.send('teclado'), // a barra só recebe o teclado quando você clica no campo
  aoMudar: (fn) => { ipcRenderer.on('mudou', (_e, nome) => fn(nome)); },
});
