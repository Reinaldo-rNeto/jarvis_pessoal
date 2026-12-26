/*
  Teste com a janela de verdade. Como rodar, na pasta janela, com o Ultron fechado:  npm run test:janela
  A janela aparece e some sozinha por alguns segundos. Não mexa no mouse nem no teclado até acabar.
  Usa uma pasta de dados temporária. Para guardar imagens: defina ULTRON_FOTOS com uma pasta.

  Perguntas rápidas:
  - Por que não usar win.isFocused() para saber quem tem o teclado? O Windows só dá o foco a um programa que
    acabou de receber uma tecla ou clique. Quando ele nega, o isFocused() responde "sim" mesmo assim, e o
    teste falhava sem haver defeito. Por isso a pergunta vai direto ao Windows, pelo PowerShell.
  - Por que o teste aperta F24? É uma tecla global que quase nenhum programa usa. Com ela o Ultron ganha o foco de verdade.
*/
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { app, globalShortcut, Menu, session, shell } = require('electron');
const abertos = []; // o teste anota os links no lugar de abrir o programa de verdade
shell.openExternal = async (url) => { abertos.push(url); };
const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-teste-'));
app.setPath('userData', dados);
fs.writeFileSync(path.join(dados, 'ajustes.json'), '{"apresentado":true,"oferecido":true}'); // sem a primeira abertura nem a oferta, que têm a própria parte
app.setPath('pictures', dados); // o print do teste vai para a pasta temporária
// Cadastro de mentira, no lugar do config.json: o teste não depende do que está neste PC, e os coletores ficam desligados. O modo real fica ligado de
// propósito em uma parte, para provar que o pânico segura. Precisa vir antes do main.js.
const regras = require('../regras'), { medidas } = regras;
const vault = path.join(dados, 'vault'), notaDosLembretes = path.join(vault, 'pessoal', 'Lembretes.md'); fs.mkdirSync(path.dirname(notaDosLembretes), { recursive: true }); // vault de mentira
regras.lerConfig = () => ({ ...regras.PADRAO, aviso: '', observadores: false, vault, programas: { spotify: { nome: 'Spotify', apelidos: [], caminho: 'C:\\nao-existe\\Spotify.exe', argumentos: [] } },
  sites: { github: { nome: 'GitHub', apelidos: [], endereco: 'https://github.com/' } }, // o openExternal lá de cima só anota
  rotinas: { foco: { nome: 'Modo foco', frases: ['modo foco'], passos: [{ acao: 'abrir_programa', programa: 'spotify' }, { acao: 'abrir_site', site: 'github' }] }, manha: { nome: 'Manhã', frases: ['bom dia'], passos: [{ acao: 'abrir_site', site: 'github' }] } } });
// Um clique seu no "Sim" durante o teste não pode bloquear nem suspender o PC: aqui essas duas ações só fingem.
const pecas = require('../executores'), { criarExecutores } = pecas;
pecas.criarExecutores = (o) => ({ ...criarExecutores(o), bloquear_tela: async () => 'Bloqueio de mentira.', suspender: async () => 'Suspensão de mentira.' });
// Internet de mentira: clima e manchetes fixos, contando os pedidos. Uma manchete vem com código, para provar que vira texto.
const noticiasClima = require('../noticias_clima'), { criarNoticiasClima } = noticiasClima;
let buscas = 0, daAgenda = 0, horaFalsa = 0, caiu = false;
const manchete = (titulo, link) => `<item><title>${titulo}</title><link>${link}</link><pubDate>${new Date().toUTCString()}</pubDate></item>`;
noticiasClima.criarNoticiasClima = (o) => criarNoticiasClima({ ...o, agora: () => Date.now() + horaFalsa, buscar: async (url) => {
  buscas++;
  if (caiu) throw new Error('sem internet');
  if (url.includes('open-meteo')) return JSON.stringify({ current: { temperature_2m: 28, weather_code: 82 }, hourly: { precipitation_probability: [80] }, daily: { temperature_2m_max: [31], temperature_2m_min: [24] } });
  if (url.includes('q=nada')) return '<channel></channel>';
  if (url.includes('news.google')) return '<channel>' + [1, 2, 3, 4, 5].map((n) => manchete(`Eclipse ${n} &lt;img src=x onerror=&quot;window.furou=1&quot;&gt; - Jornal`, 'https://news.google.com/rss/articles/' + n).replace('</item>', '<source url="https://jornal">Jornal</source></item>')).join('') + '</channel>';
  if (url.includes('agenciabrasil')) return manchete('Uma manchete do país, também comprida, para ocupar as duas linhas que o painel permite', 'https://agenciabrasil.ebc.com.br/geral/teste');
  if (url.includes('g1.globo')) return [1, 2, 3, 4, 5].map((n) => manchete(`Manchete ${n} do G1, comprida o bastante para ocupar as duas linhas que o painel permite`, 'https://g1.globo.com/teste/' + n)).join('');
  return url.includes('tecnoblog') ? manchete('Manchete &lt;img src=x onerror=&quot;window.furou=1&quot;&gt;de tecnologia', 'https://tecnoblog.net/noticias/teste/') + manchete('Uma manchete bem comprida para conferir se ela para na segunda linha e não empurra o resto do painel para fora da tela', 'https://tecnoblog.net/noticias/longa/')
    : manchete('Outra manchete comprida, agora sobre jogos, para ocupar as duas linhas que o painel permite', 'https://br.ign.com/jogo/1/teste') + manchete('Mais uma manchete de jogos que também ocupa duas linhas inteiras no painel', 'https://br.ign.com/jogo/2/teste');
} });
// Agenda de mentira: quatro eventos de dia todo e um às 23:59, um deles com código no título
const pecasAgenda = require('../agenda'), { criarAgenda } = pecasAgenda, hojeIcs = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
const compromisso = (titulo, hora) => `BEGIN:VEVENT\r\nDTSTART${hora ? ':' + hojeIcs() + hora : ';VALUE=DATE:' + hojeIcs()}\r\nSUMMARY:${titulo}\r\nEND:VEVENT\r\n`;
let logoMais = []; // eventos que o teste acrescenta no meio do caminho, para conferir o aviso
const comLogoMais = (a) => ({ ler: async (b) => { const r = await a.ler(b); return { ...r, eventos: r.eventos && [...r.eventos, ...logoMais] }; } });
pecasAgenda.criarAgenda = () => comLogoMais(criarAgenda({ endereco: 'https://calendar.google.com/calendar/ical/teste/private-0/basic.ics', agora: () => Date.now() + horaFalsa, buscar: async () => {
  buscas++; daAgenda++;
  if (caiu) throw new Error('sem internet');
  return 'BEGIN:VCALENDAR\r\n' + compromisso('<img src=x onerror="window.furou=1">Folga') + compromisso('Um compromisso de título bem comprido para conferir se ele para no fim da linha') + compromisso('Três') + compromisso('Quatro') + compromisso('Gravar vídeo', 'T235900') + 'END:VCALENDAR';
} }));
// E-mails de mentira: o teste nunca lê a conta de verdade. "segurar" deixa a resposta esperando, para conferir o cancelamento.
const pecasEmail = require('../emails'), { criarEmails } = pecasEmail, caixaFalsa = { pedidos: [], erro: null, quantos: 2, soltar: null, segurar: false };
pecasEmail.criarEmails = () => criarEmails({ anotar() {}, gmail: { buscar: async (tipo, nome) => {
  caixaFalsa.pedidos.push([tipo, nome]);
  if (caixaFalsa.segurar) await new Promise((r) => { caixaFalsa.soltar = r; });
  if (caixaFalsa.erro) throw caixaFalsa.erro;
  return { mais: caixaFalsa.quantos === 5, aviso: null, emails: Array.from({ length: caixaFalsa.quantos }, (_, i) => ({ nome: i ? 'Banco' : 'Maria', remetente: i ? 'Banco (aviso@exemplo.com)' : 'Maria (maria@exemplo.com)', assunto: i ? 'Um assunto bem comprido para conferir se ele quebra a linha e não sai do painel' : '<img src=x onerror="window.furou=1">Reunião', frase: 'Pede para confirmar a presença em [link] ainda hoje, porque a sala precisa ser reservada até o fim da tarde.', resumido: true })) };
} } });
// O painel de conexões não olha o login de verdade, e o teste não mexe no que abre com o Windows
require('../../integracoes/gmail').criarGmail = () => ({ situacao: async () => ({ ligado: true, vencido: false, vence: Date.now() + 1000 * 60 * 60 }) });
let abreComWindows = false; app.getLoginItemSettings = () => ({ openAtLogin: abreComWindows, executableWillLaunchAtLogin: abreComWindows }); app.setLoginItemSettings = (o) => { abreComWindows = o.openAtLogin; };
// Voz de mentira: anota o que a tela manda, e o teste responde no lugar do Python. Começa desligada, para não mexer nos outros testes.
// A frase pronta já ganha o primeiro som, porque o texto espera por ele; com "muda", não ganha.
// filtro: o que o voz/privacidade.py diria do assunto de uma busca. null deixa sair.
const vozFalsa = { ligada: false, filtro: null, muda: false, mandadas: [], responder: null };
require('../voz').criarVoz = ({ receber }) => { vozFalsa.responder = receber; return { ligar() {}, parar() {}, pronta: () => vozFalsa.ligada, conferir: async () => ({ motivo: vozFalsa.filtro }),
  mandar(tipo, id, texto, modo, comum, estilo, externo) { if (vozFalsa.ligada) vozFalsa.mandadas.push({ tipo, id, texto, modo, comum, estilo, ...(externo && { externo }) }); if (vozFalsa.ligada && !vozFalsa.muda && tipo === 'falar') setImmediate(receber, { tipo: 'volume', id, valor: .3 }); return vozFalsa.ligada; } }; };
const { mudar, alternar, panico, destravar, pedirAcao, responderAcao, lerSaude, lerFora, lerNoticias, perguntarDaNoticia, lerAgenda, lerEmails, lerLembretes, lerPreferencias, lerCorrecoes, lerAtalhos, lerEstilo, perguntarAoCerebro, abrirMicrofone, trocarEscuta, chamadoErrado, lerAjustes, trocarAjuste, dispensarAviso, conferirAvisos, abrirNoticia, ver } = require('../main');

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// Espera até a condição valer. Mais rápido e mais firme do que um tempo fixo.
async function ate(cond, max) { const fim = Date.now() + max; while (Date.now() < fim) { if (await cond()) return true; await espera(40); } return false; }
// Ajudante do Windows: a cada linha recebida responde qual janela está com o teclado. A linha "tecla" aperta F24 antes.
const AJUDANTE = `
Add-Type 'using System;using System.Runtime.InteropServices;public class W{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]public static extern void keybd_event(byte v,byte s,uint f,UIntPtr e);}'
while($null -ne ($c=[Console]::In.ReadLine())){
  if($c -eq 'tecla'){[W]::keybd_event(0x87,0,0,[UIntPtr]::Zero);[W]::keybd_event(0x87,0,2,[UIntPtr]::Zero)}
  [Console]::Out.WriteLine([W]::GetForegroundWindow().ToString())
}`;
const windows = spawn('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(AJUDANTE, 'utf16le').toString('base64')], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
const respostas = require('node:readline').createInterface({ input: windows.stdout })[Symbol.asyncIterator]();
async function perguntar(linha) { windows.stdin.write(linha + '\n'); return (await respostas.next()).value; }
const comTeclado = async (win) => (await perguntar('')) === String(win.getNativeWindowHandle().readInt32LE(0));
let falhas = 0;
// Normal: cerca de 2 minutos e meio. Se algo travar, termina com falha em vez de esperar para sempre.
setTimeout(() => { console.log('FALHA o teste passou de 240 s e foi encerrado'); app.exit(1); }, 240000);
function confere(nome, ok, extra = '') { if (!ok) falhas++; console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome} ${extra}`); }
async function foto(win, nome) {
  if (process.env.ULTRON_FOTOS) fs.writeFileSync(path.join(process.env.ULTRON_FOTOS, nome + '.png'), (await win.webContents.capturePage()).toPNG());
}

app.whenReady().then(async () => {
  const erros = [];
  app.on('web-contents-created', (_e, w) => ouvir(w));
  const ouvir = (w) => w.on('console-message', (e) => { if (e.level === 'error' && !/example\.com|Loading the script 'ultron:\/\/cerebro\/data\.js'|^Framing '/.test(e.message)) erros.push(e.message); });
  try {
    if (ver().win) ouvir(ver().win.webContents);
    await espera(2500);
    const { win, config } = ver(), js = (c) => win.webContents.executeJavaScript(c), quadros = () => js('+document.body.dataset.quadros');
    confere('abre como barra, visível', ver().estado === 'barra' && win.isVisible());
    confere('barra não tem o foco', !await comTeclado(win));
    confere('sempre por cima', win.isAlwaysOnTop());
    confere('atalho registrado', globalShortcut.isRegistered(config.atalho), config.atalho);
    const a = await quadros(); await espera(1000); const b = await quadros();
    confere('barra desenha', b - a > 20, `${b - a} quadros em 1 s`);
    await foto(win, 'barra');

    alternar(); await espera(500);
    const c = await quadros(); await espera(1500); const d = await quadros();
    confere('escondido some', !win.isVisible());
    await js('Promise.all([window.ultron.noticiasClima(),window.ultron.agenda()])'); confere('escondido não busca clima nem notícias, e a agenda só uma vez', buscas === daAgenda && daAgenda <= 1, `${buscas} pedidos`);
    confere('escondido não desenha', d === c, `${d - c} quadros em 1,5 s`);

    alternar(); await espera(500);
    confere('volta sem pegar o foco', win.isVisible() && !await comTeclado(win));
    await js("document.querySelector('#cmd-barra').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))"); await espera(400);
    confere('clicar no campo libera o teclado', win.isFocusable());
    globalShortcut.register('F24', () => js("document.querySelector('#trocar').click()")); // a tecla dá ao Ultron o direito ao foco
    await perguntar('tecla'); await espera(700); globalShortcut.unregister('F24');
    confere('tela cheia recebe o teclado', await comTeclado(win));
    const t = require('electron').screen.getDisplayMatching(win.getBounds()).bounds, g = win.getBounds();
    confere('tela cheia cobre o monitor', JSON.stringify(t) === JSON.stringify(g), JSON.stringify(g));
    await foto(win, 'cheia');
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await espera(500);
    confere('Esc volta para a barra', ver().estado === 'barra' && win.getBounds().height < 200 && !win.isFocusable());
    confere('Esc devolve o teclado ao outro programa', !await comTeclado(win));

    // O visual: núcleo, vidro, papel de parede e a animação de abrir aplicativo
    confere('núcleo ligado', await js("glOk&&!g.isContextLost()&&g.getError()===0"));
    confere('vidro com lente', await js("getComputedStyle(document.querySelector('.barra')).backdropFilter.includes('url(')"));
    confere('papel de parede do Windows', await js("temPapel"));
    await js("pedir('ativa o modo bruto')"); await espera(900); await foto(win, 'barra-bruto');
    await js("pedir('modo normal')"); await espera(300);
    await js("void pedir('abre o spotify')"); await espera(450);
    confere('abrir app: a barra cresce', ver().estado === 'painel' && win.getBounds().height > 300, `${ver().estado}, altura ${win.getBounds().height}`);
    confere('abrir app: não pega o teclado', !await comTeclado(win));
    await ate(() => js('foco>.8'), 1000); await foto(win, 'painel');
    confere('abrir app: a barra volta', await ate(() => ver().estado === 'barra' && win.getBounds().height < 200, 3000));
    confere('abrir app: depois some', await ate(() => ver().estado === 'escondido' && !win.isVisible(), 7000));
    alternar(); await espera(500);
    await js("void pedir('abre o spotify')"); await espera(400); alternar(); await espera(600); alternar(); await espera(600);
    confere('esconder no meio cancela a animação', ver().estado === 'barra' && await js("!ocupado&&!document.body.classList.contains('busca')"));
    mudar('cheia'); await espera(500);
    await js("pedir('estado confirmar')"); await espera(800); await foto(win, 'cheia-confirmar');
    confere('visual da confirmação', await js("ult.estado==='confirmar'"));

    // Ações: a tela pede, o processo principal decide
    const fala = () => js("document.querySelector('#txt').textContent"), pedido = async (t) => { await js(`void pedir(${JSON.stringify(t)})`); await espera(250); return fala(); };
    confere('desligar o PC é recusado', /não faço/.test(await pedido('desliga o pc')));
    confere('volume no modo simulado', /^Simulado: eu aumentaria/.test(await pedido('aumenta o volume')), await fala());
    confere('rotina no modo simulado', await pedido('ultron, modo foco') === 'Simulado: eu rodaria Modo foco (2 passos).' && !abertos.length, await fala());
    confere('programa sem cadastro é avisado', /config\.json/.test(await pedido('abre o photoshop')));
    confere('a tela não recebe caminhos', await js("cadastro.length===2&&rotinas.length===2&&!rotinas.some((r)=>r.passos)&&!/exe|:/i.test(cadastro.map((c)=>Object.values(c).join()).join())"));
    confere('ação fora da lista é barrada', await js("window.ultron.acao('desligar',{}).then((r)=>r.resultado==='barrada')"));
    const area = win.webContents.mainFrame.frames.find((f) => f.url.startsWith('ultron://dashboard/'));
    confere('pedido vindo de uma área é barrado', !!area && pedirAcao({ sender: win.webContents, senderFrame: area }, 'tirar_print', {}).resultado === 'barrada');
    // Saúde do PC: números de verdade no painel e na resposta
    const painel = () => js("[...document.querySelectorAll('#pc .med b')].map((b)=>b.textContent).join()");
    confere('painel com as medidas do PC', await ate(async () => /^\d+%,\d+%,(\d+%|—),(\d+%|—),\d+%,(\d+ °C|—)$/.test(await painel()), 5000), await painel());
    confere('a barrinha acompanha o número', await js("[...document.querySelectorAll('#pc .med')].filter((m)=>m.querySelector('i')).every((m)=>{const t=m.querySelector('b').textContent;return m.querySelector('i').style.getPropertyValue('--v')===(t==='—'?'0%':t)})"));
    await js("void pedir('como está meu PC?')");
    confere('responde como está o PC', await ate(async () => /^(Tudo bem|Atenção)/.test(await fala()), 5000), await fala());
    confere('uma área não lê as medidas', !!area && await lerSaude({ sender: win.webContents, senderFrame: area }) === null);
    // Clima e notícias
    const texto = (s) => js(`document.querySelector(${JSON.stringify(s)}).textContent`);
    confere('painel com o clima', await ate(async () => await texto('#graus') === '28°', 3000) && await texto('#cidade') === 'Recife', `${await texto('#ceu')}, ${await texto('#faixa')}`);
    confere('quatro manchetes, só como texto', await js("document.querySelectorAll('#noticias button').length===4&&!document.querySelector('#noticias img')&&!window.furou"));
    confere('painel da agenda: três eventos, só como texto', await ate(() => js("document.querySelectorAll('#agenda .item').length===3"), 2000) && await texto('#agenda-hora') === 'mais 2' && await js("!document.querySelector('#agenda img')&&!window.furou"), await texto('#agenda'));
    confere('evento com hora não some atrás dos de dia todo', /23:59Gravar vídeo$/.test(await texto('#agenda')));
    confere('título comprido não sai do painel', await js("(()=>{const p=document.querySelector('#agenda').getBoundingClientRect();return [...document.querySelectorAll('#agenda span')].every((s)=>s.getBoundingClientRect().right<=p.right+1&&s.getBoundingClientRect().height<30)})()"));
    confere('uma área não lê a agenda', !!area && await lerAgenda({ sender: win.webContents, senderFrame: area }) === null);
    // Lembretes: gravam na nota mesmo no modo simulado, e entram no painel. Às 23:59 para o teste valer a qualquer hora.
    const nota = () => (fs.existsSync(notaDosLembretes) ? fs.readFileSync(notaDosLembretes, 'utf8') : '');
    confere('lembrete sem horário: ele pergunta', /^Quando\?/.test(await pedido('me lembra de abrir o <b>Spotify</b>')) && nota() === '', await fala());
    confere('a resposta completa o lembrete', /^Anotado: hoje, 23:59\. Abrir/.test(await pedido('hoje às 23:59')) && /- \[ \] \d{4}-\d\d-\d\d 23:59 Abrir o <b>Spotify<\/b>\n$/.test(nota()), await fala());
    confere('o lembrete entra no painel, só como texto', await ate(() => js("[...document.querySelectorAll('#agenda .lembrete span')].map((s)=>s.textContent).join()==='Abrir o <b>Spotify</b>'&&document.querySelectorAll('#agenda .item').length===3"), 2000) && await texto('#agenda-hora') === 'mais 3', await texto('#agenda'));
    confere('responde quais são os lembretes', await ate(async () => { await pedido('quais meus lembretes?'); return /^Hoje, 23:59\. Abrir/.test(await fala()); }, 2000), await fala());
    panico(); const antesDaTrava = nota();
    confere('com as ações travadas não anota', /travadas/.test(await pedido('me lembra de sair amanhã')) && nota() === antesDaTrava, await fala()); destravar();
    confere('uma área não lê os lembretes', !!area && await lerLembretes({ sender: win.webContents, senderFrame: area }) === null);
    // Preferências: outra nota do vault, também no modo simulado
    const notaPref = path.join(vault, 'pessoal', 'Preferências do Ultron.md'), pref = () => (fs.existsSync(notaPref) ? fs.readFileSync(notaPref, 'utf8') : ''), sabe = () => js("[...document.querySelectorAll('#sabe-lista span')].map((s)=>s.textContent).join('|')");
    const diz = async (t, certo) => { await js(`void pedir(${JSON.stringify(t)})`); return ate(async () => certo.test(await fala()), 2000); };
    confere('sem nada guardado, ele diz', await diz('o que você sabe sobre mim?', /^Ainda não guardei nada/) && await js("document.querySelector('#sabe').hidden"), await fala());
    confere('guarda a preferência e repete', await diz('lembra que eu prefiro <b>café</b> sem açúcar', /^Guardei: Prefiro <b>café/) && pref().endsWith('\n- Prefiro <b>café</b> sem açúcar\n'), await fala());
    const antesDaSenha = pref();
    confere('recusa dado sensível', await diz('guarda que minha senha é gato', /sensível/) && pref() === antesDaSenha, await fala());
    await diz('guarda que café só até as 16h', /^Guardei/); await diz('guarda que meu editor é o VS Code', /^Guardei/);
    confere('mostra a lista, só como texto', await diz('o que você sabe sobre mim?', /^Sei 3 coisas/) && await sabe() === 'Prefiro <b>café</b> sem açúcar|Café só até as 16h|Meu editor é o VS Code', await sabe());
    fs.appendFileSync(notaPref, Array.from({ length: 30 }, (_, i) => `- Linha ${i} escrita à mão\n`).join('')); await js('mostrarPreferencias()');
    confere('lista comprida rola e não passa do rodapé', await js("document.querySelector('#sabe').getBoundingClientRect().bottom<=document.querySelector('.pe').getBoundingClientRect().top&&document.querySelector('#sabe-lista').scrollHeight>document.querySelector('#sabe-lista').clientHeight&&document.querySelector('#sabe-lista').clientHeight>60"), await js("document.querySelector('#sabe-lista').clientHeight+' px'"));
    await foto(win, 'cheia-preferencias');
    confere('duas combinam: pergunta qual', await diz('esquece o café', /^Achei 2/), await fala());
    confere('a resposta escolhe uma, e pede o ok', await diz('açúcar', /^Esquecer: Prefiro .+\?$/) && /Prefiro <b>/.test(pref()), await fala());
    await js('void responder(false)'); await ate(async () => /não fiz nada/.test(await fala()), 2000);
    confere('sem o ok, não apaga', /Prefiro <b>/.test(pref()));
    await diz('esquece isso', /^Esquecer: Prefiro/); await js('void responder(true)');
    confere('com o ok, apaga e tira da lista', await ate(async () => /^Esqueci: Prefiro/.test(await fala()) && !/Prefiro/.test(await sabe()), 2000) && !/Prefiro <b>/.test(pref()) && /Café só até/.test(pref()), await fala());
    confere('a versão anterior fica na cópia', fs.readdirSync(dados).some((n) => /anterior/.test(n) && /Prefiro <b>/.test(fs.readFileSync(path.join(dados, n), 'utf8'))));
    panico(); const prefTravada = pref();
    confere('travado: não guarda, mas mostra', await diz('guarda que gosto de chá', /travadas/) && pref() === prefTravada && await diz('o que você sabe sobre mim?', /^Sei 32 coisas/), await fala()); destravar();
    confere('uma área não lê as preferências', !!area && await lerPreferencias({ sender: win.webContents, senderFrame: area }) === null);
    await js("document.querySelector('#sabe-fechar').click()");
    confere('a coluna da direita cabe na tela', await js("document.querySelector('.dir').lastElementChild.getBoundingClientRect().bottom<=document.querySelector('.pe').getBoundingClientRect().top"), await js("Math.round(document.querySelector('.dir').lastElementChild.getBoundingClientRect().bottom)+' de '+Math.round(document.querySelector('.pe').getBoundingClientRect().top)"));
    await foto(win, 'cheia-noticias');
    confere('uma área não lê clima nem notícias', !!area && await lerFora({ sender: win.webContents, senderFrame: area }) === null && await lerNoticias({ sender: win.webContents, senderFrame: area }, 'mundo') === null);
    abrirNoticia({ sender: win.webContents, senderFrame: area }, 'https://tecnoblog.net/noticias/teste/'); await js("window.ultron.abrirNoticia('https://tecnoblog.net/outra')"); await espera(200);
    confere('só abre manchete que está na tela', abertos.length === 0 && ver().estado === 'cheia', abertos.join());
    await js("[...document.querySelectorAll('#noticias button')].find((b)=>/Tecnoblog/.test(b.textContent)).click()");
    confere('clicar na manchete abre a matéria e vira barra', await ate(() => ver().estado === 'barra', 1500) && await ate(async () => await fala() === 'Abri no Tecnoblog.', 1500) && abertos.join() === 'https://tecnoblog.net/noticias/teste/', abertos.join());
    abertos.length = 0; await js("void pedir('vai chover?')");
    confere('responde da barra, sem abrir a tela cheia', await ate(async () => await fala() === 'Está chovendo agora.', 1500) && ver().estado === 'barra', await fala());
    await js("void pedir('o que tenho hoje?')");
    confere('responde a agenda da barra', await ate(async () => await fala() === '5 hoje. 23:59: Gravar vídeo.', 1500) && ver().estado === 'barra', await fala());
    await js("void pedir('boa tarde')");
    confere('boa tarde abre a tela cheia com o resumo', await ate(async () => /^Boa tarde\. Hoje: 5 compromissos e 1 lembrete\. 28 °C, .+\.$/.test(await fala()), 2000) && ver().estado === 'cheia' && await texto('#graus') === '28°', await fala());
    await espera(500); await foto(win, 'cheia-boa-tarde');
    confere('a frase do resumo não encosta no rodapé', await js("document.querySelector('#txt').getBoundingClientRect().bottom<=document.querySelector('.pe').getBoundingClientRect().top"));
    mudar('barra'); await espera(400);
    await js("void pedir('quais as notícias?')");
    confere('as notícias abrem a tela cheia', await ate(() => ver().estado === 'cheia', 1500) && await ate(async () => await fala() === 'As notícias estão na tela.', 1500), await fala());
    // Um tema e um assunto: ficam no painel, mesmo quando ele se renova, até pedir as principais
    const titulos = () => js("document.querySelector('#noticias-titulo').textContent+'|'+document.querySelectorAll('#noticias button').length");
    await js("void pedir('notícias de Pernambuco')");
    confere('notícias de um tema no painel', await ate(async () => await fala() === 'Pernambuco: 5 notícias na tela.', 1500) && await titulos() === 'Pernambuco|4', `${await fala()} ${await titulos()}`);
    await js('mostrarFora()'); confere('renovar o painel não apaga o que você perguntou', await titulos() === 'Pernambuco|4'); await espera(500); await foto(win, 'cheia-noticias-tema');
    confere('com um tema, a coluna continua cabendo', await js("document.querySelector('.dir').lastElementChild.getBoundingClientRect().bottom<=document.querySelector('.pe').getBoundingClientRect().top"));
    await js("void pedir('tem notícia sobre eclipse?')");
    confere('notícias de um assunto, só como texto', await ate(async () => await fala() === 'Eclipse: 5 notícias na tela.', 1500) && await titulos() === 'Eclipse|4' && await js('!window.furou'), `${await fala()} ${await titulos()}`);
    const antesDoFiltro = buscas; vozFalsa.filtro = 'saúde'; await js("void pedir('notícias sobre febre')"); confere('assunto barrado pelo filtro: avisa e não busca', await ate(async () => await fala() === 'Parece pessoal (saúde). Não busquei.', 1500) && buscas === antesDoFiltro, await fala()); vozFalsa.filtro = null;
    await js("void pedir('notícias sobre nada')"); confere('assunto sem notícia: ele diz', await ate(async () => await fala() === 'Nada sobre nada nesta semana.', 1500), await fala());
    await js("void pedir('notícias de ontem')"); confere('de outro dia: diz que só tem as recentes', await ate(async () => /mais recentes/.test(await fala()), 1500), await fala());
    await js("void pedir('quais as notícias?')"); confere('as principais voltam ao painel', await ate(async () => await titulos() === 'Notícias|4', 1500), await titulos());
    const antes = buscas; caiu = true; horaFalsa = 40 * 60000; await js('Promise.all([mostrarFora(),mostrarAgenda()])');
    confere('sem internet, fica o último dado com a hora', buscas === antes + 6 && /^\d/.test(await texto('#agenda-hora')) && await texto('#graus') === '28°' && /\d/.test(await texto('#clima-hora')) && /\d/.test(await texto('#noticias-hora')), `${await texto('#clima-hora')} e ${await texto('#noticias-hora')}`);
    caiu = false; horaFalsa = 0;
    confere('atalho de pânico registrado', globalShortcut.isRegistered(config.atalhoPanico), config.atalhoPanico);
    config.modoReal = true; panico();
    confere('com o pânico nada executa, nem no modo real', /travadas/.test(await pedido('abre o spotify')) && await js('!ocupado'), await fala());
    destravar(); // o Spotify de mentira não existe: a falha prova que o pedido chegou a quem abre de verdade
    confere('no modo real tenta abrir, e avisa que não conseguiu', /^Não consegui/.test(await pedido('abre o spotify')) && await js('!ocupado'), await fala());
    abertos.length = 0;
    confere('rotina: um passo falha, o outro segue', await ate(async () => { if (!abertos.length) await pedido('modo foco'); return await fala() === 'Modo foco: 1 de 2. Falhou: Spotify.'; }, 2000) && abertos.join() === 'https://github.com/', await fala());
    abertos.length = 0; await js("void pedir('bom dia')");
    confere('bom dia roda junto a rotina com essa frase', await ate(async () => /^Bom dia\. Hoje: /.test(await fala()), 2000) && abertos.join() === 'https://github.com/' && ver().estado === 'cheia', await fala());
    panico(); await js("void pedir('bom dia')");
    confere('com o pânico, o bom dia só informa', await ate(async () => /Ações travadas\. Destrave na bandeja\.$/.test(await fala()), 2000) && abertos.length === 1, await fala());
    destravar(); abertos.length = 0;
    // Print de verdade: a tela do Ultron fica toda rosa e nenhum ponto rosa pode sair na imagem
    await js("(()=>{const d=document.createElement('div');d.id='rosa';d.style.cssText='position:fixed;inset:0;z-index:99999;background:#ff00ff';document.body.append(d)})()"); await espera(400);
    await js("void pedir('tira um print')");
    confere('print salvo, com aviso', await ate(async () => /^Print salvo/.test(await fala()), 5000), await fala());
    await js("document.querySelector('#rosa').remove()");
    const print = require('electron').nativeImage.createFromPath(path.join(dados, 'Ultron', fs.readdirSync(path.join(dados, 'Ultron'))[0])), pontos = print.toBitmap();
    let rosas = 0; for (let i = 0; i < pontos.length; i += 4000) if (pontos[i] > 240 && pontos[i + 1] < 15 && pontos[i + 2] > 240) rosas++;
    confere('o Ultron não sai no print', print.getSize().width > 0 && rosas === 0, `${JSON.stringify(print.getSize())}, ${rosas} pontos rosa`);
    // Confirmação no modo real. Bloquear e suspender nunca recebem o ok aqui; fechar recebe, mas o programa não existe.
    const perguntando = () => js("ult.estado==='confirmar'&&!!pendente"), clicarEm = (b) => js(`document.querySelector('.fala .bt.${b}').click()`);
    confere('suspender pergunta antes', /^Suspender o PC\?$/.test(await pedido('suspende o pc')) && await perguntando(), await fala());
    confere('o botão conta os segundos', await js("/^Cancelar \\(1[0-5]\\)$/.test(document.querySelector('.fala .bt.nao').textContent)"));
    confere('resposta vinda de uma área é barrada', responderAcao({ sender: win.webContents, senderFrame: area }, await js('pendente.codigo'), true).resultado === 'barrada' && await perguntando());
    await foto(win, 'cheia-suspender'); await clicarEm('nao');
    confere('cancelar não faz nada', await ate(async () => /^Certo, não fiz nada/.test(await fala()), 1500) && await js('!pendente'));
    await pedido('bloqueia a tela'); await js("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
    confere('Esc cancela a pergunta', await ate(async () => /^Certo, não fiz nada/.test(await fala()), 1500) && ver().estado === 'cheia');
    await pedido('bloqueia a tela'); const perguntaVelha = await js('pendente.codigo'); panico(); destravar();
    confere('pânico no meio da pergunta apaga a pergunta', await ate(() => js('!pendente'), 1500) && (await js(`window.ultron.responder(${JSON.stringify(perguntaVelha)},true)`)).resultado === 'expirada', await fala());
    await pedido('fecha o spotify'); await clicarEm('sim');
    confere('com o ok, tenta fechar e avisa que não estava aberto', await ate(async () => /não está aberto/.test(await fala()), 10000), await fala());
    // Guarda as frases e as teclas e cliques de verdade: se alguém mexer no PC no meio, a falha diz o que foi
    await js("window.visto=[];for(const t of ['keydown','pointerdown'])addEventListener(t,(e)=>visto.push(t+' '+(e.key||e.target.className)),true)");
    const frases = []; const anotar = async () => { const f = await fala(); if (f !== frases.at(-1)) frases.push(f); return f; };
    await pedido('bloqueia a tela');
    confere('sem resposta, a pergunta expira', await ate(async () => /^O tempo acabou/.test(await anotar()), 17000) && await js('!pendente'), JSON.stringify([frases, await js('visto')]));
    mudar('barra'); await espera(400);
    const lapis = (some) => js(`document.querySelectorAll('.corrigir').forEach((b)=>{b.hidden=${some}})`); await lapis(false); // com o lápis à vista sobra menos lugar para o texto
    for (const t of ['suspende o pc', 'bloqueia a tela', 'fecha o spotify']) {
      await js(`void pedir(${JSON.stringify(t)})`); await espera(300);
      confere(`pergunta cabe na barra: ${t}`, await js("(()=>{const p=document.querySelector('#txt2'),b=document.querySelector('.barra .bt.sim').getBoundingClientRect(),c=document.querySelector('.barra').getBoundingClientRect();return !!pendente&&p.scrollWidth<=p.clientWidth&&b.height>0&&b.bottom<=c.bottom})()"), await js("document.querySelector('#txt2').textContent"));
    }
    await foto(win, 'barra-confirmar');
    mudar('escondido'); await espera(600); mudar('cheia'); await espera(500);
    confere('esconder cancela a pergunta', await js("!pendente&&ult.estado!=='confirmar'"));
    config.modoReal = false;
    // Ajustes, funções e primeira abertura
    await pedido('ajustes'); const osAjustes = () => js("[...document.querySelectorAll('#ajustes-lista .ajuste')].length");
    confere('ajustes: painel com 8 ajustes e 4 conexões', await ate(async () => await osAjustes() === 12, 2000) && await js("document.querySelector('#emails').hidden&&document.querySelector('#sabe').hidden"), String(await osAjustes()));
    confere('ajustes: cabe na coluna', await js("document.querySelector('#ajustes').getBoundingClientRect().bottom<=document.querySelector('.pe').getBoundingClientRect().top")); await foto(win, 'cheia-ajustes');
    await js("document.querySelector('[aria-label=\"Modo leve\"]').click()"); await espera(300);
    confere('modo leve: liga, fica guardado e desenha menos', await js("ult.leve&&document.documentElement.classList.contains('leve')") && /"leve": true/.test(fs.readFileSync(path.join(dados, 'ajustes.json'), 'utf8'))); await foto(win, 'cheia-leve');
    await pedido('desliga o modo leve'); confere('modo leve: desliga pelo pedido', await js('!ult.leve'));
    await js("document.querySelector('[aria-label=\"Iniciar com o Windows\"]').click()"); confere('iniciar com o Windows liga', await ate(() => abreComWindows, 1000));
    panico(); confere('com o pânico, os ajustes não mudam', !(await js("window.ultron.mudarAjuste('leve',true)")).ok); destravar();
    confere('uma área não lê nem muda os ajustes', await lerAjustes({ sender: win.webContents, senderFrame: area }) === null && trocarAjuste({ sender: win.webContents, senderFrame: area }, 'leve', true) === null);
    await pedido('o que você sabe fazer?'); confere('lista de funções no lugar dos ajustes', await js("!document.querySelector('#funcoes').hidden&&document.querySelector('#ajustes').hidden&&document.querySelectorAll('#funcoes .exemplo').length>15")); await foto(win, 'cheia-funcoes');
    await js("document.querySelector('#funcoes .exemplo').click()"); confere('o exemplo só vai para o campo', await js("document.querySelector('#cmd').value==='Abre o Spotify'")); await js("document.querySelector('#cmd').value=''");
    await js("window.ultron.mudarAjuste('apresentado',false)"); mudar('barra'); await espera(400); mudar('cheia'); await espera(400);
    confere('primeira abertura aparece', await js("!document.querySelector('#inicio').hidden")); await foto(win, 'cheia-inicio');
    await js("document.querySelector('#inicio-pronto').click()"); await espera(200); mudar('barra'); await espera(400); mudar('cheia'); await espera(400);
    confere('e não volta depois do Começar', await js("document.querySelector('#inicio').hidden"));
    confere('destravou pela bandeja', !ver().trava.travada() && /^Simulado/.test(await pedido('tira um print')));
    const registro = fs.readFileSync(path.join(dados, 'acoes.jsonl'), 'utf8');
    confere('registro sem o texto do pedido', /"travada"/.test(registro) && !/spotify|photoshop|desligar/i.test(registro));
    await js("pedir('ativa o modo bruto')"); await espera(1500); await foto(win, 'cheia-bruto');
    await js("pedir('modo normal')"); await js("void pedir('abre o spotify')"); await espera(1300); await foto(win, 'cheia-arcos');
    await ate(() => js("document.body.classList.contains('abrindo')"), 4000); await espera(700); await foto(win, 'cheia-janela');
    confere('abrir app na tela cheia termina na barra', await ate(() => ver().estado === 'barra', 4000));
    confere('a tela não teve erros', erros.length === 0, erros.join(' | '));

    // Áreas: segundo cérebro, escritório e dashboard
    const quadro = (k) => win.webContents.mainFrame.frames.find((f) => f.url.startsWith(`ultron://${k}/`));
    confere('as três áreas carregam na barra', await ate(() => js('Object.values(AREAS).every((a)=>a.pronta)'), 30000), await js("Object.entries(AREAS).map(([k,a])=>k+':'+!!a.pronta).join()"));
    confere('cada área é isolada da tela', await js("Object.values(AREAS).every((a)=>a.f.contentDocument===null)") && await quadro('dashboard').executeJavaScript("typeof window.ultron==='undefined'&&typeof require==='undefined'"));
    confere('dados do vault não vazam entre áreas', await quadro('dashboard').executeJavaScript("new Promise((r)=>{const s=document.createElement('script');s.src='ultron://cerebro/data.js';s.onload=()=>r(false);s.onerror=()=>r(true);document.head.append(s)})"));
    // Conta os pedidos de quadro de cada página: parada, precisa ser zero
    const contar = async (k, ms) => { const f = quadro(k); await f.executeJavaScript("if(!window.__q){window.__q=1;window.__n=0;const r=window.requestAnimationFrame;window.requestAnimationFrame=(c)=>r.call(window,(t)=>{window.__n++;c(t)})}window.__n=0"); await espera(ms); return f.executeJavaScript('window.__n'); };
    await Promise.all(['cerebro', 'escritorio', 'dashboard'].map(async (k) => { const n = await contar(k, 1000); confere(`${k} parado não desenha`, n === 0, `${n} quadros em 1 s`); }));
    const comeco = Date.now();
    await js("pedir('mostra o second brain')");
    confere('pedido na barra abre em tela cheia', await ate(() => js("area==='cerebro'"), 3000) && ver().estado === 'cheia', `${Date.now() - comeco} ms`);
    confere('segundo cérebro aberto desenha', await contar('cerebro', 1000) > 15); await espera(700); await foto(win, 'area-cerebro');
    await js("pedir('procura docker no segundo cérebro')");
    confere('procura uma nota', await ate(() => js("/^(Achei|Não achei)/.test(document.querySelector('#txt').textContent)"), 4000)); await espera(2200); await foto(win, 'area-cerebro-nota');
    await js("pedir('mostra o escritório')"); await espera(900);
    confere('troca de área e para a anterior', await js("area==='escritorio'") && await contar('cerebro', 700) === 0); await foto(win, 'area-escritorio');
    await js("pedir('estado confirmar')"); await espera(5500);
    confere('confirmação continua à vista sobre a área', await js("ult.estado==='confirmar'&&getComputedStyle(document.querySelector('.fala')).opacity==='1'")); await foto(win, 'area-confirmar');
    await js("pedir('dashboard da semana')"); await espera(900);
    confere('abre o dashboard', await js("area==='dashboard'")); await foto(win, 'area-dashboard');
    await js("pedir('ativa o modo bruto')"); await espera(600);
    confere('a área acompanha o modo bruto', await quadro('dashboard').executeJavaScript("document.documentElement.classList.contains('bruto')")); await foto(win, 'area-dashboard-bruto'); await js("pedir('modo normal')");
    const clicar = (url, alvo = '') => quadro('dashboard').executeJavaScript(`void (()=>{const a=document.createElement('a');a.href=${JSON.stringify(url)};a.target='${alvo}';document.body.append(a);a.click();a.remove()})()`, true);
    for (const [url, alvo] of [['obsidian://new?vault=teste', ''], ['https://example.com/', '_blank']]) {
      await js("falar('Teste.')"); await clicar(url, alvo);
      confere(`link barrado: ${url} ${alvo}`, await ate(() => js("document.querySelector('#txt').textContent==='Esse link eu não abro.'"), 1500) && abertos.length === 0);
    }
    await js("dispatchEvent(new MessageEvent('message',{data:{sb3d:'fechar'},origin:'ultron://dashboard'}))");
    confere('mensagem de fora é ignorada', await js("area==='dashboard'"));
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    confere('Esc fecha a área e volta para a barra', await ate(() => ver().estado === 'barra', 1500) && await js('area===null'));
    for (const [nome, url, alvo] of [['Obsidian', 'obsidian://open?vault=teste&file=nota', ''], ['GitHub', 'https://github.com/alguem/projeto', '_blank']]) {
      abertos.length = 0; await js("pedir('dashboard da semana')"); await ate(() => js("area==='dashboard'"), 3000); await espera(1100); await clicar(url, alvo);
      confere(`${nome}: abre uma vez e o Ultron vira barra`, await ate(() => ver().estado === 'barra', 1500) && await ate(() => js(`area===null&&document.querySelector('#txt2').textContent==='Abri no ${nome}.'`), 1500) && abertos.join() === url, abertos.join());
    }
    mudar('cheia'); await espera(500); await js("document.activeElement.blur();dispatchEvent(new KeyboardEvent('keydown',{key:'e'}))"); await espera(500);
    confere('tecla E abre o escritório', await js("area==='escritorio'"));
    await js("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await espera(500);
    confere('aberta na tela cheia, fecha e continua nela', ver().estado === 'cheia' && await js('area===null')); await foto(win, 'cheia-prontas');
    await js("alternarArea('escritorio')"); await espera(400); mudar('escondido'); await espera(700); mudar('barra'); await espera(1500);
    confere('a barra esquece a frase da área', await js("!/escritório/.test(document.querySelector('#txt2').textContent)"));
    confere('esconder com área aberta fecha e para', await js('area===null') && await contar('escritorio', 700) === 0); await foto(win, 'barra-areas');
    confere('as áreas não tiveram erros', erros.length === 0, erros.join(' | '));

    // Endereço de internet dentro do quadro: o navegador bloqueia e troca a página da área por um aviso de erro.
    // Nenhuma página nossa tem link assim (os do GitHub usam _blank). Fica por último porque derruba o dashboard.
    abertos.length = 0; await js("pedir('dashboard da semana')"); await ate(() => js("area==='dashboard'"), 3000);
    clicar('https://example.com/').catch(() => {}); await espera(800);
    confere('internet dentro da área é bloqueada', abertos.length === 0 && !win.webContents.mainFrame.frames.some((f) => f.url.startsWith('https:') && f.origin !== 'null') && win.webContents.getURL().startsWith('ultron://app/'));
    mudar('barra'); await espera(300);

    // Cada monitor pode ter uma escala diferente: a tela cheia precisa caber certinho em todos
    for (const m of require('electron').screen.getAllDisplays()) {
      win.setBounds(medidas('barra', m)); await espera(200);
      mudar('cheia'); await espera(400);
      const r = win.getBounds();
      confere(`tela cheia no monitor de escala ${m.scaleFactor}`, JSON.stringify(r) === JSON.stringify(m.bounds), JSON.stringify(r));
      mudar('barra'); await espera(200);
    }

    // Avisos: a barra desce sozinha, sem pegar o teclado, e volta para onde estava
    const avisando = () => js("document.body.classList.contains('avisando')"), naBarra = () => js("document.querySelector('#txt2').textContent"), botao = (n, onde = '.barra') => js(`[...document.querySelectorAll('${onde} .avisa button')].find((b)=>b.textContent===${JSON.stringify(n)}).click()`);
    const data = (ms) => { const d = new Date(ms), n = (v) => String(v).padStart(2, '0'); return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}:${n(d.getMinutes())}`; };
    const ontem = data(Date.now() - 864e5), agoraMesmo = data(Date.now()), acrescente = (l) => fs.appendFileSync(notaDosLembretes, l + '\n');
    await js("ir('dormindo')"); mudar('escondido'); await espera(600);
    acrescente(`- [ ] ${agoraMesmo} Tirar o <b>bolo</b>`); acrescente(`- [ ] ${ontem} Pagar o boleto`); conferirAvisos();
    confere('aviso: a barra desce sozinha', await ate(async () => ver().estado === 'barra' && win.isVisible() && await avisando(), 2000));
    confere('aviso: não pega o teclado', !win.isFocusable() && !await comTeclado(win));
    confere('aviso: diz o que é, só como texto', new RegExp(`^Lembrete, ${agoraMesmo.slice(-5)}: Tirar o <b>bolo`).test(await naBarra()), await naBarra());
    confere('aviso: frase e botões cabem na barra', await js("(()=>{const p=document.querySelector('#txt2'),c=document.querySelector('.barra').getBoundingClientRect(),b=[...document.querySelectorAll('.barra .avisa button')];return b.length===2&&p.scrollWidth<=p.clientWidth&&b.every((x)=>{const r=x.getBoundingClientRect();return r.height>0&&r.bottom<=c.bottom})&&document.querySelector('.barra .confirma').getBoundingClientRect().height===0})()"));
    await espera(500); await foto(win, 'barra-aviso');
    const area2 = quadro('escritorio'), codigoNaTela = await js('naTela.codigo');
    dispensarAviso({ sender: win.webContents, senderFrame: area2 }, codigoNaTela); await espera(150);
    confere('uma área não dispensa aviso', await avisando() && await js('naTela.codigo') === codigoNaTela);
    await botao('Feito');
    confere('Feito: marca na nota', await ate(async () => await fala() === 'Feito.', 1500) && nota().includes(`- [x] ${agoraMesmo} Tirar o <b>bolo</b>\n`), await fala());
    confere('depois vem o próximo aviso', await ate(async () => await avisando() && /^Atrasado: ontem, .*Pagar o/.test(await naBarra()), 8000), await naBarra());
    await botao('Adiar 10 min');
    confere('Adiar: muda o horário na nota', await ate(async () => /^Adiado: /.test(await fala()), 1500) && !nota().includes(ontem) && /- \[ \] [\d-]+ [\d:]+ Pagar o boleto\n/.test(nota()), await fala());
    confere('respondeu tudo: a barra some de novo', await ate(() => ver().estado === 'escondido' && !win.isVisible(), 8000));
    // Compromisso, com o Ultron em uso: espera a resposta em andamento
    mudar('barra'); await espera(400); await js("falar('Uma resposta.')");
    logoMais = [{ titulo: 'Reunião com a equipe', inicio: Date.now() + 5 * 60000, fim: Date.now() + 65 * 60000, diaTodo: false }]; conferirAvisos(); await espera(400);
    confere('o aviso espera a resposta terminar', !await avisando() && await fala() === 'Uma resposta.');
    confere('compromisso avisa antes, com Ok', await ate(async () => await avisando() && /^Agenda, \d\d:\d\d: Reunião com/.test(await naBarra()), 8000) && await js("document.querySelectorAll('.barra .avisa button').length===1"), await naBarra());
    mudar('cheia'); await espera(500); confere('o aviso continua na tela cheia', await avisando() && await texto('#est') === 'Aviso' && await js("document.querySelector('.fala .avisa button').getBoundingClientRect().height>0")); await foto(win, 'cheia-aviso');
    await botao('Ok', '.fala'); confere('Ok tira o aviso', await ate(async () => !await avisando(), 1500) && ver().estado === 'cheia');
    conferirAvisos(); await espera(300); confere('e ele não volta', !await avisando()); logoMais = [];
    // Esconder com aviso na tela
    acrescente(`- [ ] ${ontem} Regar as plantas`); conferirAvisos(); await ate(avisando, 1500);
    panico(); await botao('Feito', '.fala'); confere('com as ações travadas, Feito não mexe na nota', await ate(async () => /travadas/.test(await fala()), 1500) && nota().includes(`- [ ] ${ontem} Regar`), await fala()); destravar();
    mudar('escondido'); await espera(500); conferirAvisos(); await espera(500);
    confere('escondido, o aviso não insiste, e o lembrete segue aberto', ver().estado === 'escondido' && nota().includes(`- [ ] ${ontem} Regar`));
    mudar('barra'); await espera(400);

    // As respostas de lembrete mais compridas, montadas pelo próprio código
    const { comAssunto, fraseDosLembretes } = require('../tela/lembrar'), longo = 'Comprar mais material de escritório', dia = 864e5, l = (q) => ({ texto: longo, quando: Date.now() + q });
    const frasesDeLembrete = [comAssunto('Anotado: segunda, 04/01/2027, 15:00.', longo), comAssunto('Já estava anotado: amanhã, 15:00.', longo), ...[false, true].flatMap((conflito) => [[l(400 * dia)], [l(-dia), l(dia)], [...Array(12).fill(l(-dia)), l(400 * dia)], [l(-9 * dia)]].map((itens) => fraseDosLembretes({ configurada: true, itens, conflito }, 'todos')))];
    // A barra corta com reticências o que não cabe: as respostas curtas precisam aparecer inteiras
    for (const t of ['aumenta o volume', 'bloqueia a tela', 'suspende o pc', 'fecha o spotify', 'volume em 40', 'próxima música', 'desliga o pc']) {
      await js(`void pedir(${JSON.stringify(t)})`); await espera(150);
      confere(`cabe na barra: ${t}`, await js("(()=>{const p=document.querySelector('#txt2');return p.scrollWidth<=p.clientWidth})()"), await js("document.querySelector('#txt2').textContent"));
    }
    for (const t of ['Ações travadas. Destrave na bandeja.', 'Print salvo em Imagens, pasta Ultron.', 'Não achei nenhum player aberto.', 'Fechei a janela. Segue em segundo plano.', 'Ainda aberto. Veja se ele pede para salvar.', 'O tempo acabou. Não fiz nada.', 'Fechar Visual Studio Code?', 'Tudo bem. Processador 100%, memória 89%.', 'Atenção: placa a 100 °C, memória 100% e mais 2.', 'Não consegui medir o PC agora.', '38 °C, pancadas fortes de chuva. Máx. 39 °C.', 'Sem internet. Às 14:05 fazia 28 °C.', 'Acho que não: 5% nas próximas 12 horas.', 'Sem internet, não sei dizer se vai chover.', 'Não consegui buscar as notícias agora.', 'Falta ligar a agenda no config.json.', 'Falta conectar o Gmail. Veja o README.', 'Não consegui ler o Gmail agora.', 'Mais de 5. Os últimos estão na tela.', '5 e-mails de Maria Aparecida D…, na tela.', 'Nenhum e-mail importante por ler.', 'Só leio e-mails. Não envio nem apago.', 'Só leio os importantes, de hoje ou de alguém.', 'Sem internet. Nada mais na agenda hoje.', 'Sem internet. 12 hoje. Dia todo: Reunião com…', '15:00: Reunião de alinhamento com a equi…', ...frasesDeLembrete, 'Anotado: amanhã, 15:00. A nota tem conflito.', 'Quando? Por exemplo: amanhã às 15h.', 'Lembrar de quê? Peça de novo, com o assunto.', 'Não consegui ler a nota dos lembretes.', 'Esse horário já passou. Quando, então?']) {
      await js(`falar(${JSON.stringify(t)})`);
      confere(`cabe na barra: ${t}`, await js("(()=>{const p=document.querySelector('#txt2');return p.scrollWidth<=p.clientWidth})()"));
    }
    await foto(win, 'barra-resposta');

    for (const t of ['Não ouvi essa palavra. Use o lápis.', 'Ouvi igual. Corrija pelo lápis.', 'Ainda não ouvi nada para corrigir.', 'Não aprendi. Aperte Enter para refazer.', 'Desfiz a última mudança nas correções.', 'Não há correção para desfazer.', 'Sei 12 coisas sobre você. E 12 correções.', 'Sei 12 coisas sobre você. E mais 24.', 'Aprendi 12 correções e 12 atalhos.', 'Diga: quando eu disser X, faz Y.', 'Esse pedido eu não conheço. Não guardei.', 'Ainda não ouvi nada para ligar a isso.', 'Atalho guardado: hora de jogar com os am…', 'Desfiz a última mudança nos atalhos.', 'Esse atalho não está mais na lista.', 'Esse atalho eu não consigo guardar.', ...await js('[estilos.QUAIS,estilos.NORMAL,...Object.values(estilos.ESTILOS).flatMap((e)=>[e.feito,estilos.linha(e.nome)])]')]) {
      await js(`falar(${JSON.stringify(t)})`);
      confere(`cabe na barra: ${t}`, await js("(()=>{const p=document.querySelector('#txt2');return p.scrollWidth<=p.clientWidth})()"));
    }
    await lapis(true);
    confere('tela sem Node', await js("typeof require==='undefined'&&typeof process==='undefined'"));
    confere('ponte só com o mínimo', (await js('Object.keys(window.ultron).join()')) === 'estado,panico,teclado,acao,responder,saude,noticiasClima,noticias,perguntarDaNoticia,agenda,emails,lembretes,preferencias,correcoes,atalhos,estilo,abrirNoticia,avisoVisto,aoAvisar,perguntar,falar,calar,ouvir,pararDeOuvir,ouvirSempre,chamadoErrado,ajustes,mudarAjuste,aoVoz,aoMudar,aoLink');
    confere('sem internet', await js("fetch('https://example.com').then(()=>false,()=>true)"));
    confere('sem o menu padrão (Ctrl+R e inspetor)', Menu.getApplicationMenu() === null);
    // WebRTC: servidores locais contam o que chega. Usa o IP da rede deste PC, porque o UDP direto ignora o 127.0.0.1.
    const ip = Object.values(os.networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal)?.address || '127.0.0.1';
    let chegou = 0; const udp = require('node:dgram').createSocket('udp4').on('message', () => chegou++), tcp = require('node:net').createServer((s) => { chegou++; s.destroy(); });
    await new Promise((r) => udp.bind(0, ip, r)); await new Promise((r) => tcp.listen(0, ip, r));
    const rtc = `(async()=>{const c=new RTCPeerConnection({iceServers:[{urls:'stun:${ip}:${udp.address().port}'},{urls:'turn:${ip}:${tcp.address().port}?transport=tcp',username:'a',credential:'b'}]});c.createDataChannel('x');await c.setLocalDescription(await c.createOffer());await new Promise((r)=>setTimeout(r,3000));c.close()})()`;
    await Promise.all([js(rtc), quadro('escritorio').executeJavaScript(rtc)]); udp.close(); tcp.close();
    confere('WebRTC não sai da janela', chegou === 0, `${chegou} conexões`);
    let baixou = null; session.defaultSession.once('will-download', (e) => { baixou = !e.defaultPrevented; });
    await quadro('escritorio').executeJavaScript("void(()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['x']));a.download='teste.txt';document.body.append(a);a.click();a.remove()})()", true);
    confere('download é cancelado', await ate(() => baixou !== null, 2000) && baixou === false);
    confere('microfone negado', await js("navigator.mediaDevices.getUserMedia({audio:true}).then(()=>false,()=>true)"));
    mudar('invalido'); confere('estado inválido é ignorado', ver().estado === 'barra');
    // Voz e cérebro
    const ultima = () => vozFalsa.mandadas.at(-1), responde = (m) => vozFalsa.responder({ id: ultima().id, ...m }), estadoDele = () => js('ult.estado'), esc = () => js("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
    confere('sem a voz, diz que não sabe', /^Ainda não sei/.test(await pedido('por que o céu é azul?')), await fala());
    confere('pergunta vinda de uma área é barrada', await perguntarAoCerebro({ sender: win.webContents, senderFrame: null }, 1, 'oi', 'normal') === false);
    vozFalsa.ligada = true; vozFalsa.responder({ tipo: 'pronto' });
    await pedido('por que o céu é azul?');
    confere('o que ele não entende vai para o cérebro', ultima().tipo === 'pedir' && ultima().texto === 'por que o céu é azul?' && await estadoDele() === 'pensando');
    responde({ tipo: 'origem', valor: 'nuvem' }); responde({ tipo: 'texto', valor: 'A luz azul ' }); responde({ tipo: 'texto', valor: 'se espalha mais.' }); await espera(100);
    confere('o texto espera a voz começar', await estadoDele() === 'preparando' && !/luz azul/.test(await fala()), await fala()); responde({ tipo: 'volume', valor: 0.7 }); await espera(150);
    confere('a resposta aparece e o núcleo usa o volume da voz', await fala() === 'A luz azul se espalha mais.' && await js('ult.voz') === 0.7 && await estadoDele() === 'falando');
    await foto(win, 'barra-voz');
    const antiga = ultima().id; await esc(); await espera(100);
    confere('Esc cala, também na barra', ultima().tipo === 'calar' && await estadoDele() === 'dormindo' && await js('ult.voz') === null && ver().estado === 'barra');
    vozFalsa.responder({ tipo: 'texto', id: antiga, valor: 'Atrasada.' }); await espera(100);
    confere('resposta de pedido antigo é ignorada', !/Atrasada/.test(await fala()));
    vozFalsa.muda = true; await js("falar('Sem som.')"); confere('sem som, o texto aparece em 1,5 s', await fala() !== 'Sem som.' && await ate(async () => await fala() === 'Sem som.', 2500), await fala()); vozFalsa.muda = false;
    await pedido('quais meus lembretes?'); await ate(async () => ultima().tipo === 'falar', 2000);
    confere('lembrete é falado sem autorizar a internet', ultima().tipo === 'falar' && ultima().comum === false, JSON.stringify(ultima()));
    responde({ tipo: 'acabou' }); await espera(100); confere('acabou de falar: o texto ainda fica para ler', await estadoDele() === 'falando' && await js('ult.voz') === null);
    config.modoReal = true; await pedido('tranca tudo aí pra mim'); responde({ tipo: 'texto', valor: 'Bloqueei.' }); responde({ tipo: 'acao', valor: { acao: 'bloquear_tela', parametros: {} } });
    confere('ação do cérebro também pede o ok', await ate(() => js("ult.estado==='confirmar'&&!!pendente"), 2000) && /^Bloquear a tela/.test(await fala()), await fala());
    confere('a pergunta é falada', ultima().tipo === 'falar' && /^Bloquear a tela/.test(ultima().texto));
    await js('responder(false)'); config.modoReal = false;
    await pedido('inventa uma coisa'); responde({ tipo: 'acao', valor: { acao: 'formatar', parametros: {} } });
    confere('ação fora da lista é barrada', await ate(async () => /não está na minha lista/.test(await fala()), 2000), await fala());
    await pedido('conta uma história'); responde({ tipo: 'texto', valor: 'Era uma vez.' }); panico(); await espera(150);
    confere('pânico cala a voz', ultima().tipo === 'calar' && await estadoDele() === 'dormindo'); destravar();
    await pedido('conta de novo'); responde({ tipo: 'texto', valor: 'De novo.' }); await espera(100); await pedido('volta pra barra');
    confere('pedido que só troca a janela também cala', ultima().tipo === 'calar' && await js('voz.ativa') === false);
    await pedido('conta outra'); responde({ tipo: 'texto', valor: 'Outra vez.' }); await espera(100); mudar('escondido'); await espera(150);
    confere('esconder cala a voz', ultima().tipo === 'calar' && await js('voz.ativa') === false); mudar('barra'); await espera(300);
    // E-mails: painel na tela cheia, leitura só pela voz deste PC e cancelamento
    const osEmails = () => js("[...document.querySelectorAll('#emails-lista .item')].length"), semPainel = async () => await js("$('#emails').hidden") && await osEmails() === 0;
    confere('e-mail pedido por uma área é barrado', await lerEmails({ sender: win.webContents, senderFrame: null }, 'hoje') === null && caixaFalsa.pedidos.length === 0);
    await pedido('lê meus e-mails importantes');
    confere('os e-mails abrem a tela cheia, com a frase curta', await ate(async () => await fala() === '2 e-mails importantes, na tela.', 2000) && ver().estado === 'cheia' && await osEmails() === 2 && !await js("$('#emails').hidden"), await fala());
    confere('a voz lê o resumo, sem autorizar a internet', ultima().tipo === 'falar' && ultima().comum === false && /^2 e-mails importantes\.\nDe Maria: Pede para confirmar a presença em um link/.test(ultima().texto), JSON.stringify(ultima()));
    confere('o que vem no e-mail nunca vira HTML', await js("!document.querySelector('#emails-lista img, #emails-lista a')&&!window.furou"));
    caixaFalsa.quantos = 5; await pedido('e-mails da Maria'); await ate(async () => /^Mais de 5/.test(await fala()), 2000); await espera(500);
    confere('pede pelo nome', JSON.stringify(caixaFalsa.pedidos.at(-1)) === '["de","maria"]', JSON.stringify(caixaFalsa.pedidos.at(-1)));
    confere('cinco e-mails rolam e não passam do rodapé', await js("(()=>{const l=$('#emails-lista');return $('#emails').getBoundingClientRect().bottom<=$('.pe').getBoundingClientRect().top&&l.scrollWidth<=l.clientWidth&&l.clientHeight>100})()"), await js("$('#emails-lista').clientHeight+' de '+$('#emails-lista').scrollHeight"));
    await foto(win, 'cheia-emails');
    await js("$('#emails-fechar').click()"); confere('fechar tira o texto da tela', await semPainel());
    await pedido('e-mails de hoje'); await ate(async () => await osEmails() === 5, 2000); mudar('barra'); await espera(400); confere('voltar para a barra também', await semPainel());
    caixaFalsa.segurar = true;
    for (const [como, fazer] of [['Esc', esc], ['pânico', async () => panico()], ['esconder', async () => mudar('escondido')]]) {
      await pedido('e-mails de hoje'); await ate(() => !!caixaFalsa.soltar, 1000); const antesDeSoltar = vozFalsa.mandadas.filter((m) => m.tipo === 'falar').length;
      await fazer(); await espera(150); const ficou = ver().estado; caixaFalsa.soltar(); caixaFalsa.soltar = null; await espera(200);
      confere(`${como} cancela a leitura dos e-mails`, await semPainel() && ver().estado === ficou && vozFalsa.mandadas.filter((m) => m.tipo === 'falar').length === antesDeSoltar, ver().estado);
      destravar(); if (ver().estado !== 'barra') { mudar('barra'); await espera(400); }
    }
    caixaFalsa.segurar = false; caixaFalsa.erro = Object.assign(new Error('x'), { conectar: true }); await pedido('e-mails de hoje');
    confere('sem login, avisa na barra', await ate(async () => /^Falta conectar o Gmail/.test(await fala()), 2000) && ver().estado === 'barra', await fala());
    caixaFalsa.erro = null; const antesDaRecusa = caixaFalsa.pedidos.length; await pedido('apaga o e-mail da Maria');
    confere('não apaga nem envia', /^Só leio e-mails/.test(await fala()) && caixaFalsa.pedidos.length === antesDaRecusa, await fala());
    await esc(); await espera(100);
    // Microfone: o som é do Python; aqui se confere o botão, o caminho do texto e o que fecha a escuta
    const noMicrofone = async () => { await js("document.querySelector('.barra .ouvir').click()"); await espera(150); }, aceso = () => js("document.querySelector('.barra .ouvir').getAttribute('aria-pressed')");
    confere('microfone pedido por uma área é barrado', abrirMicrofone({ sender: win.webContents, senderFrame: null }, 1) === false);
    await noMicrofone();
    confere('clique pede o microfone, e o botão só acende quando ele abre', ultima().tipo === 'ouvir' && await aceso() === 'false', await fala());
    responde({ tipo: 'ouvindo' }); responde({ tipo: 'volume', valor: 0.6 }); await espera(150);
    confere('ouvindo: botão aceso e núcleo com o meu volume', await aceso() === 'true' && await estadoDele() === 'ouvindo' && await js('ult.voz') === 0.6 && await fala() === 'Pode falar.');
    await foto(win, 'barra-ouvindo');
    await noMicrofone(); confere('outro clique termina a fala', ultima().tipo === 'parar');
    responde({ tipo: 'transcrevendo' }); await espera(100); confere('transcrevendo: botão apagado', await aceso() === 'false' && await estadoDele() === 'pensando');
    responde({ tipo: 'ouvi', valor: 'Por que o mar é salgado?', certo: true }); await espera(200);
    confere('o que falei vira um pedido comum', ultima().tipo === 'pedir' && ultima().texto === 'Por que o mar é salgado?', JSON.stringify(ultima()));
    await esc(); await espera(100); await noMicrofone(); const antesDaDuvida = vozFalsa.mandadas.length;
    responde({ tipo: 'ouvi', valor: 'Buanjir.', certo: false }); await espera(200);
    confere('com dúvida, fica no campo e não segue', vozFalsa.mandadas.length === antesDaDuvida && await js("$('#cmd-barra').value") === 'Buanjir' && /^Não tenho certeza/.test(await fala()));
    await js("$('#cmd-barra').value=''"); await noMicrofone(); responde({ tipo: 'ouvindo' }); await espera(100); const cancelada = ultima().id; await esc(); await espera(100);
    confere('Esc fecha o microfone', ultima().tipo === 'calar' && await aceso() === 'false');
    const depoisDoEsc = vozFalsa.mandadas.length; vozFalsa.responder({ tipo: 'ouvi', id: cancelada, valor: 'fecha tudo', certo: true }); await espera(100);
    confere('o que chega depois de cancelar é ignorado', vozFalsa.mandadas.length === depoisDoEsc);
    await noMicrofone(); responde({ tipo: 'ouvindo' }); await espera(100); panico(); await espera(150);
    confere('pânico fecha o microfone', ultima().tipo === 'calar' && await aceso() === 'false'); destravar();
    await noMicrofone(); responde({ tipo: 'ouvindo' }); await espera(100); mudar('escondido'); await espera(150);
    confere('esconder fecha o microfone', ultima().tipo === 'calar' && await js('voz.mic') === '');
    confere('escondido, não abre o microfone', abrirMicrofone({ sender: win.webContents, senderFrame: win.webContents.mainFrame }, 999) === false); mudar('barra'); await espera(400);
    // Correções: pela voz, sozinho na terceira vez e pelo lápis
    const ouve = async (valor) => { await esc(); await espera(100); await noMicrofone(); responde({ tipo: 'ouvi', valor, certo: true }); await espera(300); };
    const aprendidas = () => JSON.parse(fs.readFileSync(path.join(dados, 'correcoes.json'), 'utf8')).itens, noLapis = () => js("document.querySelector('.barra .corrigir').click()");
    await ouve('Por que o doquer é leve?');
    confere('depois de ouvir, o lápis aparece', await js("getComputedStyle(document.querySelector('.barra .corrigir')).display") !== 'none' && ultima().texto === 'Por que o doquer é leve?');
    await foto(win, 'barra-lapis');
    await ouve('Não falei doquer, falei Docker.');
    confere('"não falei X, falei Y" troca a palavra e refaz o pedido', ultima().tipo === 'pedir' && ultima().texto === 'Por que o Docker é leve?', JSON.stringify(ultima()));
    confere('a correção foi guardada', JSON.stringify(aprendidas()) === '[{"de":"doquer","para":"Docker","vezes":1}]', JSON.stringify(aprendidas()));
    await esc(); await espera(100); await noMicrofone(); confere('a palavra certa vai como dica para o Whisper', JSON.stringify(ultima().texto) === '["Docker"]', JSON.stringify(ultima()));
    await ouve('Cadê o doquer?'); confere('com uma correção só, ainda não troca sozinho', ultima().texto === 'Cadê o doquer?', JSON.stringify(ultima()));
    await esc(); await espera(100); await noLapis(); await espera(150);
    confere('o lápis põe o último pedido no campo', await js("$('#cmd-barra').value") === 'Cadê o doquer?');
    await js("$('#cmd-barra').value='Cadê o Docker?';$('#cmd-barra').form.requestSubmit()"); await espera(300);
    confere('consertar no campo também ensina', ultima().texto === 'Cadê o Docker?' && aprendidas()[0].vezes === 2, JSON.stringify(aprendidas()));
    await ouve('Fala do doquer agora'); confere('na segunda correção igual, passa a trocar sozinho', ultima().texto === 'Fala do Docker agora', JSON.stringify(ultima()));
    await ouve('não falei jirra, falei Jira'); confere('palavra que ele não ouviu: avisa e não refaz', /^Não ouvi essa palavra/.test(await fala()) && aprendidas().length === 1, await fala());
    const antesDoPanico = vozFalsa.mandadas.filter((m) => m.tipo === 'pedir').length; panico(); await ouve('não falei agora, falei depois');
    confere('com o pânico, não aprende nem refaz sozinho', aprendidas().length === 1 && vozFalsa.mandadas.filter((m) => m.tipo === 'pedir').length === antesDoPanico && /Enter/.test(await fala()), await fala()); destravar();
    await js("$('#cmd-barra').value=''"); await esc(); await js("pedir('o que você aprendeu?')"); await espera(900);
    confere('o painel mostra as correções', await js("[...document.querySelectorAll('#sabe-lista .correcao span')].map((s)=>s.textContent).join('|')") === 'Ouvi "doquer", era "Docker"', await js("$('#sabe-lista').textContent"));
    await foto(win, 'cheia-correcoes');
    await js("document.querySelector('#sabe-lista .correcao button').click();document.querySelector('#sabe-lista input').value='<b>dock</b>';document.querySelector('#sabe-lista input').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))"); await espera(400);
    confere('editar pelo painel grava, e o texto nunca vira HTML', aprendidas()[0].para === '<b>dock</b>' && await js("!document.querySelector('#sabe-lista b')"), JSON.stringify(aprendidas()));
    await js("pedir('desfaz a última correção')"); await espera(400); confere('desfazer volta a última mudança', aprendidas()[0].para === 'Docker');
    await js("document.querySelectorAll('#sabe-lista .correcao button')[1].click()"); await espera(400); confere('apagar tira da lista', aprendidas().length === 0 && await js("!document.querySelector('.correcao')"));
    confere('uma área não lê as correções', await lerCorrecoes({ sender: win.webContents, senderFrame: null }) === null);
    await js("document.querySelector('#sabe-fechar').click()"); mudar('barra'); await espera(400);
    // Atalhos: ensinar não executa, a frase inteira leva ao pedido, e o que ele não conhece não é guardado
    const osAtalhos = () => JSON.parse(fs.readFileSync(path.join(dados, 'correcoes.json'), 'utf8')).atalhos, aoCerebro = () => vozFalsa.mandadas.filter((m) => m.tipo === 'pedir').length;
    const guardadas = await js('ult.bruto'), noCerebro = aoCerebro();
    await ouve('Hora da fúria'); confere('antes do atalho, a frase vai para o cérebro', aoCerebro() === noCerebro + 1);
    await ouve('Não era isso, quando eu disser isso, faz ativa o modo bruto');
    confere('ensinar guarda a frase e não executa nem consulta o cérebro', JSON.stringify(osAtalhos()) === '[{"frase":"Hora da fúria","pedido":"ativa o modo bruto"}]' && await js('ult.bruto') === guardadas && aoCerebro() === noCerebro + 1, `${JSON.stringify(osAtalhos())} ${await fala()}`);
    await ouve('hora da furia'); confere('a frase leva ao pedido', await js('ult.bruto') === true && aoCerebro() === noCerebro + 1, await fala());
    await js("pedir('modo normal')"); await espera(200); await ouve('que hora da fúria é essa'); confere('a frase no meio de outra não vale', await js('ult.bruto') === false && aoCerebro() === noCerebro + 2);
    for (const ruim of ['conta uma piada', 'abre o programa inventado', 'desliga o pc', 'hora da fúria', 'esquece isso']) { await ouve(`quando eu disser teste bobo, faz ${ruim}`); confere(`não liga atalho a: ${ruim}`, /não conheço/.test(await fala()) && osAtalhos().length === 1, await fala()); }
    await ouve('quando eu disser hora de dormir, faz suspende o pc'); await ouve('hora de dormir'); confere('atalho para ação arriscada ainda pede o ok, ou só simula', /Suspender o PC\?|^Simulado/.test(await fala()), await fala()); await js('responder(false)'); await espera(200);
    panico(); await ouve('quando eu disser hora da pausa, faz pausa'); confere('com o pânico, não guarda atalho', osAtalhos().length === 2 && /travadas/.test(await fala()), await fala()); destravar();
    await esc(); await js("pedir('quais são os meus atalhos?')"); await espera(900);
    confere('o painel mostra os atalhos', await js("[...document.querySelectorAll('#sabe-lista .atalho span')].map((s)=>s.textContent).join('|')") === '"Hora da fúria" faz "ativa o modo bruto"|"hora de dormir" faz "suspende o pc"', await js("$('#sabe-lista').textContent"));
    await foto(win, 'cheia-atalhos');
    const editar = async (novo) => { await js(`document.querySelector('#sabe-lista .atalho button').click();document.querySelector('#sabe-lista input').value=${JSON.stringify(novo)};document.querySelector('#sabe-lista input').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`); await espera(500); };
    await editar('<b>nada</b>'); confere('editar para um pedido desconhecido não muda', osAtalhos()[0].pedido === 'ativa o modo bruto', JSON.stringify(osAtalhos()));
    await js("pedir('quais são os meus atalhos?')"); await espera(500); await editar('tela cheia'); confere('editar pelo painel grava', osAtalhos().some((a) => a.frase === 'Hora da fúria' && a.pedido === 'tela cheia'), JSON.stringify(osAtalhos()));
    await js("pedir('desfaz o último atalho')"); await espera(400); confere('desfazer volta o atalho', osAtalhos()[0].pedido === 'ativa o modo bruto', JSON.stringify(osAtalhos()));
    await js("pedir('apaga o atalho hora da fúria')"); await espera(400); confere('apagar pela frase', osAtalhos().length === 1 && await js("document.querySelectorAll('#sabe-lista .atalho').length") === 1);
    confere('uma área não lê os atalhos', await lerAtalhos({ sender: win.webContents, senderFrame: null }) === null);
    await js("document.querySelector('#sabe-fechar').click()"); mudar('barra'); await espera(400);
    // Estilos: a frase inteira muda o jeito de responder, não vai para o cérebro e não mexe no modo bruto
    const oEstilo = () => JSON.parse(fs.readFileSync(path.join(dados, 'correcoes.json'), 'utf8')).estilo, noCerebroAntes = aoCerebro();
    await js("pedir('ativa o modo bruto')"); await espera(200); await ouve('Fala mais curto.');
    confere('"fala mais curto" é guardado sem ir ao cérebro', oEstilo() === 'curto' && aoCerebro() === noCerebroAntes, `${oEstilo()} ${await fala()}`);
    await ouve('por que o céu é azul?'); confere('o próximo pedido leva o estilo', ultima().tipo === 'pedir' && ultima().estilo === 'curto', JSON.stringify(ultima()));
    await ouve('explica mais sobre buracos negros'); confere('pergunta parecida continua pergunta', ultima().texto === 'explica mais sobre buracos negros' && oEstilo() === 'curto', JSON.stringify(ultima()));
    await ouve('fala como um pirata'); confere('estilo que não existe: diz quais tem e não guarda', oEstilo() === 'curto' && await fala() === await js('estilos.QUAIS'), await fala());
    await js("pedir('modo normal')"); await espera(200); confere('"modo normal" não tira o estilo', oEstilo() === 'curto' && await js('ult.bruto') === false);
    await js("pedir('ativa o modo bruto')"); await espera(200); await ouve('volta ao normal'); confere('"volta ao normal" tira o estilo e não o modo bruto', oEstilo() === null && await js('ult.bruto') === true, `${oEstilo()} ${await fala()}`);
    await js("pedir('modo normal')"); await espera(200); panico(); await ouve('fala mais simples'); confere('com o pânico, não guarda o estilo', oEstilo() === null && /travadas/.test(await fala()), await fala()); destravar();
    await ouve('sem ironia'); await esc(); await js("pedir('o que você sabe sobre mim?')"); await espera(900);
    confere('o painel mostra o estilo', await js("document.querySelector('#sabe-lista .estilo span')?.textContent") === 'Estilo de fala: sem ironia', await js("$('#sabe-lista').textContent"));
    await foto(win, 'cheia-estilo');
    await js("document.querySelector('#sabe-lista .estilo button').click()"); await espera(400); confere('o botão tira o estilo', oEstilo() === null && await js("!document.querySelector('#sabe-lista .estilo')"));
    confere('uma área não lê o estilo', await lerEstilo({ sender: win.webContents, senderFrame: null }) === null);
    await js("document.querySelector('#sabe-fechar').click()"); mudar('barra'); await espera(400);
    await noMicrofone(); responde({ tipo: 'ouvi', erro: 'Não ouvi nada.' }); await espera(100); confere('erro do ouvido aparece escrito', await fala() === 'Não ouvi nada.');
    // Chrome: aqui ele não está no cadastro, então as abas vão para o navegador de mentira e digitar só avisa
    const abasDeAntes = abertos.length, simulando = !ver().config.modoReal;
    confere('pesquisa entendida', simulando ? /pesquisaria no YouTube/.test(await pedido('pesquisa lo-fi no youtube')) : /Pesquisa aberta/.test(await pedido('pesquisa lo-fi no youtube')), await fala());
    confere('duas abas de uma vez', simulando ? /^Simulado/.test(await pedido('abre as abas do github e globo.com')) && abertos.length === abasDeAntes : /Abri 2 abas/.test(await pedido('abre as abas do github e globo.com')), await fala());
    confere('digitar é entendido', simulando ? /digitaria/.test(await pedido('digita bom dia no chrome')) : /Falta cadastrar o Chrome/.test(await pedido('digita bom dia no chrome')), await fala());
    // "Ouvindo sempre": começa desligado, liga pela tela, chama pelo nome, conversa, para e desliga com o pânico
    const doNome = async (tipo, m = {}) => { vozFalsa.responder({ tipo, ...m }); await espera(150); }, sinal = () => js("getComputedStyle(document.querySelector('.barra .ouvir'),'::after').content"), guardada = () => fs.existsSync(path.join(dados, 'ouvindo-sempre'));
    const numeros = () => Object.values(JSON.parse(fs.readFileSync(path.join(dados, 'chamados.json'), 'utf8')))[0];
    confere('ouvindo sempre começa desligado', await js('voz.sempre') === false && !guardada() && await sinal() === 'none');
    await doNome('chamou', { conversa: false }); confere('desligado, um chamado atrasado é ignorado', await estadoDele() !== 'ouvindo');
    confere('uma área não liga a escuta nem conta chamado', await trocarEscuta({ sender: win.webContents, senderFrame: null }, true) === null && await chamadoErrado({ sender: win.webContents, senderFrame: null }, 'falsos') === null && !guardada());
    confere('liga por pedido', /^Ouvindo/.test(await pedido('liga o ouvindo sempre')) && guardada() && vozFalsa.mandadas.some((m) => m.tipo === 'vigiar' && m.modo === true), await fala());
    await doNome('escuta', { valor: 'ligada', motivo: '' }); confere('o ponto vermelho aparece na barra', await sinal() !== 'none'); await foto(win, 'barra-ouvindo-sempre');
    mudar('escondido'); await espera(500); await doNome('chamou', { conversa: true }); confere('escondido, conversa sem o nome não o traz de volta', ver().estado === 'escondido');
    await doNome('chamou', { conversa: false }); await espera(300); confere('o nome traz a barra de volta, sem pegar o teclado', ver().estado === 'barra' && await estadoDele() === 'ouvindo' && !await comTeclado(win));
    await doNome('pediu', { valor: 'volume em 30', contexto: '', certo: true }); await espera(300); confere('pedido pelo nome segue como o escrito', /30%/.test(await fala()) && await js('voz.conversa') === true, await fala());
    await js("ir('dormindo')"); await espera(1500); confere('a barra espera a conversa antes de sumir', ver().estado === 'barra');
    await doNome('chamou', { conversa: true }); await doNome('pediu', { valor: 'E por que o céu é azul?', contexto: '', certo: true }); confere('depois da resposta, ouve sem o nome', ultima().tipo === 'pedir' && ultima().texto === 'E por que o céu é azul?', JSON.stringify(ultima()));
    responde({ tipo: 'texto', valor: 'Por causa da luz.' }); await espera(100); await doNome('parou'); confere('"Ultron, para" cala', await js('voz.ativa') === false && await estadoDele() === 'dormindo');
    await doNome('chamou', { conversa: false }); await doNome('pediu', { valor: 'o que eu faço?', contexto: 'O deploy deu erro de novo.', certo: true }); confere('o assunto de antes vai junto para o cérebro', ultima().texto === 'O deploy deu erro de novo. O que eu faço?', ultima().texto); await esc();
    await doNome('chamou', { conversa: false }); await doNome('pediu', { valor: '', contexto: '', certo: true }); confere('citou o nome: fica ouvindo, sem falar', await estadoDele() === 'ouvindo'); await doNome('desistiu'); confere('ninguém falou: volta a descansar', await estadoDele() === 'dormindo');
    // Só o nome, "está aí?", tempo da conversa, lista embaixo da barra e a oferta
    mudar('escondido'); await espera(500); await doNome('chamou', { conversa: false }); await doNome('pediu', { valor: '', contexto: '', certo: true, so_nome: true }); confere('só o nome: responde na barra, sem pegar o teclado', ultima().tipo === 'falar' && ultima().estilo === true && ['Oi?', 'Estou aqui.'].includes(await fala()) && ver().estado === 'barra' && !await comTeclado(win), await fala());
    responde({ tipo: 'acabou' }); await espera(100); confere('e fica ouvindo o pedido', await estadoDele() === 'ouvindo');
    await doNome('chamou', { conversa: true }); await doNome('pediu', { valor: 'Está aí?', contexto: '', certo: true }); confere('"está aí?" responde sem a IA', ultima().tipo === 'falar' && ultima().comum === true && ['Estou aqui.', 'Sempre aqui.', 'Pode falar.'].includes(await fala()), await fala()); responde({ tipo: 'acabou' });
    const naLista = () => js("document.querySelector('#lista').hidden?0:document.querySelectorAll('#lista-itens .item').length"), cabe = () => js("(()=>{const l=document.querySelector('#lista').getBoundingClientRect(),b=document.querySelector('.barra').getBoundingClientRect(),d=document.querySelector('.barra .dizer').getBoundingClientRect();return l.bottom<=b.bottom+1&&l.right<=b.right+1&&l.left>=b.left&&d.bottom<=l.top+1&&b.bottom<=innerHeight})()");
    caixaFalsa.quantos = 2; // a parte dos e-mails deixou 5
    for (const [frase, nome, quantas] of [['quais as notícias?', 'noticias', 4], ['notícias sobre eclipse', 'assunto', 5], ['o que tenho hoje?', 'agenda', 5], ['meus e-mails', 'emails', 2]]) {
      await doNome('chamou', { conversa: false }); await doNome('pediu', { valor: frase, contexto: '', certo: true });
      confere(`lista pelo nome: ${nome} embaixo da barra`, await ate(async () => await naLista() === quantas && ver().estado === 'painel', 3000) && !await comTeclado(win), `${await naLista()} linhas, ${ver().estado}`);
      if (nome === 'noticias') confere('a voz lê as três primeiras manchetes', ultima().tipo === 'falar' && ultima().comum === true && ultima().texto.split('\n').length === 4 && ultima().texto.startsWith('As principais.'), ultima().texto);
      if (nome === 'assunto') confere('assunto que você citou só usa a voz deste PC', ultima().tipo === 'falar' && ultima().comum === false && ultima().texto.startsWith('Sobre eclipse.'), JSON.stringify(ultima()));
      await espera(500); confere(`e cabe nela: ${nome}`, await cabe()); await foto(win, 'barra-lista-' + nome); responde({ tipo: 'acabou' });
    }
    confere('título com código entra como texto', await js('!window.furou'));
    // Pergunta sobre notícia: a lista aparece, a IA recebe só as manchetes, e dá para continuar o assunto
    const peloNome = async (valor) => { await doNome('chamou', { conversa: false }); await doNome('pediu', { valor, contexto: '', certo: true }); };
    await peloNome('O que houve com a Nvidia?'); await ate(() => ultima().externo, 3000);
    confere('pergunta livre: mostra a lista e a IA recebe as matérias', ultima().tipo === 'pedir' && ultima().texto === 'O que houve com a Nvidia?' && ultima().externo.split('Título:').length === 6 && /Fonte: Jornal\. Horário: (agora mesmo|há \d+ minutos?)\./.test(ultima().externo) && await naLista() === 5, JSON.stringify(ultima()));
    responde({ tipo: 'texto', valor: 'Segundo o Jornal, agora mesmo, subiu.' }); responde({ tipo: 'volume', valor: .3 }); await espera(150); confere('a resposta aparece com a lista ainda na tela', await fala() === 'Segundo o Jornal, agora mesmo, subiu.' && await naLista() === 5 && await cabe(), await fala()); await foto(win, 'barra-pergunta-noticia'); responde({ tipo: 'acabou' });
    const naInteira = () => js("(()=>{const r=document.querySelector('#lista-resposta');return r.hidden?'':r.textContent})()"), resto = ' O Portal conta que as vendas da placa nova começam em março, com três modelos, e que o preço ainda não tem data para sair no Brasil.';
    confere('frase que cabe na barra não se repete em cima da lista', await naInteira() === '', await naInteira());
    responde({ tipo: 'texto', valor: resto }); await espera(150);
    confere('resposta longa aparece inteira em cima da lista', (await naInteira()).endsWith('sair no Brasil.') && await naLista() === 5 && await cabe(), await naInteira()); await foto(win, 'barra-noticia-longa');
    await peloNome('E a segunda?'); await ate(() => ultima().externo, 1500); confere('"e a segunda?" manda só ela', /Eclipse 2/.test(ultima().externo) && !/Eclipse 1/.test(ultima().externo), JSON.stringify(ultima())); responde({ tipo: 'acabou' });
    await peloNome('Quem publicou?'); confere('"quem publicou?" responde sem a IA', ultima().tipo === 'falar' && /^Jornal, \d\d:\d\d\.$/.test(ultima().texto), JSON.stringify(ultima())); responde({ tipo: 'acabou' });
    const antesDaTerceira = abertos.length; await peloNome('Abre a terceira'); confere('"abre a terceira" abre a matéria', await ate(() => abertos.length === antesDaTerceira + 1, 1500) && abertos.at(-1).endsWith('/3'), abertos.at(-1));
    const antesDaArea = vozFalsa.mandadas.length; confere('uma área não pergunta sobre notícias, e link de fora não vale', await perguntarDaNoticia({ sender: win.webContents, senderFrame: null }, 1, 'x', 'normal', ['https://news.google.com/rss/articles/1']) === false && await js("window.ultron.perguntarDaNoticia(1,'x','normal',['https://golpe.com/'])") === false && vozFalsa.mandadas.length === antesDaArea);
    await js('pauta.ate = 0'); await peloNome('Me explica essa notícia'); confere('passados 10 minutos, pede a lista de novo', await fala() === 'Peça as notícias primeiro.', await fala()); responde({ tipo: 'acabou' });
    await peloNome('quais as notícias?'); await ate(() => naLista(), 3000);
    await js("document.querySelector('#lista-fechar').click()"); confere('fechar devolve a barra', await ate(async () => ver().estado === 'barra' && await naLista() === 0, 1500));
    await doNome('chamou', { conversa: false }); await doNome('pediu', { valor: 'quais as notícias', contexto: '', certo: true }); await ate(() => naLista(), 3000); const antesDaMateria = abertos.length;
    await js("document.querySelector('#lista-itens .noticia, #lista-itens button').click()"); confere('clicar na manchete abre a matéria e recolhe a lista', await ate(async () => abertos.length === antesDaMateria + 1 && ver().estado === 'barra' && await naLista() === 0, 2000), `${abertos.length - antesDaMateria}, ${ver().estado}`);
    await js("window.ultron.mudarAjuste('conversa',30)"); confere('o tempo da conversa vai para o Python', vozFalsa.mandadas.filter((m) => m.tipo === 'vigiar').at(-1).comum === 30); await js("ir('dormindo')");
    const antesDaDuvidaNome = vozFalsa.mandadas.length; await doNome('chamou', { conversa: false }); await doNome('pediu', { valor: 'esse celular é ultra rápido', contexto: '', certo: false }); confere('sem certeza do nome, espera o Enter', vozFalsa.mandadas.length === antesDaDuvidaNome && await js("$('#cmd-barra').value") === 'esse celular é ultra rápido'); await js("$('#cmd-barra').value=''");
    await js("perguntar({ texto: 'Bloquear a tela?', codigo: 'de-mentira', prazo: 15000 })"); await doNome('chamou', { conversa: false }); await doNome('pediu', { valor: 'confirmo, sim', contexto: '', certo: true }); confere('a voz não confirma uma ação', await js('!!pendente') === true, await fala());
    await doNome('pediu', { valor: 'cancela', contexto: '', certo: true }); confere('mas pode cancelar', await js('!!pendente') === false, await fala());
    confere('"não te chamei" soma um engano', /1 hoje/.test(await pedido('não te chamei')) && numeros().falsos === 1 && numeros().chamados >= 5, JSON.stringify(numeros()));
    mudar('cheia'); await espera(500); confere('na tela cheia, o botão fica aceso', await js("$('.sempre').getAttribute('aria-pressed')") === 'true'); await foto(win, 'cheia-ouvindo-sempre'); mudar('barra'); await espera(400);
    panico(); await espera(200); confere('o pânico desliga a escuta', !guardada() && ultima().tipo !== 'pedir' && vozFalsa.mandadas.filter((m) => m.tipo === 'vigiar').at(-1).modo === false && await js('voz.sempre') === false && await sinal() === 'none');
    confere('travado, não liga', /Destrave/.test(await pedido('liga o ouvindo sempre')) && !guardada()); destravar(); await espera(100); confere('destravar não liga sozinho', !guardada());
    await js("ir('dormindo'); voz.oferecer=true; oferecerEscuta()"); await espera(200); confere('oferece o "Ouvindo sempre", cabe na barra e não liga sozinho', await js("(()=>{const p=document.querySelector('#txt2'),b=document.querySelector('.barra .avisa .bt').getBoundingClientRect(),c=document.querySelector('.barra').getBoundingClientRect();return p.scrollWidth<=p.clientWidth&&b.height>0&&b.bottom<=c.bottom})()") && !guardada(), await fala()); await foto(win, 'barra-oferta');
    await js("document.querySelector('.barra .avisa .bt.sim').click()"); await espera(200); confere('e o clique liga', guardada() && await js('voz.sempre') === true); await pedido('para de me ouvir');
    await pedido('conta mais uma'); vozFalsa.ligada = false; vozFalsa.responder({ tipo: 'caiu' }); await espera(100);
    confere('se a voz cair, ele avisa e não fica preso', /^Perdi o fio/.test(await fala()) && await js('voz.pronta') === false);
    confere('a tela não teve erros com a voz', erros.length === 0, erros.join(' | '));
    // Por último, porque derruba a página de propósito
    await js('window.antiga = 1'); mudar('cheia'); await espera(400); win.webContents.forcefullyCrashRenderer();
    confere('se a tela cair, ela reabre na barra', await ate(async () => !win.webContents.isCrashed() && ver().estado === 'barra' && await js("typeof ult === 'object' && !window.antiga && document.body.classList.contains('visivel')").catch(() => false), 10000), ver().estado);
    win.webContents.forcefullyCrashRenderer(); await espera(1500);
    confere('se cair de novo em seguida, não insiste', win.webContents.isCrashed());
  } catch (e) { falhas++; console.error(e); }
  console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo');
  windows.kill();
  app.saindo = true;
  app.exit(falhas ? 1 : 0);
});
