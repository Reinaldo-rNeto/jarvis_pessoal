// Testes dos ajustes, do início com o Windows e das conexões. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { criarAjustes, criarInicio, CONVERSAS } = require('../ajustes');
const { criarConexoes } = require('../conexoes');

const DIA = 864e5, AGORA = new Date(2026, 11, 24, 12).getTime();
function pastaTemporaria(t) { const p = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-ajustes-')); t.after(() => fs.rmSync(p, { recursive: true, force: true })); return p; }

test('sem arquivo vale o padrão, e a escolha sobrevive a reiniciar', (t) => {
  const arquivo = path.join(pastaTemporaria(t), 'ajustes.json'), a = criarAjustes({ arquivo });
  assert.deepEqual(a.ler(), { microfone: '', leve: false, conversa: 20, apresentado: false, oferecido: false });
  assert.equal(a.mudar('microfone', 'Headset'), true); assert.equal(a.mudar('leve', true), true);
  assert.deepEqual(criarAjustes({ arquivo }).ler(), { microfone: 'Headset', leve: true, conversa: 20, apresentado: false, oferecido: false });
});
test('nome fora da lista ou valor errado não muda nada', (t) => {
  const a = criarAjustes({ arquivo: path.join(pastaTemporaria(t), 'ajustes.json') });
  for (const [nome, valor] of [['modoReal', true], ['constructor', true], ['__proto__', {}], ['leve', 'sim'], ['leve', 1], ['conversa', 10], ['conversa', '20'], ['conversa', null], ['microfone', 5], ['microfone', 'x'.repeat(201)], ['microfone', 'a\nb'], [null, true]]) assert.equal(a.mudar(nome, valor), false, String(nome));
  assert.deepEqual(a.ler(), { microfone: '', leve: false, conversa: 20, apresentado: false, oferecido: false });
});
test('arquivo estragado ou com campo errado: vale o padrão só do que está errado', (t) => {
  const arquivo = path.join(pastaTemporaria(t), 'ajustes.json');
  fs.writeFileSync(arquivo, '{quebrado'); assert.equal(criarAjustes({ arquivo }).ler().leve, false);
  fs.writeFileSync(arquivo, 'null'); assert.equal(criarAjustes({ arquivo }).ler().leve, false);
  fs.writeFileSync(arquivo, '{"leve":true,"microfone":7,"outro":1}');
  assert.deepEqual(criarAjustes({ arquivo }).ler(), { microfone: '', leve: true, conversa: 20, apresentado: false, oferecido: false });
});
test('sem conseguir gravar, avisa e fica como estava', (t) => {
  const a = criarAjustes({ arquivo: path.join(pastaTemporaria(t), 'nao-existe', 'ajustes.json'), anotar() {} });
  assert.equal(a.mudar('leve', true), false);
  assert.equal(a.ler().leve, false);
});

test('iniciar com o Windows: lê e grava sempre com o mesmo comando', () => {
  const pedidos = []; let ligado = false;
  const app = { getLoginItemSettings: (o) => { pedidos.push(o); return { openAtLogin: ligado, executableWillLaunchAtLogin: ligado }; }, setLoginItemSettings: (o) => { pedidos.push(o); ligado = o.openAtLogin; } };
  const inicio = criarInicio({ app, programa: 'C:\\e\\electron.exe', pasta: 'C:\\Meus Projetos\\janela' });
  assert.equal(inicio.ligado(), false);
  assert.equal(inicio.mudar(true), true); assert.equal(inicio.ligado(), true);
  assert.equal(inicio.mudar(false), true); assert.equal(inicio.ligado(), false);
  assert.ok(pedidos.filter((o) => 'openAtLogin' in o).every((o) => o.path === 'C:\\e\\electron.exe' && o.args.join(' ') === '"C:\\Meus Projetos\\janela" --escondido')); // aspas: a pasta tem espaço
});
// O Windows de mentira guarda um comando só, como o de verdade
function windows(comando, permitido = true) {
  const w = { comando, app: { getLoginItemSettings: (o) => { const seu = w.comando === o.args.join(' '); return { openAtLogin: seu, executableWillLaunchAtLogin: seu && permitido }; }, setLoginItemSettings: (o) => { w.comando = o.openAtLogin ? o.args.join(' ') : null; } } };
  return w;
}
test('quem já abria com o Windows passa a abrir escondido, e só quem já abria', () => {
  for (const [antes, permitido, depois] of [['"j"', true, '"j" --escondido'], ['"j" --escondido', true, '"j" --escondido'], [null, true, null], ['"j"', false, '"j"']]) {
    const w = windows(antes, permitido), inicio = criarInicio({ app: w.app, programa: 'x', pasta: 'j' });
    inicio.atualizar(); assert.equal(w.comando, depois, String(antes));
  }
  const w = windows('"j"'), inicio = criarInicio({ app: w.app, programa: 'x', pasta: 'j' });
  assert.equal(inicio.ligado(), true); assert.equal(inicio.mudar(false), true); assert.equal(w.comando, null);
});
test('o tempo da conversa: 8, 20 ou 30, e o mesmo padrão do nome.py', (t) => {
  const a = criarAjustes({ arquivo: path.join(pastaTemporaria(t), 'ajustes.json') });
  assert.deepEqual(CONVERSAS, [8, 20, 30]);
  for (const v of CONVERSAS) { assert.equal(a.mudar('conversa', v), true); assert.equal(a.ler().conversa, v); }
  assert.match(fs.readFileSync(path.join(__dirname, '..', '..', 'voz', 'nome.py'), 'utf8'), /^CONVERSA = 20 /m);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'tela', 'ajustar.js'), 'utf8'), /for \(const v of \[8, 20, 30\]\)/); // a tela oferece os mesmos
});
test('desligado no Gerenciador de Tarefas conta como desligado, e falha vira false', () => {
  assert.equal(criarInicio({ app: { getLoginItemSettings: () => ({ openAtLogin: true, executableWillLaunchAtLogin: false }) }, programa: 'x', pasta: 'y' }).ligado(), false);
  const quebrado = criarInicio({ app: { getLoginItemSettings() { throw new Error('x'); }, setLoginItemSettings() { throw new Error('x'); } }, programa: 'x', pasta: 'y', anotar() {} });
  assert.equal(quebrado.ligado(), false); assert.equal(quebrado.mudar(true), false);
});

const conexoes = (situacao, mais = {}) => criarConexoes({ config: { agenda: 'https://segredo', vault: 'C:\\vault', voz: true }, gmail: { situacao: async () => situacao }, vozPronta: () => true, existe: () => true, agora: () => AGORA, anotar() {}, ...mais });
const doGmail = async (s) => (await conexoes(s).ler())[0];
test('conexões: o que está ligado e o que falta, sem entregar endereço nem caminho', async () => {
  const certas = await conexoes({ ligado: true, vence: null }).ler();
  assert.deepEqual(certas.map((c) => [c.nome, c.estado]), [['Gmail', 'ok'], ['Google Agenda', 'ok'], ['Notas do vault', 'ok'], ['Voz', 'ok']]);
  const faltam = await conexoes({ ligado: false, vence: null }, { config: { agenda: '', vault: '', voz: false }, vozPronta: () => false }).ler();
  assert.deepEqual(faltam.map((c) => c.estado), ['falta', 'falta', 'falta', 'falta']);
  assert.equal(/segredo|C:\\/.test(JSON.stringify([...certas, ...faltam])), false);
});
test('Gmail: avisa do vencimento a partir de 2 dias antes', async () => {
  assert.deepEqual(await doGmail({ ligado: true, vence: AGORA + 5 * DIA }), { nome: 'Gmail', estado: 'ok', texto: 'Conectado, só leitura. O login vence em 29/12.' });
  assert.equal((await doGmail({ ligado: true, vence: AGORA + 1.5 * DIA })).estado, 'atencao');
  assert.match((await doGmail({ ligado: true, vence: AGORA - 1 })).texto, /venceu/);
  assert.match((await doGmail({ ligado: false, vencido: true, vence: null })).texto, /venceu/);
});
test('Gmail: o aviso da bandeja sai uma vez por dia, e só quando precisa', async () => {
  let agora = AGORA; const com = (s) => conexoes(s, { agora: () => agora });
  assert.equal(await com({ ligado: true, vence: AGORA + 5 * DIA }).avisoDoGmail(), null);
  assert.equal(await com({ ligado: false, vence: null }).avisoDoGmail(), null); // nunca conectou: não incomoda
  const perto = com({ ligado: true, vence: AGORA + 1.5 * DIA });
  assert.match(await perto.avisoDoGmail(), /vence em 26\/12.*gmail\.js conectar/);
  assert.equal(await perto.avisoDoGmail(), null);
  agora += DIA; assert.match(await perto.avisoDoGmail(), /vence/);
});
test('Gmail: cofre com defeito não derruba a lista', async () => {
  const [g] = await criarConexoes({ config: {}, gmail: { situacao: async () => { throw new Error('x'); } }, vozPronta: () => false, existe: () => false, anotar() {} }).ler();
  assert.deepEqual([g.nome, g.estado], ['Gmail', 'atencao']);
});
