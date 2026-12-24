// Testes das rotinas: o cadastro, a frase que chama e a execução dos passos. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { criarAcoes, passoCerto } = require('../acoes');
const { lerConfig } = require('../regras');
const { entenderRotina } = require('../tela/entender');

const PROGRAMAS = { spotify: { nome: 'Spotify', caminho: 'C:/Apps/Spotify.exe' }, obsidian: { nome: 'Obsidian', caminho: 'C:/Apps/Obsidian.exe' } };
const ABRE = { acao: 'abrir_programa', programa: 'spotify' }, VOLUME = { acao: 'volume_definir', nivel: 20 };
const ESTUDO = { nome: 'Modo estudo', frases: ['modo estudo', 'Hora de estudar!'], passos: [{ acao: 'abrir_programa', programa: 'obsidian' }, VOLUME] };

// Lê um config.json de verdade, numa pasta temporária
function lerRotinas(t, rotinas) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const arq = path.join(pasta, 'config.json');
  fs.writeFileSync(arq, JSON.stringify({ programas: PROGRAMAS, rotinas }));
  return lerConfig(arq);
}

test('config: a rotina certa entra, sem aviso', (t) => {
  const c = lerRotinas(t, { estudo: ESTUDO });
  assert.equal(c.aviso, '');
  assert.deepEqual(c.rotinas, { estudo: ESTUDO });
});
test('config: sem o campo, não há rotina nem aviso', (t) => {
  const c = lerRotinas(t, undefined);
  assert.deepEqual([c.rotinas, c.aviso], [{}, '']);
});
test('config: rotina errada fica de fora, vira aviso, e as outras valem', (t) => {
  const ruins = [null, 'x', { ...ESTUDO, nome: '' }, { ...ESTUDO, nome: 'x'.repeat(31) }, { ...ESTUDO, frases: [] }, { ...ESTUDO, frases: 'modo estudo' }, { ...ESTUDO, frases: ['!?'] },
    { ...ESTUDO, passos: [] }, { ...ESTUDO, passos: 'x' }, { ...ESTUDO, passos: Array(11).fill(VOLUME) }, { ...ESTUDO, passos: [VOLUME, null] },
    { ...ESTUDO, passos: [{ acao: 'abrir_programa', programa: 'photoshop' }] }, { ...ESTUDO, passos: [{ ...VOLUME, nivel: 101 }] }, { ...ESTUDO, passos: [{ ...VOLUME, extra: 1 }] }];
  for (const ruim of ruins) {
    const c = lerRotinas(t, { ruim, boa: { nome: 'Boa', frases: ['modo bom'], passos: [VOLUME] } });
    assert.deepEqual(Object.keys(c.rotinas), ['boa'], JSON.stringify(ruim));
    assert.match(c.aviso, /rotinas\.ruim/, JSON.stringify(ruim));
  }
});
test('config: a mesma frase em duas rotinas vale só para a primeira', (t) => {
  const c = lerRotinas(t, { estudo: ESTUDO, outra: { ...ESTUDO, nome: 'Outra', frases: ['HORA DE ESTUDAR'] } });
  assert.deepEqual(Object.keys(c.rotinas), ['estudo']);
  assert.match(c.aviso, /rotinas\.outra/);
});
test('rotina não aceita o que pede confirmação, lembrete, outra rotina nem ação inventada', () => {
  const cadastro = { programas: PROGRAMAS, pastas: {}, sites: {}, rotinas: { estudo: ESTUDO } };
  assert.equal(passoCerto(ABRE, cadastro), true);
  for (const passo of [{ acao: 'fechar_programa', programa: 'spotify' }, { acao: 'bloquear_tela' }, { acao: 'suspender' }, { acao: 'rodar_rotina', rotina: 'estudo' },
    { acao: 'anotar_lembrete', texto: 'x', quando: 1798135200000 }, { acao: 'constructor' }, { acao: 'cmd' }, {}, [], null]) assert.equal(passoCerto(passo, cadastro), false, JSON.stringify(passo));
});

const LISTA = [{ id: 'estudo', nome: 'Modo estudo', frases: ['modo estudo', 'Hora de estudar!'] }, { id: 'musica', nome: 'Música', frases: ['bom dia'] }];
test('a frase cadastrada ou o nome chamam a rotina', () => {
  for (const t of ['modo estudo', 'ultron, modo estudo', 'hora de estudar', 'hora de estudar por favor', 'ativa o modo estudo', 'roda a rotina modo estudo']) assert.equal(entenderRotina(t, LISTA), 'estudo', t);
  assert.equal(entenderRotina('bom dia!', LISTA), 'musica');
});
test('frase parecida não chama a rotina', () => {
  for (const t of ['', 'estudo', 'procura modo estudo no segundo cerebro', 'sai do modo estudo', 'hora de estudar amanha', 'ativa']) assert.equal(entenderRotina(t, LISTA), null, t);
});

// Monta as ações com executores que só anotam. falham: ações que dão erro. aoRodar: o que acontece no meio do caminho.
function montar({ real = true, falham = [], aoRodar = () => {}, passos } = {}) {
  const feitos = [], registros = [], pc = { travada: false };
  const cadastro = { programas: PROGRAMAS, pastas: {}, sites: {}, rotinas: { estudo: { ...ESTUDO, passos } } };
  const executores = Object.fromEntries(['abrir_programa', 'volume_definir', 'midia_tocar', 'tirar_print'].map((n) => [n, async (p) => {
    await aoRodar(n, pc);
    if (falham.includes(n)) throw new Error('C:\\segredo');
    feitos.push([n, p]);
  }]));
  const acoes = criarAcoes({ cadastro, trava: { travada: () => pc.travada }, executores, modoReal: () => real, registrar: (a, r) => registros.push([a, r]) });
  return { acoes, feitos, registros, pc, rodar: () => acoes.pedir('rodar_rotina', { rotina: 'estudo' }) };
}
const QUATRO = [ABRE, VOLUME, { acao: 'midia_tocar' }, { acao: 'tirar_print' }];

test('roda os passos na ordem, e cada um vai para o registro', async () => {
  const { rodar, feitos, registros } = montar({ passos: QUATRO });
  assert.deepEqual(await rodar(), { resultado: 'feita', texto: 'Modo estudo: pronto.' });
  assert.deepEqual(feitos, [['abrir_programa', { programa: 'spotify' }], ['volume_definir', { nivel: 20 }], ['midia_tocar', {}], ['tirar_print', {}]]);
  assert.deepEqual(registros, [['abrir_programa', 'feita'], ['volume_definir', 'feita'], ['midia_tocar', 'feita'], ['tirar_print', 'feita'], ['rodar_rotina', 'feita']]);
});
test('um passo que falha não para os outros, e a frase diz qual foi', async () => {
  const um = montar({ passos: QUATRO, falham: ['abrir_programa'] });
  assert.deepEqual(await um.rodar(), { resultado: 'falhou', texto: 'Modo estudo: 3 de 4. Falhou: Spotify.' });
  assert.equal(um.feitos.length, 3);
  const dois = montar({ passos: QUATRO, falham: ['abrir_programa', 'volume_definir'] });
  assert.equal((await dois.rodar()).texto, 'Modo estudo: 2 de 4. Falhou: Spotify e volume.');
  const tres = montar({ passos: QUATRO, falham: ['volume_definir', 'midia_tocar', 'tirar_print'] });
  assert.equal((await tres.rodar()).texto, 'Modo estudo: 1 de 4. Falhou: volume e mais 2.');
});
test('o pânico no meio interrompe a rotina', async () => {
  const { rodar, feitos } = montar({ passos: QUATRO, aoRodar: (n, pc) => { if (n === 'volume_definir') pc.travada = true; } });
  assert.deepEqual(await rodar(), { resultado: 'travada', texto: 'Modo estudo: parei no 2 de 4. Ações travadas.' });
  assert.deepEqual(feitos.map(([n]) => n), ['abrir_programa', 'volume_definir']);
});
test('no modo simulado, a rotina só diz o que faria', async () => {
  const { rodar, feitos } = montar({ real: false, passos: QUATRO });
  assert.deepEqual(await rodar(), { resultado: 'simulada', texto: 'Simulado: eu rodaria Modo estudo (4 passos).' });
  assert.deepEqual(feitos, []);
});
test('a mesma rotina não roda duas vezes ao mesmo tempo', async () => {
  let soltar;
  const porta = new Promise((r) => { soltar = r; }), { rodar, feitos } = montar({ passos: [ABRE], aoRodar: () => porta });
  const primeira = rodar();
  assert.deepEqual(await rodar(), { resultado: 'barrada', texto: 'Já estou rodando uma rotina.' });
  soltar();
  assert.equal((await primeira).resultado, 'feita');
  assert.equal(feitos.length, 1);
  assert.equal((await rodar()).resultado, 'feita'); // depois de acabar, pode de novo
});
test('a tela recebe o nome e as frases da rotina, nunca os passos', () => {
  assert.deepEqual(montar({ passos: QUATRO }).acoes.rotinas(), [{ id: 'estudo', nome: 'Modo estudo', frases: ESTUDO.frases }]);
});
