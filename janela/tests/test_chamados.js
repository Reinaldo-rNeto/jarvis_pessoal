// Testes da conta de chamados e das frases do "Ouvindo sempre". Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { criarChamados } = require('../chamados');
const { entenderEscuta } = require('../tela/entender');

function preparar(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-chamados-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const r = { arquivo: path.join(pasta, 'chamados.json'), hora: new Date(2026, 11, 24, 10).getTime() };
  r.chamados = criarChamados({ arquivo: r.arquivo, agora: () => r.hora });
  return r;
}

test('soma por dia e esquece depois de 90 dias', (t) => {
  const r = preparar(t);
  r.chamados.contar('chamados'); r.chamados.contar('chamados');
  assert.deepEqual(r.chamados.contar('falsos'), { chamados: 2, falsos: 1, perdidos: 0 });
  r.hora += 864e5;
  assert.deepEqual(r.chamados.contar('perdidos'), { chamados: 0, falsos: 0, perdidos: 1 });
  assert.deepEqual(Object.keys(r.chamados.ler()), ['2026-12-24', '2026-12-25']);
  r.hora += 90 * 864e5;
  assert.deepEqual(Object.keys(r.chamados.ler()), ['2026-12-25']);
});

test('tipo desconhecido não conta, e arquivo estragado recomeça', (t) => {
  const r = preparar(t);
  assert.equal(r.chamados.contar('__proto__'), null);
  fs.writeFileSync(r.arquivo, '{"2026-12-24":{"chamados":"muitos"},');
  assert.deepEqual(r.chamados.contar('chamados'), { chamados: 1, falsos: 0, perdidos: 0 });
});

test('entende ligar, desligar e os dois erros do nome', () => {
  const casos = {
    'liga o ouvindo sempre': { ligar: true }, 'ultron, fica ouvindo sempre': { ligar: true }, 'ativa a escuta': { ligar: true },
    'para de me ouvir': { ligar: false }, 'desliga o ouvindo sempre.': { ligar: false }, 'para de escutar': { ligar: false },
    'nao te chamei': { errou: 'falsos' }, 'ultron, nao te chamei!': { errou: 'falsos' }, 'eu nao chamei voce': { errou: 'falsos' },
    'te chamei e voce nao ouviu': { errou: 'perdidos' }, 'eu te chamei e nao respondeu': { errou: 'perdidos' }, 'voce nao me ouviu': { errou: 'perdidos' },
  };
  for (const [frase, certo] of Object.entries(casos)) assert.deepEqual(entenderEscuta(frase), certo, frase);
  for (const frase of ['para a musica', 'quero ouvir musica', 'desliga o som', 'nao chamei o joao pra reuniao', 'liga o spotify', 'por que voce nao me ouviu ontem na reuniao']) assert.equal(entenderEscuta(frase), null, frase);
});
