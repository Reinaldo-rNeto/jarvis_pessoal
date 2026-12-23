/*
  Ponte entre a tela e o Electron. É a única porta que a página tem para fora.

  O que faz: oferece window.ultron com o mínimo: trocar o estado da janela, pedir o teclado, saber
  quando o estado mudou e o que houve com um link clicado.

  Perguntas rápidas:
  - A tela consegue abrir programa ou ler arquivo por aqui? Não. Só existem os quatro itens abaixo.
  - As áreas (segundo cérebro, escritório, dashboard) têm esta ponte? Não. Ela só existe na página principal.
  - Por que não entregar o ipcRenderer inteiro? Porque a página poderia mandar qualquer mensagem.
*/
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ultron', {
  estado: (nome) => ipcRenderer.send('estado', String(nome)), // 'barra', 'painel' (barra alta), 'cheia' ou 'escondido'
  teclado: () => ipcRenderer.send('teclado'), // a barra só recebe o teclado quando você clica no campo
  // fn(nome, dados): dados traz a versão do papel de parede e onde a janela está dentro do monitor
  aoMudar: (fn) => { ipcRenderer.on('mudou', (_e, nome, dados) => fn(nome, dados)); },
  aoLink: (fn) => { ipcRenderer.on('link', (_e, nome, abriu) => fn(nome, abriu)); }, // nome vazio: link barrado
});
