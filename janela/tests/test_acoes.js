// Testes da lista de ações, do modo simulado, da confirmação e do pânico. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ACOES, PRAZO, criarAcoes, criarTrava } = require('../acoes');

const CADASTRO = {
  programas: { spotify: { nome: 'Spotify', apelidos: [], caminho: 'C:\\Apps\\Spotify.exe', argumentos: [] } },
  pastas: { downloads: { nome: 'Downloads', apelidos: [], caminho: 'C:\\Downloads' } },
  sites: { github: { nome: 'GitHub', apelidos: [], endereco: 'https://github.com/' } },
  rotinas: { foco: { nome: 'Foco', frases: ['foco'], passos: [{ acao: 'tirar_print' }] } },
};
// Um pedido certo de cada ação
const CERTOS = {
  abrir_programa: { programa: 'spotify' }, abrir_pasta: { pasta: 'downloads' }, abrir_site: { site: 'github' },
  abrir_aba: { endereco: 'https://globo.com/' }, nova_aba: {}, pesquisar: { texto: 'bolo', onde: 'google' }, digitar: { texto: 'Olá' }, digitar_enter: { texto: 'Olá' },
  volume_aumentar: {}, volume_baixar: {}, volume_definir: { nivel: 40 }, volume_silenciar: {},
  midia_tocar: {}, midia_pausar: {}, midia_proxima: {}, midia_anterior: {}, tirar_print: {}, anotar_lembrete: { texto: 'Ligar pro banco', quando: 1798135200000 }, concluir_lembrete: { aviso: 3 }, adiar_lembrete: { aviso: 3 },
  guardar_preferencia: { texto: 'Prefiro café' }, esquecer_preferencia: { texto: 'Prefiro café' },
  guardar_correcao: { de: 'doquer', para: 'Docker' }, editar_correcao: { de: 'doquer', para: 'dock' }, esquecer_correcao: { de: 'doquer' }, desfazer_correcao: {},
  guardar_atalho: { frase: 'hora do jogo', pedido: 'pausa' }, esquecer_atalho: { frase: 'hora do jogo' }, desfazer_atalho: {}, guardar_estilo: { estilo: 'curto' }, esquecer_estilo: {},
  rodar_rotina: { rotina: 'foco' }, fechar_programa: { programa: 'spotify' }, bloquear_tela: {}, suspender: {},
};
// Monta tudo com executores que só anotam. Se algo "rodar", aparece em feitos.
function montar({ real = false, travada = false } = {}) {
  const feitos = [], registros = [], pc = { real, travada, agora: 1000 }, trava = { travada: () => pc.travada }; // pc: o que o teste muda no meio do caminho
  const executores = Object.fromEntries(Object.keys(ACOES).map((n) => [n, async (p) => { feitos.push([n, p]); }]));
  const acoes = criarAcoes({ cadastro: CADASTRO, trava, executores, modoReal: () => pc.real, registrar: (a, r) => registros.push([a, r]), agora: () => pc.agora });
  return { acoes, feitos, registros, pc };
}

test('a lista tem só as ações combinadas, com o risco certo', () => {
  assert.deepEqual(Object.keys(ACOES).sort(), Object.keys(CERTOS).sort());
  assert.deepEqual(Object.keys(ACOES).filter((n) => ACOES[n].risco === 'confirmar').sort(), ['bloquear_tela', 'digitar_enter', 'esquecer_preferencia', 'fechar_programa', 'suspender']);
});
test('ação fora da lista é barrada, e o nome dela não vai para o registro', async () => {
  const { acoes, feitos, registros } = montar({ real: true });
  for (const nome of ['desligar', 'cmd', '', 'constructor', '__proto__', 'toString', null, undefined, 5, {}, ['suspender']]) {
    assert.equal((await acoes.pedir(nome, {})).resultado, 'barrada', String(nome));
  }
  assert.deepEqual(feitos, []);
  assert.ok(registros.every(([a, r]) => a === 'desconhecida' && r === 'barrada'));
});
test('parâmetro inválido e tentativa de injetar comando são barrados', async () => {
  const { acoes, feitos } = montar({ real: true });
  const ruins = [
    ['abrir_programa', {}], ['abrir_programa', null], ['abrir_programa', 'spotify'], ['abrir_programa', ['spotify']],
    ['abrir_programa', { programa: 'steam' }], ['abrir_programa', { programa: 'constructor' }], ['abrir_programa', { programa: ['spotify'] }],
    ['abrir_programa', { programa: 'spotify & calc.exe' }], ['abrir_programa', { programa: 'C:\\Windows\\System32\\calc.exe' }],
    ['abrir_programa', { programa: 'spotify', argumentos: ['--x'] }], ['abrir_programa', { programa: 'spotify', caminho: 'C:\\calc.exe' }],
    ['abrir_pasta', { pasta: '..\\..' }], ['abrir_site', { site: 'https://golpe.com' }], ['abrir_site', { site: 'http://github.com' }],
    ['volume_definir', {}], ['volume_definir', { nivel: 101 }], ['volume_definir', { nivel: -1 }], ['volume_definir', { nivel: 1.5 }],
    ['volume_definir', { nivel: '40' }], ['volume_definir', { nivel: NaN }], ['suspender', { agora: true }],
    ['guardar_estilo', { estilo: 'pirata' }], ['guardar_estilo', { estilo: 'constructor' }], ['guardar_estilo', { estilo: ['curto'] }],
  ];
  for (const [nome, p] of ruins) assert.equal((await acoes.pedir(nome, p)).resultado, 'barrada', `${nome} ${JSON.stringify(p)}`);
  assert.deepEqual(feitos, []);
});
test('no modo simulado nada executa, e ele diz o que faria', async () => {
  const { acoes, feitos, registros } = montar();
  for (const [nome, p] of Object.entries(CERTOS)) {
    if (ACOES[nome].noSimulado) continue; // lembretes, preferências, correções, atalhos e estilo, nos testes logo abaixo
    const r = await acoes.pedir(nome, p);
    assert.equal(r.resultado, 'simulada', nome);
    assert.match(r.texto, /^Simulado: eu .+\.$/, nome);
  }
  assert.deepEqual(feitos, []);
  assert.equal(registros.length, Object.keys(CERTOS).length - 14);
  assert.match((await acoes.pedir('abrir_programa', { programa: 'spotify' })).texto, /abriria Spotify/);
  assert.match((await acoes.pedir('suspender', {})).texto, /pediria ok/);
});
test('só lembretes, preferências, correções, atalhos e estilo valem no modo simulado, e o assunto não cria outra linha na nota', async () => {
  assert.deepEqual(Object.keys(ACOES).filter((n) => ACOES[n].noSimulado), ['anotar_lembrete', 'concluir_lembrete', 'adiar_lembrete', 'guardar_preferencia', 'esquecer_preferencia', 'guardar_correcao', 'editar_correcao', 'esquecer_correcao', 'desfazer_correcao', 'guardar_atalho', 'esquecer_atalho', 'desfazer_atalho', 'guardar_estilo', 'esquecer_estilo']);
  const { acoes, feitos } = montar(), certo = CERTOS.anotar_lembrete;
  assert.equal((await acoes.pedir('anotar_lembrete', certo)).resultado, 'feita');
  for (const ruim of [{ texto: 'a\n- [ ] b' }, { texto: 'a\u2028b' }, { texto: '' }, { texto: ' a' }, { texto: 'x'.repeat(121) }, { texto: 5 }, { quando: '1' }, { quando: 1.5 }, { quando: NaN }, { quando: 1e15 }, { arquivo: 'x' }]) assert.equal((await acoes.pedir('anotar_lembrete', { ...certo, ...ruim })).resultado, 'barrada', JSON.stringify(ruim));
  for (const nome of ['concluir_lembrete', 'adiar_lembrete']) {
    for (const ruim of [{}, { aviso: 0 }, { aviso: 1.5 }, { aviso: '3' }, { aviso: 3, texto: 'x' }]) assert.equal((await acoes.pedir(nome, ruim)).resultado, 'barrada', JSON.stringify(ruim));
    assert.equal((await acoes.pedir(nome, { aviso: 3 })).resultado, 'feita');
  }
  assert.deepEqual(feitos, [['anotar_lembrete', certo], ['concluir_lembrete', { aviso: 3 }], ['adiar_lembrete', { aviso: 3 }]]);
});
test('preferência: guardar é direto, esquecer pede o ok até no modo simulado', async () => {
  const { acoes, feitos } = montar(), p = CERTOS.guardar_preferencia;
  for (const nome of ['guardar_preferencia', 'esquecer_preferencia']) for (const ruim of [{}, { texto: '' }, { texto: 'a\n- b' }, { texto: 'x'.repeat(121) }, { ...p, arquivo: 'x' }]) assert.equal((await acoes.pedir(nome, ruim)).resultado, 'barrada', JSON.stringify(ruim));
  assert.equal((await acoes.pedir('guardar_preferencia', p)).resultado, 'feita');
  const r = await acoes.pedir('esquecer_preferencia', p);
  assert.deepEqual([r.resultado, r.texto, feitos.length], ['confirmar', 'Esquecer: Prefiro café?', 1]);
  assert.equal((await acoes.responder(r.codigo, true)).resultado, 'feita');
  assert.deepEqual(feitos, [['guardar_preferencia', p], ['esquecer_preferencia', p]]);
});
test('correção: vale no modo simulado e só com os dois textos certos', async () => {
  const { acoes, feitos } = montar(), p = CERTOS.guardar_correcao;
  for (const nome of ['guardar_correcao', 'editar_correcao']) for (const ruim of [{}, { de: 'doquer' }, { ...p, para: '' }, { ...p, para: 'a\nb' }, { ...p, de: 5 }, { ...p, arquivo: 'x' }]) assert.equal((await acoes.pedir(nome, ruim)).resultado, 'barrada', JSON.stringify(ruim));
  assert.equal((await acoes.pedir('guardar_correcao', p)).resultado, 'feita');
  assert.deepEqual(feitos, [['guardar_correcao', p]]);
});
test('com o pânico ligado nada executa, nem no modo real', async () => {
  for (const real of [false, true]) {
    const { acoes, feitos } = montar({ real, travada: true });
    for (const [nome, p] of Object.entries(CERTOS)) assert.equal((await acoes.pedir(nome, p)).resultado, 'travada', nome);
    assert.deepEqual(feitos, []);
  }
});
test('no modo real, a ação livre roda e a que pede confirmação só pergunta', async () => {
  const { acoes, feitos } = montar({ real: true });
  assert.equal((await acoes.pedir('abrir_programa', { programa: 'spotify' })).resultado, 'feita');
  assert.deepEqual(feitos, [['abrir_programa', { programa: 'spotify' }]]);
  for (const nome of ['fechar_programa', 'bloquear_tela', 'suspender']) {
    const r = await acoes.pedir(nome, CERTOS[nome]);
    assert.equal(r.resultado, 'confirmar', nome);
    assert.equal(r.prazo, 15000);
    assert.match(r.texto, /\?$/);
  }
  assert.equal(feitos.length, 1);
});
test('com o ok, executa uma vez só o que foi perguntado', async () => {
  for (const nome of ['fechar_programa', 'bloquear_tela', 'suspender']) {
    const { acoes, feitos, registros } = montar({ real: true });
    const { codigo } = await acoes.pedir(nome, CERTOS[nome]);
    assert.equal((await acoes.responder(codigo, true)).resultado, 'feita', nome);
    assert.equal((await acoes.responder(codigo, true)).resultado, 'expirada', nome); // clique repetido
    assert.deepEqual(feitos, [[nome, CERTOS[nome]]]);
    assert.deepEqual(registros.slice(0, 2), [[nome, 'confirmar'], [nome, 'feita']]);
  }
});
test('sem um ok claro, nada executa', async () => {
  for (const resposta of [false, undefined, null, 'true', 1, {}]) {
    const { acoes, feitos } = montar({ real: true });
    const { codigo } = await acoes.pedir('suspender', {});
    assert.equal((await acoes.responder(codigo, resposta)).resultado, 'cancelada', String(resposta));
    assert.equal((await acoes.responder(codigo, true)).resultado, 'expirada'); // cancelou, não volta atrás
    assert.deepEqual(feitos, []);
  }
});
test('código errado não confirma nem derruba a pergunta aberta', async () => {
  const { acoes, feitos } = montar({ real: true });
  for (const c of [undefined, null, '', 'x', {}]) assert.equal((await acoes.responder(c, true)).resultado, 'expirada'); // nada foi perguntado
  const { codigo } = await acoes.pedir('bloquear_tela', {});
  for (const c of [undefined, null, '', 'x', [codigo]]) assert.equal((await acoes.responder(c, true)).resultado, 'expirada');
  assert.deepEqual(feitos, []);
  assert.equal((await acoes.responder(codigo, true)).resultado, 'feita');
});
test('a pergunta vale 15 segundos, e relógio atrasado não estende', async () => {
  for (const [passou, resultado] of [[PRAZO - 1, 'feita'], [PRAZO, 'expirada'], [-5000, 'expirada']]) {
    const { acoes, feitos, pc } = montar({ real: true });
    const { codigo } = await acoes.pedir('suspender', {});
    pc.agora += passou;
    assert.equal((await acoes.responder(codigo, true)).resultado, resultado, String(passou));
    assert.equal(feitos.length, resultado === 'feita' ? 1 : 0);
  }
});
test('outro pedido, esconder, pânico ou sair do modo real cancelam a pergunta', async () => {
  const { acoes, feitos, pc } = montar({ real: true });
  let { codigo } = await acoes.pedir('suspender', {});
  await acoes.pedir('tirar_print', {});
  assert.equal((await acoes.responder(codigo, true)).resultado, 'expirada');
  ({ codigo } = await acoes.pedir('suspender', {}));
  acoes.esquecer();
  assert.equal((await acoes.responder(codigo, true)).resultado, 'expirada');
  ({ codigo } = await acoes.pedir('suspender', {}));
  pc.travada = true;
  assert.equal((await acoes.responder(codigo, true)).resultado, 'travada');
  pc.travada = false;
  assert.equal((await acoes.responder(codigo, true)).resultado, 'expirada'); // destravar não ressuscita a pergunta
  ({ codigo } = await acoes.pedir('suspender', {}));
  pc.real = false;
  assert.equal((await acoes.responder(codigo, true)).resultado, 'simulada');
  assert.deepEqual(feitos.map(([n]) => n), ['tirar_print']);
});
test('no modo real, sem executor nada acontece, e falha não vira sucesso', async () => {
  const registros = [], base = { cadastro: CADASTRO, trava: { travada: () => false }, modoReal: () => true, registrar: (a, r) => registros.push(r) };
  assert.equal((await criarAcoes(base).pedir('tirar_print', {})).resultado, 'indisponivel');
  const quebra = criarAcoes({ ...base, executores: { tirar_print: async () => { throw new Error('C:\\segredo'); } } });
  const r = await quebra.pedir('tirar_print', {});
  assert.equal(r.resultado, 'falhou');
  assert.doesNotMatch(r.texto, /segredo/); // o motivo técnico não vai para a tela
  assert.deepEqual(registros, ['indisponivel', 'falhou']);
});
test('a tela mostra a frase do executor e o motivo só quando ele foi escrito para ela', async () => {
  const base = { cadastro: CADASTRO, trava: { travada: () => false }, modoReal: () => true, registrar: () => {} };
  const acoes = criarAcoes({ ...base, executores: {
    volume_aumentar: async () => 'Volume em 50%.', midia_tocar: async () => {},
    midia_pausar: async () => { throw Object.assign(new Error('x'), { aviso: 'Não achei nenhum player aberto.' }); },
  } });
  assert.deepEqual(await acoes.pedir('volume_aumentar', {}), { resultado: 'feita', texto: 'Volume em 50%.' });
  assert.deepEqual(await acoes.pedir('midia_tocar', {}), { resultado: 'feita', texto: 'Pronto.' });
  assert.deepEqual(await acoes.pedir('midia_pausar', {}), { resultado: 'falhou', texto: 'Não achei nenhum player aberto.' });
});
test('a tela recebe nomes e apelidos, nunca caminho nem endereço', () => {
  const lista = montar().acoes.catalogo();
  assert.deepEqual(lista[0], { tipo: 'programa', id: 'spotify', nome: 'Spotify', apelidos: [] });
  assert.equal(lista.length, 3);
  assert.doesNotMatch(JSON.stringify(lista), /exe|C:|https/);
});
test('a trava do pânico sobrevive a reiniciar e só sai destravando', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const arq = path.join(pasta, 'travado');
  const trava = criarTrava(arq);
  assert.equal(trava.travada(), false);
  trava.travar(); trava.travar();
  assert.equal(trava.travada(), true);
  assert.equal(criarTrava(arq).travada(), true);
  assert.equal(trava.destravar(), true);
  assert.equal(trava.travada(), false);
  assert.equal(criarTrava(arq).travada(), false);
});
test('sem conseguir gravar, o pânico trava mesmo assim', () => {
  const trava = criarTrava(path.join(os.tmpdir(), 'pasta-que-nao-existe-ultron', 'travado'));
  trava.travar();
  assert.equal(trava.travada(), true);
});
