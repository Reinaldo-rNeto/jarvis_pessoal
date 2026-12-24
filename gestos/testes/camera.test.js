/*
  Testa o liga e desliga da câmera com uma câmera de mentira. Não abre a webcam.

  Como usar, na pasta gestos:
    npm test
*/
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAIU, criarCamera, mensagemDoErro, PEDIDO, SEM_ACESSO } from '../tela/camera.js';

// Fluxo com uma faixa: dá para ver se foi parada e simular o cabo saindo
function fluxoFalso() {
  const faixa = Object.assign(new EventTarget(), { parada: false, stop() { this.parada = true; } });
  return { faixa, getTracks: () => [faixa] };
}
const erroDe = (nome) => Object.assign(new Error(nome), { name: nome });
function montar(getUserMedia) {
  const estados = [];
  const camera = criarCamera({ midia: getUserMedia && { getUserMedia }, aoMudar: (e) => estados.push(e) });
  return { camera, estados };
}

test('nada liga sozinho: começa desligada e não pede a câmera', () => {
  let pedidos = 0;
  const { camera } = montar(async () => { pedidos++; });
  assert.equal(camera.estado, 'desligada');
  assert.equal(pedidos, 0);
});

test('nunca pede microfone', () => assert.equal(PEDIDO.audio, false));

test('ligar passa pelos estados, e desligar fecha a faixa', async () => {
  const fluxo = fluxoFalso();
  const { camera, estados } = montar(async () => fluxo);
  assert.equal(await camera.ligar(), fluxo);
  assert.deepEqual(estados.map((e) => e.estado), ['preparando', 'pedindo', 'ligada']);
  camera.desligar();
  assert.equal(fluxo.faixa.parada, true);
  assert.equal(camera.estado, 'desligada');
});

for (const [nome, trecho] of [
  ['NotAllowedError', 'bloqueada'],
  ['NotFoundError', 'Nenhuma câmera'],
  ['NotReadableError', 'outro programa'],
  ['ErroNovo', 'Não consegui abrir'],
]) {
  test(`${nome}: avisa e deixa tentar de novo`, async () => {
    let falhar = true;
    const { camera, estados } = montar(async () => { if (falhar) throw erroDe(nome); return fluxoFalso(); });
    assert.equal(await camera.ligar(), null);
    assert.equal(camera.estado, 'desligada');
    assert.match(estados.at(-1).erro, new RegExp(trecho));
    falhar = false;
    assert.ok(await camera.ligar());
  });
}

test('navegador sem câmera: avisa e não trava', async () => {
  const { camera, estados } = montar(null);
  assert.equal(await camera.ligar(), null);
  assert.equal(estados.at(-1).erro, SEM_ACESSO);
});

test('desligar durante a permissão: o fluxo atrasado é fechado', async () => {
  const fluxo = fluxoFalso(), espera = Promise.withResolvers();
  const { camera } = montar(() => espera.promise);
  const ligando = camera.ligar();
  await new Promise(setImmediate);
  assert.equal(camera.estado, 'pedindo');
  camera.desligar();
  espera.resolve(fluxo);
  assert.equal(await ligando, null);
  assert.equal(fluxo.faixa.parada, true);
  assert.equal(camera.estado, 'desligada');
});

test('cancelar enquanto o modelo carrega: a câmera nem é pedida', async () => {
  let pedidos = 0;
  const espera = Promise.withResolvers();
  const { camera } = montar(async () => { pedidos++; return fluxoFalso(); });
  const ligando = camera.ligar(() => espera.promise);
  camera.desligar();
  espera.resolve();
  assert.equal(await ligando, null);
  assert.equal(pedidos, 0);
});

test('modelo não carregou: mostra o aviso próprio', async () => {
  const { camera, estados } = montar(async () => fluxoFalso());
  await camera.ligar(async () => { throw Object.assign(new Error('x'), { aviso: 'Falta o MediaPipe' }); });
  assert.equal(estados.at(-1).erro, 'Falta o MediaPipe');
});

test('cabo solto: desliga e avisa; faixa antiga não derruba a câmera nova', async () => {
  const fluxos = [fluxoFalso(), fluxoFalso()];
  let n = 0;
  const { camera, estados } = montar(async () => fluxos[n++]);
  await camera.ligar();
  fluxos[0].faixa.dispatchEvent(new Event('ended'));
  assert.equal(estados.at(-1).erro, CAIU);
  await camera.ligar();
  fluxos[0].faixa.dispatchEvent(new Event('ended'));
  assert.equal(camera.estado, 'ligada');
});

test('clique duplo não abre a câmera duas vezes', async () => {
  let pedidos = 0;
  const { camera } = montar(async () => { pedidos++; return fluxoFalso(); });
  await Promise.all([camera.ligar(), camera.ligar()]);
  assert.equal(pedidos, 1);
});

test('erro vazio ainda vira uma frase', () => assert.ok(mensagemDoErro(undefined).length > 10));
