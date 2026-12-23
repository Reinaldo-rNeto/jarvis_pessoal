// Testes dos avisos: lembrete na hora e evento 10 minutos antes. Usa a nota de verdade num vault temporário. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { criarAvisos } = require('../avisos');
const { criarLembretes } = require('../lembretes');
const { fraseDoAviso } = require('../tela/lembrar');

const MIN = 60000, AGORA = new Date(2026, 11, 23, 12, 0, 0).getTime();
// Um PC de mentira: a nota, os eventos e o relógio mudam no meio do teste. telas: tudo o que foi mandado para a tela.
function montar(t, linhas = [], eventos = []) {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-avisos-')), nota = path.join(vault, 'pessoal', 'Lembretes.md');
  t.after(() => fs.rmSync(vault, { recursive: true, force: true }));
  fs.mkdirSync(path.dirname(nota));
  const pc = { agora: AGORA, eventos, telas: [], escreva: (l) => fs.writeFileSync(nota, l.join('\n') + '\n'), leia: () => fs.readFileSync(nota, 'utf8'), vault };
  pc.escreva(linhas);
  const agora = () => pc.agora;
  pc.avisos = criarAvisos({ lembretes: criarLembretes({ vault, agora }), agenda: { ler: async () => ({ configurada: true, eventos: pc.eventos }) }, mostrar: (lista, novo) => pc.telas.push({ lista, novo }), agora });
  pc.titulos = () => pc.telas.at(-1)?.lista.map((a) => a.titulo) ?? [];
  return pc;
}
const evento = (titulo, daqui, mais) => ({ titulo, inicio: AGORA + daqui * MIN, fim: AGORA + (daqui + 60) * MIN, diaTodo: false, ...mais });

test('o lembrete avisa na hora, nem antes nem duas vezes', async (t) => {
  const pc = montar(t, ['- [ ] 2026-12-23 12:05 Ligar pro banco']);
  await pc.avisos.conferir();
  assert.equal(pc.telas.length, 0);
  pc.agora += 5 * MIN; await pc.avisos.conferir(); await pc.avisos.conferir();
  assert.equal(pc.telas.length, 1);
  assert.equal(pc.telas[0].novo, true);
  const [{ codigo, ...aviso }] = pc.telas[0].lista;
  assert.ok(Number.isInteger(codigo) && codigo > 0);
  assert.deepEqual(aviso, { tipo: 'lembrete', titulo: 'Ligar pro banco', quando: AGORA + 5 * MIN });
});
test('o que se perdeu com o Ultron fechado aparece ao abrir, do mais novo para o mais antigo', async (t) => {
  const pc = montar(t, ['- [ ] 2026-12-20 09:00 Antigo', '- [x] 2026-12-22 09:00 Feito', '- [ ] 2026-12-23 11:00 Recente']);
  await pc.avisos.conferir();
  assert.deepEqual(pc.titulos(), ['Recente', 'Antigo']);
});
test('o evento avisa 10 minutos antes, na frente dos lembretes, e sai quando começa', async (t) => {
  const pc = montar(t, ['- [ ] 2026-12-23 11:00 Pão'], [evento('Reunião', 11), evento('Folga', 5, { diaTodo: true }), evento('Já começou', -1)]);
  await pc.avisos.conferir();
  assert.deepEqual(pc.titulos(), ['Pão']);
  pc.agora += MIN; await pc.avisos.conferir();
  assert.deepEqual(pc.titulos(), ['Reunião', 'Pão']);
  pc.agora += 10 * MIN; await pc.avisos.conferir();
  assert.deepEqual(pc.titulos(), ['Pão']);
  assert.equal(pc.telas.at(-1).novo, false); // só saiu um: não é motivo para descer a barra
});
test('Feito marca a caixa na nota, sem mexer no resto, e tira o aviso', async (t) => {
  const pc = montar(t, ['# Meus', '- [ ] 2026-12-23 11:00 Pão', '- [ ] 2026-12-24 11:00 Pão', 'fim']);
  await pc.avisos.conferir();
  assert.equal(pc.avisos.concluir(pc.telas[0].lista[0].codigo), 'Feito.');
  assert.equal(pc.leia(), '# Meus\n- [x] 2026-12-23 11:00 Pão\n- [ ] 2026-12-24 11:00 Pão\nfim\n');
  assert.deepEqual(pc.titulos(), []);
  await pc.avisos.conferir();
  assert.deepEqual(pc.titulos(), []);
});
test('Adiar muda o horário na nota e avisa de novo 10 minutos depois', async (t) => {
  const pc = montar(t, ['- [ ] 2026-12-23 11:00 Pão', 'fim']);
  await pc.avisos.conferir();
  assert.equal(pc.avisos.adiar(pc.telas[0].lista[0].codigo), 'Adiado: hoje, 12:10. Pão.');
  assert.equal(pc.leia(), '- [ ] 2026-12-23 12:10 Pão\nfim\n');
  await pc.avisos.conferir(); assert.deepEqual(pc.titulos(), []);
  pc.agora += 10 * MIN; await pc.avisos.conferir(); assert.deepEqual(pc.titulos(), ['Pão']);
});
test('concluído no outro notebook: o aviso sai sozinho', async (t) => {
  const pc = montar(t, ['- [ ] 2026-12-23 11:00 Pão']);
  await pc.avisos.conferir();
  pc.escreva(['- [x] 2026-12-23 11:00 Pão']); await pc.avisos.conferir();
  assert.deepEqual(pc.titulos(), []);
});
test('se a nota não puder ser lida por um instante, o aviso continua', async (t) => {
  const pc = montar(t, ['- [ ] 2026-12-23 11:00 Pão']);
  await pc.avisos.conferir();
  fs.renameSync(path.join(pc.vault, 'pessoal'), path.join(pc.vault, 'x')); await pc.avisos.conferir();
  assert.deepEqual(pc.titulos(), ['Pão']); assert.equal(pc.telas.length, 1);
});
test('dispensar cala só aquele aviso; esconder cala todos os que estavam na tela', async (t) => {
  const pc = montar(t, ['- [ ] 2026-12-23 11:00 Pão', '- [ ] 2026-12-23 12:01 Leite'], [evento('Reunião', 5)]);
  await pc.avisos.conferir();
  pc.avisos.dispensar(pc.telas[0].lista[0].codigo);
  assert.deepEqual(pc.titulos(), ['Pão']);
  const enviados = pc.telas.length;
  pc.avisos.dispensarTodos(); await pc.avisos.conferir();
  assert.equal(pc.telas.length, enviados); // a tela já se limpou ao sair de cena; nada volta
  assert.match(pc.leia(), /- \[ \] 2026-12-23 11:00 Pão/); // continua aberto na nota
  pc.agora += MIN; await pc.avisos.conferir();
  assert.deepEqual(pc.titulos(), ['Leite']);
});
test('código que não vale mais, ou de evento, não mexe na nota', async (t) => {
  const pc = montar(t, ['- [ ] 2026-12-23 11:00 Pão'], [evento('Pão', 5)]), antes = pc.leia();
  await pc.avisos.conferir();
  const doEvento = pc.telas[0].lista.find((a) => a.tipo === 'evento').codigo;
  for (const codigo of [999, doEvento]) for (const f of ['concluir', 'adiar']) assert.throws(() => pc.avisos[f](codigo), (e) => /não vale mais/.test(e.aviso));
  pc.avisos.dispensar(999);
  assert.equal(pc.leia(), antes);
});
test('agenda lenta ou com erro não atrasa o lembrete', async (t) => {
  const pc = montar(t, ['- [ ] 2026-12-23 11:00 Pão']), telas = [];
  const lembretes = criarLembretes({ vault: pc.vault, agora: () => AGORA });
  for (const buscar of [() => new Promise(() => {}), () => Promise.reject(new Error('caiu'))]) {
    const avisos = criarAvisos({ lembretes, agenda: { ler: (podeBuscar = true) => (podeBuscar ? buscar() : Promise.resolve({ eventos: null })) }, mostrar: (l) => telas.push(l), agora: () => AGORA });
    await avisos.conferir();
  }
  assert.equal(telas.length, 2);
});

test('a frase do aviso diz o que é e a hora, e cabe na barra', () => {
  const frase = (tipo, titulo, ...d) => fraseDoAviso({ tipo, titulo, quando: new Date(...d).getTime() }, AGORA);
  assert.equal(frase('lembrete', 'Ligar pro banco', 2026, 11, 23, 12), 'Lembrete, 12:00: Ligar pro banco.');
  assert.equal(frase('lembrete', 'Boleto', 2026, 11, 22, 9), 'Atrasado: ontem, 09:00. Boleto.');
  assert.equal(frase('evento', 'Reunião', 2026, 11, 23, 12, 10), 'Agenda, 12:10: Reunião.');
  assert.ok(frase('evento', 'x'.repeat(120), 2026, 11, 23, 12, 10).length <= 43);
});
