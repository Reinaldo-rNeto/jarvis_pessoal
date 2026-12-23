// Testes do clima e das notícias, sem usar a internet. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { FONTES, criarNoticiasClima, entenderClima, entenderNoticias, baixar } = require('../noticias_clima');

const [TECNOBLOG, IGN] = FONTES;
const LUGAR = { cidade: 'Recife', latitude: -8.05, longitude: -34.88 };
const MINUTO = 60000;

// Mesmo formato da resposta de verdade do Open-Meteo, conferido em dezembro de 2026
const CLIMA = JSON.stringify({
  current: { time: '2026-12-23T20:00', temperature_2m: 28.1, weather_code: 2 },
  hourly: { precipitation_probability: [0, 12, 35, null] },
  daily: { temperature_2m_max: [31.4], temperature_2m_min: [24.2] },
});
const item = (titulo, link, data = 'Wed, 23 Dec 2026 21:33:33 +0000') => `<item><title>${titulo}</title><link>${link}</link><pubDate>${data}</pubDate></item>`;
const feed = (...itens) => `<?xml version="1.0"?><rss><channel><title>Site</title><link>https://x</link>${itens.join('')}</channel></rss>`;
const FEEDS = {
  [TECNOBLOG.feed]: feed(item('Um', 'https://tecnoblog.net/noticias/um/'), item('Dois', 'https://tecnoblog.net/noticias/dois/'), item('Três', 'https://tecnoblog.net/noticias/tres/')),
  [IGN.feed]: feed(item('Quatro', 'https://br.ign.com/jogo/4/quatro'), item('Cinco', 'https://br.ign.com/jogo/5/cinco')),
};

// Internet de mentira: conta os pedidos e pode cair, toda ou só um endereço
function montar() {
  const m = { hora: 1e12, pedidos: [], caiu: () => false };
  m.fora = criarNoticiasClima({
    ...LUGAR, agora: () => m.hora,
    buscar: async (url) => { m.pedidos.push(url); if (m.caiu(url)) throw new Error('sem internet'); return url.startsWith('https://api.open-meteo.com/') ? CLIMA : FEEDS[url]; },
  });
  return m;
}

test('entende a resposta do clima', () => {
  assert.deepEqual(entenderClima(CLIMA), { temperatura: 28, descricao: 'Parcialmente nublado', maxima: 31, minima: 24, chuva: 35, chovendo: false });
  const chuva = JSON.parse(CLIMA); chuva.current.weather_code = 63;
  assert.deepEqual([entenderClima(JSON.stringify(chuva)).descricao, entenderClima(JSON.stringify(chuva)).chovendo], ['Chuva', true]);
});
test('clima incompleto não vira número inventado', () => {
  const sem = JSON.parse(CLIMA); sem.current.weather_code = 999; delete sem.hourly; sem.daily.temperature_2m_max = [null];
  assert.deepEqual(entenderClima(JSON.stringify(sem)), { temperatura: 28, descricao: '', maxima: null, minima: 24, chuva: null, chovendo: false });
  for (const ruim of ['', '<html>', 'null', '{}', '{"current":{"temperature_2m":null}}', '{"current":{"temperature_2m":"<b>9</b>"}}']) assert.throws(() => entenderClima(ruim), undefined, ruim);
});
test('lê duas manchetes por site, com fonte e hora', () => {
  assert.deepEqual(entenderNoticias(FEEDS[TECNOBLOG.feed], TECNOBLOG), [
    { titulo: 'Um', link: 'https://tecnoblog.net/noticias/um/', fonte: 'Tecnoblog', quando: Date.UTC(2026, 11, 23, 21, 33, 33) },
    { titulo: 'Dois', link: 'https://tecnoblog.net/noticias/dois/', fonte: 'Tecnoblog', quando: Date.UTC(2026, 11, 23, 21, 33, 33) },
  ]);
  assert.equal(entenderNoticias(feed(item('X', 'https://br.ign.com/x', 'ontem')), IGN)[0].quando, null);
});
test('a manchete vira texto simples', () => {
  const ler = (t) => entenderNoticias(feed(item(t, 'https://br.ign.com/x')), IGN)[0]?.titulo;
  assert.equal(ler('<![CDATA[ Jogo & "festa" ]]>'), 'Jogo & "festa"');
  assert.equal(ler('Tom &amp; Jerry &#8220;voltam&#8221; &#x2013; hoje'), 'Tom & Jerry “voltam” – hoje');
  assert.equal(ler('&lt;img src=x onerror=alert(1)&gt;Oi  <em>gente</em>\n'), 'Oi gente');
  assert.equal(ler('A\u202Eb\u0007c'), 'Abc'); // caracteres que invertem ou escondem texto
  assert.equal(ler('&#99999999;ok'), 'ok');
  assert.equal(ler('x'.repeat(5000)).length, 200);
});
test('só entra matéria do próprio site, e oferta fica de fora', () => {
  for (const link of ['http://br.ign.com/x', 'https://br.ign.com.golpe.com/x', 'https://br.ign.com@golpe.com/', 'https://a:b@br.ign.com/', 'https://br.ign.com:8443/x', 'https://tecnoblog.net/x',
    'javascript:alert(1)', 'file:///C:/Windows/System32/calc.exe', '', 'nada', 'https://br.ign.com/descontos/1/oferta']) assert.deepEqual(entenderNoticias(feed(item('X', link)), IGN), [], link);
  assert.deepEqual(entenderNoticias(feed(item('X', 'https://tecnoblog.net/achados/tv/')), TECNOBLOG), []);
});
test('feed estranho não trava nem quebra', () => {
  for (const ruim of ['', '<html></html>', '<item>', '<item><title>X', '<item><title></title><link>https://br.ign.com/x</link></item>']) assert.deepEqual(entenderNoticias(ruim, IGN), [], ruim);
  const inicio = Date.now();
  entenderNoticias('<item '.repeat(300000), IGN); entenderNoticias('<item><title>' + '<'.repeat(1e6), IGN);
  assert.ok(Date.now() - inicio < 1000);
});

test('a primeira leitura busca tudo e a repetida espera 30 minutos', async () => {
  const m = montar(), r = await m.fora.ler();
  assert.deepEqual(r.clima, { cidade: 'Recife', temperatura: 28, descricao: 'Parcialmente nublado', maxima: 31, minima: 24, chuva: 35, chovendo: false, quando: 1e12, velho: false });
  assert.deepEqual(r.noticias.map((n) => n.titulo), ['Um', 'Dois', 'Quatro', 'Cinco']);
  assert.equal(m.pedidos.length, 3);
  assert.ok(m.pedidos.every((u) => u.startsWith('https://')));
  m.hora += 29 * MINUTO; await m.fora.ler();
  assert.equal(m.pedidos.length, 3);
  m.hora += MINUTO; await m.fora.ler();
  assert.equal(m.pedidos.length, 6);
});
test('dois pedidos ao mesmo tempo viram uma busca só', async () => {
  const m = montar(); await Promise.all([m.fora.ler(), m.fora.ler()]);
  assert.equal(m.pedidos.length, 3);
});
test('escondido, não usa a internet', async () => {
  const m = montar();
  assert.deepEqual(await m.fora.ler(false), { clima: null, noticias: [], noticiasDe: null });
  assert.equal(m.pedidos.length, 0);
});
test('sem internet, fica o último dado com a hora dele', async () => {
  const m = montar(); await m.fora.ler();
  m.caiu = () => true; m.hora += 40 * MINUTO;
  const r = await m.fora.ler();
  assert.deepEqual([r.clima.temperatura, r.clima.quando, r.clima.velho], [28, 1e12, true]);
  assert.deepEqual([r.noticias.length, r.noticiasDe], [4, 1e12]);
  assert.equal(m.pedidos.length, 6);
  m.hora += 30000; await m.fora.ler(); assert.equal(m.pedidos.length, 6); // não insiste a cada segundo
  m.caiu = () => false; m.hora += 30000;
  const volta = await m.fora.ler();
  assert.deepEqual([volta.clima.velho, volta.noticiasDe], [false, null]);
});
test('se nunca buscou, não inventa', async () => {
  const m = montar(); m.caiu = () => true;
  assert.deepEqual(await m.fora.ler(), { clima: null, noticias: [], noticiasDe: null });
});
test('um site fora do ar não derruba os outros', async () => {
  const m = montar(); m.caiu = (u) => u === TECNOBLOG.feed;
  const r = await m.fora.ler();
  assert.deepEqual([r.clima.temperatura, r.noticias.map((n) => n.titulo).join()], [28, 'Quatro,Cinco']);
});
test('só abre matéria que foi para a tela', async () => {
  const m = montar();
  assert.equal(m.fora.materia('https://tecnoblog.net/noticias/um/'), null);
  await m.fora.ler();
  assert.deepEqual(m.fora.materia('https://tecnoblog.net/noticias/um/'), { nome: 'Tecnoblog', url: 'https://tecnoblog.net/noticias/um/' });
  for (const ruim of ['https://tecnoblog.net/noticias/tres/', 'https://tecnoblog.net/noticias/um/?dado=segredo', 'https://golpe.com/', undefined, {}]) assert.equal(m.fora.materia(ruim), null, String(ruim));
});

test('baixar recusa erro, redirecionamento e resposta grande demais', async () => {
  let opcoes;
  const com = (resposta) => baixar('https://x.com/', async (_u, o) => { opcoes = o; return resposta; });
  assert.equal(await com(new Response('olá')), 'olá');
  assert.equal(opcoes.redirect, 'error');
  assert.ok(opcoes.signal instanceof AbortSignal); // tem prazo
  await assert.rejects(com(new Response('x', { status: 500 })));
  await assert.rejects(com(new Response('x'.repeat(3e6))), /grande/);
  await assert.rejects(baixar('http://x.com/', async () => new Response('x')), /https/);
});
