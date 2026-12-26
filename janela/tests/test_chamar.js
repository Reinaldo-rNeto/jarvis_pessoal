// Testes de "está aí?" e das respostas a um chamado. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { RESPOSTAS, entenderChamado, resposta } = require('../tela/chamar');

const limpo = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim(); // como o pedir() entrega
test('entende o chamado, com ou sem o nome', () => {
  for (const f of ['Ultron, está aí?', 'está aí?', 'tá aí', 'Ultron tá aí?', 'Você está aí, Ultron?', 'ainda está aí?', 'cê tá aí?', 'está me ouvindo?', 'Ultron, você está me ouvindo?', 'tá me escutando?', 'está ouvindo?', 'me ouve?', 'você me escuta?', 'consegue me ouvir?', 'tem alguém aí?', 'Oi, Ultron, está aí?', 'está acordado?', 'Ultron', 'Oi, Ultron!', 'E aí, Ultron?']) assert.equal(entenderChamado(limpo(f)), true, f);
});
test('frase que só cita as mesmas palavras segue para o lugar dela', () => {
  for (const f of ['', '?', 'está aí o arquivo que pedi?', 'para de me ouvir', 'está ouvindo música?', 'o ultron está aí na pasta?', 'quem está aí na reunião?', 'oi', 'me ouve sempre', 'você não me ouviu', 'abre o ultron', 'ultrons']) assert.equal(entenderChamado(limpo(f)), false, f);
});
test('as respostas variam sem repetir a anterior', () => {
  for (const tipo of ['nome', 'pergunta']) for (const bruto of [false, true]) {
    const vistas = new Set(); let antes = null;
    for (let i = 0; i < 60; i++) { const f = resposta(tipo, bruto); assert.notEqual(f, antes); vistas.add(f); antes = f; }
    assert.deepEqual([...vistas].sort(), [...RESPOSTAS[tipo][bruto ? 'bruto' : 'normal']].sort());
  }
});
test('todas estão na lista das que ficam prontas em disco', () => {
  const fala = fs.readFileSync(path.join(__dirname, '..', '..', 'voz', 'fala.py'), 'utf8'), fixas = fala.slice(fala.indexOf('FIXAS = ('), fala.indexOf('AVISOS_FALADOS'));
  for (const f of Object.values(RESPOSTAS).flatMap((r) => [...r.normal, ...r.bruto])) assert.ok(fixas.includes(`"${f}"`), f);
});
