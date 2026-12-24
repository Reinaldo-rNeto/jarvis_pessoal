/*
  Testa a medição guiada com mãos de mentira: acerto, erro, tempo esgotado, a causa de cada erro e o uso normal.

  Como usar, na pasta gestos:
    npm test
*/
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarMedicao, escreverResultado, GESTOS, METAS } from '../tela/medicao.js';
import { criarMedidor, diferenca, lerPlaca } from '../medir_pc.js';
import { mao, PROPORCAO } from './maos.js';

const BOM = { luzBoa: true, camera: 30, processados: 30, resposta: 40, distanciaBoa: true };

// Passa quadros a 30 por segundo e guarda a última resposta da medição
function sessao(ambiente = BOM) {
  const m = criarMedicao();
  let agora = 1000, r;
  const s = {
    m,
    get r() { return r; },
    segurar(ms, ...maos) { for (let i = 0; i < Math.round(ms * 0.03) && !r?.pronto; i++) { r = m.quadro(maos, agora, PROPORCAO, ambiente); agora += 1000 / 30; } return s; },
    mover(ms, montar) { const n = Math.round(ms * 0.03); for (let i = 1; i <= n; i++) s.segurar(1000 / 30, ...[montar(i / n)].flat()); return s; },
  };
  return s;
}
const chamar = (s) => s.segurar(1100).segurar(900, mao('aberta')); // tira a mão, volta e chama a atenção
const FAZER = {
  atencao: (s) => chamar(s),
  trocar: (s) => chamar(s).mover(330, (p) => mao('aberta', { x: 0.5 + 0.35 * p })),
  fechar: (s) => chamar(s).segurar(800, mao('punho')),
  print: (s) => chamar(s).segurar(1000, mao('joia')),
  volume: (s) => chamar(s).segurar(200, mao('pinca')).mover(500, (p) => mao('pinca', { y: 0.7 - 0.2 * p })),
  girar: (s) => chamar(s).segurar(200, mao('pinca')).mover(500, (p) => mao('pinca', { x: 0.5 + 0.2 * p })),
  zoom: (s) => { chamar(s); const par = (d) => [mao('pinca', { x: 0.5 - d, lado: 'esquerda' }), mao('pinca', { x: 0.5 + d })]; return s.segurar(200, ...par(0.15)).mover(500, (p) => par(0.15 + 0.12 * p)); },
  panico: (s) => s.segurar(1100).segurar(1500, mao('aberta', { x: 0.25, lado: 'esquerda' }), mao('aberta', { x: 0.75 })),
};

test('10 tentativas certas de cada gesto e 5 minutos parado: tudo na meta', () => {
  const s = sessao();
  for (const { tipo } of GESTOS) for (let i = 0; i < METAS.tentativas; i++) FAZER[tipo](s);
  assert.deepEqual(s.m.resultado().gestos.map((g) => [g.tipo, g.feitas, g.acertos]), GESTOS.map((g) => [g.tipo, 10, 10]));
  s.segurar(320000);
  assert.equal(s.r.pronto, true);
  const { gestos, uso, ritmo, resposta } = s.r.resultado;
  assert.ok(gestos.every((g) => g.bom) && uso.bom && ritmo.bom && resposta.bom);
  assert.equal(uso.falsos.length, 0);
  assert.ok(Math.abs(uso.segundos - 300) < 1);
});

test('a tentativa só começa com as mãos fora da imagem', () => {
  const s = sessao().segurar(5000, mao('aberta'));
  assert.equal(s.m.resultado().gestos[0].feitas, 0);
  assert.match(s.r.texto, /Tire as mãos/);
  chamar(s);
  assert.equal(s.m.resultado().gestos[0].acertos, 1);
});

test('gesto trocado conta como erro e diz o que veio no lugar', () => {
  const s = sessao();
  for (let i = 0; i < 10; i++) FAZER.atencao(s);
  FAZER.fechar(s); // o passo é "trocar", e veio "fechar"
  const g = s.m.resultado().gestos[1];
  assert.deepEqual([g.feitas, g.acertos, g.erros], [1, 0, [{ veio: 'fechar', causa: 'regra' }]]);
});

const falhar = (ambiente, ...maos) => sessao(ambiente).segurar(1100).segurar(9000, ...maos).m.resultado().gestos[0].erros[0];
test('tempo esgotado: separa luz, câmera, PC, distância, mão fora e regra', () => {
  const m = mao('punho');
  assert.deepEqual(falhar(BOM, m), { veio: null, causa: 'regra' });
  assert.equal(falhar(BOM).causa, 'mão fora da imagem');
  assert.equal(falhar({ ...BOM, luzBoa: false, camera: 15, processados: 15 }, m).causa, 'luz'); // pouca luz também derruba a câmera
  assert.equal(falhar({ ...BOM, camera: 15, processados: 15 }, m).causa, 'câmera');
  assert.equal(falhar({ ...BOM, processados: 15 }, m).causa, 'PC');
  assert.equal(falhar({ ...BOM, distanciaBoa: false }, m).causa, 'distância');
});

// Faz os gestos e para no começo do uso normal
function noUso() {
  const s = sessao();
  for (const { tipo } of GESTOS) for (let i = 0; i < METAS.tentativas; i++) FAZER[tipo](s);
  return s.segurar(6000);
}
test('uso normal: um pedido falso passa, dois não, e o pânico não encerra a medição', () => {
  const s = noUso();
  FAZER.fechar(s);
  assert.deepEqual(s.m.resultado().uso.falsos, [{ tipo: 'fechar', fazendo: 'digitando' }]);
  s.segurar(100000);
  FAZER.panico(s);
  s.segurar(320000);
  const { uso } = s.r.resultado;
  assert.deepEqual(uso.falsos.map((f) => f.tipo), ['fechar', 'panico']);
  assert.equal(uso.falsos[1].fazendo, 'bebendo água');
  assert.equal(uso.bom, false);
});
test('uso normal: um arrasto só de volume é um pedido, não vários', () => {
  const s = noUso();
  chamar(s).segurar(200, mao('pinca')).mover(1500, (p) => mao('pinca', { y: 0.8 - 0.5 * p }));
  assert.deepEqual(s.m.resultado().uso.falsos.map((f) => f.tipo), ['volume']);
});

test('parar no meio mostra o que já foi medido, sem dizer que passou', () => {
  const s = sessao();
  for (let i = 0; i < 9; i++) FAZER.atencao(s);
  const r = s.m.resultado(), linhas = escreverResultado(r);
  assert.equal(r.completo, false);
  assert.equal(r.gestos[0].bom, null);
  assert.equal(r.uso.bom, null);
  assert.match(linhas[0].texto, /incompleta/);
  assert.ok(!linhas.some((l) => /NaN|undefined|null/.test(l.texto)));
});

test('ritmo e resposta: culpa a câmera ou o PC, e a resposta vale para 95% dos quadros', () => {
  const lenta = sessao({ ...BOM, camera: 15, processados: 15 }).segurar(3000).m.resultado();
  assert.equal(lenta.ritmo.bom, false);
  assert.match(lenta.ritmo.causa, /câmera/i);
  assert.match(sessao({ ...BOM, processados: 15 }).segurar(3000).m.resultado().ritmo.causa, /PC/);
  assert.equal(sessao({ ...BOM, resposta: 260 }).segurar(3000).m.resultado().resposta.bom, false);
});

test('medir_pc: processador, placa e a diferença entre câmera desligada e ligada', () => {
  assert.deepEqual(lerPlaca('24, 1536, 6144\r\n'), { placa: 24, memoria: 1536, total: 6144 });
  assert.equal(lerPlaca('[N/A], [N/A], 6144'), null);
  let ocupado = 0, livre = 0;
  const medidor = criarMedidor(() => [{ times: { user: ocupado, idle: livre } }]);
  ocupado = 25; livre = 75;
  assert.equal(medidor(), 25);
  const d = diferenca([{ cpu: 10, placa: 5, memoria: 1000 }, { cpu: 20, placa: 5, memoria: 1000 }], [{ cpu: 30, placa: 15, memoria: 1400 }]);
  assert.deepEqual(d, { cpu: { antes: 15, depois: 30, a_mais: 15 }, placa: { antes: 5, depois: 15, a_mais: 10 }, memoria: { antes: 1000, depois: 1400, a_mais: 400 } });
  assert.equal(diferenca([{ cpu: 1, placa: null, memoria: null }], [{ cpu: 2, placa: null, memoria: null }]).placa, null);
});
