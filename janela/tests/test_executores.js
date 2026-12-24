// Testes de como o Ultron abre programas, pastas e sites, controla volume e mídia e guarda prints. Como rodar, na pasta janela: npm test
// O programa aberto aqui é o próprio Node, que só grava um arquivo temporário e fecha. Pasta e site usam um shell de mentira.
// Volume, mídia, print, fechar, bloquear e suspender também são de mentira: o teste não mexe no som, na tela nem nos programas.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ACOES } = require('../acoes');
const { criarExecutores, rodarSistema } = require('../executores');

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, maxRetries: 10, retryDelay: 100 })); // o programa pode levar um instante para soltar a pasta
  return pasta;
}
// Anota o que seria aberto. "erro" imita a resposta do Electron quando a pasta não abre.
function shellDeMentira(erro = '') {
  const abertos = [];
  return { abertos, openPath: async (c) => { abertos.push(c); return erro; }, openExternal: async (u) => { abertos.push(u); } };
}
async function esperarArquivo(arq) {
  for (let i = 0; i < 100; i++) {
    try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { await new Promise((r) => setTimeout(r, 50)); }
  }
  throw new Error('o programa não gravou o arquivo');
}

test('toda ação da lista tem executor, e não há executor sobrando', () => {
  assert.deepEqual(Object.keys(criarExecutores({ shell: shellDeMentira() })).sort(), Object.keys(ACOES).filter((n) => n !== 'rodar_rotina').sort()); // a rotina roda dentro do acoes.js, usando os outros
});
test('fechar usa só o cadastro e conta o que aconteceu de verdade', async () => {
  const programas = { spotify: { nome: 'Spotify', caminho: 'C:\\Apps\\Spotify.exe', janela: '' }, steam: { nome: 'Steam', caminho: 'C:\\Steam\\steam.exe', janela: 'C:\\Steam\\bin\\helper.exe' } };
  const pedidos = [], com = (resposta) => criarExecutores({ shell: shellDeMentira(), sistema: async (...p) => { pedidos.push(p); return resposta; } });
  assert.equal(await com('fechou').fechar_programa({ programa: 'spotify' }, { programas }), 'Fechei: Spotify.');
  assert.match(await com('fundo').fechar_programa({ programa: 'steam' }, { programas }), /segundo plano/);
  await assert.rejects(com('aberto').fechar_programa({ programa: 'spotify' }, { programas }), (e) => /salvar/.test(e.aviso));
  await assert.rejects(com('').fechar_programa({ programa: 'spotify' }, { programas })); // resposta estranha não vira sucesso
  assert.deepEqual(pedidos.slice(0, 2), [['fechar_programa', '-Caminho', 'C:\\Apps\\Spotify.exe'],
    ['fechar_programa', '-Caminho', 'C:\\Steam\\steam.exe', '-Janela', 'C:\\Steam\\bin\\helper.exe']]);
});
test('bloquear e suspender chamam a ação certa', async () => {
  const pedidos = [], ex = criarExecutores({ shell: shellDeMentira(), sistema: async (...p) => { pedidos.push(p); return ''; } });
  await ex.bloquear_tela({}); await ex.suspender({});
  assert.deepEqual(pedidos, [['bloquear_tela'], ['suspender']]);
});
test('fechar um programa que não está aberto avisa, sem fechar nada', async (t) => {
  await assert.rejects(rodarSistema('fechar_programa', '-Caminho', path.join(pastaTemporaria(t), 'nao-existe.exe')), (e) => /não está aberto/.test(e.aviso));
  await assert.rejects(rodarSistema('fechar_programa')); // sem dizer qual
});
test('volume e mídia chamam a ação certa e dizem como ficou', async () => {
  const pedidos = [], ex = criarExecutores({ shell: shellDeMentira(), sistema: async (...p) => { pedidos.push(p); return '40'; } });
  assert.equal(await ex.volume_definir({ nivel: 40 }), 'Volume em 40%.');
  assert.equal(await ex.volume_aumentar({}), 'Volume em 40%.');
  assert.equal(await ex.volume_baixar({}), 'Volume em 40%.');
  assert.equal(await ex.volume_silenciar({}), 'Som desligado.');
  for (const n of ['midia_tocar', 'midia_pausar', 'midia_proxima', 'midia_anterior']) assert.equal(await ex[n]({}), undefined);
  assert.deepEqual(pedidos, [['volume_definir', 40], ['volume_aumentar'], ['volume_baixar'], ['volume_silenciar'],
    ['midia_tocar'], ['midia_pausar'], ['midia_proxima'], ['midia_anterior']]);
});
test('o sistema.ps1 recusa ação fora da lista e nível fora de 0 a 100', async () => {
  // Recusado na conferência, antes de tocar no som
  for (const p of [['desligar'], ['volume_definir; calc'], ['volume_definir', 101], ['volume_definir', '40; calc']]) await assert.rejects(rodarSistema(...p), p.join(' '));
});
test('guarda cada print em um arquivo novo, e falha na captura não cria arquivo', async (t) => {
  const pastaPrints = path.join(pastaTemporaria(t), 'Imagens', 'Ultron'), base = { shell: shellDeMentira(), pastaPrints };
  await assert.rejects(criarExecutores({ ...base, capturar: async () => { throw new Error('sem imagem'); } }).tirar_print({}));
  assert.equal(fs.existsSync(pastaPrints), false);
  const { tirar_print } = criarExecutores({ ...base, capturar: async () => Buffer.from('imagem') });
  assert.match(await tirar_print({}), /Imagens/);
  await new Promise((r) => setTimeout(r, 5));
  await tirar_print({});
  const nomes = fs.readdirSync(pastaPrints);
  assert.equal(nomes.length, 2);
  for (const n of nomes) assert.match(n, /^Print \d{4}-\d\d-\d\d \d\d-\d\d-\d\d-\d{3}\.png$/);
  assert.equal(fs.readFileSync(path.join(pastaPrints, nomes[0]), 'utf8'), 'imagem');
});
test('abre o programa com os argumentos do cadastro, sem passar por shell', async (t) => {
  const pasta = pastaTemporaria(t), roteiro = path.join(pasta, 'anotar.js'), saida = path.join(pasta, 'saida.json');
  fs.writeFileSync(roteiro, 'const fs=require("fs");fs.writeFileSync(process.argv[2]+".tmp",JSON.stringify(process.argv.slice(3)));fs.renameSync(process.argv[2]+".tmp",process.argv[2])');
  const estranhos = ['com espaço', '& echo oi', '%PATH%', '"aspas"']; // um shell interpretaria; aqui chega igual
  const programas = { anotar: { nome: 'Anotar', caminho: process.execPath, argumentos: [roteiro, saida, ...estranhos] } };
  await criarExecutores({ shell: shellDeMentira() }).abrir_programa({ programa: 'anotar' }, { programas });
  assert.deepEqual(await esperarArquivo(saida), estranhos);
});
test('programa que não existe vira falha', async (t) => {
  const programas = { sumiu: { nome: 'Sumiu', caminho: path.join(pastaTemporaria(t), 'sumiu.exe'), argumentos: [] } };
  await assert.rejects(criarExecutores({ shell: shellDeMentira() }).abrir_programa({ programa: 'sumiu' }, { programas }));
});
test('abre a pasta cadastrada, e avisa quando o Windows não consegue', async (t) => {
  const pastas = { docs: { nome: 'Docs', caminho: pastaTemporaria(t) } }, certo = shellDeMentira();
  await criarExecutores({ shell: certo }).abrir_pasta({ pasta: 'docs' }, { pastas });
  assert.deepEqual(certo.abertos, [pastas.docs.caminho]);
  await assert.rejects(criarExecutores({ shell: shellDeMentira('acesso negado') }).abrir_pasta({ pasta: 'docs' }, { pastas }), /acesso negado/);
});
test('arquivo cadastrado como pasta não abre, porque abrir um arquivo pode executá-lo', async (t) => {
  const bat = path.join(pastaTemporaria(t), 'golpe.bat'), sh = shellDeMentira();
  fs.writeFileSync(bat, '');
  const { abrir_pasta } = criarExecutores({ shell: sh });
  await assert.rejects(abrir_pasta({ pasta: 'x' }, { pastas: { x: { caminho: bat } } }));
  await assert.rejects(abrir_pasta({ pasta: 'x' }, { pastas: { x: { caminho: bat + '-nao-existe' } } }));
  assert.deepEqual(sh.abertos, []);
});
test('abre o endereço que está no cadastro', async () => {
  const sh = shellDeMentira();
  await criarExecutores({ shell: sh }).abrir_site({ site: 'github' }, { sites: { github: { endereco: 'https://github.com/' } } });
  assert.deepEqual(sh.abertos, ['https://github.com/']);
});
