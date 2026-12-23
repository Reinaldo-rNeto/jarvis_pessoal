/*
  Janela do Ultron no Windows.

  O que faz: cria uma janela só, que vira barra no topo ou tela cheia, some e volta pelo atalho global
  e mora na bandeja (perto do relógio).

  Como usar (dentro da pasta janela):
    npm install          só na primeira vez
    npm start            abre (ou dois cliques em abrir.bat)
    npm test             confere as regras
    npm run test:janela  abre a janela de verdade e confere foco, atalho e pausa

  Perguntas rápidas:
  - Qual é o atalho? Ctrl+Alt+U. Para trocar, copie config.exemplo.json com o nome config.json.
  - Por que a barra não atrapalha quem está digitando? Ela aparece sem pegar o foco. Só recebe o
    teclado quando você clica no campo de texto, e devolve ao clicar fora.
  - Escondido gasta placa de vídeo? Não. A janela oculta deixa de receber quadros para desenhar.
  - A tela pode mexer no PC? Não. Ela roda isolada, sem internet, e só pede as ações do preload.js.
*/
'use strict';
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, Menu, Tray, globalShortcut, ipcMain, nativeImage, net, protocol, screen, session } = require('electron');
const { medidas, lerConfig, arquivoDaTela } = require('./regras');

const TELA = path.join(__dirname, 'tela');
const INICIO = 'ultron://app/index.html';
// A página só carrega o que é dela. Nada de internet.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'";

let win = null, bandeja = null, estado = 'escondido', config = null;

// Endereço próprio (ultron://) no lugar de file://, para a tela enxergar só a pasta dela.
protocol.registerSchemesAsPrivileged([{ scheme: 'ultron', privileges: { standard: true, secure: true } }]);

async function servir(pedido) {
  const arquivo = arquivoDaTela(pedido.url, TELA);
  if (!arquivo) return new Response('Fora da pasta permitida', { status: 403 });
  try {
    const r = await net.fetch(pathToFileURL(arquivo).href);
    const cabecalhos = new Headers(r.headers);
    cabecalhos.set('Content-Security-Policy', CSP);
    cabecalhos.set('X-Content-Type-Options', 'nosniff');
    return new Response(r.body, { status: r.status, headers: cabecalhos });
  } catch {
    return new Response('Não encontrado', { status: 404 });
  }
}

function criarJanela() {
  win = new BrowserWindow({
    ...medidas('barra', screen.getPrimaryDisplay()),
    title: 'Ultron', show: false, frame: false, transparent: true, hasShadow: false,
    resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    skipTaskbar: true, focusable: false, alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, spellcheck: false,
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver'); // fica acima até da barra de tarefas
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); // a tela não abre outras janelas
  win.webContents.on('will-navigate', (e) => e.preventDefault()); // nem sai da própria página
  win.on('blur', () => { if (estado === 'barra') focavel(false); }); // clicou fora: devolve o teclado
  win.on('close', (e) => { if (!app.saindo) { e.preventDefault(); mudar('escondido'); } }); // Alt+F4 só esconde
  win.loadURL(INICIO);
}

function focavel(sim) {
  win.setFocusable(sim);
  win.setSkipTaskbar(true); // no Windows, trocar o foco pode devolver o ícone à barra de tarefas
}

// Em monitor com escala (125%, por exemplo), o Windows arredonda para cima e a tela cheia passava
// 2 pixels da borda. Aqui o pedido diminui de 1 em 1 até a janela caber certinho no monitor.
function encaixar(novo, tela) {
  const m = medidas(novo, tela);
  win.setBounds(m);
  if (novo !== 'cheia') return;
  for (let i = 0; i < 4; i++) {
    const g = win.getBounds(), largo = g.width > tela.bounds.width, alto = g.height > tela.bounds.height;
    if (!largo && !alto) return;
    if (largo) m.width--;
    if (alto) m.height--;
    win.setBounds(m);
  }
}

// Único lugar que troca o estado: 'escondido', 'barra' ou 'cheia'.
function mudar(novo) {
  if (!win || win.isDestroyed() || !['escondido', 'barra', 'cheia'].includes(novo)) return;
  // Vindo de escondido, abre no monitor onde está o mouse. Senão, continua no mesmo.
  const tela = estado === 'escondido' ? screen.getDisplayNearestPoint(screen.getCursorScreenPoint()) : screen.getDisplayMatching(win.getBounds());
  estado = novo;
  win.webContents.send('mudou', novo);
  if (novo === 'escondido') { win.hide(); return; }
  if (novo === 'barra' && win.isFocused()) win.blur();
  encaixar(novo, tela);
  focavel(novo === 'cheia');
  if (novo === 'cheia') { win.show(); win.focus(); } else win.showInactive(); // a barra aparece sem roubar o foco
}

const alternar = () => mudar(estado === 'escondido' ? 'barra' : 'escondido');

// Ícone da bandeja desenhado aqui mesmo: um anel azul com um ponto no meio.
function icone() {
  const n = 32, b = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - 15.5, y - 15.5);
    const a = Math.max(0, Math.min(1, 2.5 - Math.abs(d - 12)), Math.min(1, 5.5 - d)); // borda suave
    b.set([255 * a, 140 * a, 124 * a, 255 * a].map(Math.round), (y * n + x) * 4); // azul, verde, vermelho, opacidade
  }
  return nativeImage.createFromBitmap(b, { width: n, height: n, scaleFactor: 2 });
}

function criarBandeja() {
  bandeja = new Tray(icone());
  bandeja.setToolTip('Ultron');
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir', click: () => mudar('barra') },
    { label: 'Sair', click: () => app.quit() },
  ]));
  bandeja.on('click', alternar);
}

function avisar(texto) {
  console.warn(texto);
  bandeja.displayBalloon({ title: 'Ultron', content: texto, iconType: 'warning' });
}

function ligarAtalho() {
  let ok = false;
  try { ok = globalShortcut.register(config.atalho, alternar); } catch { /* nome de tecla inválido */ }
  if (!ok) avisar(`O atalho ${config.atalho} está ocupado ou é inválido. Troque no config.json. O ícone da bandeja continua funcionando.`);
  return ok;
}

// Só a página do Ultron, no quadro principal, pode pedir alguma coisa.
const confiavel = (e) => win && e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame && e.senderFrame.url.startsWith('ultron://app/');
ipcMain.on('estado', (e, nome) => { if (confiavel(e)) mudar(nome); });
ipcMain.on('teclado', (e) => { if (confiavel(e) && estado === 'barra') { focavel(true); win.focus(); } });

if (!app.requestSingleInstanceLock()) app.quit(); // já tem um aberto: ele aparece e este sai
else {
  app.on('second-instance', () => mudar('barra'));
  app.on('before-quit', () => { app.saindo = true; });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.whenReady().then(() => {
    config = lerConfig(path.join(__dirname, 'config.json'));
    const s = session.defaultSession;
    s.protocol.handle('ultron', servir);
    s.setPermissionRequestHandler((_w, _p, responder) => responder(false)); // microfone, câmera, local: tudo negado
    s.setPermissionCheckHandler(() => false);
    s.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, responder) => responder({ cancel: true }));
    criarJanela();
    criarBandeja();
    if (config.aviso) avisar(config.aviso);
    ligarAtalho();
    screen.on('display-metrics-changed', () => { if (estado !== 'escondido') mudar(estado); }); // mudou a resolução
    screen.on('display-removed', () => { if (estado !== 'escondido') mudar(estado); });
    win.webContents.once('did-finish-load', () => mudar('barra')); // ao abrir, mostra a barra para você ver que ligou
  });
}

// Usado só pelo teste em tests/janela_real.js
module.exports = { mudar, alternar, ver: () => ({ win, estado, config }) };
