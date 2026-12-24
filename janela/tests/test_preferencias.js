// Testes das preferências: entender o pedido, recusar dado sensível, ler e gravar a nota. Usa um vault temporário. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { entenderPreferencia, procurar, ehSensivel, comTexto, fraseDasPreferencias } = require('../tela/preferir');
const { entenderLembrete } = require('../tela/lembrar');
const { criarPreferencias } = require('../preferencias');

const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim(); // igual ao que a tela faz
// Igual ao que a tela faz: o lembrar.js diz se a frase tem dia ou hora
const entende = (texto) => { const t = semAcento(texto), l = entenderLembrete(texto, t); return entenderPreferencia(texto, t, !!l && !l.falta); };

test('guarda só o que foi pedido, com os acentos', () => {
  for (const [frase, certo] of Object.entries({
    'lembra que eu prefiro café sem açúcar': 'Prefiro café sem açúcar',
    'Ultron, lembra que eu prefiro café sem açúcar, por favor': 'Prefiro café sem açúcar',
    'lembre-se de que meu editor é o VS Code': 'Meu editor é o VS Code',
    'guarda que o Toddy é meu canal': 'O Toddy é meu canal',
    'anota que não gosto de reunião cedo': 'Não gosto de reunião cedo',
    'lembra que eu gosto de acordar às 7h': 'Gosto de acordar às 7h',
    'não esquece que eu uso tema escuro': 'Uso tema escuro',
  })) assert.deepEqual(entende(frase), { guardar: certo }, frase);
  assert.deepEqual(entende('guarda que'), { falta: true });
  assert.deepEqual(entende('guarda que ' + 'a'.repeat(121)), { longo: true });
});
test('não rouba lembrete nem os outros pedidos', () => {
  for (const f of ['me lembra que eu prefiro sair cedo amanhã', 'me lembra de ligar pro banco', 'lembra que amanhã às 10h eu tenho reunião', 'lembra que eu tenho que pagar o boleto', 'lembra que meu voo é amanhã às 10h', 'lembra de comprar pão', 'eu prefiro café', 'esquece', 'tira um print', 'tira o som', 'apaga a luz', 'guarda', 'abre o spotify', 'quais meus lembretes?', 'o que tenho hoje?', '']) assert.equal(entende(f), null, f);
});
test('pergunta o que ele sabe', () => {
  for (const f of ['o que você sabe sobre mim?', 'Ultron, o que vc sabe de mim', 'o que você já guardou sobre mim?', 'quais são as minhas preferências?', 'mostra minhas preferências', 'preferências']) assert.deepEqual(entende(f), { lista: true }, f);
});
test('esquecer: a última ou a que combina', () => {
  for (const f of ['esquece isso', 'Ultron, esquece isso, por favor', 'esqueça a última', 'apaga essa preferência', 'apaga a última preferência']) assert.deepEqual(entende(f), { esquecer: null }, f);
  assert.equal(entende('esquece que eu prefiro café').esquecer, 'prefiro cafe');
  const itens = ['Prefiro café sem açúcar', 'Café só até as 16h', 'Meu editor é o VS Code', 'Café'];
  const acha = (f) => procurar(entende(f).esquecer, itens);
  assert.deepEqual(acha('esquece o café'), ['Café']); // igual vale mais que parecida
  assert.deepEqual(acha('esquece o café sem açúcar'), [itens[0]]);
  assert.deepEqual(acha('esquece do meu editor'), [itens[2]]);
  assert.deepEqual(procurar('cafe', itens.slice(0, 3)), itens.slice(0, 2));
  assert.equal(entende('esquece dezembro').esquecer, 'dezembro');
  assert.deepEqual(acha('esquece o chá'), []);
  assert.deepEqual(acha('esquece o'), []); // só palavra de ligação não combina com nada
});
test('recusa senha, chave, documento, dado bancário e de saúde', () => {
  for (const f of ['Minha senha do wifi é gato', 'Minha chave da API é abc', 'Meu token é xyz', 'Meu CPF é 1', 'Meu número é 123.456.789-09', 'Cartão 4111 1111 1111 1111', 'Meu pix é o e-mail', 'Minha conta corrente fica no banco tal', 'Sou alérgico a amendoim', 'Tomo remédio de manhã', 'Faço terapia', 'Uso sk-abcdefgh12', 'ghp_abcdefghij', 'Guardo a1b2c3d4e5f6g7h8i9j0k1']) assert.equal(ehSensivel(f), true, f);
  for (const f of ['Prefiro café sem açúcar', 'Meu editor é o VS Code', 'Gosto de acordar às 7h30', 'Prefiro gastar poucos tokens', 'Uso o TUF F16 desde 22/12/2026', 'Torço pelo Sport', 'Prefiro respostas curtas']) assert.equal(ehSensivel(f), false, f);
});

// Um vault de mentira, com a pasta pessoal
function montar(t, conteudo) {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-pref-'));
  t.after(() => fs.rmSync(vault, { recursive: true, force: true }));
  fs.mkdirSync(path.join(vault, 'pessoal'));
  const nota = path.join(vault, 'pessoal', 'Preferências do Ultron.md'), copia = path.join(vault, 'copia.md');
  if (conteudo !== undefined) fs.writeFileSync(nota, conteudo);
  return { vault, nota, copia, p: criarPreferencias({ vault, copia }), leia: (f = nota) => fs.readFileSync(f, 'utf8') };
}
const aviso = (fn) => { try { fn(); } catch (e) { return e.aviso; } return null; };

test('cria a nota, e as tags do topo não viram preferência', (t) => {
  const { p, leia, copia } = montar(t);
  assert.deepEqual(p.ler(), { configurada: true, itens: [], conflito: false });
  assert.equal(p.guardar('Prefiro café sem açúcar'), 'Guardei: Prefiro café sem açúcar.');
  assert.deepEqual(p.ler().itens, ['Prefiro café sem açúcar']);
  assert.match(leia(), /^---\n[\s\S]+\n---\n[\s\S]+\n- Prefiro café sem açúcar\n$/);
  assert.equal(fs.existsSync(copia), false); // não havia versão anterior
  assert.equal(p.guardar('prefiro cafe sem acucar'), 'Eu já sabia: prefiro cafe sem acucar.');
  assert.equal(p.ler().itens.length, 1);
});
test('guardar só acrescenta, e a versão anterior fica na cópia', (t) => {
  for (const antes of ['\uFEFF# Minhas\r\n\r\nTexto\r\n- Uma\r\n', '- Sem quebra no fim', '']) {
    const { p, leia, copia } = montar(t, antes);
    p.guardar('Nova');
    assert.ok(leia().startsWith(antes)); assert.match(leia().slice(antes.length), /^(\r?\n)?- Nova\r?\n$/);
    assert.equal(leia(copia), antes);
  }
});
test('esquecer apaga só a linha certa', (t) => {
  const { p, leia, copia } = montar(t, '\uFEFFOlá, ção\r\n- Uma\r\n* Café\r\n- Outra ção\r\nfim');
  assert.equal(p.esquecer('Café'), 'Esqueci: Café.');
  assert.equal(leia(), '\uFEFFOlá, ção\r\n- Uma\r\n- Outra ção\r\nfim');
  assert.match(leia(copia), /\* Café/);
  assert.match(aviso(() => p.esquecer('Café')), /não está mais/);
  assert.match(aviso(() => p.esquecer('fim')), /não está mais/); // linha comum não é preferência
});
test('o que é sensível não chega à nota', (t) => {
  const { p, nota } = montar(t);
  assert.match(aviso(() => p.guardar('Minha senha é gato')), /sensível/);
  assert.equal(fs.existsSync(nota), false);
});
test('sem a cópia, ou com nota que não é texto, não muda nada', (t) => {
  const a = montar(t, '- Uma\n'), semCopia = criarPreferencias({ vault: a.vault, copia: path.join(a.vault, 'nao-existe', 'x.md') });
  assert.match(aviso(() => semCopia.guardar('Nova')), /cópia/); assert.match(aviso(() => semCopia.esquecer('Uma')), /cópia/);
  assert.equal(a.leia(), '- Uma\n');
  const ruim = Buffer.concat([Buffer.from([0xff, 0x0a]), Buffer.from('- Uma\n')]), b = montar(t, ruim);
  assert.equal(b.p.ler().itens, null);
  assert.match(aviso(() => b.p.guardar('Nova')), /ler a nota/); assert.match(aviso(() => b.p.esquecer('Uma')), /ler a nota/);
  assert.deepEqual(fs.readFileSync(b.nota), ruim);
});
test('sem vault ou sem pasta, avisa e não cria nada', () => {
  assert.deepEqual(criarPreferencias({ vault: '' }).ler(), { configurada: false, itens: null, conflito: false });
  assert.match(aviso(() => criarPreferencias({ vault: '' }).guardar('X')), /vault/);
  const sumiu = path.join(os.tmpdir(), 'vault-que-nao-existe-ultron');
  assert.match(aviso(() => criarPreferencias({ vault: sumiu }).guardar('X')), /pasta pessoal/); assert.equal(fs.existsSync(sumiu), false);
});
test('cópia de conflito do Syncthing é avisada', (t) => {
  const { p, vault } = montar(t, '- Uma\n');
  fs.writeFileSync(path.join(vault, 'pessoal', 'Preferências do Ultron.sync-conflict-20261223-120000-ABCDEFG.md'), '');
  assert.equal(p.ler().conflito, true);
  assert.equal(p.guardar('Nova'), 'Guardei. A nota tem conflito.');
});
test('as respostas cabem na barra', () => {
  for (const [c, f] of [['Guardei:', '.'], ['Eu já sabia:', '.'], ['Esqueci:', '.'], ['Esquecer:', '?']]) assert.ok(comTexto(c, 'palavra '.repeat(15).trim(), f).length <= 43);
  assert.equal(comTexto('Esquecer:', 'Café', '?'), 'Esquecer: Café?');
  const frase = (itens, mais) => fraseDasPreferencias({ configurada: true, itens, conflito: false, ...mais });
  assert.deepEqual([frase([]), frase(['a']), frase(['a', 'b'])], ['Ainda não guardei nada sobre você.', 'Sei uma coisa sobre você.', 'Sei 2 coisas sobre você.']);
  assert.match(fraseDasPreferencias(null), /Não consegui/);
  assert.match(fraseDasPreferencias({ configurada: false, itens: null }), /vault/);
});
