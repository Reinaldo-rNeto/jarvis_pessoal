// Testes de como o Ultron entende pedidos sobre as áreas. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { entenderArea } = require('../tela/entender');

test('abre cada área pelo nome', () => {
  for (const t of ['mostra o second brain', 'segundo cerebro', 'abre meu cerebro', 'galaxia']) assert.deepEqual(entenderArea(t, null), { area: 'cerebro' }, t);
  for (const t of ['mostra o escritorio', 'meus agentes']) assert.deepEqual(entenderArea(t, null), { area: 'escritorio', vista: 'sala' }, t);
  for (const t of ['dashboard do missoes', 'relatorio do second brain', 'dashboard da semana', 'dashboard sobre seguranca']) assert.deepEqual(entenderArea(t, null), { area: 'dashboard' }, t);
});
test('procura uma nota no segundo cérebro', () => {
  assert.deepEqual(entenderArea('procura docker no segundo cerebro', null), { area: 'cerebro', procurar: 'docker' });
  assert.deepEqual(entenderArea('procura a nota sobre syncthing', 'cerebro'), { area: 'cerebro', procurar: 'syncthing' });
  assert.equal(entenderArea('procura docker', null), null); // sem área aberta, não é com elas
});
test('comanda o escritório', () => {
  assert.equal(entenderArea('manda eles trabalharem', 'escritorio').expediente, 'sim');
  assert.equal(entenderArea('da folga pra equipe', null).expediente, 'nao');
  assert.equal(entenderArea('mostra o predio', null).vista, 'predio');
});
test('com o dashboard aberto, basta o assunto', () => {
  assert.deepEqual(entenderArea('e o missoes', 'dashboard'), { area: 'dashboard', continua: true });
  assert.deepEqual(entenderArea('da semana', 'dashboard'), { area: 'dashboard', continua: true });
  assert.equal(entenderArea('da semana', null), null);
});
test('fecha a área certa', () => {
  assert.deepEqual(entenderArea('fecha', 'cerebro'), { fechar: true });
  assert.deepEqual(entenderArea('volta', 'escritorio'), { fechar: true });
  assert.deepEqual(entenderArea('fecha o dashboard', 'dashboard'), { fechar: true });
  assert.deepEqual(entenderArea('fecha o dashboard', null), { fechada: true });
  assert.equal(entenderArea('fecha', null), null);
});
test('não rouba os outros pedidos', () => {
  for (const t of ['abre o spotify', 'desliga o pc', 'some', 'tela cheia', '']) for (const a of [null, 'cerebro', 'escritorio', 'dashboard']) assert.equal(entenderArea(t, a), null, `${t} / ${a}`);
});
