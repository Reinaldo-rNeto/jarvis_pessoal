/*
  Testa a conversa com a janela do Ultron, com uma janela de mentira.

  Como usar, na pasta gestos:
    npm test
*/
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarPonte } from '../tela/ponte.js';

function cena(dentro = true) {
  const saiu = [], pedidos = [], ouvintes = {};
  const parent = { postMessage: (m, para) => saiu.push([m, para]) };
  const aqui = { document: { body: { classList: { add() {} } }, querySelector: () => ({}) }, addEventListener: (n, f) => { ouvintes[n] = f; } };
  aqui.parent = dentro ? parent : aqui;
  const ponte = criarPonte({ mostrar: (v) => pedidos.push(['mostrar', v]), modo: (v) => pedidos.push(['modo', v]), desligar: () => pedidos.push(['desligar']) }, aqui);
  return { ponte, saiu, pedidos, ouvintes, parent, chega: (data, m = {}) => ouvintes.message({ source: parent, origin: 'ultron://app', data, ...m }) };
}

test('ponte: aberta sozinha, não escuta nem manda nada', () => {
  const { ponte, saiu, ouvintes } = cena(false);
  ponte.pronto(); ponte.camera(true); ponte.gesto({ tipo: 'fechar' });
  assert.deepEqual([saiu, ouvintes], [[], {}]);
});
test('ponte: manda só gesto e sentido, e só para o Ultron', () => {
  const { ponte, saiu } = cena();
  ponte.gesto({ tipo: 'volume', sentido: 1, pontos: [1, 2] });
  ponte.gesto({ tipo: 'girar', graus: 10 });
  assert.deepEqual(saiu, [[{ sb3d: 'gesto', tipo: 'volume', sentido: 1 }, 'ultron://app']]);
});
test('ponte: obedece ao Ultron e ignora qualquer outro', () => {
  const { chega, pedidos } = cena();
  chega({ sb3d: 'desligar' }, { origin: 'https://site.com' });
  chega({ sb3d: 'desligar' }, { source: {} });
  chega(null); chega({ sb3d: 'ligar' });
  assert.deepEqual(pedidos, []);
  chega({ sb3d: 'mostrar' }); chega({ sb3d: 'pausar' }); chega({ sb3d: 'modo', texto: 'bruto' }); chega({ sb3d: 'desligar' });
  assert.deepEqual(pedidos, [['mostrar', true], ['mostrar', false], ['modo', true], ['desligar']]);
});
