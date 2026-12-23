/*
  Dashboard do Ultron: as contas (window.DB). Só lógica, sem tela.

  O que faz:
  - DB.entender(dados, texto): descobre do que é o dashboard. "dashboard do missões" vira um projeto; "da semana" vira
    período; "relatório" vira página; um assunto que não é projeto ("segurança", "voz") vira uma busca em tudo.
  - DB.montar(dados, assunto, dias, agora): calcula os números daquele assunto. Vale para projeto, tema ou geral.

  Como testar: node tests/test_calculo.js

  Perguntas rápidas:
  - Quais indicadores são padrão? Commits, dias ativos, linhas novas, maior sequência de dias e sessões no vault, sempre
    comparados com o período anterior. Depois: ritmo da semana, próximo passo, saúde do projeto e para onde foi o esforço.
  - Por que "dias ativos" e não horas? O git não sabe quantas horas você trabalhou. Prefiro não inventar.
  - O período anterior está vazio? Aí não mostro porcentagem, porque ela não diria nada.
*/
window.DB = (function () {
  'use strict';
  var DIA = 864e5, TIPOS = { feat: 'Novidades', fix: 'Correções', docs: 'Documentação', refactor: 'Melhorias', perf: 'Melhorias', style: 'Melhorias', test: 'Testes', chore: 'Manutenção', build: 'Manutenção', ci: 'Manutenção', outro: 'Outros' };

  function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function meiaNoite(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function diaDe(t) { var d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DIA); } // número do dia, imune a fuso
  function soma(l, f) { return l.reduce(function (s, x) { return s + f(x); }, 0); }

  // Tudo o que aconteceu, numa lista só, do mais novo para o mais antigo
  function eventos(D) {
    if (D._ev) return D._ev;
    var ev = [];
    D.projetos.forEach(function (p) { (p.commits || []).forEach(function (c) { ev.push({ t: c[0] * 1000, k: 'commit', tipo: c[1], mais: c[2], menos: c[3], texto: c[4].replace(/^\w+(\([^)]*\))?!?:\s*/, ''), p: p.id, nome: p.nome }); }); });
    var nomes = {}; D.projetos.forEach(function (p) { nomes[p.id] = p.nome; });
    D.sessoes.forEach(function (s) { var a = s.d.split('-'); ev.push({ t: new Date(+a[0], a[1] - 1, +a[2], 12).getTime(), k: 'sessao', tipo: 'sessao', mais: 0, menos: 0, texto: s.texto, proximo: s.proximo, p: s.p, nome: nomes[s.p] || s.nome || 'Vault' }); });
    ev.sort(function (a, b) { return b.t - a.t; });
    Object.defineProperty(D, '_ev', { value: ev, enumerable: false });
    return ev;
  }

  // Projetos com movimento recente primeiro
  function recentes(D) {
    var v = {}, l = [];
    eventos(D).forEach(function (e) { if (e.p && !v[e.p]) { v[e.p] = 1; l.push(e.p); } });
    return l.map(function (id) { return D.projetos.filter(function (p) { return p.id === id; })[0]; });
  }

  // ---- Entender o pedido ---------------------------------------------------------------------
  var LIXO = /\b(ultron|dashboards?|deshboard|dash|painel|paineis|indicadores|kpis?|numeros|metricas|relatorios?|saude|atividades?|visao|geral|mostra\w*|abr[ae]\w*|ger[ae]\w*|cri[ae]\w*|faz|faca|quero|ver|ve|me|mim|um|uma|o|a|os|as|do|da|dos|das|de|no|na|nos|nas|com|sobre|pra|para|por|favor|meus?|minhas?|projetos?|agora|ai|hoje|semana|semanal|mes|mensal|trimestre|ultim[oa]s?|dias|7|30|90|tudo|todos|todas|e|como|esta|estao|anda\w*)\b/g;
  function entender(D, texto) {
    var t = ' ' + norm(texto) + ' ', r = { assunto: { tipo: 'geral' } };
    if (/ (hoje|semana|semanal|7 dias) /.test(t)) r.dias = 7; else if (/ (trimestre|90 dias|tres meses) /.test(t)) r.dias = 90; else if (/ (mes|mensal|30 dias) /.test(t)) r.dias = 30;
    if (/ relatorios? /.test(t)) r.pagina = 'relatorio'; else if (/ (saude|organizacao) /.test(t)) r.pagina = 'saude'; else if (/ (atividades?|historico) /.test(t)) r.pagina = 'atividade';
    // Nome ou apelido inteiro dentro da frase; o mais comprido ganha
    var melhor = null, tam = 0;
    D.projetos.forEach(function (p) { p.apelidos.forEach(function (a) { if (a.length > tam && a.length > 1 && t.indexOf(' ' + a + ' ') >= 0) { melhor = p; tam = a.length; } }); });
    if (melhor) { r.assunto = { tipo: 'projeto', id: melhor.id }; return r; }
    if (/ (disso|disto|isso|isto|nisso|(desse|deste|nesse|esse|este) projeto|estamos (fazendo|produzindo)|(que|quem) (to|estou) fazendo) /.test(t)) { var u = recentes(D)[0]; if (u) r.assunto = { tipo: 'projeto', id: u.id }; return r; }
    var resto = t.replace(LIXO, ' ').replace(LIXO, ' ').replace(/\s+/g, ' ').trim();
    if (!resto) return r;
    // Pedaço do nome ("prado", "dbt"): serve se apontar para um projeto só, ou para o mais recente deles
    var pal = resto.split(' ').filter(function (w) { return w.length > 2; });
    var ord = recentes(D).concat(D.projetos), cand = null, pt = 0;
    ord.forEach(function (p) { var nomes = ' ' + p.apelidos.join(' ') + ' ', s = pal.filter(function (w) { return nomes.indexOf(' ' + w + ' ') >= 0 || (w.length > 4 && nomes.indexOf(' ' + w) >= 0); }).length; if (s > pt) { pt = s; cand = p; } });
    if (cand && pt >= pal.length / 2) { r.assunto = { tipo: 'projeto', id: cand.id }; return r; }
    // Mostra a palavra como você escreveu, com acento
    var orig = {}; String(texto).split(/[^\p{L}\p{N}]+/u).forEach(function (w) { orig[norm(w)] = w.toLowerCase(); });
    r.assunto = { tipo: 'tema', termo: resto.split(' ').map(function (w) { return orig[w] || w; }).join(' ') };
    return r;
  }
  function doAssunto(D, a) {
    var ev = eventos(D);
    if (a.tipo === 'projeto') return ev.filter(function (e) { return e.p === a.id; });
    if (a.tipo === 'tema') { var pal = norm(a.termo).split(' '); return ev.filter(function (e) { var x = ' ' + norm(e.texto + ' ' + (e.proximo || '') + ' ' + e.nome); return pal.every(function (w) { return x.indexOf(' ' + (w.length > 5 ? w.slice(0, -1) : w)) >= 0; }); }); }
    return ev;
  }

  // ---- Contas -----------------------------------------------------------------------------------
  function delta(a, b) { return b > 0 ? Math.round((a - b) / b * 100) : null; }
  function diasAtivos(l) { var s = {}; l.forEach(function (e) { s[diaDe(e.t)] = 1; }); return Object.keys(s).map(Number).sort(function (a, b) { return a - b; }); }
  function sequencia(l) { var d = diasAtivos(l), m = 0, c = 0; d.forEach(function (x, i) { c = i && x === d[i - 1] + 1 ? c + 1 : 1; m = Math.max(m, c); }); return m; }
  function contar(l, f) { var o = {}; l.forEach(function (e) { var k = f(e); if (k) o[k] = (o[k] || 0) + 1; }); return ordenar(o); }
  function ordenar(o) { return Object.keys(o).map(function (k) { return [k, o[k]]; }).sort(function (a, b) { return b[1] - a[1]; }); }
  function juntarResto(l, n) { if (l.length <= n) return l; var r = l.slice(0, n - 1); r.push(['Outros', soma(l.slice(n - 1), function (x) { return x[1]; })]); var o = {}; r.forEach(function (x) { o[x[0]] = (o[x[0]] || 0) + x[1]; }); return ordenar(o); }

  function montar(D, a, dias, agora) {
    agora = agora || Date.now();
    var todos = doAssunto(D, a), fim = meiaNoite(agora) + DIA, hoje = diaDe(agora);
    var dentro = function (e) { return hoje - diaDe(e.t) < dias && diaDe(e.t) <= hoje; }, antes = function (e) { var d = hoje - diaDe(e.t); return d >= dias && d < 2 * dias; };
    var ev = todos.filter(dentro), va = todos.filter(antes), com = function (l) { return l.filter(function (e) { return e.k === 'commit'; }); }, ses = function (l) { return l.filter(function (e) { return e.k === 'sessao'; }); };
    var c = com(ev), ca = com(va), s = ses(ev), sa = ses(va), proj = a.tipo === 'projeto' ? D.projetos.filter(function (p) { return p.id === a.id; })[0] : null;
    var temCodigo = com(todos).length > 0, mais = soma(c, function (e) { return e.mais; }), menos = soma(c, function (e) { return e.menos; }), at = diasAtivos(ev).length;

    // Fatias do gráfico: por dia na semana, a cada 3 dias no mês, por semana no trimestre
    var passo = dias <= 7 ? 1 : dias <= 30 ? 3 : 7, n = Math.ceil(dias / passo), fatias = [];
    for (var i = n - 1; i >= 0; i--) {
      var ate = hoje - i * passo, de = ate - passo + 1, l = ev.filter(function (e) { var d = diaDe(e.t); return d >= de && d <= ate; }), dt = new Date(fim - DIA - (i * passo) * DIA + DIA / 2);
      fatias.push({ rot: dias <= 7 ? ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][dt.getDay()] : dt.getDate() + '/' + (dt.getMonth() + 1), novas: com(l).filter(function (e) { return e.tipo === 'feat'; }).length, outras: com(l).filter(function (e) { return e.tipo !== 'feat'; }).length, sessoes: ses(l).length, mais: soma(l, function (e) { return e.mais; }), menos: soma(l, function (e) { return e.menos; }) });
    }

    // Ritmo: a semana de agora contra a média das quatro anteriores
    var base = temCodigo ? com(todos) : ses(todos), sem = base.filter(function (e) { return hoje - diaDe(e.t) < 7; }).length, quatro = base.filter(function (e) { var d = hoje - diaDe(e.t); return d >= 7 && d < 35; }).length / 4;

    // Próximo passo: a sessão mais nova com próximo definido; se não houver, o que está na nota
    var ps = ses(todos).filter(function (e) { return e.proximo && !/^nada pendente/i.test(e.proximo); })[0];
    var prox = ps ? { texto: ps.proximo, de: ps.nome, t: ps.t } : proj && proj.proximo ? { texto: proj.proximo, de: proj.nome } : null;

    var porProj = contar(temCodigo ? c : ev, function (e) { return e.nome; }), porTipo = contar(c, function (e) { return TIPOS[e.tipo] || 'Outros'; });
    var envolvidos = a.tipo === 'projeto' ? (proj ? [proj] : []) : recentes(D).filter(function (p) { return p && !p.semcodigo && (a.tipo === 'geral' || todos.some(function (e) { return e.p === p.id; })); });

    // Rosca: no projeto, do que o código é feito; no resto, para onde foi o esforço
    var rosca = proj && !proj.semcodigo && Object.keys(proj.ling || {}).length ? { titulo: 'Do que é feito', centro: proj.arquivos, rotulo: 'arquivos', itens: juntarResto(ordenar(proj.ling), 5) }
      : { titulo: a.tipo === 'projeto' ? 'Tipo de trabalho' : 'Para onde foi o esforço', centro: temCodigo ? c.length : ev.length, rotulo: temCodigo ? 'commits' : 'registros', itens: juntarResto(a.tipo === 'projeto' ? (porTipo.length ? porTipo : [['Sessões', s.length]]) : porProj, 5) };

    // Mapa de quando você produz: 7 dias por 24 horas (sessão do vault não tem hora, então só commit)
    var calor = Array.from({ length: 7 }, function () { return new Array(24).fill(0); });
    c.forEach(function (e) { var d = new Date(e.t); calor[(d.getDay() + 6) % 7][d.getHours()]++; });

    return {
      assunto: a, titulo: proj ? proj.nome : a.tipo === 'tema' ? a.termo[0].toUpperCase() + a.termo.slice(1) : 'Todos os projetos', status: proj && proj.status, dias: dias, vazio: !todos.length, temCodigo: temCodigo,
      github: proj && proj.github, obsidian: proj && proj.obsidian, ultimo: todos.length ? todos[0].t : null,
      heroi: temCodigo ? { rotulo: 'Commits', valor: c.length, delta: delta(c.length, ca.length) } : { rotulo: 'Registros no vault', valor: s.length, delta: delta(s.length, sa.length) },
      trio: (a.tipo === 'projeto' ? porTipo : porProj).slice(0, 3), trioTitulo: a.tipo === 'projeto' ? 'Tipo de trabalho' : 'Mais ativos',
      kpis: [
        { rotulo: 'Dias ativos', valor: at, sufixo: ' de ' + dias, delta: delta(at, diasAtivos(va).length) },
        { rotulo: 'Linhas novas', valor: mais, delta: delta(mais, soma(ca, function (e) { return e.mais; })) },
        { rotulo: 'Maior sequência', valor: sequencia(ev), sufixo: sequencia(ev) === 1 ? ' dia' : ' dias', delta: delta(sequencia(ev), sequencia(va)) },
        { rotulo: 'Sessões no vault', valor: s.length, delta: delta(s.length, sa.length) }],
      relatorio: [
        { rotulo: 'Linhas novas', valor: mais, delta: delta(mais, soma(ca, function (e) { return e.mais; })) },
        { rotulo: 'Linhas removidas', valor: menos, delta: delta(menos, soma(ca, function (e) { return e.menos; })), neutro: true },
        { rotulo: 'Commits por dia ativo', valor: diasAtivos(c).length ? c.length / diasAtivos(c).length : 0, casas: 1, delta: diasAtivos(ca).length ? delta(c.length / Math.max(1, diasAtivos(c).length), ca.length / diasAtivos(ca).length) : null },
        { rotulo: 'Projetos tocados', valor: contar(ev, function (e) { return e.p; }).length, delta: null }],
      fatias: fatias, ritmo: { agora: sem, media: Math.round(quatro * 10) / 10, o: temCodigo ? 'commits' : 'registros' }, proximo: prox, rosca: rosca, calor: calor,
      eventos: todos, saude: envolvidos.filter(function (p) { return !p.semcodigo; }).map(saude), feitas: proj ? proj.feitas || 0 : 0, abertas: proj ? proj.abertas || 0 : 0
    };
  }

  // Saúde de um projeto: itens de sim ou não, e a porcentagem é quantos estão em dia
  function saude(p) {
    var c = p.commits || [], padrao = c.length ? c.filter(function (x) { return x[1] !== 'outro'; }).length / c.length : 0;
    var itens = [
      ['README', !!p.readme, 'Explica o projeto para quem chega'], ['Testes', p.testes > 0, p.testes ? p.testes + (p.testes === 1 ? ' arquivo de teste' : ' arquivos de teste') : 'Nenhum arquivo de teste ainda'],
      ['.gitignore', !!p.gitignore, 'Evita subir o que não deve'], ['Licença', !!p.licenca, p.licenca ? 'Diz como podem usar o código' : 'Falta só se o repositório for público'],
      ['Cópia no GitHub', !!p.remoto && !p.enviar, !p.remoto ? 'Só existe neste computador' : p.enviar ? p.enviar + (p.enviar === 1 ? ' commit para enviar' : ' commits para enviar') : 'Tudo enviado'],
      ['Tudo commitado', !p.pendentes, p.pendentes ? p.pendentes + (p.pendentes === 1 ? ' arquivo esperando commit' : ' arquivos esperando commit') : 'Nada solto'],
      ['Commits no padrão', padrao >= 0.8, Math.round(padrao * 100) + '% seguem feat, fix, docs...']];
    return { id: p.id, nome: p.nome, itens: itens, pct: Math.round(itens.filter(function (i) { return i[1]; }).length / itens.length * 100), testes: p.testes || 0, pendentes: p.pendentes || 0, enviar: p.enviar || 0, padrao: Math.round(padrao * 100) };
  }

  return { norm: norm, entender: entender, montar: montar, recentes: recentes, saude: saude, TIPOS: TIPOS };
})();
