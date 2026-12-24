// Testes das regras da janela. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PADRAO, medidas, lerConfig, arquivoDaTela, arquivoDaArea, paginaDeArea, linkLiberado, tipoDaImagem } = require('../regras');

// Segundo monitor, à esquerda do principal, com barra de tarefas de 40 pontos no topo
const TELA = { bounds: { x: -1920, y: 0, width: 1920, height: 1080 }, workArea: { x: -1920, y: 40, width: 1920, height: 1040 } };

test('a barra fica centralizada no topo da área livre', () => {
  assert.deepEqual(medidas('barra', TELA), { x: -1320, y: 40, width: 720, height: 96 });
});
test('o painel só cresce para baixo', () => {
  assert.deepEqual(medidas('painel', TELA), { x: -1320, y: 40, width: 720, height: 430 });
});
test('reconhece o tipo do papel de parede', () => {
  assert.equal(tipoDaImagem(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(tipoDaImagem(Buffer.from('\x89PNG\r\n', 'latin1')), 'image/png');
  assert.equal(tipoDaImagem(Buffer.from('RIFF0000WEBP')), 'image/webp');
  assert.equal(tipoDaImagem(Buffer.from('BM00')), 'image/bmp');
  for (const ruim of ['', '<svg>', 'MZ00']) assert.equal(tipoDaImagem(Buffer.from(ruim)), null);
});
test('a barra cabe em monitor estreito', () => {
  const m = medidas('barra', { workArea: { x: 0, y: 0, width: 500, height: 800 } });
  assert.deepEqual([m.x, m.width], [0, 500]);
});
test('a tela cheia cobre o monitor inteiro', () => {
  assert.deepEqual(medidas('cheia', TELA), TELA.bounds);
});
test('config: ausente, certo, vazio e quebrado', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const arq = path.join(pasta, 'config.json');
  assert.deepEqual(lerConfig(arq), { ...PADRAO, aviso: '' });
  fs.writeFileSync(arq, '\uFEFF{"atalho":" Alt+J "}');
  assert.equal(lerConfig(arq).atalho, 'Alt+J');
  fs.writeFileSync(arq, '{"segundoCerebro":"D:/cerebro"}');
  assert.deepEqual(lerConfig(arq), { ...PADRAO, segundoCerebro: 'D:/cerebro', aviso: '' });
  for (const texto of ['{"atalho":5}', 'null', '{}']) {
    fs.writeFileSync(arq, texto);
    assert.equal(lerConfig(arq).atalho, PADRAO.atalho);
    assert.equal(lerConfig(arq).observadores, true);
    assert.equal(lerConfig(arq).voz, true);
  }
  fs.writeFileSync(arq, '{"observadores":false}');
  assert.equal(lerConfig(arq).observadores, false);
  fs.writeFileSync(arq, '{"voz":false}');
  assert.equal(lerConfig(arq).voz, false);
  fs.writeFileSync(arq, '{quebrado');
  assert.match(lerConfig(arq).aviso, /erro de escrita/);
});
test('config: a cidade do clima, e a errada vira Recife com aviso', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const arq = path.join(pasta, 'config.json'), ler = (clima) => { fs.writeFileSync(arq, JSON.stringify({ clima })); return lerConfig(arq); };
  assert.equal(PADRAO.clima.cidade, 'Recife');
  assert.deepEqual(ler({ cidade: ' Olinda ', latitude: -8.01, longitude: -34.85, outro: 1 }).clima, { cidade: 'Olinda', latitude: -8.01, longitude: -34.85 });
  for (const ruim of [null, 'Olinda', { cidade: 'Olinda' }, { cidade: '', latitude: 0, longitude: 0 }, { cidade: 'X', latitude: 91, longitude: 0 }, { cidade: 'X', latitude: 0, longitude: 181 }, { cidade: 'X', latitude: '-8&x=1', longitude: 0 }]) {
    assert.deepEqual(ler(ruim).clima, PADRAO.clima, JSON.stringify(ruim));
    assert.match(ler(ruim).aviso, /clima/, JSON.stringify(ruim));
  }
});
test('a tela só lê a própria pasta', () => {
  const p = path.resolve('tela');
  assert.equal(arquivoDaTela('ultron://app/', p), path.join(p, 'index.html'));
  assert.equal(arquivoDaTela('ultron://app/tela.css', p), path.join(p, 'tela.css'));
  for (const ruim of ['ultron://app/..%2fconfig.json', 'ultron://app/..%5cmain.js', 'ultron://app/C:%5cWindows%5cwin.ini',
    'ultron://outro/index.html', 'file:///C:/Windows/win.ini', 'ultron://app/%00', 'ultron://app/%', 'nada']) {
    const r = arquivoDaTela(ruim, p);
    assert.ok(r === null || r.startsWith(p + path.sep), ruim);
  }
  assert.equal(arquivoDaTela('ultron://app/..%2fconfig.json', p), null);
});
test('cada área só entrega o que a página dela usa', () => {
  const pastas = { cerebro: path.resolve('sb'), escritorio: path.resolve('esc'), dashboard: path.resolve('dash') };
  const ve = (u) => arquivoDaArea('ultron://' + u, pastas);
  assert.equal(ve('cerebro/index.html?embutido=1'), path.join(pastas.cerebro, 'index.html'));
  assert.equal(ve('cerebro/data.js?t=1'), path.join(pastas.cerebro, 'data.js'));
  assert.equal(ve('escritorio/vendor/three/three.min.js'), path.join(pastas.escritorio, 'vendor', 'three', 'three.min.js'));
  assert.equal(ve('dashboard/exemplo/dados.js'), path.join(pastas.dashboard, 'exemplo', 'dados.js'));
  for (const ruim of ['dashboard/config.json', 'dashboard/coletar.py', 'dashboard/data.js', 'cerebro/.git/config', 'cerebro/CLAUDE.md', 'cerebro/data.json',
    'cerebro/js/..%2f..%2fsegredo.js', 'cerebro/js/..%5c..%5csegredo.js', 'cerebro/js/.oculto.js', 'cerebro/js/app.js%00', 'cerebro/%', 'cerebro/', 'app/index.html', 'outra/index.html', 'constructor/index.html']) {
    assert.equal(ve(ruim), null, ruim);
  }
  assert.equal(arquivoDaArea('file:///C:/Windows/win.ini', pastas), null);
});
test('dentro de uma área, só a própria página inicial abre', () => {
  assert.ok(paginaDeArea('ultron://cerebro/index.html?embutido=1'));
  for (const ruim of ['obsidian://open?vault=x', 'https://github.com/x', 'ultron://app/index.html', 'ultron://cerebro/index.html?embutido=1&x=ultron', 'about:blank']) assert.ok(!paginaDeArea(ruim), ruim);
});
test('só saem links de nota do Obsidian e do GitHub', () => {
  assert.equal(linkLiberado('obsidian://open?vault=Reynas&file=projetos%2Findex').nome, 'Obsidian');
  assert.equal(linkLiberado('https://github.com/alguem/projeto').nome, 'GitHub');
  for (const ruim of ['obsidian://new?vault=x&content=y', 'obsidian://open', 'obsidian://open?file=x', 'obsidian://open?vault=x&content=y', 'obsidian://open?vault=x&path=C:/x',
    'obsidian://open/outra?vault=x', 'obsidian://advanced-uri?vault=x', 'http://github.com/x', 'https://github.com.golpe.com/x', 'https://github.com@golpe.com/', 'https://a:b@github.com/',
    'https://github.com:8443/', 'https://gist.github.com/x', 'file:///C:/Windows/System32/calc.exe', 'ms-settings:', 'javascript:alert(1)', 'nada', '']) assert.equal(linkLiberado(ruim), null, ruim);
});
test('config: o modo real só liga com true, e erro volta ao simulado', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const arq = path.join(pasta, 'config.json'), ler = (v) => { fs.writeFileSync(arq, typeof v === 'string' ? v : JSON.stringify(v)); return lerConfig(arq); };
  assert.equal(lerConfig(arq).modoReal, false);
  assert.equal(ler({ modoReal: true }).modoReal, true);
  for (const v of ['true', 1, {}, null]) assert.equal(ler({ modoReal: v }).modoReal, false);
  assert.equal(ler('{"modoReal":true,').modoReal, false);
  assert.equal(ler({}).atalhoPanico, 'Control+Alt+Backspace');
});
test('config: só entra cadastro certo, e o errado vira aviso', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const arq = path.join(pasta, 'config.json'), ler = (v) => { fs.writeFileSync(arq, JSON.stringify(v)); return lerConfig(arq); };
  const certo = ler({
    programas: { spotify: { nome: 'Spotify', apelidos: ['música'], caminho: 'C:/Apps/Spotify.exe', argumentos: ['--a b'] } },
    pastas: { downloads: { nome: 'Downloads', caminho: 'D:\\Downloads' } },
    sites: { github: { nome: 'GitHub', endereco: 'https://github.com' } },
  });
  assert.equal(certo.aviso, '');
  assert.deepEqual(certo.programas.spotify, { nome: 'Spotify', apelidos: ['música'], caminho: path.normalize('C:/Apps/Spotify.exe'), argumentos: ['--a b'] });
  assert.deepEqual(certo.pastas.downloads.apelidos, []);
  assert.equal(certo.sites.github.endereco, 'https://github.com/');
  const p = (caminho, extra = {}) => ({ programas: { x: { nome: 'X', caminho, ...extra } } });
  for (const ruim of [p('x.exe'), p('C:/a.bat'), p('C:/a.exe /c calc'), p('\\\\servidor\\a.exe'), p('C:/a\0.exe'), p('C:/a.exe', { argumentos: '--x' }), p('C:/a.exe', { janela: 'b.exe' }), p('C:/a.exe', { janela: 'C:/b.bat' }), p('C:/a.exe', { janela: '' }), p('C:/a.exe', { argumentos: [1] }), p('C:/a.exe', { apelidos: 'x' }), p('C:/a.exe', { nome: '' }),
    { programas: { 'x & y': { nome: 'X', caminho: 'C:/a.exe' } } }, { programas: { x: null } },
    { pastas: { x: { nome: 'X', caminho: '..\\x' } } }, { pastas: { x: { nome: 'X', caminho: '\\\\servidor\\x' } } },
    ...['http://a.com', 'file:///C:/a.exe', 'javascript:alert(1)', 'https://a:b@a.com', 'a.com', 5].map((endereco) => ({ sites: { x: { nome: 'X', endereco } } }))]) {
    const c = ler(ruim);
    assert.deepEqual([c.programas, c.pastas, c.sites], [{}, {}, {}], JSON.stringify(ruim));
    assert.match(c.aviso, /cadastro/, JSON.stringify(ruim));
  }
  for (const v of [[], 'x', 5]) assert.deepEqual(ler({ programas: v }).programas, {});
});

test('config: endereço da agenda só do Google, e o errado não aparece no aviso', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const arq = path.join(pasta, 'config.json'), ler = (agenda) => { fs.writeFileSync(arq, JSON.stringify({ agenda })); return lerConfig(arq); };
  const certo = 'https://calendar.google.com/calendar/ical/alguem%40exemplo.com/private-0a1b/basic.ics';
  assert.deepEqual([ler(certo).agenda, ler(certo).aviso], [certo, '']);
  assert.deepEqual([ler('').agenda, ler('').aviso], ['', '']);
  for (const ruim of ['http://calendar.google.com/calendar/ical/x/private-segredo/basic.ics', 'https://calendar.google.com.golpe.com/calendar/ical/x/private-segredo/basic.ics', 'https://a:b@calendar.google.com/calendar/ical/x/private-segredo/basic.ics',
    'https://calendar.google.com:8443/calendar/ical/x/private-segredo/basic.ics', 'https://calendar.google.com/calendar/embed?src=segredo', 'segredo', 5, null, {}]) {
    assert.equal(ler(ruim).agenda, '', String(ruim));
    assert.match(ler(ruim).aviso, /agenda/); assert.doesNotMatch(ler(ruim).aviso, /segredo/);
  }
});

test('config: o vault precisa ser uma pasta completa deste PC', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const arq = path.join(pasta, 'config.json'), ler = (vault) => { fs.writeFileSync(arq, JSON.stringify({ vault })); return lerConfig(arq); };
  assert.deepEqual([ler('C:/Notas/Vault').vault, ler('C:/Notas/Vault').aviso], ['C:\\Notas\\Vault', '']);
  assert.deepEqual([ler('').vault, ler(undefined).aviso], ['', '']);
  for (const ruim of ['Notas', '..\\Notas', '\\\\servidor\\notas', 5, null, {}]) { assert.equal(ler(ruim).vault, '', String(ruim)); assert.match(ler(ruim).aviso, /vault/); }
});
