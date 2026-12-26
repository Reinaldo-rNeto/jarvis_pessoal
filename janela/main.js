/*
  Janela do Ultron no Windows.

  O que faz: cria uma janela só, que vira barra no topo ou tela cheia, some e volta pelo atalho global
  e mora na bandeja (perto do relógio).

  Como usar (dentro da pasta janela):
    npm install          só na primeira vez
    npm start            abre (ou dois cliques em abrir.bat)
    npm test             confere as regras
    npm run test:janela  abre a janela de verdade e confere foco, atalho e pausa
    npm run medir        mostra quanto o Ultron aberto pesa no PC

  Perguntas rápidas:
  - Qual é o atalho? Ctrl+Alt+U. Para trocar, copie config.exemplo.json com o nome config.json.
  - Por que a barra não atrapalha quem está digitando? Ela aparece sem pegar o foco. Só recebe o
    teclado quando você clica no campo de texto, e devolve ao clicar fora.
  - Escondido gasta placa de vídeo? Não. A janela oculta deixa de receber quadros para desenhar.
  - A tela pode mexer no PC? Não. Ela roda isolada, sem internet, e só pede. Quem confere e decide é este
    processo, pela lista fechada do acoes.js. As áreas nem conseguem pedir.
  - O que é o modo simulado? O padrão: ele diz o que faria e não faz. Para ligar o real, "modoReal": true no config.json.
  - Como paro tudo? Ctrl+Alt+Backspace, ou "Travar ações" na bandeja. Só destrava pela bandeja, mesmo depois
    de reiniciar o Ultron. Se esse atalho estiver ocupado, o modo real não liga.
  - O que pede confirmação? Fechar programa, bloquear, suspender e esquecer uma preferência. Vale 15 segundos; esconder o Ultron cancela.
  - E o segundo cérebro, o escritório e o dashboard? Cada um roda isolado, no próprio endereço, e só recebe
    os arquivos da lista em regras.js. Dos links
    dentro deles, só abrem nota no Obsidian e página do GitHub, e só com o Ultron em tela cheia.
  - "Sem internet" inclui chamada de vídeo e download? Sim. O WebRTC não passa pelo bloqueio de endereços, então tem
    o próprio bloqueio, em duas partes. Download é sempre cancelado.
  - Os dados das áreas se atualizam sozinhos? Sim, enquanto o Ultron estiver aberto. Quem cuida é o observadores.js.
  - E as medidas do PC no painel? São só leitura, no saude.js, e só enquanto a tela pede: na tela cheia ou quando você
    pergunta. Não passam pelo modo simulado nem pela trava, porque não mexem em nada.
  - E o clima e as notícias? Este processo busca, no noticias_clima.js, e entrega só texto. A tela continua sem internet.
    Clicar numa manchete abre a matéria no navegador, só se ela for do próprio site (ou do Google Notícias) e tiver aparecido na tela.
  - E a agenda? Do mesmo jeito, no agenda.js, e só leitura. O endereço secreto do config.json nunca vai para a tela.
  - E os e-mails? No emails.js, só leitura e só quando você pede, com o Ultron à vista. O resumo é feito neste PC. A tela recebe
    remetente, assunto e uma frase; o login fica neste processo e no cofre.
  - E os lembretes? Ficam numa nota do vault, pelo lembretes.js. Anotar é uma ação da lista, então o pânico também segura.
  - E as preferências? Do mesmo jeito, em outra nota, pelo preferencias.js. Esquecer uma pede o seu ok.
  - E as correções ("não falei X, falei Y")? Ficam no correcoes.js, só neste PC. A troca acontece aqui, assim que o texto chega do
    microfone e antes de a tela ver. As palavras certas também vão como dica para o Whisper, que roda neste PC.
  - E o estilo ("fala mais curto")? Fica no mesmo arquivo. Este processo põe o nome dele em cada pergunta ao cérebro.
  - Ele aparece sozinho? Só para avisar de um lembrete na hora ou de um compromisso 10 minutos antes, pelo avisos.js. A barra
    desce sem pegar o teclado. Por causa disso, a agenda é lida também com o Ultron escondido; clima e notícias, não.
  - E as rotinas? São vários passos numa ação só, cadastrados no config.json e rodados pelo acoes.js. A tela só sabe o nome e
    as frases; o pânico para no meio.
  - E a voz? O voz.js liga o Python da pasta voz e conversa com ele por um canal direto, sem porta aberta. Ação sugerida pelo
    cérebro passa pelo acoes.js como qualquer pedido. Esconder o Ultron ou o pânico calam a voz.
  - E o microfone? Só abre pelo botão, com o Ultron à vista, e quem ouve é o Python, neste PC (voz/ouvir.py). A tela continua
    sem permissão de microfone. Esconder, Esc e o pânico fecham o microfone e jogam o som fora.
  - E o "Ouvindo sempre"? Começa desligado. Ligado por você, o Python espera o nome (voz/nome.py), até com o Ultron escondido.
    O ícone da bandeja ganha um ponto vermelho. O pânico desliga, e só você liga de novo. O que ele ouve vale como um pedido escrito:
    ação delicada continua pedindo o seu clique.
  - Quando o Windows me abre, ele aparece? Não: começa só na bandeja, e a barra desce quando você chama ou usa o atalho. Aberto por
    você, mostra a barra. Um lembrete vencido ainda faz a barra descer, como sempre.
  - E se eu chamar com ele escondido? Responde por voz e na barra, que some depois. Lista (notícias, compromissos, e-mails) aparece
    embaixo da barra, sem pegar o teclado (ver tela/listar.js).
  - E com um jogo em tela cheia? O Python percebe (voz/folga.py), tira os modelos da placa de vídeo, e a câmera dos gestos desliga.
  - E se uma parte cair? A voz, os coletores e a tela se religam sozinhos, e a bandeja avisa (quedas.js). Se a tela parar duas vezes
    em 1 minuto, ela não reabre: o aviso pede para você fechar e abrir o Ultron.
  - De onde vem o fundo atrás do vidro? Do papel de parede do Windows, lido na hora e só na memória.
    Trocou o papel de parede? A tela pega o novo na próxima vez que o Ultron aparecer.
*/
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, Menu, Tray, globalShortcut, ipcMain, nativeImage, net, protocol, screen, session, shell } = require('electron');
const { criarAcoes, criarTrava } = require('./acoes');
const { criarAgenda } = require('./agenda');
const { criarAjustes, criarInicio, ESCONDIDO } = require('./ajustes');
const { criarAvisos } = require('./avisos');
const { capturarTela } = require('./captura');
const { criarChamados } = require('./chamados');
const { criarConexoes } = require('./conexoes');
const { criarCorrecoes } = require('./correcoes');
const { criarEmails } = require('./emails');
const { criarExecutores } = require('./executores');
const { criarLembretes } = require('./lembretes');
const { criarNoticiasClima } = require('./noticias_clima');
const { criarObservadores } = require('./observadores');
const { criarPanico } = require('./panico');
const { criarPreferencias } = require('./preferencias');
const { criarQuedas } = require('./quedas');
const { criarRegistro } = require('./registro');
const { criarSaude } = require('./saude');
const { criarVoz } = require('./voz');
const { criarGmail } = require('../integracoes/gmail');
const { medidas, lerConfig, arquivoDaTela, arquivoDaArea, paginaDeArea, soCamera, linkLiberado, tipoDaImagem } = require('./regras');

const TELA = path.join(__dirname, 'tela');
const INICIO = 'ultron://app/index.html';
// Cópia que o próprio Windows guarda do papel de parede em uso
const PAPEL = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Themes', 'TranscodedWallpaper');
const CONFERIR = 10000; // ms entre uma conferida e outra nos avisos
const CONFERIR_GMAIL = 3600000; // ms entre uma conferida e outra no vencimento do login; o aviso sai no máximo uma vez por dia
const SAIDA = 260; // ms para a barra subir antes de a janela sumir
// A página só carrega o que é dela. Nada de internet. O obsidian: só deixa o clique chegar ao abrirLink.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-src ultron://cerebro ultron://escritorio ultron://dashboard ultron://gestos obsidian:; base-uri 'none'; form-action 'none'";
// As áreas: só os próprios arquivos, sem conexão nenhuma, e só dentro da tela do Ultron
const CSP_AREA = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; frame-ancestors ultron://app; base-uri 'none'; form-action 'none'";
// Os gestos precisam de WebAssembly e de ler o modelo de mãos, que também é arquivo deles. Internet, não.
const CSP_GESTOS = CSP_AREA.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'");

let win = null, bandeja = null, estado = 'escondido', config = null, pastas = {};
let acoes = null, trava = null, registrar = null, observadores = null, fora = null, agenda = null, emails = null, lembretes = null, preferencias = null, correcoes = null, avisos = null, voz = null, chamados = null, ajustes = null, inicio = null, conexoes = null, panicoPronto = false; // fora: clima e notícias; panicoPronto: o atalho de pânico registrou

const quedas = criarQuedas({ avisar: (texto) => avisar(texto) });

// "Ouvindo sempre": ligada é a sua escolha, guardada em disco; situacao é o que o Python disse por último
const escuta = { ligada: false, situacao: 'desligada', motivo: '', arquivo: '' };

// Endereço próprio (ultron://) no lugar de file://, para a tela enxergar só a pasta dela.
protocol.registerSchemesAsPrivileged([{ scheme: 'ultron', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

// O WebRTC (chamada de vídeo) não passa pelo onBeforeRequest. Sem encontrar servidor nenhum, ele não conecta por TCP;
// a parte de UDP é fechada no criarJanela. As duas são necessárias: cada uma sozinha deixa a outra passar.
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
// Sem o menu padrão do Electron: ele não aparece, mas os atalhos valem (Ctrl+R deixava a tela vazia, Ctrl+Shift+I abria o inspetor)
Menu.setApplicationMenu(null);

// Muda quando o papel de parede muda. Vazio quando não há imagem (a tela usa um fundo próprio).
function versaoDoPapel() {
  try { return String(Math.round(fs.statSync(PAPEL).mtimeMs)); } catch { return ''; }
}

// Entrega o papel de parede para a tela sem gravar cópia em lugar nenhum
async function servirPapel() {
  try {
    const dados = await fs.promises.readFile(PAPEL), tipo = tipoDaImagem(dados);
    if (tipo) return new Response(dados, { headers: { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch { /* sem papel de parede */ }
  return new Response('Não encontrado', { status: 404 });
}

async function servir(pedido) {
  if (/^ultron:\/\/app\/papel-de-parede(\?|$)/.test(pedido.url)) return servirPapel();
  const daTela = pedido.url.startsWith('ultron://app/');
  const arquivo = daTela ? arquivoDaTela(pedido.url, TELA) : arquivoDaArea(pedido.url, pastas);
  if (!arquivo) return new Response('Fora da pasta permitida', { status: 403 });
  try {
    const r = await net.fetch(pathToFileURL(arquivo).href);
    const cabecalhos = new Headers(r.headers);
    cabecalhos.set('Content-Security-Policy', daTela ? CSP : pedido.url.startsWith('ultron://gestos/') ? CSP_GESTOS : CSP_AREA);
    cabecalhos.set('Cache-Control', 'no-store'); // os dados do vault e dos projetos não ficam em cache no disco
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
  win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp'); // vale também para as áreas
  win.webContents.setWindowOpenHandler(({ url }) => { abrirLink(url); return { action: 'deny' }; }); // a tela não abre outras janelas
  win.webContents.on('will-navigate', (e) => e.preventDefault()); // nem sai da própria página
  win.webContents.on('will-frame-navigate', (e) => { if (!e.isMainFrame && !paginaDeArea(e.url)) { e.preventDefault(); abrirLink(e.url); } });
  win.webContents.on('render-process-gone', (_e, d) => { if (!app.saindo && d.reason !== 'clean-exit') telaCaiu(d.reason); });
  win.on('blur', () => { if (naBarra()) focavel(false); }); // clicou fora: devolve o teclado
  win.on('close', (e) => { if (!app.saindo) { e.preventDefault(); mudar('escondido'); } }); // Alt+F4 só esconde
  win.loadURL(INICIO);
}

// A página parou (falta de memória, por exemplo). Cala a voz, cancela a pergunta aberta e abre a página de novo, na barra.
function telaCaiu(motivo) {
  console.warn(`A tela parou (${motivo}).`);
  acoes.esquecer();
  voz?.mandar('calar', 0);
  if (!quedas.podeReabrir()) { avisar('Minha tela parou de novo. Clique em Sair neste ícone e abra o Ultron outra vez.'); return; }
  win.webContents.once('did-finish-load', () => mudar(estado === 'escondido' ? 'escondido' : 'barra'));
  win.loadURL(INICIO);
  avisar('Minha tela parou, e eu abri de novo. Se você tinha pedido algo, peça outra vez.');
}

// Link clicado dentro de uma área (vale o que linkLiberado aceita) ou manchete clicada (vale o que materia aceita).
// Abre no máximo um por segundo e vira barra para não cobrir o programa. A tela recebe o nome e se deu certo, para o Ultron avisar.
let ultimoLink = 0;
const abrirLink = (url) => abrirFora(linkLiberado(url));
async function abrirFora(link, daNoticia = false) { // daNoticia: manchete que já foi mostrada. Vale também na barra, pelo clique na lista ou por "abre a terceira"
  const agora = Date.now();
  if (!link || (estado !== 'cheia' && !(daNoticia && estado !== 'escondido'))) { win.webContents.send('link', '', false); return; }
  if (agora - ultimoLink < 1000) return;
  ultimoLink = agora;
  try {
    await shell.openExternal(link.url);
    mudar('barra');
    win.webContents.send('link', link.nome, true);
  } catch { win.webContents.send('link', link.nome, false); } // programa não instalado, por exemplo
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

const naBarra = () => estado === 'barra' || estado === 'painel';

// Único lugar que troca o estado: 'escondido', 'barra', 'painel' (barra alta, com os aplicativos) ou 'cheia'.
function mudar(novo) {
  if (!win || win.isDestroyed() || !['escondido', 'barra', 'painel', 'cheia'].includes(novo)) return;
  if (novo === 'painel' && !naBarra()) return; // o painel só existe a partir da barra
  // Vindo de escondido, abre no monitor onde está o mouse. Senão, continua no mesmo.
  const tela = estado === 'escondido' ? screen.getDisplayNearestPoint(screen.getCursorScreenPoint()) : screen.getDisplayMatching(win.getBounds());
  estado = novo;
  if (novo === 'escondido') { acoes.esquecer(); avisos.dispensarTodos(); } // ninguém confirma o que não está vendo; e esconder cala os avisos
  const m = medidas(novo, tela), b = tela.bounds;
  win.webContents.send('mudou', novo, { papel: versaoDoPapel(), cadastro: acoes.catalogo(), rotinas: acoes.rotinas(), voz: !!voz?.pronta(), escuta: verEscuta(), leve: ajustes.ler().leve, conversa: ajustes.ler().conversa, apresentado: ajustes.ler().apresentado, oferecer: podeOferecer(), x: m.x - b.x, y: m.y - b.y, largura: b.width, altura: b.height });
  if (novo === 'escondido') { // espera a tela sair de cena; se mudar de ideia no meio, não some
    setTimeout(() => { if (estado === 'escondido' && !win.isDestroyed()) win.hide(); }, SAIDA);
    return;
  }
  if (novo !== 'cheia' && win.isFocused()) win.blur();
  encaixar(novo, tela);
  focavel(novo === 'cheia');
  if (novo === 'cheia') { win.show(); win.focus(); } else win.showInactive(); // a barra aparece sem roubar o foco
}

// Manda os avisos para a tela. Só um aviso novo faz a barra descer, e "desceu" diz à tela para sumir de novo depois da resposta.
function mostrarAvisos(lista, novo) {
  const desceu = novo && estado === 'escondido';
  if (desceu) mudar('barra');
  win.webContents.send('avisos', lista, desceu);
}
function conferirAvisos() {
  if (win && !win.isDestroyed()) avisos.conferir().catch((e) => console.warn('Não consegui conferir os avisos:', e.message));
}

// Antes de digitar no Chrome: sai da tela cheia e devolve o teclado, para o cursor voltar ao campo de antes
async function sairDaFrente() {
  if (estado === 'cheia') mudar('barra'); else if (win.isFocused()) { focavel(false); win.blur(); } else return;
  await new Promise((r) => setTimeout(r, 250));
}

// O que o serviço de voz respondeu
function paraTela(mensagem) { if (win && !win.isDestroyed()) win.webContents.send('voz', mensagem); }
// O texto do microfone já sai daqui com as palavras que você ensinou
const ensinado = (m) => (typeof m.valor === 'string' ? { ...m, valor: correcoes.aplicar(m.valor) } : m);
function daVoz(m) {
  if (m.tipo === 'ouvi') return paraTela(ensinado(m));
  if (m.tipo === 'microfones') return chegaramMicrofones(m.lista);
  if (['escuta', 'chamou', 'pediu', 'desistiu', 'parou'].includes(m.tipo)) return doNome(m);
  if (m.tipo === 'tela') { if (m.cheia === true) paraTela({ tipo: 'soltar-camera' }); return; } // um jogo, por exemplo, ocupou a tela
  paraTela(m);
  if (m.tipo === 'pronto') { // o Python abriu, ou voltou depois de cair
    quedas.voltou('voz', 'Minha voz voltou.');
    voz?.mandar('microfone', 0, ajustes.ler().microfone); // antes do vigiar, para já abrir o certo
    voz?.mandar('microfones', 0);
    if (escuta.ligada) vigiar();
  }
  if (m.tipo === 'caiu') { situar('falhou', 'A voz parou. Vou ligar de novo.'); quedas.caiu('voz', 'Minha voz parou. Vou tentar ligar de novo sozinho.'); }
}

// ---- "Ouvindo sempre" ----
const verEscuta = () => ({ ligada: escuta.ligada, situacao: escuta.situacao, motivo: escuta.motivo });
const vigiar = () => !!voz?.mandar('vigiar', 0, correcoes.dicas(), escuta.ligada, ajustes.ler().conversa);
// Oferece ligar uma vez só. Nunca liga sozinho.
const podeOferecer = () => !!voz && !escuta.ligada && !trava.travada() && !ajustes.ler().oferecido;
function situar(situacao, motivo = '') {
  escuta.situacao = situacao; escuta.motivo = motivo;
  montarMenu();
  paraTela({ tipo: 'escuta', ...verEscuta() });
}
// O que veio de quem espera o nome. Desligado, o que ainda estava no caminho é jogado fora.
function doNome(m) {
  if (m.tipo === 'escuta') return situar(escuta.ligada ? String(m.valor) : 'desligada', typeof m.motivo === 'string' ? m.motivo : '');
  if (!escuta.ligada) return;
  const conversa = m.tipo === 'chamou' && m.conversa === true;
  if (m.tipo !== 'chamou' || conversa) { if (estado !== 'escondido') paraTela(ensinado(m)); return; } // só o nome traz o Ultron de volta
  chamados.contar('chamados');
  const desceu = estado === 'escondido';
  if (desceu) mudar('barra');
  paraTela({ tipo: 'chamou', conversa: false, desceu });
}
// Liga ou desliga e guarda a escolha. Devolve a frase para a tela.
function ouvirSempre(sim) {
  if (sim && trava.travada()) return 'Ações travadas. Destrave na bandeja antes.';
  if (sim && !voz) return 'Minha voz está desligada no config.json.';
  escuta.ligada = sim;
  if (sim) ajustes.mudar('oferecido', true); // já conhece: não precisa da oferta
  try { if (sim) fs.writeFileSync(escuta.arquivo, ''); else fs.rmSync(escuta.arquivo, { force: true }); } catch (e) { console.warn('A escolha vale só até fechar o Ultron:', e.message); }
  const foi = vigiar();
  situar(sim ? (foi ? 'ligando' : 'falhou') : 'desligada', sim && !foi ? 'Minha voz ainda não está pronta.' : '');
  return !sim ? 'Parei de ouvir.' : foi ? 'Ouvindo. É só chamar.' : 'Minha voz ainda não está pronta. Ligo assim que ela abrir.';
}

// ---- Ajustes ----
let microfones = []; // os nomes que o Python mandou ao abrir. Ele só enxerga aparelho novo quando reabre.
function chegaramMicrofones(lista) { microfones = Array.isArray(lista) ? lista.filter((n) => typeof n === 'string' && n).slice(0, 30) : []; }
const FEITO = {
  microfone: (v) => (v ? 'Vou usar esse microfone.' : 'Vou usar o microfone padrão do Windows.'),
  iniciar: (v) => (v ? 'Vou abrir junto com o Windows.' : 'Não abro mais junto com o Windows.'),
  leve: (v) => (v ? 'Modo leve ligado.' : 'Modo leve desligado.'),
  conversa: (v) => `Depois de responder, ouço por ${v} segundos.`,
  apresentado: () => '',
  oferecido: () => '',
};
// Com as ações travadas, nada muda, menos o "já me apresentei" e o "já ofereci", que não fazem nada no PC
function mudarAjuste(nome, valor) {
  if (typeof nome !== 'string' || !Object.hasOwn(FEITO, nome)) return { ok: false, texto: 'Esse ajuste não existe.' };
  if (!['apresentado', 'oferecido'].includes(nome) && trava.travada()) return { ok: false, texto: 'Ações travadas. Destrave na bandeja antes.' };
  const ok = nome === 'iniciar' ? typeof valor === 'boolean' && inicio.mudar(valor) : ajustes.mudar(nome, valor);
  if (!ok) return { ok, texto: nome === 'iniciar' ? 'O Windows não aceitou a mudança.' : 'Não consegui guardar esse ajuste.' };
  if (nome === 'microfone') voz?.mandar('microfone', 0, valor);
  if (nome === 'conversa' && escuta.ligada) vigiar(); // o Python passa a usar o tempo novo
  return { ok, texto: FEITO[nome](valor) };
}
async function conferirGmail() { const frase = await conexoes.avisoDoGmail(); if (frase) avisar(frase); }

const alternar = () => mudar(estado === 'escondido' ? 'barra' : 'escondido');

// Ícone da bandeja desenhado aqui mesmo: um anel azul com um ponto no meio. Ouvindo sempre: o ponto cresce e fica vermelho.
function icone(ouvindo) {
  const n = 32, b = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - 15.5, y - 15.5);
    const a = Math.max(0, Math.min(1, 2.5 - Math.abs(d - 12)), Math.min(1, (ouvindo ? 8 : 5.5) - d)); // borda suave
    b.set([...(ouvindo && d < 9 ? [60 * a, 60 * a, 255 * a] : [255 * a, 140 * a, 124 * a]), 255 * a].map(Math.round), (y * n + x) * 4); // azul, verde, vermelho, opacidade
  }
  return nativeImage.createFromBitmap(b, { width: n, height: n, scaleFactor: 2 });
}

function criarBandeja() {
  bandeja = new Tray(icone(false));
  bandeja.on('click', alternar);
  montarMenu();
}

const modoReal = () => config.modoReal && panicoPronto;

// Refeito a cada mudança, para o menu mostrar sempre a situação certa
function montarMenu() {
  const travada = trava.travada(), ouvindo = escuta.situacao === 'ligada', deOlho = ouvindo ? ', ouvindo sempre' : '';
  bandeja.setImage(icone(ouvindo));
  bandeja.setToolTip((travada ? 'Ultron: ações travadas' : 'Ultron') + deOlho);
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir', click: () => mudar('barra') },
    { label: 'Ajustes', click: () => { mudar('cheia'); paraTela({ tipo: 'ajustes' }); } },
    { type: 'separator' },
    { label: modoReal() ? 'Modo real' : 'Modo simulado', enabled: false },
    travada ? { label: 'Destravar ações', click: destravar } : { label: 'Travar ações', click: panico },
    { label: 'Ouvindo sempre', type: 'checkbox', checked: escuta.ligada, enabled: !!config.voz && !travada, click: () => { const frase = ouvirSempre(!escuta.ligada); if (estado !== 'escondido') paraTela({ tipo: 'frase', valor: frase }); } },
    { type: 'separator' },
    { label: 'Sair', click: () => app.quit() },
  ]));
}

// Pânico: só trava, nunca destrava. O que ele para, e em que ordem, está no panico.js. Montado quando o app abre.
let pararTudo = null;
function panico() { pararTudo(); }

function destravar() {
  if (!trava.destravar()) avisar('Não consegui destravar. Feche o Ultron e tente de novo.');
  montarMenu();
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

function ligarPanico() {
  try { panicoPronto = globalShortcut.register(config.atalhoPanico, panico); } catch { /* nome de tecla inválido */ }
  if (!panicoPronto) avisar(`O atalho de pânico ${config.atalhoPanico} está ocupado ou é inválido. Fico no modo simulado até você trocar no config.json.`);
  montarMenu();
}

// Só a página do Ultron, no quadro principal, pode pedir alguma coisa.
const confiavel = (e) => win && e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame && e.senderFrame.url.startsWith('ultron://app/');
ipcMain.on('estado', (e, nome) => { if (confiavel(e)) mudar(nome); });
ipcMain.on('panico', (e) => { if (confiavel(e)) panico(); }); // só trava. Não existe pedido de destravar
ipcMain.handle('acao', pedirAcao);
function pedirAcao(e, nome, parametros) {
  if (confiavel(e)) {
    const r = acoes.pedir(nome, parametros);
    if (escuta.ligada && /correcao$/.test(String(nome))) Promise.resolve(r).then(vigiar, () => {}); // a palavra nova já vale como dica
    return r;
  }
  registrar('desconhecida', 'barrada');
  return { resultado: 'barrada', texto: 'Esse pedido não veio da minha tela.' };
}
ipcMain.handle('responder', responderAcao);
function responderAcao(e, codigo, sim) {
  if (confiavel(e)) return acoes.responder(codigo, sim);
  registrar('desconhecida', 'barrada');
  return { resultado: 'barrada', texto: 'Essa resposta não veio da minha tela.' };
}
const medirSaude = criarSaude();
ipcMain.handle('saude', lerSaude);
async function lerSaude(e) { return confiavel(e) ? medirSaude() : null; }
ipcMain.handle('noticias-clima', lerFora);
async function lerFora(e, pediu) { return confiavel(e) ? fora.ler(estado !== 'escondido', pediu === true) : null; } // escondido, não usa a internet. pediu: foi uma pergunta sua
ipcMain.handle('noticias', lerNoticias); // de um tema ou de um assunto; quem confere os dois é o noticias_clima.js
// Um assunto só sai do PC depois do filtro do voz/privacidade.py. Barrou, ou o filtro não respondeu: não busca.
async function lerNoticias(e, tema, assunto) {
  if (!confiavel(e) || estado === 'escondido') return null;
  if (!tema && assunto) {
    const filtro = voz ? await voz.conferir(assunto) : null;
    if (!filtro || filtro.motivo) return { noticias: [], noticiasDe: null, barrou: filtro ? filtro.motivo : 'sem filtro' };
  }
  return fora.perguntar({ tema, assunto });
}
ipcMain.handle('perguntar-da-noticia', perguntarDaNoticia);
// A tela manda a pergunta e os links; o texto das matérias sai do noticias_clima.js e entra no cérebro como texto de fora
async function perguntarDaNoticia(e, vez, texto, modo, links) {
  const materias = confiavel(e) && fora.material(links);
  return !!materias && !!voz?.mandar('pedir', vez, texto, modo, false, correcoes.estilo(), materias);
}
ipcMain.handle('agenda', lerAgenda);
async function lerAgenda(e) { return confiavel(e) ? agenda.ler(estado !== 'escondido') : null; }
ipcMain.handle('emails', lerEmails);
// Outro pedido, o pânico ou esconder o Ultron param o resumo no meio
async function lerEmails(e, tipo, nome) {
  return confiavel(e) && estado !== 'escondido' ? emails.ler(tipo, nome, () => estado !== 'escondido') : null;
}
ipcMain.handle('lembretes', lerLembretes);
async function lerLembretes(e) { return confiavel(e) ? lembretes.ler() : null; }
ipcMain.handle('preferencias', lerPreferencias);
async function lerPreferencias(e) { return confiavel(e) ? preferencias.ler() : null; }
ipcMain.handle('correcoes', lerCorrecoes);
async function lerCorrecoes(e) { return confiavel(e) ? correcoes.ler() : null; }
ipcMain.handle('atalhos', lerAtalhos);
async function lerAtalhos(e) { return confiavel(e) ? correcoes.atalhos() : null; }
ipcMain.handle('estilo', lerEstilo);
async function lerEstilo(e) { return confiavel(e) ? correcoes.estilo() : null; }
ipcMain.handle('perguntar', perguntarAoCerebro);
async function perguntarAoCerebro(e, vez, texto, modo) { return confiavel(e) && !!voz?.mandar('pedir', vez, texto, modo, false, correcoes.estilo()); }
ipcMain.on('falar', (e, vez, texto, modo, comum, chamado) => { if (confiavel(e)) voz?.mandar('falar', vez, texto, modo, comum, chamado === true); });
ipcMain.on('calar', (e, vez) => { if (confiavel(e)) voz?.mandar('calar', vez); });
ipcMain.handle('ouvir', abrirMicrofone);
function abrirMicrofone(e, vez) { return confiavel(e) && estado !== 'escondido' && !!voz?.mandar('ouvir', vez, correcoes.dicas()); }
ipcMain.on('parar-de-ouvir', (e, vez) => { if (confiavel(e)) voz?.mandar('parar', vez); });
ipcMain.handle('ouvir-sempre', trocarEscuta);
function trocarEscuta(e, sim) { return confiavel(e) ? ouvirSempre(sim === true) : null; }
ipcMain.handle('chamado-errado', chamadoErrado);
function chamadoErrado(e, tipo) { return confiavel(e) && ['falsos', 'perdidos'].includes(tipo) ? chamados.contar(tipo) : null; }
ipcMain.handle('ajustes', lerAjustes);
async function lerAjustes(e) {
  if (!confiavel(e)) return null;
  const { atalho, atalhoPanico } = config;
  return { ...ajustes.ler(), iniciar: inicio.ligado(), ouvindo: escuta.ligada, voz: !!voz, microfones, modoReal: modoReal(), atalho, atalhoPanico, conexoes: await conexoes.ler() };
}
ipcMain.handle('mudar-ajuste', trocarAjuste);
function trocarAjuste(e, nome, valor) { return confiavel(e) ? mudarAjuste(nome, valor) : null; }
ipcMain.on('aviso-visto', dispensarAviso);
function dispensarAviso(e, codigo) { if (confiavel(e)) avisos.dispensar(codigo); }
ipcMain.on('noticia', abrirNoticia);
function abrirNoticia(e, link) { if (confiavel(e)) abrirFora(fora.materia(link), true); }
ipcMain.on('teclado', (e) => { if (confiavel(e) && naBarra()) { focavel(true); win.focus(); } });

if (!app.requestSingleInstanceLock()) app.quit(); // já tem um aberto: ele aparece e este sai
else {
  app.on('second-instance', (_e, argumentos) => { if (!argumentos.includes(ESCONDIDO)) mudar('barra'); }); // o Windows abrindo de novo não chama a barra
  app.on('before-quit', () => { app.saindo = true; });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); observadores?.parar(); voz?.parar(); });
  app.whenReady().then(() => {
    config = lerConfig(path.join(__dirname, 'config.json'));
    const dados = app.getPath('userData'); // fora do projeto e do git
    trava = criarTrava(path.join(dados, 'acoes-travadas'));
    registrar = criarRegistro(path.join(dados, 'acoes.jsonl'));
    lembretes = criarLembretes({ vault: config.vault });
    preferencias = criarPreferencias({ vault: config.vault, copia: path.join(dados, 'Preferências do Ultron (anterior).md') });
    correcoes = criarCorrecoes({ arquivo: path.join(dados, 'correcoes.json') });
    chamados = criarChamados({ arquivo: path.join(dados, 'chamados.json') });
    escuta.arquivo = path.join(dados, 'ouvindo-sempre');
    escuta.ligada = config.voz && !trava.travada() && fs.existsSync(escuta.arquivo);
    agenda = criarAgenda({ endereco: config.agenda });
    const gmail = criarGmail();
    emails = criarEmails({ gmail });
    ajustes = criarAjustes({ arquivo: path.join(dados, 'ajustes.json') });
    inicio = criarInicio({ app });
    inicio.atualizar();
    conexoes = criarConexoes({ config, gmail, vozPronta: () => !!voz?.pronta() });
    avisos = criarAvisos({ lembretes, agenda, mostrar: mostrarAvisos });
    const executores = criarExecutores({ shell, sairDaFrente, lembretes, preferencias, correcoes, avisos, capturar: () => capturarTela(win), pastaPrints: path.join(app.getPath('pictures'), 'Ultron') });
    acoes = criarAcoes({ cadastro: config, trava, modoReal, registrar, executores });
    fora = criarNoticiasClima(config.clima);
    pararTudo = criarPanico({
      trava,
      calarTela: () => paraTela({ tipo: 'silencio' }),
      desligarEscuta: () => { if (escuta.ligada) ouvirSempre(false); },
      esquecerPergunta: () => acoes.esquecer(),
      pararEmails: () => emails.parar(),
      aoTravar: () => { montarMenu(); avisar('Ações travadas. Para destravar, clique com o botão direito neste ícone.'); },
    });
    pastas = {
      cerebro: config.segundoCerebro || path.join(__dirname, '..', '..', 'Projeto_SecondBrain3D'),
      escritorio: path.join(__dirname, '..', 'escritorio'),
      dashboard: path.join(__dirname, '..', 'dashboard'),
      gestos: path.join(__dirname, '..', 'gestos'),
    };
    const s = session.defaultSession;
    s.protocol.handle('ultron', servir);
    // Microfone, local e o resto: negados. Câmera: só a página dos gestos, e só na tela cheia.
    s.setPermissionRequestHandler((_w, p, responder, d) => responder(estado === 'cheia' && soCamera(p, d.requestingUrl, d.mediaTypes)));
    s.setPermissionCheckHandler((_w, p, origem, d) => estado === 'cheia' && soCamera(p, origem, [d.mediaType]));
    s.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, responder) => responder({ cancel: true }));
    s.on('will-download', (e) => e.preventDefault()); // nenhuma página daqui baixa arquivo
    criarJanela();
    criarBandeja();
    if (config.aviso) avisar(config.aviso);
    ligarAtalho();
    ligarPanico();
    if (config.observadores) {
      observadores = criarObservadores({ avisar, coletores: [
        { nome: 'cerebro', titulo: 'O segundo cérebro', script: path.join(pastas.cerebro, 'gerar.py'), sinal: path.join(pastas.cerebro, 'vivo.js') },
        { nome: 'dashboard', titulo: 'O dashboard', script: path.join(pastas.dashboard, 'coletar.py'), sinal: path.join(pastas.dashboard, '.vivo') },
      ] });
      observadores.comecar();
    }
    if (config.voz) { voz = criarVoz({ receber: daVoz }); voz.ligar(); }
    screen.on('display-metrics-changed', () => { if (estado !== 'escondido') mudar(estado); }); // mudou a resolução
    screen.on('display-removed', () => { if (estado !== 'escondido') mudar(estado); });
    win.webContents.once('did-finish-load', () => { // aberto por você, mostra a barra; aberto pelo Windows, fica só na bandeja
      mudar(process.argv.includes(ESCONDIDO) ? 'escondido' : ajustes.ler().apresentado ? 'barra' : 'cheia'); conferirAvisos(); // na primeira vez, a tela cheia, com a apresentação. O aviso vencido aparece dos dois jeitos
      setInterval(conferirAvisos, CONFERIR);
      conferirGmail(); setInterval(conferirGmail, CONFERIR_GMAIL);
    });
  });
}

// Usado só pelo teste em tests/janela_real.js
module.exports = { mudar, alternar, panico, destravar, pedirAcao, responderAcao, lerSaude, lerFora, lerNoticias, perguntarDaNoticia, lerAgenda, lerEmails, lerLembretes, lerPreferencias, lerCorrecoes, lerAtalhos, lerEstilo, perguntarAoCerebro, abrirMicrofone, trocarEscuta, chamadoErrado, lerAjustes, trocarAjuste, dispensarAviso, conferirAvisos, abrirNoticia, ver: () => ({ win, estado, config, trava }) };
