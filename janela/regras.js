/*
  Regras puras da janela do Ultron: tamanhos, configuração e quais arquivos a tela pode ler.

  O que faz: só contas e conferências, sem abrir janela. Por isso dá para testar em um segundo.
  Como testar:  npm test

  Perguntas rápidas:
  - Por que separado do main.js? O main.js depende do Electron; isto aqui roda no Node puro.
  - E se o config.json estiver quebrado? Vale o padrão, e o motivo volta em "aviso".
  - E se só um cadastro estiver errado? Ele fica de fora, os outros valem, e o aviso diz qual foi.
  - E as rotinas? São lidas por último, porque cada passo só vale se o programa, a pasta ou o site dele estiver certo.
  - Como ligo o modo real? "modoReal": true, sem aspas no true. Qualquer outra coisa mantém o simulado.
*/
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { passoCerto } = require('./acoes');
const { fraseDeRotina } = require('./tela/entender');

// segundoCerebro vazio: pasta ao lado do projeto. modoReal false: só diz o que faria. observadores: ver observadores.js. voz: ver voz.js. clima: ver noticias_clima.js. agenda: ver agenda.js. vault: ver lembretes.js.
const PADRAO = { atalho: 'Control+Alt+U', segundoCerebro: '', atalhoPanico: 'Control+Alt+Backspace', modoReal: false, observadores: true, voz: true, clima: { cidade: 'Recife', latitude: -8.05, longitude: -34.88 }, agenda: '', vault: '', programas: {}, pastas: {}, sites: {}, rotinas: {} };
const BARRA = { largura: 812, altura: 96 }; // espaço reservado no topo; o que sobra fica transparente
const PAINEL = 430; // altura da barra enquanto ela mostra os aplicativos

// Onde a janela fica em cada estado. "tela" é um monitor, no formato do Electron.
function medidas(estado, tela) {
  if (estado === 'cheia') return { ...tela.bounds };
  const a = tela.workArea; // desconta a barra de tarefas, mesmo quando ela está no topo
  const width = Math.min(BARRA.largura, a.width);
  return { x: Math.round(a.x + (a.width - width) / 2), y: a.y, width, height: Math.min(estado === 'painel' ? PAINEL : BARRA.altura, a.height) };
}

// Só caminho completo em disco deste PC. Rede (\\servidor), caminho relativo e caractere proibido ficam de fora.
const CAMINHO = /^[a-z]:[\\/][^<>:"|?*\x00-\x1f]*$/i;
// "Claude_pzs8sxrjxfjjc!Claude": família do pacote, exclamação e o nome dentro dele
const APLICATIVO = /^[A-Za-z0-9.-]{2,60}_[a-z0-9]{13}![A-Za-z0-9._-]{1,80}$/;
const ehTexto = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= 300;
// Confere a parte própria de cada tipo de cadastro. Devolve null se estiver errada.
const CADASTROS = {
  // janela (opcional): o .exe dono das janelas, quando não é o mesmo que abre o programa. É o caso da Steam.
  // aplicativo: no lugar do caminho, o código de um aplicativo da Microsoft Store (o cadastrar.js descobre).
  programas({ caminho, argumentos = [], janela, aplicativo }) {
    if (aplicativo !== undefined) return typeof aplicativo === 'string' && APLICATIVO.test(aplicativo) && caminho === undefined && janela === undefined ? { aplicativo } : null;
    const exe = (c) => ehTexto(c) && CAMINHO.test(c) && /\.exe$/i.test(c);
    if (!exe(caminho) || (janela !== undefined && !exe(janela))) return null;
    if (!Array.isArray(argumentos) || !argumentos.every((a) => typeof a === 'string' && !a.includes('\0'))) return null;
    return { caminho: path.normalize(caminho), argumentos, ...(janela && { janela: path.normalize(janela) }) };
  },
  pastas: ({ caminho }) => (ehTexto(caminho) && CAMINHO.test(caminho) ? { caminho: path.normalize(caminho) } : null),
  sites({ endereco }) {
    let u;
    try { u = new URL(endereco); } catch { return null; }
    return u.protocol === 'https:' && !u.username && !u.password ? { endereco: u.href } : null;
  },
};

const ID = /^[a-z0-9][a-z0-9_-]{0,39}$/; // a chave de cada item
// Lê um grupo do config ("programas", por exemplo). O que estiver errado entra em "erros" e fica de fora.
function lerCadastro(bruto, grupo, erros) {
  const certos = {};
  if (bruto === undefined) return certos;
  if (bruto === null || typeof bruto !== 'object' || Array.isArray(bruto)) { erros.push(grupo); return certos; }
  for (const [id, item] of Object.entries(bruto)) {
    const { nome, apelidos = [] } = item || {};
    const base = ID.test(id) && ehTexto(nome) && Array.isArray(apelidos) && apelidos.every(ehTexto);
    const resto = base ? CADASTROS[grupo](item) : null;
    if (resto) certos[id] = { nome: nome.trim(), apelidos, ...resto }; else erros.push(`${grupo}.${id}`);
  }
  return certos;
}

// Rotinas: { id: { nome, frases, passos } }. Um passo errado derruba a rotina inteira: melhor não rodar do que rodar pela metade.
function lerRotinas(bruto, cadastro, erros) {
  const certas = {}, usadas = new Set(); // usadas: frases que já chamam outra rotina
  if (bruto === undefined) return certas;
  if (bruto === null || typeof bruto !== 'object' || Array.isArray(bruto)) { erros.push('rotinas'); return certas; }
  const lista = (v, certo) => Array.isArray(v) && v.length >= 1 && v.length <= 10 && v.every(certo);
  for (const [id, item] of Object.entries(bruto)) {
    const { nome, frases, passos } = item || {};
    const certa = ID.test(id) && ehTexto(nome) && nome.trim().length <= 30 && lista(frases, (f) => ehTexto(f) && fraseDeRotina(f)) && lista(passos, (p) => passoCerto(p, cadastro));
    const chamam = certa ? [nome, ...frases].map(fraseDeRotina) : [];
    if (!certa || chamam.some((f) => usadas.has(f))) { erros.push(`rotinas.${id}`); continue; }
    chamam.forEach((f) => usadas.add(f));
    certas[id] = { nome: nome.trim(), frases, passos };
  }
  return certas;
}

// Cidade do clima. Ausente: vale o padrão. Errada: vale o padrão e entra em "erros".
function lerClima(bruto, erros) {
  if (bruto === undefined) return PADRAO.clima;
  const { cidade, latitude, longitude } = bruto || {}, ate = (v, max) => Number.isFinite(v) && Math.abs(v) <= max;
  if (ehTexto(cidade) && cidade.trim().length <= 40 && ate(latitude, 90) && ate(longitude, 180)) return { cidade: cidade.trim(), latitude, longitude };
  erros.push('clima');
  return PADRAO.clima;
}

// Endereço secreto do Google Agenda. Errado: fica sem agenda e entra em "erros", só com o nome do campo, nunca com o endereço.
function lerAgenda(bruto, erros) {
  if (bruto === undefined || bruto === '') return '';
  let u = null;
  try { u = new URL(bruto); } catch { /* não é endereço */ }
  if (u && u.protocol === 'https:' && u.hostname === 'calendar.google.com' && !u.username && !u.password && !u.port && /^\/calendar\/ical\/.+\.ics$/.test(u.pathname)) return u.href;
  erros.push('agenda');
  return '';
}

// Pasta do vault, para os lembretes. Errada: fica sem lembretes e entra em "erros".
function lerVault(bruto, erros) {
  if (bruto === undefined || bruto === '') return '';
  if (ehTexto(bruto) && CAMINHO.test(bruto)) return path.normalize(bruto);
  erros.push('vault');
  return '';
}

// Lê o config local. Campo que falta ou veio errado usa o padrão.
function lerConfig(arquivo) {
  let bruto;
  try {
    bruto = JSON.parse(fs.readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    return { ...PADRAO, aviso: e.code === 'ENOENT' ? '' : 'config.json tem um erro de escrita. Usei o padrão.' };
  }
  const texto = (campo) => (bruto && typeof bruto[campo] === 'string' && bruto[campo].trim()) || PADRAO[campo];
  const erros = [], cadastro = (grupo) => lerCadastro(bruto?.[grupo], grupo, erros);
  const lido = {
    atalho: texto('atalho'), segundoCerebro: texto('segundoCerebro'), atalhoPanico: texto('atalhoPanico'),
    modoReal: bruto?.modoReal === true, observadores: bruto?.observadores !== false, voz: bruto?.voz !== false, clima: lerClima(bruto?.clima, erros), agenda: lerAgenda(bruto?.agenda, erros), vault: lerVault(bruto?.vault, erros),
    programas: cadastro('programas'), pastas: cadastro('pastas'), sites: cadastro('sites'),
  };
  lido.rotinas = lerRotinas(bruto?.rotinas, lido, erros);
  return { ...lido, aviso: erros.length ? `Ignorei um cadastro errado no config.json: ${erros.join(', ')}.` : '' };
}

// Transforma ultron://app/arquivo no caminho real. Devolve null se tentar sair da pasta permitida.
function arquivoDaTela(url, pasta) {
  let u, nome;
  try {
    u = new URL(url);
    nome = decodeURIComponent(u.pathname);
  } catch {
    return null;
  }
  if (u.protocol !== 'ultron:' || u.hostname !== 'app' || nome.includes('\0')) return null;
  const alvo = path.resolve(pasta, '.' + (nome === '/' ? '/index.html' : nome));
  const rel = path.relative(pasta, alvo);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? alvo : null;
}

// O que cada área pode entregar: a página, os dados que ela lê e as pastas de código e imagem.
// O resto da pasta (config.json, .git, scripts em Python) fica de fora, mesmo estando ao lado.
// gestos: lista fechada, sem pasta liberada. Arquivo novo na página entra aqui também.
const DADOS = { cerebro: ['data.js', 'vivo.js'], escritorio: [], dashboard: ['dados.js'], gestos: [
  ...['tela.css', 'tela.js', 'camera.js', 'detector.js', 'desenho.js', 'medidas.js', 'controle.js', 'gestos.js', 'mao.js', 'pedidos.js', 'calibracao.js', 'medicao.js', 'ponte.js', 'objetos.js', 'holograma.js'],
  ...['three.min.js', 'vision_bundle.mjs', 'vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'hand_landmarker.task'].map((n) => 'vendor/' + n),
] };
const PASTAS = /^(css|js|vendor|icones|exemplo)(\/[\w-][\w.-]*)+\.(js|css|png|svg|woff2)$/;

// Transforma ultron://cerebro/js/app.js no caminho real. pastas: { cerebro, escritorio, dashboard }.
function arquivoDaArea(url, pastas) {
  let u, nome;
  try {
    u = new URL(url);
    nome = decodeURIComponent(u.pathname).slice(1);
  } catch {
    return null;
  }
  if (u.protocol !== 'ultron:' || !Object.hasOwn(DADOS, u.hostname) || !pastas[u.hostname]) return null;
  if (nome !== 'index.html' && !DADOS[u.hostname].includes(nome) && (u.hostname === 'gestos' || !PASTAS.test(nome))) return null;
  if (u.hostname === 'gestos') return path.join(pastas.gestos, nome.startsWith('vendor/') ? '' : 'tela', nome);
  return path.join(pastas[u.hostname], nome);
}

// As áreas só podem abrir a própria página inicial. Qualquer outro endereço é link, e passa por linkLiberado.
const paginaDeArea = (url) => /^ultron:\/\/(cerebro|escritorio|dashboard|gestos)\/index\.html\?embutido=1$/.test(url);

// A única permissão que existe na janela: câmera, sem microfone, e só para a página dos gestos.
const soCamera = (permissao, origem, tipos) => permissao === 'media' && /^ultron:\/\/gestos(\/|$)/.test(origem || '') && tipos?.length === 1 && tipos[0] === 'video';

// Os dois únicos links que saem das áreas: abrir uma nota no Obsidian e uma página do GitHub. Manchete é com o noticias_clima.js.
// Devolve { nome, url } ou null. No Obsidian vale só "open": outras ações dele criam ou mudam notas.
function linkLiberado(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.username || u.password || u.port) return null;
  if (u.protocol === 'https:' && u.hostname === 'github.com') return { nome: 'GitHub', url: u.href };
  const nota = u.protocol === 'obsidian:' && u.hostname === 'open' && !u.pathname && u.searchParams.has('vault')
    && [...u.searchParams.keys()].every((k) => k === 'vault' || k === 'file');
  return nota ? { nome: 'Obsidian', url: u.href } : null;
}

// Descobre o tipo da imagem pelos primeiros bytes. O papel de parede do Windows fica num arquivo sem extensão.
function tipoDaImagem(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.toString('latin1', 0, 4) === '\x89PNG') return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b.toString('latin1', 0, 2) === 'BM') return 'image/bmp';
  return null;
}

module.exports = { PADRAO, BARRA, PAINEL, medidas, lerConfig, arquivoDaTela, arquivoDaArea, paginaDeArea, soCamera, linkLiberado, tipoDaImagem };
