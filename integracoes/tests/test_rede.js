// Testes da rede, sem usar a internet. Como rodar, na pasta integracoes: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { criarRede } = require('../rede');

test('só fala com os domínios da lista, por https', async () => {
  const pedidos = [];
  const pedir = criarRede(['api.exemplo.com'], async (url) => { pedidos.push(url); return new Response('ok'); });
  for (const ruim of ['http://api.exemplo.com/', 'https://outro.com/', 'https://api.exemplo.com.outro.com/', 'https://api.exemplo.com:8443/', 'https://a:b@api.exemplo.com/']) {
    await assert.rejects(pedir(ruim), /fora da lista/, ruim);
  }
  assert.deepEqual(pedidos, []);
  assert.deepEqual(await pedir('https://api.exemplo.com/x'), { status: 200, texto: 'ok', espera: null });
});
test('repassa o método e não segue redirecionamento', async () => {
  let visto;
  const pedir = criarRede(['a.com'], async (_, o) => { visto = o; return new Response(null, { status: 204 }); });
  assert.deepEqual(await pedir('https://a.com/', { method: 'PUT', redirect: 'follow' }), { status: 204, texto: '', espera: null });
  assert.deepEqual([visto.method, visto.redirect], ['PUT', 'error']);
});
test('lê o tempo de espera, e falha com aviso claro', async () => {
  const com = (buscar) => criarRede(['a.com'], buscar)('https://a.com/');
  assert.equal((await com(async () => new Response('', { status: 429, headers: { 'retry-after': '7' } }))).espera, 7);
  await assert.rejects(com(async () => { throw new Error('caiu'); }), { aviso: 'Não consegui falar com a.com. Veja a internet.' });
  await assert.rejects(com(async () => new Response('x'.repeat(2e6 + 1))), (e) => /grande demais/.test(e.cause.message));
});
