/*
  Testa a privacidade do servidor: só este PC, só leitura, só os arquivos da lista, nada para fora.

  Como usar, na pasta gestos:
    npm test
*/
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { arquivosDoTar, confere, noDisco } from '../baixar.js';
import { criarServidor } from '../servidor.js';

const RAIZ = path.join(import.meta.dirname, '..');
let servidor, porta;
before(() => new Promise((pronto) => {
  servidor = criarServidor().listen(0, '127.0.0.1', () => { porta = servidor.address().port; pronto(); });
}));
after(() => servidor.close());

// http puro em vez de fetch: fetch arruma o caminho e não deixa trocar o Host
const pedir = (caminho, { method = 'GET', host = `127.0.0.1:${porta}` } = {}) => new Promise((ok, erro) => {
  http.request({ host: '127.0.0.1', port: porta, path: caminho, method, headers: { host } }, (r) => {
    let texto = '';
    r.on('data', (d) => { texto += d; }).on('end', () => ok({ codigo: r.statusCode, cabecalhos: r.headers, texto }));
  }).on('error', erro).end();
});

test('entrega a página, e todo arquivo que ela usa existe', async () => {
  const pagina = await pedir('/');
  assert.equal(pagina.codigo, 200);
  assert.match(pagina.texto, /Gestos do Ultron/);
  // Lê a pasta: arquivo novo da tela que faltar na lista do servidor reprova aqui
  for (const c of fs.readdirSync(path.join(RAIZ, 'tela')).filter((n) => n !== 'index.html')) assert.equal((await pedir(`/${c}`)).codigo, 200, c);
});

test('a CSP não libera nenhum endereço de fora', async () => {
  const csp = (await pedir('/')).cabecalhos['content-security-policy'];
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /connect-src 'self'/);
  assert.doesNotMatch(csp, /https?:|wss?:|\*|'unsafe-inline'|'unsafe-eval'/);
});

test('fora da lista, 404: sem subir pasta nem ler o próprio código', async () => {
  for (const c of ['/../servidor.js', '/..%2fpackage.json', '/package.json', '/vendor/', '/constructor', '/calibracao.json']) assert.equal((await pedir(c)).codigo, 404, c);
});

test('só leitura, e só para quem chama por este endereço', async () => {
  assert.equal((await pedir('/', { method: 'POST' })).codigo, 405);
  assert.equal((await pedir('/', { host: 'site-de-fora.com' })).codigo, 403);
  assert.equal((await pedir('/', { host: `127.0.0.1.site.com:${porta}` })).codigo, 403);
});

test('o código da página não cita endereço externo nem grava ou envia a imagem', () => {
  for (const nome of fs.readdirSync(path.join(RAIZ, 'tela'))) {
    const codigo = fs.readFileSync(path.join(RAIZ, 'tela', nome), 'utf8').replaceAll('http://127.0.0.1:8130', '');
    assert.doesNotMatch(codigo, /https?:\/\/|toDataURL|toBlob|MediaRecorder|indexedDB|sendBeacon|WebSocket|XMLHttpRequest|fetch\(|console\./, nome);
    // Só a calibração guarda algo, e o teste dela confere que são apenas os oito números
    if (nome !== 'calibracao.js') assert.doesNotMatch(codigo, /localStorage/, nome);
  }
});

test('download: um byte trocado reprova o hash, e o .tar é lido certo', () => {
  const hash = 'ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0='; // sha256 de "abc"
  assert.equal(confere(Buffer.from('abc'), { algoritmo: 'sha256', hash }), true);
  assert.equal(confere(Buffer.from('abd'), { algoritmo: 'sha256', hash }), false);
  const tar = Buffer.alloc(2048);
  tar.write('package/a.txt', 0); tar.write('00000000003\0', 124); tar.write('abc', 512);
  assert.deepEqual([...arquivosDoTar(tar)].map(([n, d]) => [n, d.toString()]), [['package/a.txt', 'abc']]);
});

test('download: arquivo trocado ou faltando no disco não passa por já baixado', () => {
  const certo = { algoritmo: 'sha256', hash: createHash('sha256').update(fs.readFileSync(import.meta.filename)).digest('base64') };
  assert.equal(noDisco(import.meta.filename, certo), true);
  assert.equal(noDisco(path.join(RAIZ, 'package.json'), certo), false);
  assert.equal(noDisco(path.join(RAIZ, 'nao-existe'), certo), false);
});
