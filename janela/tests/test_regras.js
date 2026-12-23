// Testes das regras da janela. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PADRAO, medidas, lerConfig, arquivoDaTela } = require('../regras');

// Segundo monitor, à esquerda do principal, com barra de tarefas de 40 pontos no topo
const TELA = { bounds: { x: -1920, y: 0, width: 1920, height: 1080 }, workArea: { x: -1920, y: 40, width: 1920, height: 1040 } };

test('a barra fica centralizada no topo da área livre', () => {
  assert.deepEqual(medidas('barra', TELA), { x: -1320, y: 40, width: 720, height: 96 });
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
