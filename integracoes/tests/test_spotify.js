// Testes do Spotify, com uma conta e uma internet de mentira. Como rodar, na pasta integracoes: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { criarSpotify, entenderPedido } = require('../spotify');

const CLIENTE = 'a'.repeat(32), HORA = 3600000;
const uri = (tipo, letra = 'a') => `spotify:${tipo}:${letra.repeat(22)}`;
const MUSICA = { name: 'Faixa', uri: uri('track'), artists: [{ name: 'Banda' }], album: { uri: uri('album') } };
const recusa = (status, reason, message = '') => ({ status, dados: { error: { status, message, reason } } });
const PC = { id: 'pc', name: 'MEU-PC', type: 'Computer' };

// "respostas" liga "MÉTODO /caminho" a uma resposta, ou a uma lista delas, usadas em ordem (a última se repete)
function montar(respostas = {}, guardado = { cliente: CLIENTE, renovar: 'r1', desde: 0 }) {
  const m = { hora: 1e12, guardado, pedidos: [], tokens: 0, avisos: [] };
  const cofre = { ler: async () => m.guardado, guardar: async (_, d) => { m.guardado = d; }, apagar: async () => { m.guardado = null; } };
  const pedir = async (url, o) => {
    const u = new URL(url), caminho = u.pathname.replace('/v1', '');
    const p = { chave: `${o.method} ${caminho}`, query: Object.fromEntries(u.searchParams), auth: o.headers.authorization };
    p.corpo = o.body && (caminho === '/api/token' ? Object.fromEntries(new URLSearchParams(o.body)) : JSON.parse(o.body));
    m.pedidos.push(p);
    let r = respostas[p.chave];
    if (Array.isArray(r)) r = r.length > 1 ? r.shift() : r[0];
    if (typeof r === 'function') r = r(m);
    if (!r && caminho === '/api/token') r = { dados: { access_token: `t${++m.tokens}`, expires_in: 3600 } };
    if (!r) throw new Error(`pedido inesperado: ${p.chave}`);
    return { status: r.status || 200, texto: r.texto ?? (r.dados ? JSON.stringify(r.dados) : ''), espera: r.espera ?? null };
  };
  const login = async ({ montar: fazer }) => { m.pagina = new URL(fazer({ retorno: 'http://127.0.0.1:5000/callback', estado: 'e', desafio: 'd' })); return { codigo: 'c', segredo: 's', retorno: 'http://127.0.0.1:5000/callback' }; };
  m.spotify = criarSpotify({ cofre, pedir, login, agora: () => m.hora, computador: 'meu-pc' });
  m.chaves = () => m.pedidos.map((p) => p.chave).filter((c) => c !== 'POST /api/token');
  return m;
}
const OK = { status: 204 };
const tocando = (mais = {}) => ({ dados: { is_playing: true, currently_playing_type: 'track', item: MUSICA, ...mais } });
const AGORA = 'GET /me/player/currently-playing', PLAY = 'PUT /me/player/play', BUSCA = 'GET /search';

test('conectar pede só as três permissões e guarda o que dura', async () => {
  const m = montar({ 'POST /api/token': { dados: { access_token: 't', refresh_token: 'novo', expires_in: 3600 } } }, null);
  assert.equal(await m.spotify.conectar(CLIENTE), 'Spotify conectado.');
  assert.equal(m.pagina.origin + m.pagina.pathname, 'https://accounts.spotify.com/authorize');
  assert.deepEqual(Object.fromEntries(m.pagina.searchParams), {
    client_id: CLIENTE, response_type: 'code', redirect_uri: 'http://127.0.0.1:5000/callback', state: 'e', code_challenge_method: 'S256', code_challenge: 'd',
    scope: 'user-read-playback-state user-modify-playback-state user-library-modify',
  });
  assert.deepEqual(m.pedidos[0].corpo, { grant_type: 'authorization_code', code: 'c', redirect_uri: 'http://127.0.0.1:5000/callback', client_id: CLIENTE, code_verifier: 's' });
  assert.deepEqual(m.guardado, { cliente: CLIENTE, renovar: 'novo', desde: m.hora });
});
test('conectar confere o Client ID antes de abrir o navegador', async () => {
  const m = montar({}, null);
  await assert.rejects(m.spotify.conectar(), { aviso: /Falta o Client ID/ });
  await assert.rejects(m.spotify.conectar('abc'), { aviso: /não parece certo/ });
  assert.equal(m.pagina, undefined);
});
test('sem conta conectada, avisa e não usa a internet', async () => {
  const m = montar({}, null);
  await assert.rejects(m.spotify.oque(), { aviso: /não está conectado/ });
  assert.equal(m.pedidos.length, 0);
});

test('o acesso de 1 hora é reaproveitado, renovado no fim e dividido entre pedidos juntos', async () => {
  const m = montar({ [AGORA]: tocando() });
  await Promise.all([m.spotify.oque(), m.spotify.oque()]); assert.equal(m.tokens, 1);
  m.hora += HORA; await m.spotify.oque(); assert.equal(m.tokens, 2);
  assert.equal(m.pedidos.at(-1).auth, 'Bearer t2');
});
test('login trocado pelo Spotify é guardado, sem mudar a data', async () => {
  const m = montar({ [AGORA]: tocando(), 'POST /api/token': { dados: { access_token: 't', refresh_token: 'r2', expires_in: 3600 } } });
  await m.spotify.oque();
  assert.deepEqual(m.guardado, { cliente: CLIENTE, renovar: 'r2', desde: 0 });
});
test('login vencido é apagado, mas o Client ID fica', async () => {
  const m = montar({ 'POST /api/token': { status: 400, dados: { error: 'invalid_grant' } } });
  await assert.rejects(m.spotify.oque(), { aviso: /venceu/ });
  assert.deepEqual(m.guardado, { cliente: CLIENTE });
  await assert.rejects(m.spotify.oque(), { aviso: /venceu/ }); assert.equal(m.pedidos.length, 1);
});
test('se outro processo trocou o login no meio, usa o novo', async () => {
  const trocou = (m) => { m.guardado = { ...m.guardado, renovar: 'r2' }; return { status: 400, dados: { error: 'invalid_grant' } }; };
  const m = montar({ [AGORA]: tocando(), 'POST /api/token': [trocou, { dados: { access_token: 't', expires_in: 3600 } }] });
  await m.spotify.oque();
  assert.deepEqual([m.pedidos[1].corpo.refresh_token, m.guardado.renovar], ['r2', 'r2']);
});
test('falha passageira na renovação não apaga o login', async () => {
  const m = montar({ 'POST /api/token': { status: 503 } });
  await assert.rejects(m.spotify.oque(), { aviso: /resposta 503/ });
  assert.equal(m.guardado.renovar, 'r1');
});
test('acesso recusado renova e repete uma vez só', async () => {
  const m = montar({ [AGORA]: [{ status: 401 }, tocando()] });
  assert.equal(await m.spotify.oque(), 'Tocando: Faixa, de Banda.');
  const sempre = montar({ [AGORA]: { status: 401 } });
  await assert.rejects(sempre.spotify.oque(), { aviso: /venceu/ }); assert.equal(sempre.chaves().length, 2);
});

test('entende o tipo do pedido', () => {
  assert.deepEqual(entenderPedido('artista Daft Punk'), { tipo: 'artist', busca: 'Daft Punk' });
  assert.deepEqual(entenderPedido('Álbum  Thriller'), { tipo: 'album', busca: 'Thriller' });
  assert.deepEqual(entenderPedido('playlist foco'), { tipo: 'playlist', busca: 'foco' });
  assert.deepEqual(entenderPedido('playlist'), { tipo: 'track', busca: 'playlist' });
  assert.deepEqual(entenderPedido('constructor x'), { tipo: 'track', busca: 'constructor x' });
  assert.deepEqual(entenderPedido('  '), { tipo: 'track', busca: '' });
});
test('música toca dentro do álbum; artista e playlist tocam direto', async () => {
  const m = montar({ [BUSCA]: { dados: { tracks: { items: [MUSICA] } } }, [PLAY]: OK });
  assert.equal(await m.spotify.tocar('faixa & cia'), 'Tocando: Faixa, de Banda.');
  assert.deepEqual(m.pedidos[1].query, { q: 'faixa & cia', type: 'track', limit: '5' });
  assert.deepEqual(m.pedidos.at(-1).corpo, { context_uri: uri('album'), offset: { uri: uri('track') } });
  const p = montar({ [BUSCA]: { dados: { playlists: { items: [null, { name: 'Foco', uri: uri('playlist') }] } } }, [PLAY]: OK });
  assert.equal(await p.spotify.tocar('playlist foco'), 'Tocando: Foco.');
  assert.deepEqual(p.pedidos.at(-1).corpo, { context_uri: uri('playlist') });
});
test('sem resultado, não toca nada', async () => {
  const m = montar({ [BUSCA]: { dados: { tracks: { items: [] } } } });
  await assert.rejects(m.spotify.tocar('xyz'), { aviso: 'Não achei "xyz" no Spotify.' });
  assert.deepEqual(m.chaves(), [BUSCA]);
});
test('sem aparelho ativo, toca neste PC e nunca no celular', async () => {
  const com = (devices) => montar({ [PLAY]: [recusa(404, 'NO_ACTIVE_DEVICE'), OK], 'GET /me/player/devices': { dados: { devices } } });
  const celular = { id: 'cel', name: 'Celular', type: 'Smartphone' }, outro = { id: 'outro', name: 'OUTRO', type: 'Computer' };
  const m = com([celular, outro, PC]);
  assert.equal(await m.spotify.tocar(), 'Tocando.'); assert.deepEqual(m.pedidos.at(-1).query, { device_id: 'pc' });
  for (const lista of [[], [celular], [outro, { ...outro, id: 'x' }], [{ ...PC, is_restricted: true }], [{ ...PC, id: null }]]) {
    const s = com(lista);
    await assert.rejects(s.spotify.tocar(), { aviso: 'Abra o Spotify neste PC e peça de novo.' });
    assert.equal(s.chaves().filter((c) => c === PLAY).length, 1);
  }
});
test('pausar, próxima e anterior; resposta com texto solto não atrapalha', async () => {
  const m = montar({ 'PUT /me/player/pause': { texto: 'abc' }, 'POST /me/player/next': OK, 'POST /me/player/previous': OK });
  assert.deepEqual([await m.spotify.pausar(), await m.spotify.proxima(), await m.spotify.anterior()], ['Pausado.', 'Próxima.', 'Voltei uma.']);
});
test('pedir o que já está valendo não vira erro', async () => {
  const parado = montar({ 'PUT /me/player/pause': recusa(403, 'UNKNOWN'), [AGORA]: tocando({ is_playing: false }) });
  assert.equal(await parado.spotify.pausar(), 'Já está pausado.');
  const ligado = montar({ [PLAY]: recusa(403, 'UNKNOWN'), [AGORA]: tocando() });
  assert.equal(await ligado.spotify.tocar(), 'Já está tocando.');
  const recusado = montar({ 'PUT /me/player/pause': recusa(403, 'UNKNOWN'), [AGORA]: tocando() });
  await assert.rejects(recusado.spotify.pausar(), { aviso: /resposta 403/ });
});
test('cada recusa conhecida tem a sua frase, sem repetir o pedido', async () => {
  const casos = [
    [recusa(403, 'PREMIUM_REQUIRED'), /não é Premium/], [recusa(403, undefined, 'User not registered in the Developer Dashboard'), /User Management/],
    [recusa(404, 'NO_ACTIVE_DEVICE'), /Nada está tocando/], [{ status: 429, espera: 7 }, /Espere 7 segundos/],
    [recusa(429, 'QUOTA_EXCEEDED'), /cota/], [{ status: 502 }, /com problemas/],
  ];
  for (const [resposta, aviso] of casos) {
    const m = montar({ 'POST /me/player/next': resposta });
    await assert.rejects(m.spotify.proxima(), { aviso }); assert.equal(m.chaves().length, 1);
  }
});

test('o que toca: música, pausa, episódio, anúncio e nada', async () => {
  const oque = (r) => montar({ [AGORA]: r }).spotify.oque();
  assert.equal(await oque(tocando({ is_playing: false })), 'Pausado: Faixa, de Banda.');
  assert.equal(await oque(tocando({ item: { name: 'Ep 1', show: { name: 'Podcast' } } })), 'Tocando: Ep 1, de Podcast.');
  assert.equal(await oque(tocando({ item: null, currently_playing_type: 'ad' })), 'Um anúncio.');
  assert.equal(await oque(OK), 'Nada está tocando no Spotify.');
  assert.equal(await oque(tocando({ item: { ...MUSICA, name: 'A\u001b[31m\u202EB\nC' } })), 'Tocando: A[31mB C, de Banda.');
});
test('curtir vale só para música do catálogo', async () => {
  const m = montar({ [AGORA]: tocando(), 'PUT /me/library': { status: 200 } });
  assert.equal(await m.spotify.curtir(), 'Curtida: Faixa, de Banda.');
  assert.deepEqual(m.pedidos.at(-1).query, { uris: uri('track') });
  for (const ruim of ['spotify:local:a:b:c:1', uri('episode'), `${uri('track')},${uri('track', 'b')}`]) {
    const s = montar({ [AGORA]: tocando({ item: { ...MUSICA, uri: ruim } }) });
    await assert.rejects(s.spotify.curtir(), { aviso: /catálogo/ }); assert.deepEqual(s.chaves(), [AGORA]);
  }
});
test('testar só lê, e desconectar apaga o login', async () => {
  const m = montar({ 'GET /me/player/devices': { dados: { devices: [{ ...PC, is_active: true }] } } }, { cliente: CLIENTE, renovar: 'r1', desde: Date.UTC(2026, 11, 24, 15) });
  assert.equal(await m.spotify.testar(), 'Login funcionando.\nVale até 22/06/2027.\nAparelhos: MEU-PC (ativo).');
  assert.deepEqual(m.chaves(), ['GET /me/player/devices']);
  await m.spotify.desconectar(); assert.equal(m.guardado, null);
  await assert.rejects(m.spotify.oque(), { aviso: /não está conectado/ });
});
