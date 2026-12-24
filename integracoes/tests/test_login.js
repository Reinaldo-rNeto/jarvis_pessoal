// Testes do login, com um navegador de mentira e só em 127.0.0.1. Como rodar, na pasta integracoes: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createHash } = require('node:crypto');
const { entrar } = require('../login');

// Faz um GET e devolve { status, texto }. O http deixa trocar o Host, o que o fetch não permite.
const visitar = (url, headers = {}) => new Promise((certo, errado) => {
  http.get(url, { headers }, (r) => { let texto = ''; r.on('data', (p) => { texto += p; }).on('end', () => certo({ status: r.statusCode, texto })); }).on('error', errado);
});
const volta = (m, parametros) => `${m.retorno}?${new URLSearchParams(parametros)}`;

// Começa um login e devolve o que foi montado e a promessa do resultado
async function comecar(opcoes = {}) {
  let avisar;
  const pronto = new Promise((certo) => { avisar = certo; });
  const resultado = entrar({ montar: (m) => { avisar(m); return 'https://exemplo.com/'; }, abrir: () => {}, ...opcoes });
  resultado.catch(() => {}); // quem confere o erro é cada teste
  return { m: await pronto, resultado };
}

test('login completo devolve o código e o segredo do desafio', async () => {
  const { m, resultado } = await comecar();
  assert.match(m.retorno, /^http:\/\/127\.0\.0\.1:\d+\/callback$/);
  assert.equal((await visitar(volta(m, { code: 'abc', state: m.estado }))).status, 200);
  const r = await resultado;
  assert.deepEqual([r.codigo, r.retorno], ['abc', m.retorno]);
  assert.match(r.segredo, /^[\w-]{43}$/);
  assert.equal(createHash('sha256').update(r.segredo).digest('base64url'), m.desafio);
  await assert.rejects(visitar(m.retorno)); // a porta fechou
});
test('volta forjada é ignorada e a certa ainda vale', async () => {
  const { m, resultado } = await comecar();
  assert.equal((await visitar(volta(m, { code: 'falso' }))).status, 400);
  const forjada = await visitar(volta(m, { code: '<b>falso</b>', state: 'x' }));
  assert.equal(forjada.status, 400); assert.ok(!forjada.texto.includes('falso'));
  assert.equal((await visitar(volta(m, { code: 'falso', state: m.estado }), { host: 'site.com' })).status, 404);
  assert.equal((await visitar(new URL('/outro', m.retorno))).status, 404);
  await visitar(volta(m, { code: 'certo', state: m.estado }));
  assert.equal((await resultado).codigo, 'certo');
});
test('cancelar ou demorar termina com aviso claro', async () => {
  const { m, resultado } = await comecar();
  await visitar(volta(m, { error: 'access_denied', state: m.estado }));
  await assert.rejects(resultado, { aviso: 'O login foi cancelado.' });
  await assert.rejects((await comecar({ prazo: 20 })).resultado, { aviso: 'O login demorou demais. Tente de novo.' });
});
