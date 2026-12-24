// Testes do cofre, numa pasta temporária: o cofre de verdade nunca é tocado. Como rodar, na pasta integracoes: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { criarCofre } = require('../cofre');

function pastaNova(t) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-cofre-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  return path.join(raiz, 'ainda', 'nao-existe');
}
const inverter = async (_, b) => Buffer.from(b).reverse(); // cifra de mentira

test('guarda, lê, troca e apaga', async (t) => {
  const pasta = pastaNova(t), cofre = criarCofre({ pasta, proteger: inverter });
  assert.equal(await cofre.ler('spotify'), null);
  await cofre.guardar('spotify', { a: 1 });
  await cofre.guardar('spotify', { a: 'ção' });
  assert.deepEqual(await cofre.ler('spotify'), { a: 'ção' });
  assert.deepEqual(fs.readdirSync(pasta), ['spotify.bin']); // não sobra arquivo temporário
  await cofre.apagar('spotify'); await cofre.apagar('spotify');
  assert.equal(await cofre.ler('spotify'), null);
});
test('nome não sai da pasta do cofre', async (t) => {
  const cofre = criarCofre({ pasta: pastaNova(t), proteger: inverter });
  for (const ruim of ['../fora', 'a/b', '', 'C:']) await assert.rejects(cofre.ler(ruim), /inválido/, ruim);
});
test('se a cifra falha, o login antigo continua', async (t) => {
  const pasta = pastaNova(t);
  await criarCofre({ pasta, proteger: inverter }).guardar('spotify', { a: 1 });
  await assert.rejects(criarCofre({ pasta, proteger: async () => { throw new Error('falhou'); } }).guardar('spotify', { a: 2 }));
  assert.deepEqual(await criarCofre({ pasta, proteger: inverter }).ler('spotify'), { a: 1 });
});
test('cifra de verdade do Windows, e arquivo estragado dá aviso claro', { skip: process.platform !== 'win32' }, async (t) => {
  const pasta = pastaNova(t), cofre = criarCofre({ pasta });
  await cofre.guardar('spotify', { renovar: 'segredo-de-teste-ção' });
  assert.ok(!fs.readFileSync(path.join(pasta, 'spotify.bin')).includes('segredo'));
  assert.deepEqual(await cofre.ler('spotify'), { renovar: 'segredo-de-teste-ção' });
  fs.writeFileSync(path.join(pasta, 'spotify.bin'), 'lixo');
  await assert.rejects(cofre.ler('spotify'), { aviso: 'Não consegui abrir o login guardado. Conecte de novo.' });
});
