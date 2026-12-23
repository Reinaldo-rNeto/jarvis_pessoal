// Testes de como o Ultron abre programas, pastas e sites. Como rodar, na pasta janela: npm test
// O programa aberto aqui é o próprio Node, que só grava um arquivo temporário e fecha. Pasta e site usam um shell de mentira.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { criarExecutores } = require('../executores');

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

test('só existem executores para abrir programa, pasta e site', () => {
  assert.deepEqual(Object.keys(criarExecutores({ shell: shellDeMentira() })).sort(), ['abrir_pasta', 'abrir_programa', 'abrir_site']);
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
