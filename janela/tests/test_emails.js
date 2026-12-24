// Testes dos e-mails na janela: entender o pedido, as frases e o que o processo principal entrega. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { criarEmails } = require('../emails');
const { entenderEmail, fraseDosEmails, falaDosEmails } = require('../tela/entender');

const email = (mais = {}) => ({ nome: 'Maria', remetente: 'Maria (maria@exemplo.com)', assunto: 'Reunião', frase: 'Ela pede para mudar a hora.', resumido: true, ...mais });
const dados = (quantos, mais = {}) => ({ emails: Array(quantos).fill(email()), mais: false, aviso: null, ...mais });

test('pede os importantes', () => {
  for (const t of ['meus emails', 'ultron, le meus e-mails', 'tenho e-mail novo?', 'mostra os e-mails importantes', 'quais sao os emails mais importantes?', 'le os e-mails nao lidos por favor', 'o que tem no meu gmail?', 'alguem me mandou e-mail?', 'chegou algum email?']) assert.deepEqual(entenderEmail(t), { tipo: 'importantes' }, t);
});
test('pede os de hoje', () => {
  for (const t of ['e-mails de hoje', 'le os emails de hoje', 'tenho email hoje?', 'chegou algum e-mail hoje?', 'o que chegou no meu e-mail hoje?', 'alguem me mandou email hoje?']) assert.deepEqual(entenderEmail(t), { tipo: 'hoje' }, t);
});
test('pede os de uma pessoa', () => {
  for (const [t, nome] of [['e-mails da maria', 'maria'], ['tem email do joao silva?', 'joao silva'], ['a maria me mandou e-mail?', 'maria'], ['le o ultimo e-mail que a maria mandou', 'maria'], ['mostra os emails de ana@exemplo.com', 'ana@exemplo.com']]) assert.deepEqual(entenderEmail(t), { tipo: 'de', nome }, t);
});
test('diz que não faz o que não sabe', () => {
  for (const t of ['e-mails de ontem', 'emails da semana', 'le os e-mails de segunda']) assert.deepEqual(entenderEmail(t), { outro: true }, t);
  for (const t of ['apaga o e-mail da maria', 'responde esse email', 'manda um e-mail pro joao']) assert.deepEqual(entenderEmail(t), { recusa: true }, t);
});
test('não pega pedido que só cita e-mail', () => {
  for (const t of ['procura email no segundo cerebro', 'escreve um email de cobranca', 'email de cobranca para o cliente', 'o que e um e-mail?', 'abre o gmail', 'como esta o tempo?']) assert.equal(entenderEmail(t), null, t);
});

test('a frase da tela', () => {
  assert.equal(fraseDosEmails(dados(1), { tipo: 'importantes' }), '1 e-mail importante, na tela.');
  assert.equal(fraseDosEmails(dados(3), { tipo: 'hoje' }), '3 e-mails de hoje, na tela.');
  assert.equal(fraseDosEmails(dados(2), { tipo: 'de', nome: 'maria silva' }), '2 e-mails de Maria Silva, na tela.');
  assert.equal(fraseDosEmails(dados(5, { mais: true }), { tipo: 'importantes' }), 'Mais de 5. Os últimos estão na tela.');
  assert.equal(fraseDosEmails(dados(0), { tipo: 'importantes' }), 'Nenhum e-mail importante por ler.');
  assert.equal(fraseDosEmails(dados(0), { tipo: 'hoje' }), 'Nenhum e-mail de hoje por ler.');
  assert.equal(fraseDosEmails(dados(0), { tipo: 'de', nome: 'maria' }), 'Não achei e-mail de Maria.');
  assert.equal(fraseDosEmails({ erro: 'Falta conectar.' }, { tipo: 'hoje' }), 'Falta conectar.');
  assert.equal(fraseDosEmails(null, { tipo: 'hoje' }), 'Não consegui ler o Gmail agora.');
});
test('a voz lê quem mandou e o resumo, sem endereço nem link', () => {
  const r = dados(1, { emails: [email({ frase: 'Abra [link] hoje.' }), email({ nome: 'Banco', assunto: 'Fatura', frase: 'Começo cru', resumido: false })] });
  assert.equal(falaDosEmails(r, { tipo: 'hoje' }), '2 e-mails de hoje.\nDe Maria: Abra um link hoje.\nDe Banco: Fatura.');
  assert.equal(falaDosEmails(dados(0), { tipo: 'hoje' }), 'Nenhum e-mail de hoje por ler.');
});

test('entrega à tela só os campos dela', async () => {
  const pedidos = [], gmail = { buscar: async (...p) => { pedidos.push(p.slice(0, 2)); return { ...dados(1, { emails: [{ ...email(), texto: 'corpo inteiro' }] }), extra: 1 }; } };
  const r = await criarEmails({ gmail }).ler('de', 'maria', () => true);
  assert.deepEqual(pedidos, [['de', 'maria']]);
  assert.deepEqual(r, { emails: [email()], mais: false, aviso: null });
});
test('pedido fora do formato não chega ao Gmail', async () => {
  const emails = criarEmails({ gmail: { buscar: async () => assert.fail('não podia chamar') } });
  for (const p of [['apagar'], ['constructor'], [null], ['de'], ['de', ''], ['de', {}], ['de', 'x'.repeat(121)]]) assert.equal(await emails.ler(...p, () => true).catch(() => 'erro'), null, String(p));
});
test('sem login, diz o que falta; outro erro vira uma frase curta', async () => {
  const com = (e) => criarEmails({ gmail: { buscar: async () => { throw e; } }, anotar: () => {} }).ler('hoje', undefined, () => true);
  assert.deepEqual(await com(Object.assign(new Error('x'), { aviso: 'comando comprido', conectar: true })), { erro: 'Falta conectar o Gmail. Veja o README.' });
  assert.deepEqual(await com(new Error('segredo')), { erro: 'Não consegui ler o Gmail agora.' });
});
test('pedido que deixou de valer não entrega nada', async () => {
  assert.equal(await criarEmails({ gmail: { buscar: async () => dados(1) } }).ler('hoje', undefined, () => false), null);
});
