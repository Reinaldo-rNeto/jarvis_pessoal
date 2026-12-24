// Testes do bom dia: o cumprimento e a frase do resumo. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { entenderCumprimento, fraseDoDia, COMENTARIOS } = require('../tela/dia');

test('entende bom dia, boa tarde e boa noite', () => {
  for (const [t, certo] of [['bom dia', 'Bom dia'], ['bom dia!', 'Bom dia'], ['ultron, bom dia', 'Bom dia'], ['bom dia, ultron', 'Bom dia'], ['boa tarde', 'Boa tarde'], ['boa noite ultron!', 'Boa noite']]) assert.equal(entenderCumprimento(t), certo, t);
});
test('cumprimento no meio de outro pedido não conta', () => {
  for (const t of ['', 'dia', 'procura bom dia no segundo cerebro', 'bom dia pra voce', 'hoje foi um bom dia', 'me lembra de dar bom dia']) assert.equal(entenderCumprimento(t), null, t);
});

const as = (h, m = 0) => new Date(2026, 11, 23, h, m).getTime(), AGORA = as(8);
const evento = (h) => ({ titulo: 'X', inicio: as(h), fim: as(h + 1), diaTodo: false });
const CLIMA = { temperatura: 28, descricao: 'Nublado', maxima: 31, minima: 24, chuva: 5, chovendo: false, quando: as(7, 50), velho: false };
const DADOS = { clima: CLIMA, agenda: { configurada: true, eventos: [evento(6), evento(10), evento(15)], quando: AGORA, velho: false }, lembretes: { configurada: true, itens: [{ texto: 'Y', quando: as(18) }, { texto: 'Z', quando: as(18) + 864e5 }] } };
// A frase sem o comentário do fim, que muda a cada vez
const frase = (mais = {}, opcoes = {}) => {
  const cumprimento = opcoes.cumprimento || 'Bom dia', inteira = fraseDoDia(cumprimento, { ...DADOS, ...mais }, { agora: AGORA, vez: 0, ...opcoes });
  const fim = COMENTARIOS[opcoes.bruto ? 'bruto' : 'normal'][cumprimento][0];
  assert.ok(inteira.endsWith(' ' + fim), inteira);
  return inteira.slice(0, -fim.length - 1);
};

test('o resumo conta o que falta hoje e diz o tempo', () => {
  assert.equal(frase(), 'Bom dia. Hoje: 2 compromissos e 1 lembrete. 28 °C, nublado. Máx. 31 °C.');
  assert.equal(frase({ lembretes: { configurada: true, itens: [] } }), 'Bom dia. Hoje: 2 compromissos. 28 °C, nublado. Máx. 31 °C.');
  assert.equal(frase({ agenda: { ...DADOS.agenda, eventos: [evento(10)] }, lembretes: { configurada: false, itens: null } }), 'Bom dia. Hoje: 1 compromisso. 28 °C, nublado. Máx. 31 °C.');
});
test('sem nada marcado, ele diz; sem conseguir ler, não finge que está livre', () => {
  const vazia = { ...DADOS.agenda, eventos: [] }, semLembrete = { configurada: true, itens: [] };
  assert.match(frase({ agenda: vazia, lembretes: semLembrete }), /^Bom dia\. Nada marcado para hoje\. 28/);
  assert.match(frase({ agenda: { configurada: true, eventos: null }, lembretes: semLembrete }), /^Bom dia\. Não consegui ler a agenda\. 28/);
  assert.match(frase({ agenda: null }), /^Bom dia\. Hoje: 1 lembrete\. Não consegui ler a agenda\. 28/);
  assert.match(frase({ lembretes: null }), /^Bom dia\. Hoje: 2 compromissos\. Não consegui ler os lembretes\. 28/);
});
test('o que não está ligado no config.json não entra na frase', () => {
  const nada = { configurada: false, eventos: null, itens: null };
  assert.equal(frase({ agenda: nada, lembretes: nada }), 'Bom dia. 28 °C, nublado. Máx. 31 °C.');
  assert.match(frase({ agenda: nada, lembretes: { configurada: true, itens: [] } }), /^Bom dia\. Nenhum lembrete para hoje\. 28/);
});
test('sem internet, usa o último dado com a hora dele', () => {
  const r = frase({ clima: { ...CLIMA, velho: true, quando: as(7, 5) }, agenda: { ...DADOS.agenda, velho: true, quando: as(6, 40) } });
  assert.equal(r, 'Bom dia. Hoje: 2 compromissos e 1 lembrete (agenda de 06:40). Sem internet. Às 07:05 fazia 28 °C.');
  assert.match(frase({ clima: null }), /Não consegui ver a previsão agora\.$/);
});
test('no modo bruto, vai direto ao ponto', () => {
  assert.equal(frase({}, { bruto: true }), 'Hoje: 2 compromissos e 1 lembrete. 28 °C, nublado. Máx. 31 °C.');
});
test('o comentário muda a cada vez e volta ao começo', () => {
  for (const modo of ['normal', 'bruto']) for (const c of ['Bom dia', 'Boa tarde', 'Boa noite']) {
    const lista = COMENTARIOS[modo][c], dita = (vez) => fraseDoDia(c, DADOS, { agora: AGORA, vez, bruto: modo === 'bruto' });
    assert.ok(new Set(lista).size === lista.length && lista.length >= 3);
    lista.forEach((texto, i) => assert.ok(dita(i).endsWith(texto)));
    assert.equal(dita(lista.length), dita(0));
  }
});
test('rotina junto: se algo falhou, isso entra no lugar do comentário', () => {
  const r = fraseDoDia('Bom dia', DADOS, { agora: AGORA, vez: 0, rotina: { resultado: 'falhou', texto: 'Manhã: 1 de 2. Falhou: Spotify.' } });
  assert.ok(r.endsWith('Máx. 31 °C. Manhã: 1 de 2. Falhou: Spotify.'), r);
  assert.equal(fraseDoDia('Bom dia', DADOS, { agora: AGORA, vez: 0, rotina: { resultado: 'feita', texto: 'Manhã: pronto.' } }), fraseDoDia('Bom dia', DADOS, { agora: AGORA, vez: 0 }));
});
