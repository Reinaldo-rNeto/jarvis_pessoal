/*
  Testa as contas do diagnóstico e o desenho com pontos e pixels gerados por script. Sem imagem de câmera.

  Como usar, na pasta gestos:
    npm test
*/
import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliarRitmo, criarRitmo, medirDistancia, medirLuz } from '../tela/medidas.js';
import { desenharMaos } from '../tela/desenho.js';

test('ritmo: 30 quadros por segundo dão 30, e parar zera', () => {
  const r = criarRitmo();
  for (let i = 0; i <= 60; i++) r.marcar((i * 1000) / 30);
  assert.ok(Math.abs(r.porSegundo(2000) - 30) < 0.01);
  assert.equal(r.porSegundo(9000), 0);
});

test('ritmo: quadros que chegam todos juntos não dão número infinito', () => {
  const r = criarRitmo();
  assert.equal(r.porSegundo(0), 0);
  for (let i = 0; i < 5; i++) r.marcar(100);
  assert.equal(r.porSegundo(100), 0);
});

const cinza = (v, n = 100) => Array.from({ length: n }, () => [v, v, v, 255]).flat();
test('luz: escuro, boa e claro demais', () => {
  assert.match(medirLuz(cinza(20)).texto, /Escuro/);
  assert.equal(medirLuz(cinza(128)).bom, true);
  assert.match(medirLuz(cinza(240)).texto, /Claro demais/);
});
test('luz: janela atrás estoura parte da imagem mesmo com média normal', () => {
  const l = medirLuz([...cinza(60, 70), ...cinza(255, 30)]);
  assert.equal(l.bom, false);
  assert.match(l.texto, /Claro demais/);
});

// Mão de frente para a câmera, na distância pedida, pela mesma lente de 60 graus
function mao(cm, encurtar = 1) {
  const porCm = 640 * (0.5 / Math.tan(Math.PI / 6)) / cm; // pixels por cm naquela distância
  const pontos = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
  pontos[9] = { x: 0.5, y: 0.5 - (9.5 * porCm * encurtar) / 480 };
  pontos[17] = { x: 0.5 + (7.5 * porCm) / 640, y: 0.5 };
  return pontos;
}
test('distância: perto, boa e longe', () => {
  assert.match(medirDistancia(mao(20), 640, 480).texto, /Perto/);
  const boa = medirDistancia(mao(60), 640, 480);
  assert.ok(Math.abs(boa.cm - 60) < 0.5 && boa.bom);
  assert.match(medirDistancia(mao(120), 640, 480).texto, /Longe/);
});
test('distância: mão inclinada não parece longe', () => {
  assert.ok(Math.abs(medirDistancia(mao(60, 0.4), 640, 480).cm - 60) < 0.5);
});
test('distância: pontos todos no mesmo lugar não viram número inválido', () => {
  assert.equal(medirDistancia(Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 })), 640, 480), null);
});

test('ritmo: diz quem está segurando', () => {
  const base = { camera: 30, processados: 30, resposta: 50, luzBoa: true };
  assert.equal(avaliarRitmo(base).bom, true);
  assert.match(avaliarRitmo({ ...base, camera: 15, processados: 15 }).texto, /^A câmera entrega menos de 30$/);
  assert.match(avaliarRitmo({ ...base, camera: 15, processados: 15, luzBoa: false }).texto, /luz/);
  assert.match(avaliarRitmo({ ...base, processados: 18 }).texto, /PC/);
  assert.match(avaliarRitmo({ ...base, resposta: 300 }).texto, /Resposta/);
  assert.match(avaliarRitmo({ ...base, processados: 0 }).texto, /Esperando/);
});

test('desenho: espelha, apaga o quadro anterior e aceita zero, uma ou duas mãos', () => {
  const chamadas = [];
  const ctx = new Proxy({ canvas: { width: 100, height: 100 } }, {
    get: (o, nome) => (nome in o ? o[nome] : (...a) => chamadas.push([nome, ...a])),
  });
  const pontos = Array.from({ length: 21 }, () => ({ x: 0.2, y: 0.5 }));
  const bolinhas = () => chamadas.filter(([n]) => n === 'arc');
  desenharMaos(ctx, []);
  assert.deepEqual(chamadas, [['clearRect', 0, 0, 100, 100]]);
  desenharMaos(ctx, [{ lado: 'direita', pontos }]);
  assert.equal(bolinhas().length, 21);
  assert.equal(bolinhas()[0][1], 80);
  desenharMaos(ctx, [{ lado: 'direita', pontos }, { lado: 'esquerda', pontos }]);
  assert.equal(bolinhas().length, 63);
});
