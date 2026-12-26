// Testes do texto que espera a voz: o segurar.js sozinho e junto do conversa.js e do tela.js de verdade. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const segurar = require('../tela/segurar');

// Relógio de mentira: "vencer" faz o prazo acabar
function montar() {
  const r = { vistos: [], prazos: [] };
  r.s = segurar.criar({ mostrar: (t) => r.vistos.push(t), agendar: (fn, ms) => r.prazos.push({ fn, ms }) - 1, cancelar: (i) => { if (i !== null) r.prazos[i].fn = () => {}; } });
  r.vencer = () => r.prazos.at(-1).fn();
  return r;
}

test('segura até soltar, e mostra uma vez só', () => {
  const r = montar();
  r.s.guardar('Oi.'); assert.deepEqual([r.vistos, r.s.ativo()], [[], true]);
  r.s.soltar(); r.s.soltar(); r.vencer();
  assert.deepEqual([r.vistos, r.s.ativo()], [['Oi.'], false]);
});
test('passou de 1,5 s, o texto aparece sem a voz', () => {
  const r = montar();
  r.s.guardar('Oi.'); assert.equal(r.prazos[0].ms, 1500);
  r.vencer(); assert.deepEqual(r.vistos, ['Oi.']);
});
test('texto que chega aos poucos não recomeça o prazo', () => {
  const r = montar();
  r.s.guardar('A luz'); r.s.guardar('A luz azul');
  assert.equal(r.prazos.length, 1);
  r.vencer(); assert.deepEqual(r.vistos, ['A luz azul']);
});
test('desistir joga fora, e o próximo tem o próprio prazo', () => {
  const r = montar();
  r.s.guardar('Velho.'); r.s.desistir(); r.prazos[0].fn(); r.s.soltar();
  assert.deepEqual(r.vistos, []);
  r.s.guardar('Novo.'); r.vencer(); assert.deepEqual(r.vistos, ['Novo.']);
});

// ---- Com a tela: roda o conversa.js e o pedaço de estados do tela.js de verdade, com o HTML e o processo principal de mentira ----
const ler = (nome) => fs.readFileSync(path.join(__dirname, '..', 'tela', nome), 'utf8');
function tela({ pronta = true, janela = 'barra' } = {}) {
  let receber; const mandadas = [], prazos = [], itens = {};
  const item = (s) => (itens[s] ||= { textContent: '', classList: { toggle() {} }, setAttribute() {} });
  const codigo = ler('tela.js'), estados = codigo.slice(codigo.indexOf('const NOMES'), codigo.indexOf('// ---- Modo bruto'));
  const ctx = vm.createContext({
    $: item, corpo: item('corpo'), raiz: { style: { setProperty() {} }, classList: { toggle() {} } }, area: null, ocupado: false,
    ult: { estado: 'dormindo', bruto: false, voz: null }, largar: () => null, mostrarAviso() {}, document: { querySelectorAll: () => [], querySelector: item, activeElement: null }, apresentado: true, avisarCom: (texto) => { itens.oferta = texto; ctx.ult.estado = 'confirmar'; }, lembrarOuvido() {}, respostaInteira() {}, // a do listar.js: aqui não há lista
   
    setTimeout: (fn, ms) => prazos.push({ fn, ms }), clearTimeout: (i) => { if (i) prazos[i - 1].fn = () => {}; },
    window: { ultron: { aoVoz: (fn) => { receber = fn; }, mudarAjuste: async (...m) => mandadas.push(['ajuste', ...m]), falar: (id, texto, _modo, _comum, chamado) => mandadas.push(['falar', id, texto, ...(chamado ? ['chamado'] : [])]), calar: (id) => mandadas.push(['calar', id]), perguntar: async (id) => { mandadas.push(['pedir', id]); return true; }, responder: async () => {}, estado: (e) => mandadas.push(['estado', e]) } },
  });
  vm.runInContext(`${ler('segurar.js')}\n${ler('chamar.js')}\n${estados}\n${ler('conversa.js')}\nvoz.pronta = ${pronta}; janela = '${janela}';`, ctx);
  const js = (c) => vm.runInContext(c, ctx);
  return { js, mandadas, prazos, itens, texto: () => itens['#txt'].textContent, estado: () => js('ult.estado'), chega: (m) => receber({ id: js('voz.vez'), ...m }),
    vencer: (ms) => prazos.filter((p) => p.ms === ms).forEach((p) => p.fn()) };
}

test('resposta pronta: o texto espera o primeiro som', () => {
  const t = tela();
  t.js("falar('Volume em 30%.', true)");
  assert.deepEqual([t.estado(), t.texto()], ['preparando', 'Um instante.']);
  t.chega({ tipo: 'volume', valor: .4 });
  assert.deepEqual([t.estado(), t.texto(), t.js('ult.voz')], ['falando', 'Volume em 30%.', .4]);
});
test('voz lenta: o texto aparece no prazo e ela ainda pode falar', () => {
  const t = tela();
  t.js("falar('Oi.')"); t.vencer(1500);
  assert.deepEqual([t.estado(), t.texto(), t.js('voz.ativa')], ['falando', 'Oi.', true]);
  t.chega({ tipo: 'volume', valor: .4 }); assert.equal(t.js('ult.voz'), .4);
});
test('voz que falhou ou caiu: o texto aparece logo e a tela descansa depois', () => {
  for (const m of [{ tipo: 'acabou' }, { tipo: 'caiu' }]) {
    const t = tela();
    t.js("falar('Oi.')"); t.chega(m);
    assert.deepEqual([t.estado(), t.texto(), t.js('voz.ativa')], ['falando', 'Oi.', false], m.tipo);
    t.vencer(6000); assert.ok(t.estado() === 'dormindo' || t.prazos.some((p) => p.ms > 5000), m.tipo);
  }
});
test('sem voz, ou escondido, nada espera', () => {
  for (const o of [{ pronta: false }, { janela: 'escondido' }]) {
    const t = tela(o);
    t.js("falar('Oi.')"); assert.deepEqual([t.estado(), t.texto()], ['falando', 'Oi.']);
  }
});
test('erro e pergunta de confirmação aparecem na hora, e também são falados', () => {
  const t = tela();
  t.js("falarJa('Não consegui.')");
  assert.deepEqual([t.estado(), t.texto(), t.mandadas.at(-1)[2]], ['falando', 'Não consegui.', 'Não consegui.']);
  t.js("ir('confirmar', 'Bloquear a tela?'); dizerEmVoz('Bloquear a tela?', false)");
  assert.deepEqual([t.estado(), t.texto()], ['confirmar', 'Bloquear a tela?']);
  t.chega({ tipo: 'volume', valor: .4 }); assert.equal(t.estado(), 'confirmar');
});
test('resposta da IA: junta o que chega e mostra tudo no primeiro som; o resto aparece direto', async () => {
  const t = tela();
  await t.js("perguntarAoCerebro('por que o céu é azul?')");
  assert.equal(t.estado(), 'pensando');
  t.chega({ tipo: 'origem', valor: 'nuvem' }); t.chega({ tipo: 'texto', valor: 'A luz ' }); t.chega({ tipo: 'texto', valor: 'azul.' });
  assert.deepEqual([t.estado(), t.texto()], ['preparando', 'Um instante.']);
  t.chega({ tipo: 'volume', valor: .4 }); assert.deepEqual([t.estado(), t.texto()], ['falando', 'A luz azul.']);
  t.chega({ tipo: 'texto', valor: ' Só isso.' }); assert.equal(t.texto(), 'A luz azul. Só isso.');
});
test('a nuvem caiu com o texto seguro: o pedaço velho não aparece', async () => {
  const t = tela();
  await t.js("perguntarAoCerebro('oi')");
  t.chega({ tipo: 'texto', valor: 'Pela met' }); t.chega({ tipo: 'origem', valor: 'local' }); t.vencer(1500);
  assert.equal(t.estado(), 'pensando');
  t.chega({ tipo: 'texto', valor: 'Inteira.' }); t.chega({ tipo: 'volume', valor: .4 }); assert.equal(t.texto(), 'Inteira.');
});
test('aviso de erro do cérebro não espera a voz', async () => {
  const t = tela();
  await t.js("perguntarAoCerebro('oi')");
  t.chega({ tipo: 'aviso', valor: 'O modelo do PC não respondeu.', falado: true });
  assert.deepEqual([t.estado(), t.texto()], ['falando', 'O modelo do PC não respondeu.']);
});
test('Esc ou outro pedido durante a espera: o texto velho não volta', () => {
  for (const c of ["ir('dormindo')", 'interromper()', "falar('Novo.')"]) {
    const t = tela();
    t.js("falar('Velho.')"); const antiga = t.js('voz.vez'); t.js(c);
    t.chega({ tipo: 'volume', id: antiga, valor: .4 }); t.vencer(1500);
    assert.notEqual(t.texto(), 'Velho.', c);
    assert.ok(t.mandadas.some(([tipo]) => tipo === 'calar'), c);
  }
});
test('mostrar o texto não cancela o sumiço já marcado da barra', () => {
  const t = tela();
  t.js("falar('Abrindo o Spotify.', true); sumirDepois(4500)");
  t.chega({ tipo: 'volume', valor: .4 }); t.chega({ tipo: 'acabou' }); t.vencer(4500);
  assert.deepEqual(t.mandadas.at(-1), ['estado', 'escondido']);
});

// ---- Só o nome, a conversa e a oferta ----
test('só o nome: diz "Oi?" junto com o texto e depois ouve, até acabar o tempo', () => {
  const t = tela();
  t.js('esperarConversa(20)');
  t.chega({ tipo: 'chamou', conversa: false, desceu: true }); assert.equal(t.estado(), 'ouvindo');
  t.chega({ tipo: 'pediu', valor: '', contexto: '', certo: true, so_nome: true });
  const [tipo, , frase, marca] = t.mandadas.at(-1);
  assert.deepEqual([tipo, marca, t.estado(), t.texto()], ['falar', 'chamado', 'preparando', 'Um instante.']); assert.ok(['Oi?', 'Estou aqui.'].includes(frase));
  t.chega({ tipo: 'volume', valor: .4 }); assert.deepEqual([t.estado(), t.texto()], ['falando', frase]);
  t.chega({ tipo: 'acabou' }); assert.equal(t.estado(), 'ouvindo');
  assert.ok(!t.mandadas.some(([m]) => m === 'calar')); // calar fecharia a escuta
  t.chega({ tipo: 'desistiu' }); assert.equal(t.estado(), 'dormindo');
  t.vencer(300); assert.deepEqual(t.mandadas.at(-1), ['estado', 'escondido']);
});
test('citou o nome ou já voltou a falar: ele não responde', () => {
  const t = tela();
  t.chega({ tipo: 'pediu', valor: '', contexto: '', certo: true });
  assert.deepEqual([t.estado(), t.mandadas], ['ouvindo', []]);
});
test('depois da resposta, a barra espera a conversa e some quando ela acaba', () => {
  const t = tela();
  t.js("esperarConversa(30); desceuSozinha = true; voz.conversa = true; ir('dormindo')");
  assert.equal(t.prazos.at(-1).ms, 32000);
  t.chega({ tipo: 'desistiu' }); t.vencer(300); assert.deepEqual(t.mandadas.at(-1), ['estado', 'escondido']);
});
test('se você clicou no campo durante a conversa, a barra não some', () => {
  const t = tela();
  t.js("esperarConversa(20); desceuSozinha = true; voz.conversa = true; ir('dormindo'); ficar()");
  t.chega({ tipo: 'desistiu' }); t.vencer(300); t.vencer(22000); assert.deepEqual(t.mandadas, []);
});
test('a escuta fechou no meio: a tela não fica presa em "ouvindo"', () => {
  const t = tela();
  t.js("ir('ouvindo')"); t.chega({ tipo: 'caiu' }); assert.equal(t.estado(), 'dormindo');
});
test('oferece o "Ouvindo sempre" uma vez, e só quando cabe', () => {
  const t = tela();
  t.js('oferecerEscuta()'); assert.equal(t.itens.oferta, undefined); // o processo principal disse que não cabe
  for (const c of ["voz.sempre = true", "janela = 'escondido'", "ult.estado = 'falando'", 'voz.pronta = false']) { const o = tela(); o.js(`voz.oferecer = true; ${c}; oferecerEscuta()`); assert.equal(o.itens.oferta, undefined, c); }
  t.js('voz.oferecer = true; oferecerEscuta()'); assert.match(t.itens.oferta, /pelo nome/);
  assert.deepEqual(t.mandadas, [['ajuste', 'oferecido', true]]); // só anota que ofereceu: não liga nada
  delete t.itens.oferta; t.js("ult.estado = 'dormindo'; oferecerEscuta()"); assert.equal(t.itens.oferta, undefined);
});
