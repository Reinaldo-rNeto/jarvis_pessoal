// Testes das correções: entender "não falei X, falei Y", trocar no pedido e guardar. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const corrigir = require('../tela/corrigir');
const { criarCorrecoes } = require('../correcoes');

// Um arquivo de verdade, numa pasta temporária
function preparar(t, conteudo) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-correcoes-')), arquivo = path.join(pasta, 'correcoes.json');
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  if (conteudo !== undefined) fs.writeFileSync(arquivo, conteudo);
  return { arquivo, c: criarCorrecoes({ arquivo }) };
}
const falha = (aviso) => (e) => aviso.test(e.aviso || '');

test('entende a correção falada, com e sem vírgula', () => {
  const certo = { de: 'doquer', para: 'Docker' };
  for (const frase of ['não falei doquer, falei Docker', 'Não falei doquer falei Docker.', 'nao disse doquer, disse Docker', 'Ultron, eu não falei doquer, eu falei Docker!',
    'não falei "doquer", falei "Docker"', 'não falei doquer. Falei Docker.', 'não falei doquer, e sim Docker', 'não falei doquer, mas sim falei Docker', 'não quis dizer doquer, quis dizer Docker', 'não falei doquer, foi Docker']) {
    assert.deepEqual(corrigir.entenderCorrecao(frase), certo, frase);
  }
  assert.deepEqual(corrigir.entenderCorrecao('não falei bom jir, falei bom dia'), { de: 'bom jir', para: 'bom dia' });
  assert.deepEqual(corrigir.entenderCorrecao('não falei isso, falei abre o Spotify'), { de: null, para: 'abre o Spotify' }); // o pedido inteiro
});

test('o que não é correção segue o caminho de sempre', () => {
  for (const frase of ['abre o docker', 'não falei nada', 'por que ele não falou comigo?', 'me lembra que eu não falei com a Ana, falei com o Beto', 'esquece isso', 'esquece o café', '']) {
    assert.equal(corrigir.entenderCorrecao(frase), null, frase);
  }
});

test('entende desfazer, apagar e listar', () => {
  assert.deepEqual(corrigir.entenderCorrecao('desfaz a última correção'), { desfazer: true });
  assert.deepEqual(corrigir.entenderCorrecao('Esquece a correção.'), { desfazer: true });
  assert.deepEqual(corrigir.entenderCorrecao('apaga a correção do Docker'), { esquecer: 'docker' });
  assert.deepEqual(corrigir.entenderCorrecao('quais são as correções?'), { lista: true });
});

test('troca só a palavra inteira, sem ligar para acento e maiúscula', () => {
  const troca = (texto, de, para) => corrigir.trocar(texto, [{ de, para }]);
  assert.equal(troca('procura Dóquer no segundo cérebro', 'doquer', 'Docker'), 'procura Docker no segundo cérebro');
  assert.equal(troca('abre o doquerzinho', 'doquer', 'Docker'), null);
  assert.equal(troca('bom jir, ultron', 'bom jir', 'bom dia'), 'bom dia, ultron');
  assert.equal(troca('doquer e doquer', 'doquer', '$& Docker'), '$& Docker e $& Docker'); // "$&" é texto comum
  assert.equal(troca('abre a dock station', 'dock', 'dock station'), null); // já está certo: não repete
  // Uma passada só: o que acabou de entrar não é trocado de novo
  assert.equal(corrigir.trocar('a gata viu', [{ de: 'gata', para: 'rata' }, { de: 'rata', para: 'gata' }]), 'a rata viu');
});

test('sozinha, a troca só acontece a partir da segunda correção igual', () => {
  const item = (vezes) => [{ de: 'doquer', para: 'Docker', vezes }];
  assert.equal(corrigir.aplicar('procura doquer', item(1)), 'procura doquer');
  assert.equal(corrigir.aplicar('procura doquer', item(2)), 'procura Docker');
  // A própria frase de correção chega como foi falada
  assert.equal(corrigir.aplicar('não falei doquer, falei dock', item(2)), 'não falei doquer, falei dock');
});

test('pelo lápis: descobre o que mudou no texto', () => {
  assert.deepEqual(corrigir.diferenca('procura doquer no segundo cérebro', 'procura Docker no segundo cérebro'), { de: 'doquer', para: 'Docker' });
  assert.deepEqual(corrigir.diferenca('abre o vias code', 'abre o VS Code'), { de: 'vias', para: 'VS' });
  assert.deepEqual(corrigir.diferenca('doquer', 'docker'), { de: 'doquer', para: 'docker' });
  // Igual, só acrescentou, só tirou ou virou outro pedido: não há palavra para aprender
  for (const [a, b] of [['abre isso', 'Abre isso.'], ['abre dock', 'abre o dock'], ['abre o dock', 'abre dock'], ['abre o spotify', 'que horas são']]) assert.equal(corrigir.diferenca(a, b), null, b);
});

test('palavra pequena, comprida ou igual não é aprendida', () => {
  for (const [de, para] of [['o', 'a'], ['de', 'do'], ['para', 'Pará grande'], ['x'.repeat(61), 'docker'], ['Docker', 'docker']]) assert.equal(corrigir.aprendivel(de, para), false, de);
  assert.equal(corrigir.aprendivel('doquer', 'Docker'), true);
});

test('guarda, conta as vezes e continua lá ao abrir de novo', (t) => {
  const { arquivo, c } = preparar(t);
  assert.deepEqual(c.ler(), []);
  c.guardar('doquer', 'Docker');
  assert.deepEqual(c.ler(), [{ de: 'doquer', para: 'Docker', vezes: 1 }]);
  c.guardar('Dóquer', 'docker');
  assert.deepEqual(criarCorrecoes({ arquivo }).ler(), [{ de: 'Dóquer', para: 'docker', vezes: 2 }]);
});

test('outra correção para a mesma palavra recomeça a conta, e a contrária desfaz', (t) => {
  const { c } = preparar(t);
  c.guardar('doquer', 'Docker'); c.guardar('doquer', 'Docker'); c.guardar('doquer', 'dock');
  assert.deepEqual(c.ler(), [{ de: 'doquer', para: 'dock', vezes: 1 }]);
  c.guardar('dock', 'doquer'); // ele trocou onde não devia
  assert.deepEqual(c.ler(), []);
});

test('desfazer volta uma mudança; editar e apagar mexem só numa', (t) => {
  const { c } = preparar(t);
  c.guardar('doquer', 'Docker'); c.guardar('doquer', 'Docker'); c.guardar('jirra', 'Jira');
  c.desfazer();
  assert.deepEqual(c.ler(), [{ de: 'doquer', para: 'Docker', vezes: 2 }]);
  assert.throws(() => c.desfazer(), falha(/desfazer/));
  c.guardar('jirra', 'Jira'); c.editar('doquer', 'dock');
  assert.deepEqual(c.ler(), [{ de: 'doquer', para: 'dock', vezes: 2 }, { de: 'jirra', para: 'Jira', vezes: 1 }]);
  c.esquecer('doquer');
  assert.deepEqual(c.ler().map((i) => i.de), ['jirra']);
  c.desfazer();
  assert.equal(c.ler().length, 2);
  assert.throws(() => c.esquecer('nada'), falha(/não está mais/)); assert.throws(() => c.editar('nada', 'x'), falha(/não está mais/));
});

test('dado sensível e palavra pequena não são gravados', (t) => {
  const { arquivo, c } = preparar(t);
  assert.throws(() => c.guardar('minha senha', 'abacaxi'), falha(/sensível/));
  assert.throws(() => c.guardar('doquer', '123.456.789-00'), falha(/sensível/));
  assert.throws(() => c.guardar('o', 'a'), falha(/aprender/));
  assert.equal(fs.existsSync(arquivo), false);
});

test('arquivo estragado: não troca nada e não é substituído', (t) => {
  for (const ruim of ['{ quebrado', '[]', '{"itens":5}', 'null']) {
    const { arquivo, c } = preparar(t, ruim);
    assert.equal(c.ler(), null, ruim);
    assert.deepEqual(c.dicas(), []);
    assert.throws(() => c.guardar('doquer', 'Docker'), falha(/Não consegui ler/));
    assert.equal(fs.readFileSync(arquivo, 'utf8'), ruim);
  }
  // Editado à mão, com uma linha torta: fica só o que serve
  assert.deepEqual(preparar(t, '{"itens":[{"de":"doquer","para":"Docker","vezes":2},{"de":5},null]}').c.ler(), [{ de: 'doquer', para: 'Docker', vezes: 2 }]);
});

test('dicas para o Whisper: as vinte mais recentes, sem repetir', (t) => {
  const { c } = preparar(t);
  for (let i = 10; i < 35; i++) c.guardar(`errada${i}`, `certa${i}`);
  c.guardar('erradissima', 'certa34');
  const dicas = c.dicas();
  assert.equal(dicas.length, 20);
  assert.equal(dicas.filter((d) => d === 'certa34').length, 1);
  assert.ok(!dicas.includes('certa10'));
});

test('a frase conta as correções junto com as preferências', () => {
  assert.equal(corrigir.comCorrecoes('Sei uma coisa sobre você.', 0, true), 'Sei uma coisa sobre você.');
  assert.equal(corrigir.comCorrecoes('Sei uma coisa sobre você.', 1, true), 'Sei uma coisa sobre você. E 1 correção.');
  assert.equal(corrigir.comCorrecoes('Ainda não guardei nada sobre você.', 2, false), 'Aprendi 2 correções.');
});
