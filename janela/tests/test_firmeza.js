// Testes da firmeza: aviso de quedas, câmera com um jogo aberto e a conta do medidor. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { criarQuedas } = require('../quedas');
const { separar, somar } = require('../medir');

const MIN = 60000;
function montar() {
  const r = { hora: 1e12, avisos: [] };
  r.quedas = criarQuedas({ avisar: (t) => r.avisos.push(t), agora: () => r.hora });
  return r;
}

test('avisa a queda e a volta, uma vez cada', () => {
  const r = montar();
  r.quedas.caiu('voz', 'parou'); r.quedas.voltou('voz', 'voltou'); r.quedas.voltou('voz', 'voltou');
  assert.deepEqual(r.avisos, ['parou', 'voltou']);
});
test('abrir pela primeira vez não é voltar', () => {
  const r = montar();
  r.quedas.voltou('voz', 'voltou');
  assert.deepEqual(r.avisos, []);
});
test('caindo e voltando sem parar, não enche de avisos', () => {
  const r = montar();
  for (let i = 0; i < 10; i++) { r.quedas.caiu('voz', 'parou'); r.quedas.voltou('voz', 'voltou'); r.hora += MIN; }
  assert.deepEqual(r.avisos, ['parou', 'voltou']);
  r.hora += 30 * MIN; r.quedas.caiu('voz', 'parou');
  assert.equal(r.avisos.length, 3);
});
test('a tela só reabre se não parou agora há pouco', () => {
  const r = montar();
  assert.equal(r.quedas.podeReabrir(), true);
  r.hora += MIN / 2; assert.equal(r.quedas.podeReabrir(), false);
  r.hora += 2 * MIN; assert.equal(r.quedas.podeReabrir(), true);
});

// Roda o conversa.js de verdade, com o resto da tela de mentira
function naTela(mensagem, pronta) {
  let receber; const feitos = [];
  const tela = vm.createContext({ window: { ultron: { aoVoz: (fn) => { receber = fn; } } }, AREAS: { gestos: { pronta } }, manda: (...m) => feitos.push(m.join()), ir: (e) => feitos.push(e), pendente: null });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'tela', 'segurar.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'tela', 'conversa.js'), 'utf8') + '\nvoz.ativa = true;', tela);
  receber(mensagem);
  return feitos;
}
test('com um jogo aberto, só a câmera desliga: a voz continua', () => {
  assert.deepEqual(naTela({ tipo: 'soltar-camera' }, true), ['gestos,desligar']);
  assert.deepEqual(naTela({ tipo: 'soltar-camera' }, false), []);
});

const PASTA = 'C:\\ultron\\node_modules\\', MB = 1048576;
const p = (id, pai, nome, comando = '', tempo = 0, onde = '') => ({ id, pai, nome, comando, tempo, onde, memoria: 100 * MB });
const PC = [
  p(1, 0, 'explorer.exe'), p(2, 1, 'electron.exe', '', 0, 'c:\\Ultron\\node_modules\\electron\\electron.exe'), p(3, 2, 'electron.exe', '', 0, 'C:\\ultron\\node_modules\\electron\\electron.exe'),
  p(4, 2, 'python.exe', 'python servico.py'), p(5, 4, 'python.exe', 'python servico.py'), p(6, 2, 'python.exe', 'python acompanhar.py gerar.py'), p(7, 2, 'powershell.exe'),
  p(8, 1, 'electron.exe', '', 0, 'C:\\outro\\electron.exe'), p(9, 1, 'ollama.exe'), p(10, 9, 'llama-server.exe'), p(11, 1, 'python.exe', 'python servico.py'),
];
test('separa as partes do Ultron e deixa os outros programas de fora', () => {
  assert.deepEqual(Object.fromEntries(separar(PC, PASTA)), { 2: 'Janela', 3: 'Janela', 4: 'Voz', 5: 'Voz', 6: 'Coletores', 7: 'Outros', 9: 'Ollama', 10: 'Ollama' });
});
test('círculo de processos não trava a conta', () => {
  const onde = PASTA + 'electron.exe';
  assert.equal(separar([p(1, 2, 'electron.exe', '', 0, onde), p(2, 1, 'python.exe')], PASTA).size, 2);
});
test('soma a memória e tira a média do processador', () => {
  // 1 s de uso (10 milhões de 100 ns) em 10 s, num PC de 4 núcleos: 2,5%
  const depois = PC.map((x) => (x.id === 3 ? { ...x, tempo: 1e7 } : x)), t = somar(PC, depois, 10000, 4, PASTA);
  assert.deepEqual(t.Janela, { processos: 2, memoria: 200, processador: 2.5 });
  assert.equal(t.Ollama.memoria, 200);
});
