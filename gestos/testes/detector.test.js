/*
  Testa a leitura do resultado do MediaPipe, sem abrir o modelo nem a câmera.
  Como usar, na pasta gestos: npm test
*/
import assert from 'node:assert/strict';
import test from 'node:test';
import { lerMaos } from '../tela/detector.js';

test('lado: vale a mão da pessoa, sem inverter o que o MediaPipe diz', () => {
  const p1 = [{ x: 0.1, y: 0.2, z: 0 }], p2 = [{ x: 0.8, y: 0.2, z: 0 }];
  const resultado = { landmarks: [p1, p2], handedness: [[{ categoryName: 'Right' }], [{ categoryName: 'Left' }]] };
  assert.deepEqual(lerMaos(resultado), [{ pontos: p1, lado: 'direita' }, { pontos: p2, lado: 'esquerda' }]);
});

test('sem mão na imagem, a lista vem vazia', () => {
  assert.deepEqual(lerMaos({ landmarks: [], handedness: [] }), []);
});
