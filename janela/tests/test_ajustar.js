// Testes do que a tela entende sobre ajustes e funções. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { FUNCOES, entenderAjuste } = require('../tela/ajustar');
const { entenderAcao, entenderSaude, entenderFora, entenderAgenda, entenderEmail, entenderArea, entenderEscuta } = require('../tela/entender');
const estilos = require('../tela/estilos'), lembrar = require('../tela/lembrar'), preferir = require('../tela/preferir'), corrigir = require('../tela/corrigir'), atalhar = require('../tela/atalhar'), navegar = require('../tela/navegar'), noticiar = require('../tela/noticiar'), dia = require('../tela/dia');
const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

test('pede a lista de funções', () => {
  for (const t of ['o que voce sabe fazer?', 'ultron, o que voce sabe fazer', 'o que voce faz?', 'o que da para pedir?', 'me ajuda', 'ajuda', 'quais as suas funcoes?', 'mostra as funcoes']) assert.deepEqual(entenderAjuste(t), { funcoes: true }, t);
});
test('pede os ajustes e as conexões', () => {
  for (const t of ['ajustes', 'abre os ajustes', 'ultron, mostra as configuracoes', 'conexoes', 'mostra as conexoes por favor', 'abre as suas configuracoes', 'trocar o microfone', 'troca o microfone']) assert.deepEqual(entenderAjuste(t), { ajustes: true }, t);
});
test('modo leve liga e desliga', () => {
  for (const t of ['modo leve', 'liga o modo leve', 'ativa o modo leve', 'ultron, entra no modo leve']) assert.deepEqual(entenderAjuste(t), { leve: true }, t);
  for (const t of ['desliga o modo leve', 'sai do modo leve', 'tira o modo leve', 'desativa o modo leve']) assert.deepEqual(entenderAjuste(t), { leve: false }, t);
});
test('não pega pedido que só cita essas palavras', () => {
  for (const t of ['o que voce sabe sobre mim?', 'me ajuda com o relatorio', 'abre as configuracoes do windows', 'me explica o que e modo leve de um jogo', 'procura ajustes no segundo cerebro', 'o que voce acha de fazer um bolo?', 'modo normal', 'modo bruto']) assert.equal(entenderAjuste(t), null, t);
});
test('todo exemplo da lista é entendido sem o cérebro', () => {
  const cadastro = [{ tipo: 'programa', id: 'spotify', nome: 'Spotify', apelidos: [] }];
  for (const { exemplos } of FUNCOES) for (const { diz, cerebro } of exemplos) {
    if (cerebro) continue;
    const t = semAcento(diz), lembrete = lembrar.entenderLembrete(diz, t);
    const sabe = entenderEscuta(t) || corrigir.entenderCorrecao(diz) || atalhar.entenderAtalho(diz) || lembrete || preferir.entenderPreferencia(diz, t, !!lembrete) || dia.entenderCumprimento(t) || estilos.entenderEstilo(diz)
      || entenderSaude(t) || entenderFora(t) || noticiar.entenderNoticia(diz, t) || entenderAgenda(t) || entenderEmail(t) || entenderAcao(t, cadastro) || entenderArea(t, null) || entenderAjuste(t) || navegar.entenderChrome(diz, cadastro) || /\bmodo brut/.test(t);
    assert.ok(sabe, diz);
  }
});
