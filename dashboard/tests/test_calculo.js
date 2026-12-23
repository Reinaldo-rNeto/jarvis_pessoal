/* Testes das contas do dashboard. Como rodar, na pasta dashboard:  node tests/test_calculo.js */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = {}; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'calculo.js'), 'utf8'), ctx);
const DB = ctx.DB, agora = new Date(2026, 11, 23, 18).getTime(), s = (d, h = 10) => Math.floor(new Date(2026, 11, 23 - d, h).getTime() / 1000), casos = [], caso = (n, f) => casos.push([n, f]);
const P = (id, nome, ap, commits, x) => Object.assign({ id, nome, apelidos: ap, commits, ling: { Python: 10 }, arquivos: 3, pendentes: 0, remoto: true, enviar: 0, readme: true, testes: 0, gitignore: true, licenca: false }, x);
const D = () => ({ gerado: agora, projetos: [
  P('Projeto_A', 'App de Missões', ['projeto a', 'app de missoes', 'missoes'], [[s(0), 'feat', 10, 2, 'feat(voz): novo som'], [s(1), 'fix', 5, 1, 'fix: erro'], [s(2), 'feat', 1, 0, 'feat: x'], [s(40), 'docs', 3, 0, 'docs: y']]),
  P('jarvis', 'Jarvis', ['jarvis', 'ultron'], [[s(3), 'outro', 100, 0, 'segurança do login']]), P('canal', 'Canal de Jogos', ['canal de jogos'], [], { semcodigo: true, proximo: 'gravar' })],
  sessoes: [{ d: '2026-12-22', nome: 'App', texto: 'mapa pronto', proximo: 'testar no celular', p: 'Projeto_A' }] });

caso('entende projeto, apelido, período e página', () => {
  const e = (t) => JSON.parse(JSON.stringify(DB.entender(D(), t)));
  assert.strictEqual(e('Ultron, abre o dashboard do app de missões').assunto.id, 'Projeto_A');
  assert.strictEqual(e('dashboard do ultron da semana').assunto.id, 'jarvis'); assert.strictEqual(e('dashboard do ultron da semana').dias, 7);
  assert.strictEqual(e('relatório das missoes do mês').pagina, 'relatorio'); assert.strictEqual(e('dashboard').assunto.tipo, 'geral');
  assert.strictEqual(e('me mostra o dashboard geral dos projetos').assunto.tipo, 'geral');
  assert.deepStrictEqual(e('dashboard sobre segurança').assunto, { tipo: 'tema', termo: 'segurança' });
  assert.strictEqual(e('dashboard disso que estamos fazendo').assunto.id, 'Projeto_A'); assert.strictEqual(e('dashboard do canal').assunto.id, 'canal');
});
caso('números do projeto', () => {
  const m = DB.montar(D(), { tipo: 'projeto', id: 'Projeto_A' }, 30, agora);
  assert.strictEqual(m.heroi.valor, 3); assert.strictEqual(m.heroi.delta, 200); assert.strictEqual(m.kpis[0].valor, 3); assert.strictEqual(m.kpis[1].valor, 16); assert.strictEqual(m.kpis[2].valor, 3);
  assert.strictEqual(m.fatias.reduce((a, f) => a + f.novas + f.outras, 0), 3, 'o gráfico soma o mesmo que o número grande'); assert.strictEqual(m.proximo.texto, 'testar no celular');
});
caso('todos os períodos: gráfico bate com o total', () => [7, 30, 90].forEach((d) => { const m = DB.montar(D(), { tipo: 'geral' }, d, agora); assert.strictEqual(m.fatias.reduce((a, f) => a + f.novas + f.outras, 0), m.heroi.valor, d + ' dias'); }));
caso('sem período anterior não inventa porcentagem', () => assert.strictEqual(DB.montar(D(), { tipo: 'projeto', id: 'jarvis' }, 30, agora).heroi.delta, null));
caso('tema junta projetos diferentes e aceita sem acento', () => { const m = DB.montar(D(), { tipo: 'tema', termo: 'seguranca' }, 30, agora); assert.strictEqual(m.heroi.valor, 1); assert.ok(DB.montar(D(), { tipo: 'tema', termo: 'nadaaver' }, 30, agora).vazio); });
caso('assunto só do vault funciona', () => { const m = DB.montar(D(), { tipo: 'projeto', id: 'canal' }, 30, agora); assert.strictEqual(m.temCodigo, false); assert.strictEqual(m.proximo.texto, 'gravar'); });
caso('saúde aponta o que falta', () => { const h = DB.saude(D().projetos[0]); assert.ok(h.pct > 0 && h.pct < 100); assert.strictEqual(h.itens.find((i) => i[0] === 'Testes')[1], false); });
caso('dados vazios não quebram', () => assert.ok(DB.montar({ projetos: [], sessoes: [] }, { tipo: 'geral' }, 30, agora).vazio));
let f = 0; casos.forEach(([n, c]) => { try { c(); console.log('ok   ' + n); } catch (e) { f++; console.log('FALHA ' + n + ': ' + e.message); } }); process.exit(f ? 1 : 0);
