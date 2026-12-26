// Testes dos observadores (quem mantém os dados das áreas atualizados). Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');
const { criarObservadores, acharPython } = require('../observadores');

const MIN = 60000;
// Um coletor de mentira, com relógio e processo controlados pelo teste
function preparar(t, extra = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-obs-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const c = { nome: 'cerebro', script: path.join(pasta, 'gerar.py'), sinal: path.join(pasta, 'vivo.js') };
  fs.writeFileSync(c.script, '');
  const r = { c, hora: Date.now(), abertos: [], avisos: [] };
  const iniciar = (programa, args, opcoes) => {
    const f = Object.assign(new EventEmitter(), { programa, args, opcoes, morto: false, stdin: Object.assign(new EventEmitter(), { end() {} }), kill() { this.morto = true; } });
    r.abertos.push(f);
    return f;
  };
  r.obs = criarObservadores({ coletores: [c], python: 'C:\\py\\python.exe', iniciar, agora: () => r.hora, avisar: (x) => r.avisos.push(x), ...extra });
  r.bater = (idade) => { fs.writeFileSync(c.sinal, ''); const s = (r.hora - idade) / 1000; fs.utimesSync(c.sinal, s, s); };
  return r;
}

test('liga o coletor parado, sem janela preta', (t) => {
  const { obs, abertos, c } = preparar(t);
  obs.conferir();
  assert.equal(abertos.length, 1);
  assert.deepEqual(abertos[0].args.slice(-2), [c.script, '--observar']);
  assert.equal(abertos[0].opcoes.windowsHide, true);
  assert.ok(!abertos[0].opcoes.shell);
});

test('não liga um segundo se já houver um rodando', (t) => {
  const r = preparar(t);
  r.bater(5000);
  r.obs.conferir();
  assert.equal(r.abertos.length, 0);
});

test('assume quando o outro para de dar sinal', (t) => {
  const r = preparar(t);
  r.bater(2 * MIN);
  r.obs.conferir();
  assert.equal(r.abertos.length, 1);
});

test('sinal com data no futuro não vale como rodando', (t) => {
  const r = preparar(t);
  r.bater(-60 * MIN);
  r.obs.conferir();
  assert.equal(r.abertos.length, 1);
});

test('conferir de novo não duplica o que ele mesmo ligou', (t) => {
  const { obs, abertos } = preparar(t);
  obs.conferir(); obs.conferir();
  assert.equal(abertos.length, 1);
});

test('se cair, religa com espera cada vez maior', (t) => {
  const r = preparar(t);
  r.obs.conferir();
  r.abertos[0].emit('exit', 1);
  r.obs.conferir();
  assert.equal(r.abertos.length, 1, 'não insiste na hora');
  r.hora += MIN; r.obs.conferir();
  assert.equal(r.abertos.length, 2);
  r.abertos[1].emit('exit', 1);
  r.hora += MIN; r.obs.conferir();
  assert.equal(r.abertos.length, 2, 'a segunda espera é maior');
  r.hora += MIN; r.obs.conferir();
  assert.equal(r.abertos.length, 3);
});

test('avisa na segunda falha seguida, uma vez só, e de novo se voltar a falhar depois de rodar bem', (t) => {
  const r = preparar(t);
  const cair = () => { r.hora += 10 * MIN; r.obs.conferir(); r.abertos.at(-1).emit('exit', 1); };
  cair(); assert.equal(r.avisos.length, 0);
  cair(); cair(); cair(); assert.equal(r.avisos.length, 1);
  r.hora += 10 * MIN; r.obs.conferir(); r.hora += 11 * MIN; r.abertos.at(-1).emit('exit', 1); // rodou bem por 11 minutos
  assert.equal(r.avisos.length, 1);
  cair(); assert.equal(r.avisos.length, 2);
});

test('erro ao abrir o Python não derruba o Ultron', (t) => {
  const r = preparar(t);
  r.obs.conferir();
  r.abertos[0].emit('error', new Error('ENOENT'));
  r.abertos[0].stdin.emit('error', new Error('EPIPE'));
  r.hora += MIN; r.obs.conferir();
  assert.equal(r.abertos.length, 2);
});

test('sem a pasta do projeto, fica quieto', (t) => {
  const r = preparar(t);
  fs.rmSync(r.c.script);
  r.obs.conferir();
  assert.equal(r.abertos.length + r.avisos.length, 0);
});

test('sem Python, avisa uma vez só', (t) => {
  const r = preparar(t, { python: null });
  r.obs.conferir(); r.obs.conferir();
  assert.equal(r.abertos.length, 0);
  assert.equal(r.avisos.length, 1);
});

test('parar encerra o que ele ligou e não religa', (t) => {
  const r = preparar(t);
  r.obs.conferir(); r.obs.parar();
  assert.equal(r.abertos[0].morto, true);
  r.abertos[0].emit('exit', null);
  r.hora += 60 * MIN; r.obs.conferir();
  assert.equal(r.abertos.length, 1);
});

test('acha o Python e pula o atalho da Microsoft Store', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-py-'));
  t.after(() => fs.rmSync(pasta, { recursive: true }));
  const loja = path.join(pasta, 'WindowsApps'), certo = path.join(pasta, 'Python313');
  for (const p of [loja, certo]) { fs.mkdirSync(p); fs.writeFileSync(path.join(p, 'python.exe'), ''); }
  assert.equal(acharPython(['.', loja, `"${certo}"`].join(';')), path.join(certo, 'python.exe'));
  assert.equal(acharPython(loja), null);
  assert.equal(acharPython(''), null);
});

// Com o Python de verdade: o coletor precisa morrer quando o Ultron some, mesmo sem ele conseguir avisar
const python = acharPython();
test('o coletor sai sozinho quando o Ultron some', { skip: !python && 'sem Python', timeout: 20000 }, async (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-fim-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, maxRetries: 5, retryDelay: 100 }));
  const script = path.join(pasta, 'coletor.py');
  // Abre um programa filho, como o coletar.py faz com o git: a entrada vigiada não pode travar o filho
  fs.writeFileSync(script, "import subprocess,sys,time\nsubprocess.run([sys.executable,'-c','pass'],timeout=10)\nprint(sys.argv[1:],__name__,flush=True)\ntime.sleep(60)\n");
  const f = spawn(python, [path.join(__dirname, '..', 'acompanhar.py'), script, '--observar'], { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] });
  t.after(() => f.kill());
  const fim = new Promise((r) => f.once('exit', r));
  const linha = await new Promise((r) => f.stdout.once('data', (d) => r(String(d).trim())));
  assert.equal(linha, "['--observar'] __main__");
  f.stdin.destroy(); // é o que o Windows faz quando o Ultron cai
  assert.equal(await fim, 0);
});
