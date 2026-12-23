/*
  Testes da planta e da vida (sem navegador). Como rodar, na pasta escritorio:  node tests/test_vida.js
  Perguntas rápidas:
  - Por que semente fixa? Para o teste dar sempre o mesmo resultado; na página o sorteio muda a cada abertura.
*/
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
['config', 'mapa', 'vida'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'), ctx, { filename: f }));
const ES = ctx.ES, casos = [], caso = (n, f) => casos.push([n, f]);
const roda = (v, s, cada) => { for (let t = 0; t < s; t += 0.05) { v.passo(0.05); if (cada) cada(); } };

caso('todo lugar é alcançável a partir do meio da sala', () => {
  const pts = ES.mapa.lugares.concat(ES.mapa.mesas.map((m) => m.lugar), ES.mapa.mesas.map((m) => m.lugar.lado), [ES.mapa.chefe]);
  pts.forEach((l) => assert.ok(ES.caminho({ x: 5.5, z: 3.5 }, l), l.id || JSON.stringify(l)));
});
caso('caminho não atravessa móvel', () => {
  const c = ES.caminho({ x: -8.6, z: 3 }, { x: 6, z: -5.3 }); let a = { x: -8.6, z: 3 };
  c.forEach((b) => { for (let k = 0; k <= 1; k += 0.05) assert.ok(ES.mapa.livre(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k) || k > 0.95); a = b; });
});
caso('vivendo 20 minutos: ninguém trava, some ou divide lugar, e a rotina varia', () => {
  [1, 2, 3, 4].forEach((s) => {
    const hist = [], v = ES.criarVida({ sorte: ES.sorteio(s), aoContar: (e) => hist.push(e.texto) }), fez = v.gente.map(() => new Set()), parado = v.gente.map(() => 0);
    let ult = v.gente.map((p) => p.fazendo);
    roda(v, 1200, () => {
      const vistos = {};
      v.gente.forEach((p, i) => {
        assert.ok(Number.isFinite(p.x) && Math.abs(p.x) < 13 && Math.abs(p.z) < 8, p.nome + ' fora da sala');
        if (p.lugar) { assert.ok(!vistos[p.lugar.id], 'lugar dividido: ' + p.lugar.id); vistos[p.lugar.id] = 1; }
        if (p.fazendo) fez[i].add(p.fazendo);
        parado[i] = p.fazendo === ult[i] ? parado[i] + 0.05 : 0; ult[i] = p.fazendo;
        assert.ok(parado[i] < 120, p.nome + ' travou em: ' + p.fazendo + ' / ' + p.estado);
      });
    });
    fez.forEach((f, i) => assert.ok(f.size >= 8, v.gente[i].nome + ' fez pouca coisa: ' + f.size));
    assert.ok(hist.some((t) => /ganhou de/.test(t)), 'ninguém jogou junto');
    assert.ok(new Set(hist).size > 12, 'história repetitiva');
  });
});
caso('dias diferentes contam histórias diferentes', () => {
  const h = [5, 6].map((s) => { const l = []; roda(ES.criarVida({ sorte: ES.sorteio(s), aoContar: (e) => l.push(e.texto) }), 400); return l.join('|'); });
  assert.notStrictEqual(h[0], h[1]);
});
caso('trabalho: vai para a mesa, o chefe comanda, e termina voltando para a vida', () => {
  const v = ES.criarVida({ sorte: ES.sorteio(9) }); roda(v, 60);
  v.trabalhos([{ id: 'a', nome: 'ler arquivos' }, { id: 'b', nome: 'rodar testes' }]); roda(v, 40);
  const t = v.gente.filter((p) => p.trabalho && !p.chefe);
  assert.strictEqual(t.length, 2); t.forEach((p) => assert.strictEqual(p.estado, 'trabalhando'));
  assert.ok(v.gente[0].trabalho); assert.ok(['mandando', 'andando'].includes(v.gente[0].estado));
  v.trabalhos([{ id: 'b', nome: 'rodar testes' }]); assert.strictEqual(v.gente.filter((p) => p.trabalho && !p.chefe).length, 1);
  v.trabalhos([]); roda(v, 60); assert.ok(!v.gente.some((p) => p.trabalho));
});
caso('mais trabalho que gente não quebra', () => {
  const v = ES.criarVida({ sorte: ES.sorteio(3) }); v.trabalhos(Array.from({ length: 15 }, (_, i) => ({ id: 't' + i, nome: 'tarefa ' + i }))); roda(v, 40);
  assert.strictEqual(v.gente.filter((p) => p.estado === 'trabalhando').length, 8);
});
caso('memória estranha é ignorada', () => {
  const v = ES.criarVida({ sorte: ES.sorteio(3) }); v.lembrar(null); v.lembrar([{ nome: 'Bia', gosta: { Nico: 'x', Gil: 9 } }, { nome: 'Outro' }]);
  assert.strictEqual(v.gente.find((p) => p.nome === 'Bia').gosta.Gil, 1); assert.ok(Number.isFinite(v.gente.find((p) => p.nome === 'Bia').gosta.Nico));
});
let f = 0; casos.forEach(([n, c]) => { try { c(); console.log('ok   ' + n); } catch (e) { f++; console.log('FALHA ' + n + ': ' + e.message); } }); process.exit(f ? 1 : 0);
