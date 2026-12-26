/*
  Ponte entre a tela e o Electron. É a única porta que a página tem para fora.

  O que faz: oferece window.ultron com o mínimo: trocar o estado da janela, pedir o teclado, pedir uma
  ação no PC, responder a uma confirmação, ler as medidas do PC, o clima, as notícias, a agenda, os e-mails, os lembretes, as preferências, as correções, os atalhos e o estilo de fala, abrir uma manchete, receber e dispensar avisos, saber quando o estado mudou e o que houve com um link clicado, perguntar ao cérebro, falar em voz alta, calar, abrir e fechar o microfone, ligar o "Ouvindo sempre", contar um chamado errado, e ler e mudar os ajustes.

  Perguntas rápidas:
  - A tela consegue abrir programa ou ler arquivo por aqui? Não. Ela só pede, pelo nome da ação. O main.js
    confere e decide. Só existem os trinta itens abaixo.
  - E ouvir o som do microfone? Também não. Ela pede para abrir e recebe só o texto.
  - As áreas (segundo cérebro, escritório, dashboard) têm esta ponte? Não. Ela só existe na página principal.
  - Por que não entregar o ipcRenderer inteiro? Porque a página poderia mandar qualquer mensagem.
*/
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ultron', {
  estado: (nome) => ipcRenderer.send('estado', String(nome)), // 'barra', 'painel' (barra alta), 'cheia' ou 'escondido'
  panico: () => ipcRenderer.send('panico'), // trava as ações; destravar é só na bandeja
  teclado: () => ipcRenderer.send('teclado'), // a barra só recebe o teclado quando você clica no campo
  acao: (nome, parametros) => ipcRenderer.invoke('acao', nome, parametros), // devolve { resultado, texto }; a lista está em acoes.js
  responder: (codigo, sim) => ipcRenderer.invoke('responder', codigo, sim), // codigo: o que veio na pergunta
  saude: () => ipcRenderer.invoke('saude'), // só números, em porcentagem e graus; a lista está em saude.js
  noticiasClima: (pediu) => ipcRenderer.invoke('noticias-clima', pediu === true), // pediu: foi uma pergunta sua, e não o painel; textos e números prontos; a lista está em noticias_clima.js
  noticias: (tema, assunto) => ipcRenderer.invoke('noticias', tema, assunto), // manchetes de um tema ou de um assunto; o que não for usado vai null
  perguntarDaNoticia: (vez, texto, modo, links) => ipcRenderer.invoke('perguntar-da-noticia', vez, texto, modo, links), // a IA responde só com as manchetes desses links
  agenda: () => ipcRenderer.invoke('agenda'), // título e horário dos eventos de hoje; o formato está em agenda.js
  emails: (tipo, nome) => ipcRenderer.invoke('emails', tipo, nome), // remetente, assunto e resumo, só leitura; o formato está em emails.js
  lembretes: () => ipcRenderer.invoke('lembretes'), // assunto e horário dos abertos; para anotar, é pela acao
  preferencias: () => ipcRenderer.invoke('preferencias'), // os textos da nota; para guardar e esquecer, é pela acao
  correcoes: () => ipcRenderer.invoke('correcoes'), // [{ de, para, vezes }]; para guardar, editar e apagar, é pela acao
  atalhos: () => ipcRenderer.invoke('atalhos'), // [{ frase, pedido }]; para guardar e apagar, é pela acao
  estilo: () => ipcRenderer.invoke('estilo'), // o nome do estilo de fala, ou null; para trocar, é pela acao
  abrirNoticia: (link) => ipcRenderer.send('noticia', String(link)), // só vale link de manchete que veio daqui
  avisoVisto: (codigo) => ipcRenderer.send('aviso-visto', codigo), // o "Ok" de um compromisso. "Feito" e "Adiar" são ações
  aoAvisar: (fn) => { ipcRenderer.on('avisos', (_e, lista, desceu) => fn(lista, desceu)); }, // a lista inteira, a cada mudança; o formato está em avisos.js
  perguntar: (vez, texto, modo) => ipcRenderer.invoke('perguntar', vez, texto, modo), // para o cérebro; devolve false se a voz não está ligada
  falar: (vez, texto, modo, comum, chamado) => ipcRenderer.send('falar', vez, texto, modo, comum, chamado), // comum: pode usar a voz da internet. chamado: é o "Oi?" a quem só disse o nome
  calar: (vez) => ipcRenderer.send('calar', vez),
  ouvir: (vez) => ipcRenderer.invoke('ouvir', vez), // abre o microfone; devolve false se a voz não está ligada
  pararDeOuvir: (vez) => ipcRenderer.send('parar-de-ouvir', vez), // terminei de falar: fecha e transcreve. Para desistir, é o calar
  ouvirSempre: (sim) => ipcRenderer.invoke('ouvir-sempre', sim), // espera o nome "Ultron"; devolve a frase para mostrar
  chamadoErrado: (tipo) => ipcRenderer.invoke('chamado-errado', tipo), // 'falsos' ou 'perdidos'; só soma, sem guardar o que foi dito
  ajustes: () => ipcRenderer.invoke('ajustes'), // os ajustes, os nomes dos microfones e a situação das conexões; sem endereços nem caminhos
  mudarAjuste: (nome, valor) => ipcRenderer.invoke('mudar-ajuste', nome, valor), // microfone, leve, conversa, iniciar, apresentado ou oferecido; devolve { ok, texto }
  aoVoz: (fn) => { ipcRenderer.on('voz', (_e, m) => fn(m)); }, // texto, ação sugerida, volume e fim; o formato está em voz/servico.py
  // fn(nome, dados): dados traz o papel de parede, os nomes cadastrados, as rotinas (nome e frases) e onde a janela está dentro do monitor
  aoMudar: (fn) => { ipcRenderer.on('mudou', (_e, nome, dados) => fn(nome, dados)); },
  aoLink: (fn) => { ipcRenderer.on('link', (_e, nome, abriu) => fn(nome, abriu)); }, // nome vazio: link barrado
});
