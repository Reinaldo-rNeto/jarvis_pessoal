/*
  Clima e notícias. Só este arquivo e o agenda.js usam a internet, e o agenda.js aproveita o baixar e o guardar daqui.

  O que faz: criarNoticiasClima({ cidade, latitude, longitude }) devolve três funções:
    ler(buscar)      { clima, noticias, noticiasDe }: o painel, com uma manchete de cada site de DESTAQUES.
                     Com buscar = false, devolve só o que já tem, sem usar a internet.
    perguntar(p)     { noticias, noticiasDe }: até 5 manchetes de um tema ({ tema }, da lista TEMAS) ou de um assunto
                     ({ assunto }, no Google Notícias). null se não conseguiu buscar ou se o pedido não vale.
    materia(link)    { nome, url } se o link é de uma manchete que foi para a tela; senão, null.
  Em "clima": cidade, temperatura, descricao, maxima, minima, chuva (chance nas próximas 12 horas), chovendo, quando e velho.
  Em "noticias": titulo, link, fonte e quando. O que não veio fica null. noticiasDe só tem valor quando as manchetes são velhas.
  Como testar:  npm test
  Como ver os dados de agora, na pasta janela:
    node -e "require('./noticias_clima').criarNoticiasClima({cidade:'Recife',latitude:-8.05,longitude:-34.88}).ler().then(console.log)"

  Perguntas rápidas:
  - A tela passou a ter internet? Não. Quem busca é o processo principal; a tela recebe só texto e números.
  - O que sai do PC? As coordenadas da cidade vão para o Open-Meteo, com duas casas (cerca de 1 km). Os sites veem o seu IP,
    como em qualquer visita. Só quando você pergunta de um assunto fora dos temas, as palavras dele vão para o Google Notícias.
  - Precisa de chave ou conta? Não.
  - De quanto em quanto tempo busca? O painel, a cada 30 minutos, só com o Ultron à vista. Os temas e os assuntos, só quando você
    pergunta; repetir em menos de 30 minutos usa o que já veio. Se falhar, tenta de novo depois de 1 minuto.
  - E sem internet? Fica o último dado, com a hora dele. Se nunca buscou, não inventa nada.
  - Um site pode colocar código na manchete? Pode tentar, mas ela vira texto simples aqui e a tela a escreve como texto.
  - Por que esses endereços dos sites? São as seções só de notícias, abertas uma a uma em 26/12/2026. Ficaram de fora as paradas no
    tempo (G1 Brasil, G1 Ciência e Saúde, Agência Brasil Esportes) e a CNN Brasil, que só tem o feed geral, num endereço interno.
  - E se um feed parar no tempo? Manchete com mais de 7 dias não entra.
  - Como troco um site? Na lista TEMAS: o nome, o domínio das matérias e o endereço do RSS. O nome do tema também está no tela/noticiar.js.
*/
'use strict';
const VALE = 30 * 60000; // ms em que um dado é considerado novo
const RETENTAR = 60000; // ms de espera depois de uma falha
const PRAZO = 10000; // ms para um site responder tudo
const LIMITE = 2e6; // bytes; o maior feed usa cerca de 750 mil
const POR_SITE = 5; // manchetes guardadas de cada site
const NA_LISTA = 5; // manchetes de uma resposta
const JUNTOS = 3; // com dois sites no tema, no máximo estas de cada, para um não esconder o outro
const RECENTE = 7 * 864e5; // ms; manchete mais velha que isso não é notícia
const ASSUNTOS = 10; // assuntos perguntados que ficam na memória

const g1 = (secao) => ({ nome: 'G1', dominio: 'g1.globo.com', feed: `https://g1.globo.com/rss/g1/${secao}` });
const agencia = (secao) => ({ nome: 'Agência Brasil', dominio: 'agenciabrasil.ebc.com.br', feed: `https://agenciabrasil.ebc.com.br/rss/${secao}/feed.xml` });
const TECNOBLOG = { nome: 'Tecnoblog', dominio: 'tecnoblog.net', feed: 'https://tecnoblog.net/noticias/feed/' };
const IGN = { nome: 'IGN Brasil', dominio: 'br.ign.com', feed: 'https://br.ign.com/games.xml' };
const BBC = { nome: 'BBC News Brasil', dominio: 'www.bbc.com', feed: 'https://feeds.bbci.co.uk/portuguese/rss.xml' };
const TEMAS = {
  brasil: [agencia('ultimasnoticias'), g1('')],
  mundo: [g1('mundo/'), BBC],
  economia: [g1('economia/'), agencia('economia')],
  tecnologia: [TECNOBLOG, g1('tecnologia/')],
  ciencia: [g1('ciencia/')],
  esportes: [{ nome: 'ge', dominio: 'ge.globo.com', feed: 'https://ge.globo.com/rss/ge/' }],
  jogos: [IGN],
  pernambuco: [g1('pe/pernambuco/')],
};
const DESTAQUES = [TEMAS.brasil[0], TEMAS.mundo[0], TECNOBLOG, IGN]; // o painel tem lugar para quatro
const GOOGLE = { nome: 'Google Notícias', dominio: 'news.google.com' };
const buscaNoGoogle = (assunto) => 'https://news.google.com/rss/search?' + new URLSearchParams({ q: `${assunto} when:7d`, hl: 'pt-BR', gl: 'BR', ceid: 'BR:pt-419' });
const OFERTA = /^\/(achados|descontos)\//; // anúncio com cara de notícia
const EM_SERIE = /^Previsão do tempo hoje para /; // o G1 publica uma por cidade, e elas escondem as notícias do estado
const LIDOS = 200; // itens lidos de um feed

// Códigos de tempo da OMM (os que o Open-Meteo usa) em português
const CEU = {
  0: 'Céu limpo', 1: 'Poucas nuvens', 2: 'Parcialmente nublado', 3: 'Nublado', 45: 'Neblina', 48: 'Neblina com gelo',
  51: 'Garoa fraca', 53: 'Garoa', 55: 'Garoa forte', 56: 'Garoa congelante', 57: 'Garoa congelante',
  61: 'Chuva fraca', 63: 'Chuva', 65: 'Chuva forte', 66: 'Chuva congelante', 67: 'Chuva congelante',
  71: 'Neve fraca', 73: 'Neve', 75: 'Neve forte', 77: 'Neve em grãos', 80: 'Pancadas de chuva', 81: 'Pancadas de chuva', 82: 'Pancadas fortes de chuva',
  85: 'Pancadas de neve', 86: 'Pancadas de neve', 95: 'Trovoadas', 96: 'Trovoadas com granizo', 99: 'Trovoadas com granizo',
};
const chove = (c) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;

// Baixa um texto. Só https, sem seguir redirecionamento, com prazo e tamanho máximo.
// Usa o fetch do Node, que não passa pelo bloqueio de internet da janela (esse vale para as páginas).
async function baixar(url, buscar = fetch, limite = LIMITE) {
  if (!url.startsWith('https://')) throw new Error('só https');
  const r = await buscar(url, { redirect: 'error', signal: AbortSignal.timeout(PRAZO) });
  if (!r.ok) { await r.body?.cancel(); throw new Error(`resposta ${r.status}`); }
  const partes = [];
  let total = 0;
  for await (const parte of r.body) { // conta enquanto baixa, para parar antes de encher a memória
    total += parte.length;
    if (total > limite) throw new Error('resposta grande demais');
    partes.push(parte);
  }
  return Buffer.concat(partes).toString('utf8');
}

const inteiro = (v) => (Number.isFinite(v) ? Math.round(v) : null);

// Lê a resposta do Open-Meteo. Sem a temperatura, nada vale; o resto pode faltar.
function entenderClima(texto) {
  const { current, hourly, daily } = JSON.parse(texto);
  const temperatura = inteiro(current.temperature_2m), codigo = current.weather_code;
  if (temperatura === null) throw new Error('sem temperatura');
  const chances = (hourly?.precipitation_probability || []).filter(Number.isFinite);
  return {
    temperatura, descricao: Object.hasOwn(CEU, codigo) ? CEU[codigo] : '',
    maxima: inteiro(daily?.temperature_2m_max?.[0]), minima: inteiro(daily?.temperature_2m_min?.[0]),
    chuva: chances.length ? Math.max(...chances) : null, chovendo: Object.hasOwn(CEU, codigo) && chove(codigo),
  };
}

// Conteúdo de <nome>...</nome>. Busca simples de texto: uma expressão regular poderia travar com um feed malfeito.
function campo(xml, nome) {
  const inicio = xml.indexOf(`<${nome}>`), fim = xml.indexOf(`</${nome}>`, inicio);
  return inicio < 0 || fim < 0 ? '' : xml.slice(inicio + nome.length + 2, fim).slice(0, 2000).replace(/<!\[CDATA\[|\]\]>/g, '').trim();
}
const SINAIS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const semCodigos = (t) => t.replace(/&(?:#(\d{1,8})|#x([\da-f]{1,6})|(amp|lt|gt|quot|apos|nbsp));/gi, (_, dec, hex, nome) => {
  if (nome) return SINAIS[nome.toLowerCase()];
  const n = dec ? +dec : parseInt(hex, 16);
  return n <= 0x10ffff ? String.fromCodePoint(n) : '';
});
// Texto simples: sem etiquetas, sem caracteres de controle e com tamanho máximo
const limpar = (t) => semCodigos(t).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim().slice(0, 200);

// Endereço completo, se for uma matéria do próprio site. Senão, null.
function linkDaFonte(link, fonte) {
  let u;
  try { u = new URL(link); } catch { return null; }
  return u.protocol === 'https:' && u.hostname === fonte.dominio && !u.username && !u.password && !u.port && !OFERTA.test(u.pathname) ? u.href : null;
}

const maisNovas = (a, b) => (b.quando ?? 0) - (a.quando ?? 0);
// Lê o RSS de um site e devolve as manchetes mais novas que servem
function entenderNoticias(xml, fonte) {
  return lerItens(xml, fonte).sort(maisNovas).slice(0, POR_SITE);
}
function lerItens(xml, fonte) {
  const certas = [];
  for (let de = xml.indexOf('<item'), n = 0; de >= 0 && n < LIDOS; n++) {
    const fim = xml.indexOf('</item>', de);
    if (fim < 0) break;
    const item = xml.slice(de, fim), link = linkDaFonte(semCodigos(campo(item, 'link')), fonte);
    let titulo = limpar(campo(item, 'title'));
    const quando = Date.parse(campo(item, 'pubDate'));
    const origem = fonte === GOOGLE ? limpar(item.match(/<source [^>]{0,500}>([^<]{0,200})/)?.[1] || '') : '', sobra = ` - ${origem}`;
    if (origem && titulo.endsWith(sobra)) titulo = titulo.slice(0, -sobra.length);
    if (titulo && link && !EM_SERIE.test(titulo)) certas.push({ titulo, link, fonte: origem || fonte.nome, quando: Number.isFinite(quando) ? quando : null });
    de = xml.indexOf('<item', fim);
  }
  return certas;
}
// A busca do Google Notícias vem na ordem do que mais combina, e o título termina com o nome do site: "Manchete - Site".
// Nada encontrado é uma resposta que vale; uma página que não é RSS, não.
function entenderGoogle(xml) {
  if (!xml.includes('<channel>')) throw new Error('não é RSS');
  const vistos = new Set();
  return lerItens(xml, GOOGLE).filter((n) => !vistos.has(n.titulo) && vistos.add(n.titulo)).slice(0, NA_LISTA);
}

// Guarda o último resultado bom de um endereço e decide quando buscar de novo
function guardar(url, entender, { buscar, agora, vale = VALE }) {
  const g = { valor: null, quando: 0, tentou: -Infinity, andamento: null };
  const passou = (desde, prazo) => Math.abs(agora() - desde) >= prazo; // abs: o relógio do PC pode voltar
  g.velho = () => g.valor !== null && passou(g.quando, vale);
  g.atualizar = () => {
    if (g.andamento) return g.andamento;
    if ((g.valor !== null && !g.velho()) || !passou(g.tentou, RETENTAR)) return null;
    g.tentou = agora();
    g.andamento = buscar(url).then((t) => { g.valor = entender(t); g.quando = agora(); })
      .catch(() => { /* fica o último dado bom; a tela mostra a hora dele */ })
      .finally(() => { g.andamento = null; });
    return g.andamento;
  };
  return g;
}

// buscar e agora vêm de fora só para o teste poder usar uma internet e um relógio de mentira
function criarNoticiasClima({ cidade, latitude, longitude, buscar = baixar, agora = Date.now }) {
  const previsao = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
    latitude: latitude.toFixed(2), longitude: longitude.toFixed(2), current: 'temperature_2m,weather_code', hourly: 'precipitation_probability',
    forecast_hours: 12, daily: 'temperature_2m_max,temperature_2m_min', forecast_days: 1, timezone: 'auto',
  });
  const mostradas = new Map(); // link -> nome do site, de tudo que já foi para a tela

  const clima = guardar(previsao, entenderClima, { buscar, agora });
  const site = (f) => guardar(f.feed, (xml) => {
    const lidas = entenderNoticias(xml, f).filter((n) => n.quando === null || agora() - n.quando < RECENTE);
    if (!lidas.length) throw new Error('nenhuma manchete'); // o site mudou de formato ou parou: melhor manter as antigas
    return lidas;
  }, { buscar, agora });
  // Um por endereço: o painel e as perguntas dividem o que já foi baixado
  const porFeed = new Map([...DESTAQUES, ...Object.values(TEMAS).flat()].map((f) => [f.feed, f]));
  for (const [feed, f] of porFeed) porFeed.set(feed, site(f));
  const sites = DESTAQUES.map((f) => porFeed.get(f.feed));
  const assuntos = new Map(); // assunto -> o que veio do Google; só na memória
  const idade = (lidos) => { const velhos = lidos.filter((s) => s.velho()).map((s) => s.quando); return velhos.length ? Math.min(...velhos) : null; };
  const mostrar = (noticias, nome) => { for (const n of noticias) mostradas.set(n.link, nome || n.fonte); return noticias; };

  async function ler(podeBuscar = true) {
    if (podeBuscar) await Promise.all([clima, ...sites].map((g) => g.atualizar()));
    return {
      clima: clima.valor && { cidade, ...clima.valor, quando: clima.quando, velho: clima.velho() },
      noticias: mostrar(sites.flatMap((s) => (s.valor || []).slice(0, 1))), noticiasDe: idade(sites),
    };
  }

  async function perguntar({ tema, assunto } = {}) {
    if (typeof tema === 'string' && Object.hasOwn(TEMAS, tema)) {
      const lidos = TEMAS[tema].map((f) => porFeed.get(f.feed));
      await Promise.all(lidos.map((g) => g.atualizar()));
      const cada = lidos.filter((g) => g.valor).length > 1 ? JUNTOS : NA_LISTA;
      const noticias = lidos.flatMap((g) => (g.valor || []).slice(0, cada)).sort(maisNovas).slice(0, NA_LISTA);
      return noticias.length ? { noticias: mostrar(noticias), noticiasDe: idade(lidos) } : null;
    }
    const procura = typeof assunto === 'string' ? limpar(assunto).slice(0, 80) : '';
    if (!procura) return null;
    const chave = procura.toLowerCase(), g = assuntos.get(chave) || guardar(buscaNoGoogle(procura), entenderGoogle, { buscar, agora });
    assuntos.delete(chave); assuntos.set(chave, g); // o último perguntado vai para o fim da fila
    if (assuntos.size > ASSUNTOS) assuntos.delete(assuntos.keys().next().value);
    await g.atualizar();
    return g.valor && { noticias: mostrar(g.valor, GOOGLE.nome), noticiasDe: idade([g]) }; // o link passa pelo Google antes de chegar ao site
  }
  const materia = (link) => (mostradas.has(link) ? { nome: mostradas.get(link), url: link } : null);
  return { ler, perguntar, materia };
}

module.exports = { TEMAS, DESTAQUES, buscaNoGoogle, entenderGoogle, criarNoticiasClima, entenderClima, entenderNoticias, baixar, guardar };
