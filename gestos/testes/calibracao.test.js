/*
  Testa a calibração guiada e o que ela guarda, com mãos geradas por script.

  Como usar, na pasta gestos:
    npm test
*/
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrirAjuste, criarCalibracao, guardarAjuste } from '../tela/calibracao.js';
import { criarGestos } from '../tela/gestos.js';
import { PADRAO } from '../tela/mao.js';
import { filme, mao, PROPORCAO } from './maos.js';

// Faz o que a tela pede. trocas muda a pose de um passo, para simular quem errou.
function calibrar(trocas = {}, limite = 120000) {
  const c = criarCalibracao();
  let r, agora = 0;
  for (; agora < limite; agora += 1000 / 30) {
    const passo = r?.passo ?? 'aberta', pose = trocas[passo] ?? passo;
    const maos = pose === 'nenhuma' ? [] : pose === 'passar' ? [mao('aberta', { x: 0.5 + 0.22 * Math.sin(agora / 320) })] : [mao(pose)];
    r = c.quadro(maos, agora, PROPORCAO);
    if (r.pronto || r.erro) break;
  }
  return { ...r, agora };
}

test('calibração: segue os passos em cerca de 1 minuto e o ajuste funciona nos gestos', () => {
  const r = calibrar();
  assert.equal(r.erro, undefined);
  assert.ok(r.pronto && r.agora < 65000, `levou ${r.agora}`);
  const f = filme(criarGestos(r.ajuste)).segurar(900, mao('aberta')).segurar(900, mao('joia'));
  assert.deepEqual(f.tipos(), ['atencao', 'print']);
});
test('calibração: poses iguais dão erro claro, sem ajuste', () => {
  for (const [trocas, texto] of [[{ punho: 'aberta' }, /punho/], [{ joia: 'punho' }, /joia/], [{ pinca: 'aberta' }, /pinça/]]) {
    const r = calibrar(trocas);
    assert.match(r.erro, texto);
    assert.equal(r.ajuste, undefined);
  }
});
test('calibração: sem mão, espera e avisa; não inventa medida', () => {
  const r = calibrar({ aberta: 'nenhuma' }, 20000);
  assert.ok(!r.pronto && !r.erro);
  assert.match(r.texto, /uma mão/);
});
test('calibração: quem não passa a mão recebe um aviso, sem ficar preso', () => {
  assert.match(calibrar({ passar: 'aberta' }).erro, /lado/);
});

test('guardar: só números, e o que estiver estragado volta ao padrão', () => {
  const dados = {}, deposito = { getItem: (k) => dados[k] ?? null, setItem: (k, v) => { dados[k] = v; } };
  assert.deepEqual(abrirAjuste(deposito), { ajuste: PADRAO, calibrado: false });
  const { ajuste } = calibrar();
  assert.equal(guardarAjuste(ajuste, deposito), true);
  const salvo = JSON.parse(Object.values(dados)[0]);
  assert.deepEqual(Object.keys(salvo).sort(), Object.keys(PADRAO).sort());
  assert.ok(Object.values(salvo).every(Number.isFinite));
  assert.deepEqual(abrirAjuste(deposito), { ajuste: salvo, calibrado: true });
  for (const ruim of ['{', 'null', '{}', JSON.stringify({ ...salvo, tremor: 99 }), JSON.stringify({ ...salvo, passada: 'x' })]) {
    dados[Object.keys(dados)[0]] = ruim;
    assert.equal(abrirAjuste(deposito).calibrado, false, ruim);
  }
  assert.equal(guardarAjuste(ajuste, { setItem() { throw new Error('cheio'); } }), false);
});
test('guardar: navegador com armazenamento bloqueado usa o padrão, sem quebrar a página', (t) => {
  const antes = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('bloqueado'); } });
  t.after(() => { if (antes) Object.defineProperty(globalThis, 'localStorage', antes); else delete globalThis.localStorage; });
  assert.deepEqual(abrirAjuste(), { ajuste: PADRAO, calibrado: false });
  assert.equal(guardarAjuste(PADRAO), false);
});
