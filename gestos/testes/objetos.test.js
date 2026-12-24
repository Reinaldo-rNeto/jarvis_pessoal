/*
  Testa os três objetos do holograma: pegar, soltar, jogar, amassar, a garra e o peso. Mãos geradas por script, sem câmera.

  Como usar, na pasta gestos:
    npm test
*/
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarGestos } from '../tela/gestos.js';
import { criarObjetos, CHAO, VOLTA } from '../tela/objetos.js';
import { filme, mao, PROPORCAO } from './maos.js';

// Gestos e objetos ligados como na página: a cada quadro da câmera, a física anda o mesmo tempo
function cena() {
  const objetos = criarObjetos(PROPORCAO), gestos = criarGestos(undefined, objetos.maos);
  const f = filme({ quadro(...args) { const e = gestos.quadro(...args); objetos.passo(1 / 30); return e; } });
  const [cristal, cubo, anel] = objetos.lista;
  return { objetos, gestos, f, cristal, cubo, anel };
}
// Mão com o meio da palma (ou a ponta da pinça) em cima de um lugar, em alturas de imagem
function em(pose, { x, y }, resto) {
  const base = { x: 0.5, y: 0.5, ...resto };
  const pontos = mao(pose, base).pontos, quais = pose === 'pinca' ? [4, 8] : [0, 5, 9, 13, 17];
  const meio = (eixo) => quais.reduce((s, i) => s + pontos[i][eixo], 0) / quais.length;
  return mao(pose, { ...base, x: x / PROPORCAO - (1 - meio('x')) + 0.5, y: y - meio('y') + 0.5 });
}
const perto = (a, b, folga, nota) => assert.ok(Math.abs(a - b) <= folga, `${nota ?? ''} esperava ${b}, veio ${a}`);
// Leva a mão andando: um salto grande demais entre dois quadros conta como outra mão
const levar = (c, pose, de, para, ms = 600) => c.f.mover(ms, (k) => em(pose, { x: de.x + (para.x - de.x) * k, y: de.y + (para.y - de.y) * k }));
const pegar = (c, objeto) => c.f.segurar(300, em('punho', objeto));

test('os três começam parados no chão, cada um com seu peso', () => {
  const { objetos } = cena();
  for (let i = 0; i < 60; i++) objetos.passo(1 / 60);
  assert.equal(objetos.lista.length, 3);
  for (const o of objetos.lista) { perto(o.y + o.raio, CHAO, 0.002, o.nome); perto(o.vx, 0, 0.001); }
  assert.equal(new Set(objetos.lista.map((o) => o.massa)).size, 3);
});

test('punho em cima pega, e o objeto segue a mão', () => {
  const c = cena();
  pegar(c, c.cubo);
  assert.equal(c.cubo.preso, true);
  levar(c, 'punho', { x: 0.67, y: 0.73 }, { x: 0.9, y: 0.4 });
  c.f.segurar(800, em('punho', { x: 0.9, y: 0.4 }));
  perto(c.cubo.x, 0.9, 0.03); perto(c.cubo.y, 0.4, 0.03);
});

test('punho que já chega fechado não pega de passagem', () => {
  const c = cena();
  c.f.segurar(300, em('punho', { x: c.cubo.x, y: 0.35 }));
  c.f.mover(500, (k) => em('punho', { x: c.cubo.x, y: 0.35 + k * (c.cubo.y - 0.35) })).segurar(300, em('punho', c.cubo));
  assert.equal(c.cubo.preso, false);
});

test('soltar devagar só larga: cai no chão quase no mesmo lugar', () => {
  const c = cena();
  pegar(c, c.cubo);
  levar(c, 'punho', { x: 0.67, y: 0.73 }, { x: 0.9, y: 0.4 });
  c.f.segurar(800, em('punho', { x: 0.9, y: 0.4 })).segurar(2500, em('aberta', { x: 0.9, y: 0.4 }));
  assert.equal(c.cubo.preso, false);
  perto(c.cubo.x, 0.9, 0.08); perto(c.cubo.y + c.cubo.raio, CHAO, 0.01);
});

test('jogar sai na direção da mão, mesmo com a mão freando ao abrir', () => {
  const c = cena();
  pegar(c, c.cristal);
  c.f.segurar(500, em('punho', { x: 0.4, y: 0.5 }));
  c.f.mover(250, (k) => em('punho', { x: 0.4 + 0.4 * k, y: 0.5 - 0.1 * k })).segurar(110, em('aberta', { x: 0.8, y: 0.4 }));
  assert.equal(c.cristal.preso, false);
  assert.ok(c.cristal.vx > 0.8, `velocidade ${c.cristal.vx}`);
});

test('o pesado demora mais para acompanhar e voa menos', () => {
  const medir = (qual) => {
    const c = cena(), o = c[qual];
    pegar(c, o);
    levar(c, 'punho', { x: o.x, y: 0.73 }, { x: 0.4, y: 0.5 });
    c.f.segurar(1000, em('punho', { x: 0.4, y: 0.5 })).segurar(100, em('punho', { x: 0.6, y: 0.5 }));
    const atraso = 0.6 - o.x;
    c.f.segurar(1000, em('punho', { x: 0.4, y: 0.5 }));
    c.f.mover(250, (k) => em('punho', { x: 0.4 + 0.4 * k, y: 0.5 })).segurar(110, em('aberta', { x: 0.8, y: 0.5 }));
    return { atraso, voo: o.vx };
  };
  const leve = medir('cristal'), pesado = medir('anel');
  assert.ok(pesado.atraso > leve.atraso + 0.01, `${pesado.atraso} x ${leve.atraso}`);
  assert.ok(leve.voo > pesado.voo * 1.3, `${leve.voo} x ${pesado.voo}`);
});

test('nunca sai da tela, por mais forte que jogue e por mais que o quadro atrase', () => {
  const { objetos } = cena();
  for (const passo of [1 / 60, 0.1, 5]) {
    for (const o of objetos.lista) Object.assign(o, { vx: 50, vy: -50 });
    for (let i = 0; i < 200; i++) {
      objetos.passo(passo);
      for (const o of objetos.lista) assert.ok(o.x >= o.raio - 1e-9 && o.x <= PROPORCAO - o.raio + 1e-9 && o.y >= o.raio - 1e-9 && o.y <= CHAO - o.raio + 1e-9, `${o.nome} ${o.x} ${o.y}`);
    }
  }
});

test('pinça em cima amassa; some e volta sozinho para o lugar', () => {
  const c = cena(), casa = c.cubo.x;
  c.f.segurar(300, em('pinca', c.cubo));
  assert.ok(c.cubo.amasso > 0 && !c.cubo.sumido);
  c.f.segurar(500, em('pinca', c.cubo));
  assert.equal(c.cubo.sumido, true);
  c.f.segurar(VOLTA + 1500);
  assert.equal(c.cubo.sumido, false);
  perto(c.cubo.x, casa, 0.01); perto(c.cubo.amasso, 0, 0.01);
});

test('soltar a pinça antes do fim devolve a forma', () => {
  const c = cena();
  c.f.segurar(250, em('pinca', c.cubo)).segurar(1000, em('aberta', { x: 0.7, y: 0.3 }));
  assert.equal(c.cubo.sumido, false);
  perto(c.cubo.amasso, 0, 0.01);
});

test('mão que some solta o objeto', () => {
  const c = cena();
  pegar(c, c.cubo);
  c.f.segurar(500, em('punho', { x: 0.9, y: 0.4 })).segurar(1500);
  assert.equal(c.cubo.preso, false);
  perto(c.cubo.y + c.cubo.raio, CHAO, 0.01);
});

test('a garra carrega parada e, ao fechar, puxa de longe o objeto mais próximo', () => {
  const c = cena(), alto = { x: c.anel.x, y: 0.3 };
  c.f.segurar(1500, em('garra', alto));
  assert.ok(c.objetos.carga > 0.9, `carga ${c.objetos.carga}`);
  c.f.segurar(1200, em('punho', alto));
  assert.equal(c.anel.preso, true);
  perto(c.anel.y, 0.3, 0.05);
});

test('a garra puxa só o mais próximo, e objetos soltos não ficam empilhados', () => {
  const c = cena(), casa = c.cristal.x;
  c.f.segurar(1500, em('garra', { x: c.anel.x, y: 0.4 }));
  perto(c.cristal.x, casa, 0.001);
  Object.assign(c.cristal, { x: c.anel.x, y: c.anel.y });
  c.f.segurar(3000);
  assert.ok(Math.abs(c.cristal.x - c.anel.x) >= (c.cristal.raio + c.anel.raio) * 0.9, `${c.cristal.x} e ${c.anel.x}`);
});

test('brincar não vira pedido, nem com a atenção ligada', () => {
  const c = cena();
  c.f.segurar(800, em('aberta', { x: 0.7, y: 0.3 }));
  assert.deepEqual(c.f.tipos(), ['atencao']);
  c.f.segurar(700, em('punho', c.cubo));
  c.f.segurar(300).segurar(200, em('pinca', c.anel)).mover(300, (k) => em('pinca', { x: c.anel.x, y: c.anel.y - 0.2 * k }));
  assert.deepEqual(c.f.tipos(), ['atencao']);
});

test('longe dos objetos, punho e pinça continuam sendo comandos', () => {
  const c = cena();
  c.f.segurar(800, em('aberta', { x: 0.7, y: 0.3 })).segurar(700, em('punho', { x: 0.7, y: 0.3 }));
  assert.deepEqual(c.f.tipos(), ['atencao', 'fechar']);
  assert.ok(c.objetos.lista.every((o) => !o.preso));
});

test('pânico e troca de câmera soltam tudo', () => {
  const c = cena();
  pegar(c, c.cubo);
  c.objetos.soltar();
  assert.equal(c.cubo.preso, false);
  assert.equal(c.objetos.carga, 0);
});

test('outra proporção de câmera reposiciona os objetos dentro da tela', () => {
  const { objetos } = cena();
  objetos.proporcao(16 / 9);
  assert.ok(objetos.lista[2].x > PROPORCAO * 0.9);
  objetos.proporcao(3 / 4);
  for (const o of objetos.lista) assert.ok(o.x <= 3 / 4 - o.raio);
});
