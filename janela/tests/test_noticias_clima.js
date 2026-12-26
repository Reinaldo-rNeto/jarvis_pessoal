// Testes do clima e das notícias, sem usar a internet. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { TEMAS, DESTAQUES, buscaNoGoogle, entenderGoogle, criarNoticiasClima, entenderClima, entenderNoticias, haQuanto, baixar } = require('../noticias_clima');

const [BRASIL, MUNDO, TECNOBLOG, IGN] = DESTAQUES;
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
const doGoogle = (titulo, site, n = titulo) => `<item><title>${titulo} - ${site}</title><link>https://news.google.com/rss/articles/${n}?oc=5</link><pubDate>Wed, 23 Dec 2026 21:33:33 GMT</pubDate><source url="https://${site}">${site}</source></item>`;
const FEEDS = {
  [BRASIL.feed]: feed(item('Capital', 'https://agenciabrasil.ebc.com.br/geral/capital')),
  [MUNDO.feed]: feed(item('Planeta', 'https://g1.globo.com/mundo/planeta.ghtml')),
  [TECNOBLOG.feed]: feed(item('Um', 'https://tecnoblog.net/noticias/um/'), item('Dois', 'https://tecnoblog.net/noticias/dois/'), item('Três', 'https://tecnoblog.net/noticias/tres/')),
  [IGN.feed]: feed(item('Quatro', 'https://br.ign.com/jogo/4/quatro'), item('Cinco', 'https://br.ign.com/jogo/5/cinco')),
};
const FEEDS_IGN = FEEDS[IGN.feed];

// Internet de mentira: conta os pedidos e pode cair, toda ou só um endereço
function montar(mais = {}) {
  const m = { hora: 1e12, pedidos: [], caiu: () => false };
  m.fora = criarNoticiasClima({
    ...LUGAR, ...mais, agora: () => m.hora,
    buscar: async (url) => { m.pedidos.push(url); await m.segura?.(url); if (m.caiu(url)) throw new Error('sem internet'); return url.startsWith('https://api.open-meteo.com/') ? CLIMA : FEEDS[url]; },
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
test('lê as manchetes de um site, com fonte e hora', () => {
  assert.deepEqual(entenderNoticias(FEEDS[TECNOBLOG.feed], TECNOBLOG).slice(0, 2), [
    { titulo: 'Um', link: 'https://tecnoblog.net/noticias/um/', fonte: 'Tecnoblog', quando: Date.UTC(2026, 11, 23, 21, 33, 33), resumo: '' },
    { titulo: 'Dois', link: 'https://tecnoblog.net/noticias/dois/', fonte: 'Tecnoblog', quando: Date.UTC(2026, 11, 23, 21, 33, 33), resumo: '' },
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
  assert.deepEqual(r.noticias.map((n) => n.titulo), ['Capital', 'Planeta', 'Um', 'Quatro']);
  assert.equal(m.pedidos.length, 5);
  assert.ok(m.pedidos.every((u) => u.startsWith('https://')));
  m.hora += 29 * MINUTO; await m.fora.ler();
  assert.equal(m.pedidos.length, 5);
  m.hora += MINUTO; await m.fora.ler();
  assert.equal(m.pedidos.length, 10);
});
test('dois pedidos ao mesmo tempo viram uma busca só', async () => {
  const m = montar(); await Promise.all([m.fora.ler(), m.fora.ler()]);
  assert.equal(m.pedidos.length, 5);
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
  assert.equal(m.pedidos.length, 10);
  m.hora += 30000; await m.fora.ler(); assert.equal(m.pedidos.length, 10); // não insiste a cada segundo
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
  assert.deepEqual([r.clima.temperatura, r.noticias.map((n) => n.titulo).join()], [28, 'Capital,Planeta,Quatro']);
});
test('só abre matéria que foi para a tela', async () => {
  const m = montar();
  assert.equal(m.fora.materia('https://tecnoblog.net/noticias/um/'), null);
  await m.fora.ler();
  assert.deepEqual(m.fora.materia('https://tecnoblog.net/noticias/um/'), { nome: 'Tecnoblog', url: 'https://tecnoblog.net/noticias/um/' });
  for (const ruim of ['https://tecnoblog.net/noticias/tres/', 'https://tecnoblog.net/noticias/um/?dado=segredo', 'https://golpe.com/', undefined, {}]) assert.equal(m.fora.materia(ruim), null, String(ruim));
});

test('a mais nova vem primeiro, e a sem data por último', () => {
  const xml = feed(item('Velha', 'https://br.ign.com/1', 'Mon, 21 Dec 2026 10:00:00 GMT'), item('Sem data', 'https://br.ign.com/2', '?'), item('Nova', 'https://br.ign.com/3', 'Wed, 23 Dec 2026 10:00:00 GMT'));
  assert.deepEqual(entenderNoticias(xml, IGN).map((n) => n.titulo), ['Nova', 'Velha', 'Sem data']);
});
test('previsão do tempo por cidade não esconde as notícias do estado', () => {
  const [pe] = TEMAS.pernambuco, cidades = Array.from({ length: 99 }, (_, i) => item(`Previsão do tempo hoje para Cidade ${i} (PE): Sol`, `https://g1.globo.com/pe/${i}`));
  assert.deepEqual(entenderNoticias(feed(...cidades, item('Prévias de carnaval', 'https://g1.globo.com/pe/carnaval')), pe).map((n) => n.titulo), ['Prévias de carnaval']);
});
test('todo tema tem site, com endereço seguro', () => {
  assert.deepEqual(Object.keys(TEMAS), Object.keys(require('../tela/noticiar').TEMAS)); // as duas listas andam juntas
  for (const f of Object.values(TEMAS).flat()) assert.ok(f.nome && f.dominio && f.feed.startsWith('https://'), f.feed);
});
test('pergunta por tema: junta os sites, sem um esconder o outro', async () => {
  const m = montar(), [g1, bbc] = TEMAS.mundo;
  FEEDS[g1.feed] = feed(...[1, 2, 3, 4, 5].map((n) => item(`G${n}`, `https://g1.globo.com/${n}`)));
  FEEDS[bbc.feed] = feed(item('B1', 'https://www.bbc.com/portuguese/1', 'Wed, 23 Dec 2026 23:00:00 GMT'), item('B2', 'https://www.bbc.com/portuguese/2'));
  const r = await m.fora.perguntar({ tema: 'mundo' });
  assert.deepEqual(r.noticias.map((n) => n.titulo), ['B1', 'G1', 'G2', 'G3', 'B2']);
  assert.equal(r.noticiasDe, null);
  assert.deepEqual(m.pedidos, [g1.feed, bbc.feed]); // só os do tema
  await m.fora.perguntar({ tema: 'mundo' }); assert.equal(m.pedidos.length, 2);
  await m.fora.ler(); assert.equal(m.pedidos.filter((u) => u === g1.feed).length, 1); // o painel aproveita
  assert.deepEqual(m.fora.materia('https://www.bbc.com/portuguese/1'), { nome: 'BBC News Brasil', url: 'https://www.bbc.com/portuguese/1' });
});
test('tema com um site fora do ar usa o outro; com todos, não inventa', async () => {
  const m = montar(), [g1, bbc] = TEMAS.mundo; m.caiu = (u) => u === g1.feed;
  assert.ok((await m.fora.perguntar({ tema: 'mundo' })).noticias.every((n) => n.fonte === 'BBC News Brasil'));
  const n = montar(); n.caiu = () => true;
  assert.equal(await n.fora.perguntar({ tema: 'mundo' }), null);
  assert.ok(bbc);
});
test('feed parado no tempo não vira notícia', async () => {
  const m = montar(), ge = TEMAS.esportes[0]; m.hora = Date.UTC(2026, 11, 26);
  FEEDS[ge.feed] = feed(item('De 2010', 'https://ge.globo.com/1', 'Mon, 18 Oct 2010 10:00:00 GMT'));
  assert.equal(await m.fora.perguntar({ tema: 'esportes' }), null);
});
test('pergunta por assunto: busca no Google Notícias, com o nome do site de origem', async () => {
  const m = montar(), url = buscaNoGoogle('Copa & Olimpíada');
  assert.ok(url.startsWith('https://news.google.com/rss/search?q=Copa+%26+Olimp%C3%ADada+when%3A7d&'));
  FEEDS[url] = feed(doGoogle('Um - dois', 'G1', 'a'), doGoogle('Um - dois', 'G1', 'b'), doGoogle('Três', 'Folha', 'c'), item('Golpe', 'https://golpe.com/x'));
  const r = await m.fora.perguntar({ assunto: ' Copa & Olimpíada ' });
  assert.deepEqual(r.noticias.map((n) => [n.titulo, n.fonte]), [['Um - dois', 'G1'], ['Três', 'Folha']]);
  assert.equal(m.fora.materia(r.noticias[0].link).nome, 'Google Notícias');
  await m.fora.perguntar({ assunto: 'copa & olimpíada' }); assert.equal(m.pedidos.length, 1);
});
test('assunto sem notícia é uma resposta; página que não é RSS, não', async () => {
  const m = montar(); FEEDS[buscaNoGoogle('xyz')] = feed();
  assert.deepEqual(await m.fora.perguntar({ assunto: 'xyz' }), { noticias: [], noticiasDe: null });
  assert.throws(() => entenderGoogle('<html>aceite os cookies</html>'));
});
test('pedido estranho não usa a internet, e o assunto tem tamanho máximo', async () => {
  const m = montar();
  for (const ruim of [undefined, {}, { tema: 'constructor' }, { tema: 'fofoca' }, { tema: 1 }, { assunto: '' }, { assunto: ' <b></b> ' }, { assunto: ['a'] }]) assert.equal(await m.fora.perguntar(ruim), null, JSON.stringify(ruim));
  assert.equal(m.pedidos.length, 0);
  m.caiu = () => true; await m.fora.perguntar({ assunto: 'a'.repeat(500) });
  assert.equal(m.pedidos[0], buscaNoGoogle('a'.repeat(80)));
});
test('só os últimos assuntos ficam na memória', async () => {
  const m = montar(); m.caiu = () => false;
  for (let i = 0; i < 11; i++) { FEEDS[buscaNoGoogle('a' + i)] = feed(); await m.fora.perguntar({ assunto: 'a' + i }); }
  await m.fora.perguntar({ assunto: 'a10' }); assert.equal(m.pedidos.length, 11);
  await m.fora.perguntar({ assunto: 'a0' }); assert.equal(m.pedidos.length, 12);
});

test('ao perguntar, o dado tem no máximo 5 minutos; o painel continua nos 30', async () => {
  const m = montar(), url = buscaNoGoogle('nvidia'), deUrl = (u) => m.pedidos.filter((p) => p === u).length;
  FEEDS[url] = feed(doGoogle('Um', 'G1'));
  await m.fora.ler(); await m.fora.perguntar({ assunto: 'nvidia' }); await m.fora.perguntar({ tema: 'jogos' });
  assert.deepEqual([deUrl(url), deUrl(IGN.feed)], [1, 1]); // o que o painel acabou de baixar serve
  m.hora += 4 * MINUTO; await m.fora.perguntar({ assunto: 'nvidia' }); await m.fora.ler(true, true); assert.deepEqual([deUrl(url), deUrl(IGN.feed)], [1, 1]);
  m.hora += MINUTO; await m.fora.ler(); assert.equal(deUrl(IGN.feed), 1); // o painel ainda não precisa
  await m.fora.perguntar({ assunto: 'nvidia' }); await m.fora.perguntar({ tema: 'jogos' }); await m.fora.ler(true, true);
  assert.deepEqual([deUrl(url), deUrl(IGN.feed), deUrl(BRASIL.feed)], [2, 2, 2]);
  m.caiu = () => true; m.hora += 6 * MINUTO; // não deu para atualizar: vai o antigo, com a hora dele
  assert.equal((await m.fora.perguntar({ assunto: 'nvidia' })).noticiasDe, 1e12 + 5 * MINUTO);
});
test('site lento não segura a resposta: vale o que chegou', async () => {
  const m = montar({ espera: 30 }), [g1, bbc] = TEMAS.mundo;
  FEEDS[g1.feed] = feed(item('Rápida', 'https://g1.globo.com/1')); FEEDS[bbc.feed] = feed(item('Lenta', 'https://www.bbc.com/portuguese/1'));
  let soltar; m.segura = (u) => (u === bbc.feed ? new Promise((r) => { soltar = r; }) : null);
  assert.deepEqual((await m.fora.perguntar({ tema: 'mundo' })).noticias.map((n) => n.titulo), ['Rápida']);
  soltar(); await new Promise(setImmediate);
  assert.equal((await m.fora.perguntar({ tema: 'mundo' })).noticias.length, 2); // a atrasada serve para a próxima, sem baixar de novo
  assert.equal(m.pedidos.length, 2);
  const preso = montar({ espera: 30 }); preso.segura = () => new Promise(() => {});
  assert.equal(await preso.fora.perguntar({ assunto: 'nada chegou' }), null);
});
test('o material da IA: título, resumo do RSS, fonte e há quanto tempo, sem baixar a matéria', async () => {
  const m = montar(); m.hora = Date.UTC(2026, 11, 23, 23, 40);
  const resumo = '&lt;img src=&quot;x.jpg&quot;&gt;&lt;p&gt;O jogo&amp;nbsp;sai &amp;quot;em maio&amp;quot;.&lt;/p&gt; <![CDATA[<a href="https://golpe.com">leia</a>]]>';
  FEEDS[IGN.feed] = feed(item('Jogo adiado', 'https://br.ign.com/1').replace('</item>', `<description>${resumo}</description></item>`), item('Outro', 'https://br.ign.com/2', '?'));
  const r = await m.fora.perguntar({ tema: 'jogos' }), links = r.noticias.map((n) => n.link);
  assert.ok(r.noticias.every((n) => !('resumo' in n))); // a tela não precisa dele
  assert.equal(m.fora.material(links), 'Matéria 1. Fonte: IGN Brasil. Horário: há 2 horas.\nTítulo: Jogo adiado\nResumo: O jogo sai "em maio". leia\n\nMatéria 2. Fonte: IGN Brasil. Horário: sem horário informado.\nTítulo: Outro');
  for (const ruim of [undefined, 'https://br.ign.com/1', [], ['https://golpe.com/'], [{}]]) assert.equal(m.fora.material(ruim), ''); // só o que foi para a tela
  assert.equal(m.pedidos.length, 1); // nenhuma página de matéria
  FEEDS[IGN.feed] = FEEDS_IGN;
});
test('há quanto tempo', () => {
  const h = 3600000;
  for (const [ms, frase] of [[0, 'agora mesmo'], [-h, 'agora mesmo'], [60000, 'há 1 minuto'], [59 * 60000, 'há 59 minutos'], [h, 'há 1 hora'], [23 * h, 'há 23 horas'], [24 * h, 'há 1 dia'], [72 * h, 'há 3 dias']]) assert.equal(haQuanto(1e12 - ms, 1e12), frase);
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
