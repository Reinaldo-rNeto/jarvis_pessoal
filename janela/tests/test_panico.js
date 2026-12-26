// Testes do pânico: trava, cala, fecha a escuta e a câmera, larga os e-mails e apaga a pergunta aberta. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { criarAcoes } = require('../acoes');
const { criarEmails } = require('../emails');
const { criarPanico } = require('../panico');

const CADASTRO = { programas: {}, pastas: {}, sites: {}, rotinas: {} };
// Trava de mentira, só na memória
function travaFalsa(ligada = false) { return { travada: () => ligada, travar() { ligada = true; }, soltar() { ligada = false; } }; }
// Pânico com as partes que cada teste não usa fazendo só uma anotação
function montar(partes = {}) {
  const feitos = [], anota = (nome) => () => { feitos.push(nome); };
  const trava = partes.trava || travaFalsa();
  const panico = criarPanico({ calarTela: anota('tela'), desligarEscuta: anota('escuta'), esquecerPergunta: anota('pergunta'), pararEmails: anota('emails'), aoTravar: anota('aviso'), anotar() {}, ...partes, trava });
  return { panico, feitos, trava };
}

test('o pânico trava e para todas as partes', () => {
  const { panico, feitos, trava } = montar();
  panico();
  assert.equal(trava.travada(), true);
  assert.deepEqual(feitos.sort(), ['aviso', 'emails', 'escuta', 'pergunta', 'tela']);
});
test('apertar de novo para tudo outra vez, sem repetir o aviso', () => {
  const { panico, feitos } = montar({ trava: travaFalsa(true) });
  panico();
  assert.deepEqual(feitos.sort(), ['emails', 'escuta', 'pergunta', 'tela']);
});
test('a trava vem antes de tudo, e uma parte com defeito não segura as outras', () => {
  const trava = travaFalsa(), vistas = [];
  const { panico, feitos } = montar({ trava, calarTela() { vistas.push(trava.travada()); throw new Error('a tela caiu'); } });
  panico();
  assert.deepEqual(vistas, [true]);
  assert.deepEqual(feitos.sort(), ['aviso', 'emails', 'escuta', 'pergunta']);
});
test('a pergunta aberta é apagada: destravar logo depois não faz o ok valer', async () => {
  const trava = travaFalsa(), feitas = [];
  const acoes = criarAcoes({ cadastro: CADASTRO, trava, modoReal: () => true, registrar() {}, executores: { suspender: async () => { feitas.push('suspender'); } } });
  const { panico } = montar({ trava, esquecerPergunta: () => acoes.esquecer() });
  const { codigo } = await acoes.pedir('suspender', {});
  panico(); trava.soltar();
  assert.equal((await acoes.responder(codigo, true)).resultado, 'expirada');
  assert.deepEqual(feitas, []);
});
test('a leitura de e-mails é largada no meio, e a próxima funciona', async () => {
  let soltar, valia;
  const emails = criarEmails({ anotar() {}, gmail: { buscar: (_tipo, _nome, vale) => new Promise((r) => { valia = vale; soltar = () => r({ emails: [], mais: false, aviso: null }); }) } });
  const { panico } = montar({ pararEmails: () => emails.parar() });
  const lendo = emails.ler('hoje', undefined, () => true);
  assert.equal(valia(), true);
  panico();
  assert.equal(valia(), false); // o gmail.js pergunta isto antes de cada resumo
  soltar();
  assert.equal(await lendo, null);
  const outra = emails.ler('hoje', undefined, () => true); soltar();
  assert.deepEqual(await outra, { emails: [], mais: false, aviso: null });
});
// Roda o conversa.js de verdade, com o resto da tela de mentira, e devolve o que ele fez ao receber o "silencio"
function silencioNaTela({ gestos = true, ativa = false, pendente = null } = {}) {
  let receber; const feitos = [];
  const tela = vm.createContext({ window: { ultron: { aoVoz: (fn) => { receber = fn; } } }, AREAS: { gestos: { pronta: gestos } }, manda: (...m) => feitos.push(m.join()), ir: (e) => feitos.push(e), pendente });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'tela', 'segurar.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'tela', 'conversa.js'), 'utf8') + `\nvoz.ativa = ${ativa};`, tela);
  receber({ tipo: 'silencio' });
  return feitos;
}
test('na tela, o pânico desliga a câmera mesmo com a voz parada', () => {
  assert.deepEqual(silencioNaTela(), ['gestos,desligar']);
  assert.deepEqual(silencioNaTela({ gestos: false }), []); // a página dos gestos ainda não abriu: não há câmera
});
test('na tela, o pânico cala a voz e tira a pergunta', () => {
  assert.deepEqual(silencioNaTela({ ativa: true }), ['gestos,desligar', 'dormindo']);
  assert.deepEqual(silencioNaTela({ pendente: { codigo: 'x' } }), ['gestos,desligar', 'dormindo']);
});
