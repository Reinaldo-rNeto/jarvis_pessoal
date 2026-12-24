/*
  Testa os 6 gestos, a trava de atenção e o pânico com mãos geradas por script. Sem câmera e sem imagem.

  Como usar, na pasta gestos:
    npm test
*/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { criarGestos } from '../tela/gestos.js';
import { lerMao, poseDa, PADRAO } from '../tela/mao.js';
import { criarPedidos } from '../tela/pedidos.js';
import { filme, mao, PROPORCAO } from './maos.js';

// Já chama a atenção, que é o começo de quase todo teste
const atento = (opcoes, ...resto) => { const g = criarGestos(); return { g, f: filme(g, ...resto).segurar(900, mao('aberta', opcoes)) }; };
const semAtencao = (f) => f.tipos().filter((t) => t !== 'atencao');

test('pose: reconhece as quatro, nas duas mãos', () => {
  for (const lado of ['esquerda', 'direita']) {
    for (const pose of ['aberta', 'punho', 'joia', 'pinca']) assert.equal(poseDa(lerMao(mao(pose, { lado }).pontos, PROPORCAO), PADRAO), pose, `${pose} ${lado}`);
  }
});
test('pose: palma saindo do quadro ou pontos amontoados não contam', () => {
  assert.equal(poseDa(lerMao(mao('aberta', { x: 0 }).pontos, PROPORCAO), PADRAO), null);
  assert.equal(lerMao(Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 })), PROPORCAO), null);
});

test('atenção: uma mão aberta e parada chama, uma vez só', () => {
  const f = filme(criarGestos()).segurar(300, mao('aberta'));
  assert.deepEqual(f.tipos(), []);
  f.segurar(2000, mao('aberta'));
  assert.deepEqual(f.tipos(), ['atencao']);
});
test('atenção: mão em movimento ou virada para baixo não chama', () => {
  const f = filme(criarGestos()).mover(2000, (t) => mao('aberta', { x: 0.3 + 0.35 * t }));
  assert.deepEqual(f.tipos(), []);
  const baixo = mao('aberta', { y: 0.7 });
  baixo.pontos = baixo.pontos.map((p) => ({ ...p, y: 1 - p.y }));
  assert.deepEqual(filme(criarGestos()).segurar(2000, baixo).tipos(), []);
});

test('sem atenção, nenhum gesto vale', () => {
  const f = filme(criarGestos());
  f.segurar(1200, mao('punho')).segurar(1200, mao('joia'));
  f.segurar(200, mao('pinca')).mover(500, (t) => mao('pinca', { y: 0.7 - 0.3 * t }));
  f.segurar(200, mao('pinca'), mao('pinca', { x: 0.2, lado: 'esquerda' }));
  assert.deepEqual(f.tipos(), []);
});
test('a atenção acaba em 5 segundos', () => {
  const { f } = atento();
  f.segurar(4000).segurar(1000, mao('punho'));
  assert.deepEqual(semAtencao(f), ['fechar']);
  const { f: tarde } = atento();
  tarde.segurar(5200).segurar(1000, mao('punho'));
  assert.deepEqual(semAtencao(tarde), []);
});

for (const lado of ['esquerda', 'direita']) {
  test(`punho e joia, mão ${lado}: um pedido por vez, sem confundir`, () => {
    const { f } = atento({ lado });
    f.segurar(1500, mao('punho', { lado }));
    assert.deepEqual(semAtencao(f), ['fechar']);
    const { f: j } = atento({ lado });
    j.segurar(1500, mao('joia', { lado }));
    assert.deepEqual(semAtencao(j), ['print']);
  });
  test(`passar a mão ${lado} para os dois lados`, () => {
    for (const [de, ate, esperado] of [[0.3, 0.7, 1], [0.7, 0.3, -1]]) {
      const { f } = atento({ lado, x: de });
      f.mover(350, (t) => mao('aberta', { lado, x: de + (ate - de) * t }));
      assert.deepEqual(f.eventos.filter((e) => e.tipo === 'trocar').map((e) => e.sentido), [esperado]);
    }
  });
}
test('passar: a volta rápida da mão não desfaz a troca', () => {
  const { f } = atento({ x: 0.3 });
  f.mover(350, (t) => mao('aberta', { x: 0.3 + 0.4 * t })).mover(400, (t) => mao('aberta', { x: 0.7 - 0.4 * t }));
  assert.deepEqual(semAtencao(f), ['trocar']);
});
test('passar: baixar a mão ou andar devagar não troca', () => {
  const { f } = atento({ y: 0.5 });
  f.mover(350, (t) => mao('aberta', { y: 0.5 + 0.4 * t }));
  assert.deepEqual(semAtencao(f), []);
  const { f: lento } = atento({ x: 0.3 });
  lento.mover(3000, (t) => mao('aberta', { x: 0.3 + 0.4 * t }));
  assert.deepEqual(semAtencao(lento), []);
});

test('pinça para o lado gira, e subir depois não vira volume', () => {
  const { f } = atento();
  f.segurar(200, mao('pinca')).mover(500, (t) => mao('pinca', { x: 0.5 + 0.25 * t }));
  f.mover(500, (t) => mao('pinca', { x: 0.75, y: 0.7 - 0.3 * t }));
  assert.deepEqual([...new Set(semAtencao(f))], ['girar']);
  assert.ok(f.eventos.at(-1).total > 0);
});
test('pinça para cima aumenta em passos, e para baixo baixa', () => {
  const { f } = atento();
  f.segurar(200, mao('pinca')).mover(600, (t) => mao('pinca', { y: 0.7 - 0.3 * t }));
  const subiu = semAtencao(f).length;
  assert.ok(subiu >= 2 && f.eventos.slice(1).every((e) => e.tipo === 'volume' && e.sentido === 1));
  f.mover(600, (t) => mao('pinca', { y: 0.4 + 0.3 * t }));
  assert.ok(f.eventos.slice(1 + subiu).length >= 2 && f.eventos.slice(1 + subiu).every((e) => e.sentido === -1));
});
test('pinça parada não pede nada, e soltar encerra', () => {
  const { f } = atento();
  f.segurar(1000, mao('pinca')).segurar(200, mao('aberta')).mover(1500, (t) => mao('aberta', { y: 0.7 - 0.2 * t }));
  assert.deepEqual(semAtencao(f), []);
});
test('soltar a pinça com a mão andando não muda volume nem zoom', () => {
  const { f } = atento();
  f.segurar(200, mao('pinca')).mover(600, (t) => mao('pinca', { y: 0.7 - 0.3 * t })).segurar(200, mao('pinca', { y: 0.4 }));
  const antes = f.eventos.length;
  f.mover(100, (t) => mao('aberta', { y: 0.4 + 0.3 * t })).segurar(200, mao('aberta'));
  assert.deepEqual(f.tipos().slice(antes), []);
  const { f: z } = atento();
  z.segurar(200, ...par('pinca', 0.15)).mover(600, (t) => par('pinca', 0.15 + 0.1 * t)).segurar(200, ...par('pinca', 0.25));
  const fim = z.eventos.length;
  z.mover(100, (t) => par('aberta', 0.25 + 0.1 * t));
  assert.deepEqual(z.tipos().slice(fim), []);
});
test('pinça começada a tempo continua depois dos 5 segundos', () => {
  const { f } = atento();
  f.segurar(4000).segurar(1500, mao('pinca')).mover(600, (t) => mao('pinca', { y: 0.7 - 0.3 * t }));
  assert.ok(semAtencao(f).includes('volume'));
});

const par = (a, d, poseB = a) => [mao(a, { x: 0.5 + d, lado: 'direita' }), mao(poseB, { x: 0.5 - d, lado: 'esquerda' })];
test('duas pinças aproximam e afastam, sem girar nem mexer no volume', () => {
  for (const [de, ate, confere] of [[0.15, 0.3, (z) => z > 1.5], [0.3, 0.15, (z) => z < 0.7]]) {
    const { f } = atento();
    f.segurar(200, ...par('pinca', de)).mover(600, (t) => par('pinca', de + (ate - de) * t));
    assert.deepEqual([...new Set(semAtencao(f))], ['zoom']);
    assert.ok(confere(f.eventos.at(-1).fator));
    // soltar uma mão e mover a outra não vira volume
    f.mover(600, (t) => mao('pinca', { x: 0.5 + ate, y: 0.7 - 0.3 * t }));
    assert.deepEqual([...new Set(semAtencao(f))], ['zoom']);
  }
});

test('pânico: duas mãos abertas e paradas por 1 segundo travam, mesmo sem atenção', () => {
  const g = criarGestos(), f = filme(g).segurar(800, ...par('aberta', 0.25));
  assert.equal(g.estado(f.agora).travado, false);
  f.segurar(500, ...par('aberta', 0.25));
  assert.deepEqual(f.tipos(), ['panico']);
  assert.equal(g.estado(f.agora).travado, true);
});
test('pânico: travado ignora tudo, até desligar a câmera; só destravar libera', () => {
  const g = criarGestos(), f = filme(g).segurar(1400, ...par('aberta', 0.25));
  f.segurar(900, mao('aberta')).segurar(900, mao('punho'));
  g.limpar();
  f.segurar(900, mao('aberta')).segurar(900, mao('punho'));
  assert.deepEqual(f.tipos(), ['panico']);
  g.destravar();
  f.esperar(1000).segurar(900, mao('aberta')).segurar(900, mao('punho'));
  assert.deepEqual(f.tipos(), ['panico', 'atencao', 'fechar']);
});
test('pânico no meio de uma pinça corta o gesto', () => {
  const { f } = atento();
  f.segurar(200, mao('pinca')).mover(300, (t) => mao('pinca', { y: 0.7 - 0.2 * t }));
  const antes = f.eventos.length;
  f.segurar(1500, ...par('aberta', 0.25)).mover(600, (t) => mao('pinca', { y: 0.7 - 0.3 * t }));
  assert.deepEqual(f.eventos.slice(antes).map((e) => e.tipo), ['panico']);
});
test('pânico: mãos em movimento, ou uma fechada, não travam', () => {
  const f = filme(criarGestos()).mover(3000, (t) => par('aberta', 0.15 + 0.2 * Math.abs(Math.sin(t * 9))));
  f.segurar(1500, ...par('aberta', 0.25, 'punho'));
  assert.deepEqual(f.tipos(), []);
});

test('mão que some por um quadro não perde o gesto; se some de vez, ele acaba', () => {
  const { f } = atento();
  f.segurar(200, mao('pinca')).quadro().mover(600, (t) => mao('pinca', { y: 0.7 - 0.3 * t }));
  assert.ok(semAtencao(f).includes('volume'));
  const { f: some } = atento();
  // 4800 ms: a pinça nova começa depois dos 5 segundos de atenção, então só valeria se a antiga ainda contasse
  some.segurar(200, mao('pinca')).segurar(4800).mover(600, (t) => mao('pinca', { y: 0.7 - 0.3 * t }));
  assert.deepEqual(semAtencao(some), []);
});
test('pose que pisca por um quadro não vira pedido', () => {
  const { f } = atento();
  for (let i = 0; i < 20; i++) f.quadro(mao('aberta')).quadro(mao('punho'));
  assert.deepEqual(semAtencao(f), []);
});
test('câmera travada não conta como mão parada', () => {
  const f = filme(criarGestos()).segurar(200, mao('aberta')).esperar(3000).segurar(200, mao('aberta'));
  assert.deepEqual(f.tipos(), []);
});
test('funciona com câmera de 15 quadros por segundo', () => {
  const { f } = atento({}, { quadros: 15 });
  f.segurar(1000, mao('joia'));
  assert.deepEqual(semAtencao(f), ['print']);
  const { f: p } = atento({ x: 0.3 }, { quadros: 15 });
  p.mover(400, (t) => mao('aberta', { x: 0.3 + 0.4 * t }));
  assert.deepEqual(semAtencao(p), ['trocar']);
});

test('pedidos: áreas dão a volta, e punho fecha ou volta', () => {
  const p = criarPedidos();
  const frase = (e) => p.traduzir(e).texto;
  assert.match(frase({ tipo: 'fechar' }), /voltar/);
  assert.match(frase({ tipo: 'trocar', sentido: 1 }), /segundo cérebro/);
  assert.match(frase({ tipo: 'trocar', sentido: 1 }), /escritório/);
  assert.match(frase({ tipo: 'fechar' }), /fechar o escritório/);
  assert.match(frase({ tipo: 'trocar', sentido: -1 }), /dashboard/);
});
test('pedidos: os nomes de volume e print existem na lista fechada da janela', { skip: !fs.existsSync(path.join(import.meta.dirname, '../../janela/acoes.js')) }, () => {
  const acoes = fs.readFileSync(path.join(import.meta.dirname, '../../janela/acoes.js'), 'utf8'), p = criarPedidos();
  for (const e of [{ tipo: 'volume', sentido: 1 }, { tipo: 'volume', sentido: -1 }, { tipo: 'print' }]) assert.match(acoes, new RegExp(`^\\s*${p.traduzir(e).acao}: \\{ risco: 'livre'`, 'm'));
});
