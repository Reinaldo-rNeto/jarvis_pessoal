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
  }
  fs.writeFileSync(arq, '{quebrado');
  assert.match(lerConfig(arq).aviso, /erro de escrita/);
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
