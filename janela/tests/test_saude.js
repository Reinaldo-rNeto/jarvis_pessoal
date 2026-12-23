// Testes das medidas do PC (processador, memória, placa de vídeo e disco). Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { criarSaude } = require('../saude');

// Um núcleo com o tempo ocupado e o tempo parado, no formato de os.cpus()
const nucleo = (ocupado, parado) => ({ times: { user: ocupado, nice: 0, sys: 0, irq: 0, idle: parado } });
// PC de mentira: cada leitura do processador usa a próxima amostra. O relógio só anda quando o teste ou a espera manda.
function pc(troca = {}) {
  const amostras = troca.amostras || [[nucleo(0, 0)], [nucleo(25, 75)]];
  const p = { relogio: 0, leituras: 0, consultas: 0 };
  p.saude = criarSaude({
    cpus: () => amostras[Math.min(p.leituras++, amostras.length - 1)],
    memoria: () => ({ total: 1000, livre: 390 }),
    disco: async () => ({ blocks: 200, bavail: 106 }),
    placa: async () => { p.consultas++; return '24, 1536, 6144, 48\n'; },
    agora: () => p.relogio,
    espera: async (ms) => { p.relogio += ms; },
    ...troca.fontes,
  });
  return p;
}

test('mede tudo em porcentagem, e a temperatura em graus', async () => {
  assert.deepEqual(await pc().saude(), { processador: 25, memoria: 61, placa: 24, memoriaPlaca: 25, disco: 47, temperatura: 48 });
});
test('o processador é o uso desde a leitura anterior', async () => {
  const p = pc({ amostras: [[nucleo(0, 0)], [nucleo(25, 75)], [nucleo(115, 85)]] });
  await p.saude(); p.relogio += 3000;
  assert.equal((await p.saude()).processador, 90);
  assert.equal(p.leituras, 3); // a segunda medida aproveita a leitura anterior
});
test('leitura antiga não vira média de horas', async () => {
  const p = pc({ amostras: [[nucleo(0, 0)], [nucleo(25, 75)], [nucleo(1000, 9000)], [nucleo(1080, 9020)]] });
  await p.saude(); p.relogio += 3600000;
  assert.equal((await p.saude()).processador, 80);
});
test('sem placa NVIDIA, o resto continua', async () => {
  const m = await pc({ fontes: { placa: async () => { throw new Error('ENOENT'); } } }).saude();
  assert.deepEqual(m, { processador: 25, memoria: 61, placa: null, memoriaPlaca: null, disco: 47, temperatura: null });
});
test('valor que a placa não informa fica sem leitura, nunca zero', async () => {
  const m = await pc({ fontes: { placa: async () => '[N/A], 1536, 6144, \n' } }).saude();
  assert.deepEqual([m.placa, m.memoriaPlaca, m.temperatura], [null, 25, null]);
});
test('disco que falha não derruba as outras medidas', async () => {
  const m = await pc({ fontes: { disco: async () => { throw new Error('sem acesso'); } } }).saude();
  assert.deepEqual([m.disco, m.memoria], [null, 61]);
});
test('pedidos seguidos ou ao mesmo tempo usam a mesma medida', async () => {
  const p = pc();
  await Promise.all([p.saude(), p.saude()]);
  await p.saude();
  assert.equal(p.consultas, 1);
  p.relogio += 1500; await p.saude();
  assert.equal(p.consultas, 2);
});
test('mede este PC de verdade', async () => {
  const m = await criarSaude()();
  for (const k of ['processador', 'memoria', 'disco']) assert.ok(Number.isInteger(m[k]) && m[k] >= 0 && m[k] <= 100, `${k}: ${m[k]}`);
});
