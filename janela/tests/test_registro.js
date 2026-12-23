// Testes do registro local de ações. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { criarRegistro } = require('../registro');

const DIA = 86400000;
function preparar(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const arq = path.join(pasta, 'acoes.jsonl');
  return { arq, ler: () => fs.readFileSync(arq, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) };
}

test('guarda só data, ação e resultado', (t) => {
  const { arq, ler } = preparar(t);
  criarRegistro(arq, () => Date.UTC(2026, 11, 23))('abrir_programa', 'simulada');
  assert.deepEqual(ler(), [{ data: '2026-12-23T00:00:00.000Z', acao: 'abrir_programa', resultado: 'simulada' }]);
});
test('ao iniciar, apaga o que passou de 30 dias e as linhas quebradas', (t) => {
  const { arq, ler } = preparar(t), agora = Date.UTC(2026, 11, 31);
  const linha = (dias, acao) => JSON.stringify({ data: new Date(agora - dias * DIA).toISOString(), acao, resultado: 'feita' });
  fs.writeFileSync(arq, [linha(31, 'velha'), '{quebrada', 'null', linha(29, 'nova')].join('\n') + '\n');
  criarRegistro(arq, () => agora);
  assert.deepEqual(ler().map((l) => l.acao), ['nova']);
});
test('aberto por muitos dias, continua apagando o que venceu', (t) => {
  const { arq, ler } = preparar(t);
  let agora = Date.UTC(2026, 0, 1);
  const registrar = criarRegistro(arq, () => agora);
  registrar('suspender', 'barrada');
  agora += 31 * DIA;
  registrar('tirar_print', 'feita');
  assert.deepEqual(ler().map((l) => l.acao), ['tirar_print']);
});
test('sem conseguir gravar, avisa com false e não derruba o Ultron', () => {
  assert.equal(criarRegistro(path.join(os.tmpdir(), 'pasta-que-nao-existe-ultron', 'a.jsonl'))('suspender', 'barrada'), false);
});
