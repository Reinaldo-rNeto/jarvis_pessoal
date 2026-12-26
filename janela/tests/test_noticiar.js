// Testes das perguntas sobre notícias. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { entenderNoticia, titulo, fraseDasNoticias, falaDasNoticias } = require('../tela/noticiar');
const { entenderChrome } = require('../tela/navegar');

const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const entende = (s, noCerebro) => entenderNoticia(s, semAcento(s), noCerebro);
const AGORA = new Date(2026, 11, 26, 20, 0).getTime();
const r = (n, mais = {}) => ({ noticias: Array.from({ length: n }, (_, i) => ({ titulo: `Manchete ${i + 1}` })), noticiasDe: null, ...mais });

test('as principais', () => {
  for (const t of ['Quais as notícias?', 'quais são as notícias de hoje', 'notícias', 'mostra as notícias', 'últimas notícias', 'Ultron, me conta as principais notícias do dia', 'tem alguma notícia?', 'manchetes', 'notícias de hoje por favor', 'me fala as notícias mais importantes', 'quero ver as notícias'])
    assert.deepEqual(entende(t), { geral: true }, t);
});
test('os temas', () => {
  const casos = {
    brasil: ['notícias do Brasil', 'o que aconteceu no Brasil hoje?', 'notícias nacionais'], mundo: ['notícias do mundo', 'o que está acontecendo no mundo?', 'notícias internacionais de hoje'],
    economia: ['quais as notícias de economia?', 'me mostra as notícias sobre economia'], tecnologia: ['notícias de tecnologia', 'tem notícia de tecnologia hoje?'], ciencia: ['notícias de ciência'],
    esportes: ['últimas notícias do esporte', 'notícias de futebol'], jogos: ['notícias de games', 'notícias sobre jogos'], pernambuco: ['notícias de Pernambuco', 'o que rolou em Pernambuco hoje?', 'notícias de hoje de Pernambuco'],
  };
  for (const [tema, frases] of Object.entries(casos)) for (const t of frases) assert.deepEqual(entende(t), { tema }, t);
});
test('um assunto qualquer, com os acentos de quem pediu', () => {
  const casos = { 'notícias sobre inteligência artificial': 'inteligência artificial', 'Tem notícia sobre eclipse?': 'eclipse', 'quais as notícias do Sport hoje?': 'Sport', 'procura notícias da Petrobras': 'Petrobras',
    'busca notícias sobre o projeto de lei das redes': 'projeto de lei das redes', 'notícias de Recife': 'Recife', 'notícias do Google': 'Google' };
  for (const [t, assunto] of Object.entries(casos)) assert.deepEqual(entende(t), { assunto }, t);
  assert.equal(entende('notícias sobre ' + 'a'.repeat(300)).assunto.length, 80);
});
test('o que é de outras partes, ou pessoal, não vira busca', () => {
  for (const t of ['', 'procura notícias no segundo cérebro', 'notícias do meu pai', 'tem notícia da minha encomenda?', 'notícias falsas', 'busca notícias no youtube', 'o que é uma notícia?', 'escreve uma notícia sobre bolo',
    'o que aconteceu com o João?', 'o que tenho hoje?', 'me lembra de ver as notícias', 'como está meu pc?', 'tem algum e-mail?', 'notícias nas notas']) assert.equal(entende(t), null, t);
  assert.equal(entende('procura notícias de docker', true), null); // com o segundo cérebro aberto, procurar é achar uma nota
});
test('outro dia: ele diz que só tem as recentes', () => {
  for (const t of ['notícias de ontem', 'quais as notícias da semana passada?', 'notícias de sexta-feira']) assert.deepEqual(entende(t), { outroDia: true }, t);
});
test('"pesquisa notícias" continua com o Chrome', () => {
  assert.equal(entenderChrome('pesquisa notícias de bolo', []).acoes[0].acao, 'pesquisar');
  assert.equal(entenderChrome('procura notícias de bolo', []), null);
});
test('frase da tela, curta', () => {
  assert.equal(fraseDasNoticias(r(4), { geral: true }), 'As notícias estão na tela.');
  assert.equal(fraseDasNoticias(r(5), { tema: 'ciencia' }), 'Ciência: 5 notícias na tela.');
  assert.equal(fraseDasNoticias(r(1), { assunto: 'eclipse' }), 'Eclipse: 1 notícia na tela.');
  assert.equal(fraseDasNoticias(r(0), { assunto: 'xyz' }), 'Nada sobre xyz nesta semana.');
  assert.equal(fraseDasNoticias(r(2, { noticiasDe: new Date(2026, 11, 26, 14, 5).getTime() }), { geral: true }, AGORA), 'Sem internet. As últimas são das 14:05.');
  for (const [d, p] of [[null, { tema: 'mundo' }], [null, { assunto: 'x' }], [r(0), { geral: true }]]) assert.equal(fraseDasNoticias(d, p), 'Não consegui buscar as notícias agora.');
  assert.ok(fraseDasNoticias(r(5), { assunto: 'a'.repeat(80) }).length <= 48);
  assert.equal(titulo({ tema: 'pernambuco' }), 'Pernambuco');
});
test('a voz lê só as três primeiras, com ponto no fim', () => {
  assert.equal(falaDasNoticias(r(5), { tema: 'jogos' }), 'Jogos.\nManchete 1.\nManchete 2.\nManchete 3.');
  assert.equal(falaDasNoticias({ noticias: [{ titulo: 'Vai chover?' }, { titulo: '"Acabou."' }], noticiasDe: null }, { assunto: 'chuva' }), 'Sobre chuva.\nVai chover?\n"Acabou."');
  assert.equal(falaDasNoticias(null, { geral: true }), 'Não consegui buscar as notícias agora.');
  assert.match(falaDasNoticias(r(3, { noticiasDe: new Date(2026, 11, 24).getTime() }), { geral: true }, AGORA), /^Sem internet\. As últimas são de 24\/12\.\nManchete 1/);
});
