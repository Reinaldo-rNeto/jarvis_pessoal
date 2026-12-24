// Testes dos atalhos: entender "quando eu disser X, faz Y", achar pela frase inteira e guardar. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const atalhar = require('../tela/atalhar');
const { criarCorrecoes } = require('../correcoes');

// Um arquivo de verdade, numa pasta temporária
function preparar(t, conteudo) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-atalhos-')), arquivo = path.join(pasta, 'correcoes.json');
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  if (conteudo !== undefined) fs.writeFileSync(arquivo, conteudo);
  return { arquivo, c: criarCorrecoes({ arquivo }) };
}
const falha = (aviso) => (e) => aviso.test(e.aviso || '');

test('entende o atalho falado de várias formas', () => {
  const certo = { frase: 'hora do jogo', pedido: 'abre o Spotify' };
  for (const frase of ['quando eu disser hora do jogo, faz abre o Spotify', 'Quando eu disser hora do jogo, abre o Spotify.', 'Ultron, quando eu falar "hora do jogo", você abre o Spotify!',
    'Não era isso, quando eu disser hora do jogo, faz abre o Spotify', 'não era isso. Quando eu disser hora do jogo faz abre o Spotify', 'quando eu disser hora do jogo você abre o Spotify',
    'toda vez que eu disser hora do jogo, então abre o Spotify', 'Quando eu disser hora do jogo. abre o Spotify, por favor.']) {
    assert.deepEqual(atalhar.entenderAtalho(frase), certo, frase);
  }
  assert.deepEqual(atalhar.entenderAtalho('quando eu disser foto, tira um print'), { frase: 'foto', pedido: 'tira um print' });
  assert.deepEqual(atalhar.entenderAtalho('quando eu disser bom, vamos lá, faz modo foco'), { frase: 'bom, vamos lá', pedido: 'modo foco' }); // o "faz" manda na vírgula
});

test('"isso" é o último pedido falado, e a frase pela metade é avisada', () => {
  assert.deepEqual(atalhar.entenderAtalho('não era isso, quando eu disser isso, faz abre o Spotify'), { frase: null, pedido: 'abre o Spotify' });
  assert.deepEqual(atalhar.entenderAtalho('quando eu disser hora do jogo'), { falta: true });
});

test('entende desfazer, apagar e listar', () => {
  assert.deepEqual(atalhar.entenderAtalho('desfaz o último atalho'), { desfazer: true });
  assert.deepEqual(atalhar.entenderAtalho('Apaga o atalho hora do jogo.'), { esquecer: 'hora do jogo' });
  assert.deepEqual(atalhar.entenderAtalho('esquece o atalho da hora do jogo'), { esquecer: 'hora do jogo' });
  assert.deepEqual(atalhar.entenderAtalho('quais são os meus atalhos?'), { lista: true });
});

test('o que não é atalho segue o caminho de sempre', () => {
  for (const frase of ['abre o spotify', 'quando eu falar com a Ana, o que eu digo?', 'quando eu disser que vou sair, ela vai ligar?', 'me lembra de sair quando eu disser', 'quando é o jogo?', 'não falei doquer, falei Docker', 'desfaz a última correção', '']) {
    assert.equal(atalhar.entenderAtalho(frase), null, frase);
  }
});

test('só vale para a frase inteira, sem ligar para acento, maiúscula, "Ultron" e gentileza', () => {
  const itens = [{ frase: 'hora do café', pedido: 'pausa' }];
  for (const dito of ['hora do café', 'Hora do cafe.', 'Ultron, hora do café, por favor']) assert.equal(atalhar.achar(dito, itens)?.pedido, 'pausa', dito);
  for (const dito of ['hora do café agora não', 'que hora do café', 'hora', '']) assert.equal(atalhar.achar(dito, itens), null, dito);
});

test('guarda, substitui, apaga e desfaz', (t) => {
  const { c } = preparar(t);
  assert.deepEqual(c.atalhos(), []);
  assert.match(c.guardarAtalho('hora do jogo', 'abre o Spotify'), /hora do jogo/);
  c.guardarAtalho('Hora do Jogo', 'pausa'); // a mesma frase: vale o último
  assert.deepEqual(c.atalhos(), [{ frase: 'Hora do Jogo', pedido: 'pausa' }]);
  c.desfazerAtalho();
  assert.deepEqual(c.atalhos(), [{ frase: 'hora do jogo', pedido: 'abre o Spotify' }]);
  assert.throws(() => c.desfazerAtalho(), falha(/Não há atalho/)); // uma vez só
  c.esquecerAtalho('hora do jogo');
  assert.deepEqual(c.atalhos(), []);
  assert.throws(() => c.esquecerAtalho('hora do jogo'), falha(/não está mais/));
});

test('atalho e correção moram no mesmo arquivo sem um mexer no outro', (t) => {
  const { c } = preparar(t, JSON.stringify({ itens: [{ de: 'doquer', para: 'Docker', vezes: 2 }], antes: null })); // arquivo da versão anterior
  c.guardarAtalho('hora do jogo', 'pausa');
  c.guardar('jirra', 'Jira');
  c.desfazer(); // volta só a correção
  assert.deepEqual(c.ler(), [{ de: 'doquer', para: 'Docker', vezes: 2 }]);
  assert.equal(c.atalhos().length, 1);
  c.desfazerAtalho(); // volta só o atalho
  assert.equal(c.ler().length, 1);
  assert.deepEqual(c.atalhos(), []);
});

test('recusa dado sensível, palavra pequena demais e frase igual ao pedido', (t) => {
  const { arquivo, c } = preparar(t);
  assert.throws(() => c.guardarAtalho('minha senha', 'pausa'), falha(/sensível/));
  assert.throws(() => c.guardarAtalho('banco', 'procura 123.456.789-00 no segundo cérebro'), falha(/sensível/));
  for (const [frase, pedido] of [['sim', 'pausa'], ['o', 'pausa'], ['pausa', 'Pausa!'], ['a'.repeat(61), 'pausa'], ['hora do jogo', '']]) assert.throws(() => c.guardarAtalho(frase, pedido), falha(/não consigo/), frase);
  assert.equal(fs.existsSync(arquivo), false);
});

test('arquivo inválido: nada vale, e nada é gravado por cima', (t) => {
  const { arquivo, c } = preparar(t, '{ quebrado');
  assert.equal(c.atalhos(), null);
  assert.throws(() => c.guardarAtalho('hora do jogo', 'pausa'), falha(/Não consegui ler/));
  assert.equal(fs.readFileSync(arquivo, 'utf8'), '{ quebrado');
  fs.writeFileSync(arquivo, JSON.stringify({ itens: [], atalhos: [{ frase: 1, pedido: 'pausa' }, { frase: 'hora do jogo', pedido: 'pausa' }] }));
  assert.deepEqual(c.atalhos(), [{ frase: 'hora do jogo', pedido: 'pausa' }]); // linha estragada à mão é pulada
});
