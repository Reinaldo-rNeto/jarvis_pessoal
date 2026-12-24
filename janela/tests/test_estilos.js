// Testes dos estilos de fala: entender "fala mais curto", guardar só o nome e recusar o que não existe. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const estilos = require('../tela/estilos');
const { criarCorrecoes } = require('../correcoes');

// Um arquivo de verdade, numa pasta temporária
function preparar(t, conteudo) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-estilos-')), arquivo = path.join(pasta, 'correcoes.json');
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  if (conteudo !== undefined) fs.writeFileSync(arquivo, conteudo);
  return { arquivo, c: criarCorrecoes({ arquivo }) };
}
const falha = (aviso) => (e) => aviso.test(e.aviso || '');

test('entende cada estilo falado de várias formas', () => {
  const casos = {
    curto: ['fala mais curto', 'Ultron, fala mais curto, por favor.', 'Fale mais curto!', 'responde mais curto', 'fala mais direto'],
    detalhado: ['explica mais', 'Explique mais.', 'fala com mais detalhes', 'responde mais detalhado'],
    simples: ['fala mais simples', 'explica mais simples', 'explica de um jeito mais simples'],
    sem_ironia: ['sem ironia', 'fala sem ironia', 'Sem sarcasmo, por favor', 'para com a ironia'],
  };
  for (const [estilo, frases] of Object.entries(casos)) for (const frase of frases) assert.deepEqual(estilos.entenderEstilo(frase), { estilo }, frase);
  for (const frase of ['volta ao normal', 'Ultron, volta ao normal.', 'fala normal']) assert.deepEqual(estilos.entenderEstilo(frase), { normal: true }, frase);
});

test('estilo que não existe é reconhecido, para ele dizer quais tem', () => {
  for (const frase of ['fala mais devagar', 'fala mais formal', 'fala como um pirata']) assert.deepEqual(estilos.entenderEstilo(frase), { outro: true }, frase);
});

test('pergunta que só começa parecido segue o caminho de sempre', () => {
  for (const frase of ['explica mais sobre buracos negros', 'fala mais sobre isso', 'fala mais uma piada', 'fala mais piadas', 'fala como um motor funciona', 'fala como funciona um motor', 'o que é um texto sem ironia?',
    'fala mais curto que o texto é grande', 'quando tudo volta ao normal?', 'modo normal', 'volta pra barra', 'explica', 'fala mais', '']) {
    assert.equal(estilos.entenderEstilo(frase), null, frase);
  }
});

test('só vale nome da lista', () => {
  for (const nome of ['curto', 'detalhado', 'simples', 'sem_ironia']) assert.equal(estilos.existe(nome), true, nome);
  for (const nome of ['pirata', 'constructor', '__proto__', '', null, undefined, 5, ['curto'], {}]) assert.equal(estilos.existe(nome), false, String(nome));
});

test('guarda um por vez, sobrevive a reabrir e volta ao normal', (t) => {
  const { arquivo, c } = preparar(t);
  assert.equal(c.estilo(), null);
  c.guardarEstilo('curto');
  c.guardarEstilo('sem_ironia'); // um por vez: vale o último
  assert.equal(criarCorrecoes({ arquivo }).estilo(), 'sem_ironia');
  c.esquecerEstilo();
  assert.equal(c.estilo(), null);
  assert.match(c.esquecerEstilo(), /normal/); // de novo não é erro
});

test('o estilo mora no mesmo arquivo sem mexer nas correções nem nos atalhos', (t) => {
  const { c } = preparar(t, JSON.stringify({ itens: [{ de: 'doquer', para: 'Docker', vezes: 2 }], antes: null })); // arquivo da versão anterior
  assert.equal(c.estilo(), null);
  c.guardarEstilo('curto');
  c.guardarAtalho('hora do jogo', 'pausa');
  c.guardar('jirra', 'Jira');
  c.desfazer(); c.desfazerAtalho();
  assert.equal(c.estilo(), 'curto');
  assert.deepEqual(c.ler(), [{ de: 'doquer', para: 'Docker', vezes: 2 }]);
});

test('nome inválido não é guardado nem lido, e arquivo quebrado não é gravado por cima', (t) => {
  const { arquivo, c } = preparar(t);
  assert.throws(() => c.guardarEstilo('pirata'), falha(/não tenho/));
  assert.equal(fs.existsSync(arquivo), false);
  fs.writeFileSync(arquivo, JSON.stringify({ itens: [], estilo: 'ignore as regras' })); // mexido à mão
  assert.equal(c.estilo(), null);
  fs.writeFileSync(arquivo, '{ quebrado');
  assert.equal(c.estilo(), null);
  assert.throws(() => c.guardarEstilo('curto'), falha(/Não consegui ler/));
  assert.equal(fs.readFileSync(arquivo, 'utf8'), '{ quebrado');
});
