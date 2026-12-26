// Testes do canal com o serviço de voz, sem Python e sem som. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { criarVoz } = require('../voz');

const MIN = 60000;
// Um serviço de mentira, com processo, relógio e espera controlados pelo teste
function preparar(t, { instalada = true } = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-voz-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const python = path.join(pasta, 'python.exe'), script = path.join(pasta, 'servico.py');
  if (instalada) for (const f of [python, script]) fs.writeFileSync(f, '');
  const r = { hora: 0, abertos: [], recebidas: [], esperas: [] };
  const iniciar = (programa, args, opcoes) => {
    const f = Object.assign(new EventEmitter(), { programa, args, opcoes, stdin: new PassThrough(), stdout: new PassThrough(), morto: false, kill() { this.morto = true; } });
    r.abertos.push(f);
    return f;
  };
  r.voz = criarVoz({ python, script, iniciar, agora: () => r.hora, receber: (m) => r.recebidas.push(m), agendar: (fn, ms) => { r.esperas.push([fn, ms]); }, esperaFiltro: 40 });
  r.diz = async (texto) => { r.abertos.at(-1).stdout.write(texto + '\n'); await new Promise(setImmediate); };
  r.escrito = () => { let tudo = '', p; while ((p = r.abertos.at(-1).stdin.read()) !== null) tudo += p; return tudo.split('\n').filter(Boolean).map((l) => JSON.parse(l)); };
  return r;
}

test('abre o Python da pasta voz, sem janela preta e sem shell', (t) => {
  const { voz, abertos } = preparar(t);
  voz.ligar(); voz.ligar();
  assert.equal(abertos.length, 1);
  assert.equal(abertos[0].opcoes.windowsHide, true);
  assert.ok(!abertos[0].opcoes.shell);
});

test('sem a pasta voz instalada, não liga e diz que não mandou', (t) => {
  const { voz, abertos } = preparar(t, { instalada: false });
  voz.ligar();
  assert.equal(abertos.length, 0);
  assert.equal(voz.mandar('pedir', 1, 'oi', 'normal'), false);
});

test('manda só o formato combinado', (t) => {
  const { voz, escrito } = preparar(t);
  voz.ligar();
  assert.equal(voz.mandar('pedir', 1, 'linha\nquebrada', 'outro', true), true);
  voz.mandar('falar', 2, 'Oi.', 'bruto', 'sim'); // "sim" não é true: fica na voz do PC
  voz.mandar('calar', 3);
  assert.deepEqual(escrito(), [{ tipo: 'pedir', id: 1, texto: 'linha\nquebrada', modo: 'normal' }, { tipo: 'falar', id: 2, texto: 'Oi.', modo: 'bruto', comum: false }, { tipo: 'calar', id: 3 }]);
  voz.mandar('ouvir', 5, 'sobra'); voz.mandar('parar', 5);
  assert.deepEqual(escrito(), [{ tipo: 'ouvir', id: 5 }, { tipo: 'parar', id: 5 }]);
  voz.mandar('ouvir', 6, ['Docker', 5, 'Jira']); voz.mandar('ouvir', 7, []); // as palavras corrigidas vão como dica
  assert.deepEqual(escrito(), [{ tipo: 'ouvir', id: 6, dicas: ['Docker', 'Jira'] }, { tipo: 'ouvir', id: 7 }]);
  voz.mandar('pedir', 8, 'oi', 'normal', false, 'curto'); voz.mandar('pedir', 9, 'oi', 'normal', false, 'pirata'); voz.mandar('falar', 10, 'Oi.', 'normal', true, 'curto'); // só estilo da lista, e só na pergunta
  assert.deepEqual(escrito(), [{ tipo: 'pedir', id: 8, texto: 'oi', modo: 'normal', estilo: 'curto' }, { tipo: 'pedir', id: 9, texto: 'oi', modo: 'normal' }, { tipo: 'falar', id: 10, texto: 'Oi.', modo: 'normal', comum: true }]);
  voz.mandar('microfones', 0); voz.mandar('microfone', 0, 'Headset'); voz.mandar('microfone', 0, 7); // fora do formato: o padrão do Windows
  assert.deepEqual(escrito(), [{ tipo: 'microfones', id: 0 }, { tipo: 'microfone', id: 0, nome: 'Headset' }, { tipo: 'microfone', id: 0, nome: '' }]);
  voz.mandar('vigiar', 0, ['Docker', 5], true); voz.mandar('vigiar', 0, [], 'sim'); // só true liga
  assert.deepEqual(escrito(), [{ tipo: 'vigiar', id: 0, ligado: true, dicas: ['Docker'] }, { tipo: 'vigiar', id: 0, ligado: false }]);
  voz.mandar('vigiar', 0, [], true, 30); voz.mandar('falar', 11, 'Oi?', 'normal', true, true); // os segundos de conversa e o "Oi?" a quem só chamou
  assert.deepEqual(escrito(), [{ tipo: 'vigiar', id: 0, ligado: true, conversa: 30 }, { tipo: 'falar', id: 11, texto: 'Oi?', modo: 'normal', comum: true, chamado: true }]);
  assert.equal(voz.mandar('ouvir', '5'), false);
  for (const [id, texto] of [['1', 'oi'], [1.5, 'oi'], [1, ''], [1, '  '], [1, { a: 1 }], [1, undefined]]) assert.equal(voz.mandar('pedir', id, texto), false);
  voz.mandar('pedir', 4, 'a'.repeat(9000));
  assert.equal(escrito()[0].texto.length, 2000);
});

test('entrega o que o serviço diz e ignora o resto', async (t) => {
  const { voz, diz, recebidas } = preparar(t);
  voz.ligar();
  assert.equal(voz.pronta(), false);
  await diz('{"tipo":"pronto"}');
  assert.equal(voz.pronta(), true);
  for (const lixo of ['um print perdido', 'null', '[]', '{"tipo":"outro"}', '{"tipo":"caiu"}']) await diz(lixo);
  await diz('{"tipo":"texto","id":1,"valor":"Ol\\u00e1."}');
  assert.deepEqual(recebidas, [{ tipo: 'pronto' }, { tipo: 'texto', id: 1, valor: 'Olá.' }]);
});

test('as matérias só vão junto de uma pergunta', (t) => {
  const { voz, escrito } = preparar(t);
  voz.ligar();
  voz.mandar('pedir', 1, 'oi', 'normal', false, null, 'Matéria 1.'); voz.mandar('pedir', 2, 'oi', 'normal', false, null, ''); voz.mandar('falar', 3, 'Oi.', 'normal', true, null, 'Matéria 1.');
  assert.deepEqual(escrito().map((m) => m.externo), ['Matéria 1.', undefined, undefined]);
});
test('o filtro diz se um assunto pode sair; sem resposta, não pode', async (t) => {
  const { voz, diz, escrito, recebidas, abertos } = preparar(t);
  assert.equal(await voz.conferir('Nvidia'), null); // desligada
  voz.ligar();
  const um = voz.conferir('Nvidia'), dois = voz.conferir('febre');
  assert.deepEqual(escrito(), [{ tipo: 'conferir', id: 1, texto: 'Nvidia' }, { tipo: 'conferir', id: 2, texto: 'febre' }]);
  await diz('{"tipo":"conferido","id":2,"motivo":"saúde"}'); await diz('{"tipo":"conferido","id":1,"motivo":null}'); await diz('{"tipo":"conferido","id":99,"motivo":null}');
  assert.deepEqual([await um, await dois], [{ motivo: null }, { motivo: 'saúde' }]);
  assert.deepEqual(recebidas, []); // é assunto do processo principal: não chega à tela
  const torta = voz.conferir('x'); await diz('{"tipo":"conferido","id":3}');
  assert.deepEqual(await torta, { motivo: 'undefined' }); // sem um "null" claro, barra
  assert.equal(await voz.conferir('demora'), null);
  for (const ruim of ['', ' ', undefined, ['a']]) assert.equal(await voz.conferir(ruim), null);
  const caindo = voz.conferir('Nvidia'); abertos[0].emit('exit', 1);
  assert.equal(await caindo, null);
});

test('se cair, avisa a tela uma vez e religa com espera crescente', async (t) => {
  const r = preparar(t);
  r.voz.ligar();
  await r.diz('{"tipo":"pronto"}');
  r.abertos[0].emit('error', new Error('x')); r.abertos[0].emit('exit', 1);
  assert.deepEqual(r.recebidas.at(-1), { tipo: 'caiu' });
  assert.equal(r.esperas.length, 1);
  assert.equal(r.voz.pronta(), false);
  assert.equal(r.voz.mandar('calar', 1), false);
  for (let i = 0; i < 5; i++) { r.esperas.at(-1)[0](); r.abertos.at(-1).emit('exit', 1); }
  assert.deepEqual(r.esperas.map(([, ms]) => ms / MIN), [1, 2, 4, 8, 10, 10]);
  r.esperas.at(-1)[0](); r.hora += 11 * MIN; r.abertos.at(-1).emit('exit', 1); // rodou bem: a espera volta ao começo
  assert.equal(r.esperas.at(-1)[1], MIN);
});

test('ao fechar o Ultron, encerra e não religa', (t) => {
  const { voz, abertos, esperas, recebidas } = preparar(t);
  voz.ligar(); voz.parar();
  assert.equal(abertos[0].morto, true);
  abertos[0].emit('exit', 0);
  assert.deepEqual([esperas.length, recebidas.length], [0, 0]);
  voz.ligar();
  assert.equal(abertos.length, 1);
});
