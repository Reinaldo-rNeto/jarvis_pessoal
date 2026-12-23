// Testes dos lembretes: entender o pedido, ler e gravar a nota. Usa um vault temporário. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { entenderLembrete, entenderQuando, quandoSera, fraseDosLembretes } = require('../tela/lembrar');
const { criarLembretes } = require('../lembretes');

const AGORA = new Date(2026, 11, 23, 12, 0, 40).getTime(); // quarta-feira, 12:00:40
const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim(); // igual ao que a tela faz
const entende = (texto, agora = AGORA) => entenderLembrete(texto, semAcento(texto), agora);
// "2026-12-24 15:00 Texto", para comparar de uma vez
const escrito = (r) => { const d = new Date(r.quando), n = (v) => String(v).padStart(2, '0'); return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}:${n(d.getMinutes())} ${r.texto}`; };
const confere = (casos, agora) => { for (const [frase, certo] of Object.entries(casos)) { const r = entende(frase, agora); assert.ok(r && r.quando, `${frase}: ${JSON.stringify(r)}`); assert.equal(escrito(r), certo, frase); } };

test('dia e hora em qualquer ponta da frase', () => confere({
  'me lembra de ligar pro banco amanhã às 15h': '2026-12-24 15:00 Ligar pro banco',
  'Ultron, me lembra amanhã às 15h de ligar pro banco': '2026-12-24 15:00 Ligar pro banco',
  'me lembra amanhã de ligar pro banco às 15:30, por favor': '2026-12-24 15:30 Ligar pro banco',
  'me lembre de ligar pro banco às 15h de amanhã': '2026-12-24 15:00 Ligar pro banco',
  'me lembra que amanhã às 10h eu tenho reunião': '2026-12-24 10:00 Eu tenho reunião',
  'cria um lembrete pra amanhã às 15h: ligar pro banco': '2026-12-24 15:00 Ligar pro banco',
  'lembrete: pagar o boleto do João dia 5': '2027-01-05 09:00 Pagar o boleto do João',
  'me lembra depois de amanhã de comprar pão': '2026-12-25 09:00 Comprar pão',
}));
test('daqui a um tempo', () => confere({
  'me lembra em 20 minutos de tirar o bolo': '2026-12-23 12:20 Tirar o bolo',
  'me lembra de tirar o bolo daqui a meia hora': '2026-12-23 12:30 Tirar o bolo',
  'me lembra de tirar o bolo em uma hora e meia': '2026-12-23 13:30 Tirar o bolo',
  'me lembra de tirar o bolo em 1h30': '2026-12-23 13:30 Tirar o bolo',
  'me lembra em duas horas de sair': '2026-12-23 14:00 Sair',
  'me lembra de renovar daqui a 2 dias às 18h': '2026-12-25 18:00 Renovar',
  'me lembra de renovar em 2 semanas': '2027-01-06 09:00 Renovar',
}));
test('horas do jeito que se fala', () => confere({
  'me lembra de sair às 3': '2026-12-23 15:00 Sair',
  'me lembra de sair às 3 da manhã': '2026-12-24 03:00 Sair',
  'me lembra de sair às três e meia': '2026-12-23 15:30 Sair',
  'me lembra de sair às 8 da noite': '2026-12-23 20:00 Sair',
  'me lembra de sair às 9h': '2026-12-24 09:00 Sair', // já passou hoje: vai para amanhã
  'me lembra de almoçar amanhã ao meio-dia e meia': '2026-12-24 12:30 Almoçar',
  'me lembra de dormir à meia-noite': '2026-12-24 00:00 Dormir',
  'me lembra de correr amanhã às 5 da manhã': '2026-12-24 05:00 Correr',
  'me lembra de correr amanhã de manhã às 5': '2026-12-24 05:00 Correr',
  'me lembra de estudar hoje à noite': '2026-12-23 20:00 Estudar',
}));
test('dias da semana e datas', () => confere({
  'me lembra de treinar na sexta às 18h': '2026-12-25 18:00 Treinar',
  'me lembra de treinar segunda-feira': '2026-12-28 09:00 Treinar',
  'me lembra de treinar quarta': '2026-12-30 09:00 Treinar', // hoje é quarta: vale a próxima
  'me lembra de pagar dia 10/01 às 14h': '2027-01-10 14:00 Pagar',
  'me lembra de pagar em 30/12/2026': '2026-12-30 09:00 Pagar',
  'me lembra de pagar dia 3 de março': '2027-03-03 09:00 Pagar',
  'me lembra de pagar dia 31': '2026-12-31 09:00 Pagar',
}));
test('dia 31 pula o mês que não tem', () => confere({ 'me lembra de pagar dia 31': '2027-03-31 09:00 Pagar' }, new Date(2027, 1, 10).getTime()));
test('o que faz parte do assunto não vira horário', () => {
  assert.deepEqual(entende('me lembra de ver o relatório de amanhã'), { falta: 'quando', texto: 'Ver o relatório de amanhã' });
  assert.deepEqual(entende('me lembra de ligar pro cliente das 15h'), { falta: 'quando', texto: 'Ligar pro cliente das 15h' });
  confere({ 'me lembra de ligar pro cliente das 15h amanhã às 10h': '2026-12-24 10:00 Ligar pro cliente das 15h', 'me lembra de comprar 2 pães amanhã': '2026-12-24 09:00 Comprar 2 pães' });
});
test('quando falta algo, ele pergunta; horário impossível não é gravado', () => {
  assert.deepEqual(entende('me lembra de ligar pro banco'), { falta: 'quando', texto: 'Ligar pro banco' });
  assert.deepEqual(entende('me lembra amanhã às 15h'), { falta: 'texto' });
  assert.deepEqual(entende('me lembra'), { falta: 'texto' });
  for (const t of ['me lembra de sair hoje às 10h', 'me lembra de sair hoje de manhã', 'me lembra de sair hoje', 'me lembra de sair dia 01/01/2020', 'me lembra de sair em 0 minutos']) assert.deepEqual(entende(t), { passou: true, texto: 'Sair' }, t);
  for (const t of ['me lembra de sair dia 31/02', 'me lembra de sair amanhã às 27h']) assert.equal(entende(t).quando, undefined, t);
});
test('a resposta à pergunta precisa ser só um horário', () => {
  assert.equal(escrito({ quando: entenderQuando('amanha as 15h', AGORA).quando, texto: '' }).trim(), '2026-12-24 15:00');
  assert.deepEqual(entenderQuando('hoje as 10h', AGORA), { passou: true });
  for (const t of ['abre o spotify', 'volume em 40', '', 'amanha as 15h ligar']) assert.equal(entenderQuando(t, AGORA), null, t);
});
test('pergunta pela lista, e não rouba os outros pedidos', () => {
  for (const t of ['quais meus lembretes?', 'quais são os meus lembretes', 'lembretes', 'mostra meus lembretes', 'Ultron, tenho algum lembrete?']) assert.deepEqual(entende(t), { lista: 'todos' }, t);
  for (const t of ['lembretes de hoje', 'quais meus lembretes de hoje?', 'tenho lembrete hoje?']) assert.deepEqual(entende(t), { lista: 'hoje' }, t);
  for (const t of ['', 'procura lembretes no segundo cérebro', 'abre o spotify', 'o que tenho hoje?', 'lembranças', 'volume em 40', 'suspende o pc']) assert.equal(entende(t), null, t);
});
test('o dia aparece por extenso', () => {
  const em = (...d) => quandoSera(new Date(...d).getTime(), AGORA);
  assert.deepEqual([em(2026, 11, 23, 15), em(2026, 11, 24, 9), em(2026, 11, 25, 9, 5), em(2027, 0, 4, 9), em(2026, 11, 22, 9)], ['hoje, 15:00', 'amanhã, 09:00', 'sexta, 25/12, 09:05', 'segunda, 04/01/2027, 09:00', 'ontem, 09:00']);
});

const AMANHA = new Date(2026, 11, 24, 15, 0).getTime();
// Um vault de mentira, com a pasta pessoal
function montar(t, conteudo) {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-vault-'));
  t.after(() => fs.rmSync(vault, { recursive: true, force: true }));
  fs.mkdirSync(path.join(vault, 'pessoal'));
  const nota = path.join(vault, 'pessoal', 'Lembretes.md');
  if (conteudo !== undefined) fs.writeFileSync(nota, conteudo);
  return { vault, nota, l: criarLembretes({ vault, agora: () => AGORA }), leia: () => fs.readFileSync(nota, 'utf8') };
}
test('cria a nota na primeira vez e lê de volta', (t) => {
  const { l, leia, vault } = montar(t);
  assert.deepEqual(l.ler(), { configurada: true, itens: [], conflito: false });
  assert.equal(l.guardar({ texto: 'Ligar pro banco', quando: AMANHA }), 'Anotado: amanhã, 15:00. Ligar pro banco.');
  assert.match(leia(), /^---\n[\s\S]+\n---\n[\s\S]+\n- \[ \] 2026-12-24 15:00 Ligar pro banco\n$/);
  assert.deepEqual(l.ler().itens, [{ texto: 'Ligar pro banco', quando: AMANHA }]);
  assert.deepEqual(fs.readdirSync(path.join(vault, 'pessoal')), ['Lembretes.md']);
});
test('só acrescenta no fim: o que você escreveu na nota fica intacto', (t) => {
  for (const antes of ['# Meus\r\n\r\nTexto livre\r\n- [x] 2026-12-23 18:20 Bolo\r\n', '- [ ] 2026-12-24 10:00 Sem quebra no fim']) {
    const { l, leia } = montar(t, antes);
    l.guardar({ texto: 'Novo', quando: AMANHA });
    assert.ok(leia().startsWith(antes)); assert.match(leia().slice(antes.length), /^(\r?\n)?- \[ \] 2026-12-24 15:00 Novo\r?\n$/);
  }
});
test('lê só os abertos, na ordem, e ignora linha estranha', (t) => {
  const { l } = montar(t, ['\uFEFF- [ ] 2026-12-25 08:00 Depois', '- [x] 2026-12-24 08:00 Feito', '- [-] 2026-12-24 08:00 Cancelado', '* [ ] 2026-12-24 9:30 À mão', '  - [ ] 2026-12-24 Só o dia', '- [ ] 2026-02-31 10:00 Data falsa', '- [ ] 2026-12-24 25:00 Hora falsa', '- [ ] sem data', 'texto'].join('\r\n'));
  assert.deepEqual(l.ler().itens.map((i) => i.texto), ['Só o dia', 'À mão', 'Depois']);
  assert.equal(l.ler().itens[0].quando, new Date(2026, 11, 24, 9).getTime());
});
test('pedido repetido não duplica', (t) => {
  const { l, leia } = montar(t);
  l.guardar({ texto: 'Pão', quando: AMANHA });
  assert.match(l.guardar({ texto: 'Pão', quando: AMANHA }), /^Já estava anotado/);
  assert.equal(leia().match(/Pão/g).length, 1);
});
test('cópia de conflito do Syncthing é avisada, e o lembrete é gravado', (t) => {
  const { l, vault } = montar(t, '');
  fs.writeFileSync(path.join(vault, 'pessoal', 'Outra.sync-conflict-20261223-120000-ABCDEFG.md'), '');
  assert.equal(l.ler().conflito, false); // de outra nota, não conta
  fs.writeFileSync(path.join(vault, 'pessoal', 'Lembretes.sync-conflict-20261223-120000-ABCDEFG.md'), '');
  assert.equal(l.ler().conflito, true);
  assert.equal(l.guardar({ texto: 'Pão', quando: AMANHA }), 'Anotado: amanhã, 15:00. A nota tem conflito.');
  assert.equal(l.ler().itens.length, 1);
});
test('concluir e adiar mudam só a linha certa e guardam o jeito da nota', (t) => {
  const item = { texto: 'Pão', quando: new Date(2026, 11, 23, 9).getTime() };
  for (const [antes, feito, adiado] of [
    ['\uFEFFOlá, ção\r\n* [ ] 2026-12-23 Pão\r\n- [ ] 2026-12-23 09:00 Pão\r\nfim', '\uFEFFOlá, ção\r\n* [x] 2026-12-23 Pão\r\n- [ ] 2026-12-23 09:00 Pão\r\nfim', '\uFEFFOlá, ção\r\n* [ ] 2026-12-24 15:00 Pão\r\n- [ ] 2026-12-23 09:00 Pão\r\nfim'],
    ['  - [ ] 2026-12-23 9:00 Pão', '  - [x] 2026-12-23 9:00 Pão', '  - [ ] 2026-12-24 15:00 Pão'],
  ]) {
    const a = montar(t, antes); assert.equal(a.l.concluir(item), true); assert.equal(a.leia(), feito);
    const b = montar(t, antes); assert.equal(b.l.adiar(item, AMANHA), true); assert.equal(b.leia(), adiado);
  }
  const { l, leia } = montar(t, '- [x] 2026-12-23 09:00 Pão\n');
  assert.equal(l.concluir(item), false); assert.equal(l.adiar(item, AMANHA), false); assert.equal(leia(), '- [x] 2026-12-23 09:00 Pão\n');
});
test('nota que não é texto comum não é alterada', (t) => {
  const { l, nota } = montar(t, Buffer.concat([Buffer.from([0xff, 0x0a]), Buffer.from('- [ ] 2026-12-23 09:00 Pão\n')])), antes = fs.readFileSync(nota);
  assert.throws(() => l.concluir({ texto: 'Pão', quando: new Date(2026, 11, 23, 9).getTime() }), (e) => /nota/.test(e.aviso));
  assert.deepEqual(fs.readFileSync(nota), antes);
});
test('sem vault, sem pasta ou com horário vencido, avisa e não cria nada', (t) => {
  const aviso = (l, quando = AMANHA) => { try { l.guardar({ texto: 'X', quando }); } catch (e) { return e.aviso; } return null; };
  assert.deepEqual(criarLembretes({ vault: '' }).ler(), { configurada: false, itens: null, conflito: false });
  assert.match(aviso(criarLembretes({ vault: '' })), /vault/);
  const sumiu = path.join(os.tmpdir(), 'vault-que-nao-existe-ultron'), l = criarLembretes({ vault: sumiu, agora: () => AGORA });
  assert.equal(l.ler().itens, null); assert.match(aviso(l), /pasta pessoal/); assert.equal(fs.existsSync(sumiu), false);
  const { l: certo, nota } = montar(t);
  assert.match(aviso(certo, AGORA - 1), /já passou/); assert.equal(fs.existsSync(nota), false);
});

test('a resposta da lista traz o próximo e conta os atrasados', () => {
  const i = (texto, ...d) => ({ texto, quando: new Date(...d).getTime() }), frase = (itens, qual = 'todos', mais) => fraseDosLembretes({ configurada: true, itens, conflito: false, ...mais }, qual, AGORA);
  const ontem = i('Boleto', 2026, 11, 22, 9), hoje = i('Pão', 2026, 11, 23, 15), amanha = i('Ligar pro banco', 2026, 11, 24, 15);
  assert.equal(frase([]), 'Nenhum lembrete aberto.');
  assert.equal(frase([amanha]), 'Amanhã, 15:00. Ligar pro banco.');
  assert.equal(frase([hoje, amanha]), '2 lembretes. Hoje, 15:00. Pão.');
  assert.equal(frase([ontem, hoje]), '2 lembretes, 1 atrasado. Hoje, 15:00. Pão.');
  assert.equal(frase([ontem]), 'Atrasado: ontem, 09:00. Boleto.');
  assert.equal(frase([amanha], 'hoje'), 'Nenhum lembrete para hoje.');
  assert.equal(frase([ontem, hoje, amanha], 'hoje'), 'Hoje, 15:00. Pão.');
  assert.equal(frase([amanha], 'todos', { conflito: true }), 'Nota com conflito. Amanhã, 15:00. Ligar pr…');
  // Por mais longa que fique, a resposta cabe na barra e mantém o dia e a hora
  const longe = i('Comprar material de escritório', 2027, 0, 4, 15), muitos = [...Array(12).fill(ontem), longe];
  for (const mais of [{}, { conflito: true }]) { const f = frase(muitos, 'todos', mais); assert.ok(f.length <= 43 && /04\/01\/2027, 15:00\. Comp/.test(f), f); }
  assert.equal(fraseDosLembretes({ configurada: false, itens: null }, 'todos', AGORA), 'Falta o campo vault no config.json.');
  assert.equal(fraseDosLembretes(null, 'todos', AGORA), 'Não consegui ler a nota dos lembretes.');
});
