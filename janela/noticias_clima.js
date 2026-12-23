/*
  Clima e notícias. Só este arquivo e o agenda.js usam a internet, e o agenda.js aproveita o baixar e o guardar daqui.

  O que faz: criarNoticiasClima({ cidade, latitude, longitude }) devolve duas funções:
    ler(buscar)      { clima, noticias, noticiasDe }. Com buscar = false, devolve só o que já tem, sem usar a internet.
    materia(link)    { nome, url } se o link é de uma manchete que foi para a tela; senão, null.
  Em "clima": cidade, temperatura, descricao, maxima, minima, chuva (chance nas próximas 12 horas), chovendo, quando e velho.
  Em "noticias": titulo, link, fonte e quando. O que não veio fica null. noticiasDe só tem valor quando as manchetes são velhas.
  Como testar:  npm test
  Como ver os dados de agora, na pasta janela:
    node -e "require('./noticias_clima').criarNoticiasClima({cidade:'Recife',latitude:-8.05,longitude:-34.88}).ler().then(console.log)"

  Perguntas rápidas:
  - A tela passou a ter internet? Não. Quem busca é o processo principal; a tela recebe só texto e números.
  - O que sai do PC? As coordenadas da cidade vão para o Open-Meteo, com duas casas (cerca de 1 km). Os três sites veem
    o seu IP, como em qualquer visita. Nenhum pedido seu, nota ou medida do PC sai.
  - Precisa de chave ou conta? Não.
  - De quanto em quanto tempo busca? A cada 30 minutos, só com o Ultron à vista. Se falhar, tenta de novo depois de 1 minuto.
  - E sem internet? Fica o último dado, com a hora dele. Se nunca buscou, não inventa nada.
  - Um site pode colocar código na manchete? Pode tentar, mas ela vira texto simples aqui e a tela a escreve como texto.
  - Por que esses endereços dos sites? São as seções só de notícias. O feed geral mistura ofertas e filmes.
  - Como troco um site? Na lista FONTES: o nome, o domínio das matérias e o endereço do RSS.
*/
'use strict';
const VALE = 30 * 60000; // ms em que um dado é considerado novo
const RETENTAR = 60000; // ms de espera depois de uma falha
const PRAZO = 10000; // ms para um site responder tudo
const LIMITE = 2e6; // bytes; o maior dos três usa cerca de 600 mil
const POR_SITE = 2; // manchetes de cada site

const FONTES = [
  { nome: 'Tecnoblog', dominio: 'tecnoblog.net', feed: 'https://tecnoblog.net/noticias/feed/' },
  { nome: 'IGN Brasil', dominio: 'br.ign.com', feed: 'https://br.ign.com/games.xml' },
];
const OFERTA = /^\/(achados|descontos)\//; // anúncio com cara de notícia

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

// Lê o RSS de um site e devolve as primeiras manchetes que servem
function entenderNoticias(xml, fonte) {
  const certas = [];
  for (let de = xml.indexOf('<item'), n = 0; de >= 0 && n < 60 && certas.length < POR_SITE; n++) {
    const fim = xml.indexOf('</item>', de);
    if (fim < 0) break;
    const item = xml.slice(de, fim), titulo = limpar(campo(item, 'title')), link = linkDaFonte(semCodigos(campo(item, 'link')), fonte);
    const quando = Date.parse(campo(item, 'pubDate'));
    if (titulo && link) certas.push({ titulo, link, fonte: fonte.nome, quando: Number.isFinite(quando) ? quando : null });
    de = xml.indexOf('<item', fim);
  }
  return certas;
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
  const sites = FONTES.map((f) => guardar(f.feed, (xml) => {
    const lidas = entenderNoticias(xml, f);
    if (!lidas.length) throw new Error('nenhuma manchete'); // o site mudou de formato: melhor manter as antigas
    return lidas;
  }, { buscar, agora }));

  async function ler(podeBuscar = true) {
    if (podeBuscar) await Promise.all([clima, ...sites].map((g) => g.atualizar()));
    const noticias = sites.flatMap((s) => s.valor || []), velhas = sites.filter((s) => s.velho()).map((s) => s.quando);
    for (const n of noticias) mostradas.set(n.link, n.fonte);
    return {
      clima: clima.valor && { cidade, ...clima.valor, quando: clima.quando, velho: clima.velho() },
      noticias, noticiasDe: velhas.length ? Math.min(...velhas) : null,
    };
  }
  const materia = (link) => (mostradas.has(link) ? { nome: mostradas.get(link), url: link } : null);
  return { ler, materia };
}

module.exports = { FONTES, criarNoticiasClima, entenderClima, entenderNoticias, baixar, guardar };
