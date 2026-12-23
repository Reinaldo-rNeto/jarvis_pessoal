/*
  Dashboard do Ultron: monta a tela, troca de página e conversa com o Ultron.

  O que faz: lê dados.js (feito pelo coletar.py), entende o pedido (calculo.js) e desenha (graficos.js).
  Mensagens, quando aberto com ?embutido=1 dentro do Ultron:
    chegam: { sb3d: 'mostrar' }, { sb3d: 'pausar' }, { sb3d: 'modo', texto }, { sb3d: 'dashboard', texto: 'o pedido inteiro' }
    saem:   'pronto', 'visivel', 'fechar'

  Perguntas rápidas:
  - Como abre tão rápido? Os dados já estão na memória quando você pede. Só falta desenhar, e isso leva milésimos.
  - E se os dados mudaram? Ele desenha com o que tem e, por trás, relê dados.js; se houver novidade, atualiza sozinho.
  - Sem dados.js? Mostra um exemplo fictício e avisa.
  - O que fica guardado no navegador? Só os assuntos fixados e o período (chave dash-ultron).
*/
(function () {
  'use strict';
  var $ = function (q) { return document.querySelector(q); }, embutido = /[?&]embutido=1/.test(location.search) && window.parent !== window, html = document.documentElement;
  if (embutido) html.classList.add('embutido');
  var D = null, exemplo = false, st = { assunto: { tipo: 'geral' }, dias: 30, pagina: 'visao', fixos: [] }, M = null, filtro = '', visivel = !embutido;
  try { var g = JSON.parse(localStorage.getItem('dash-ultron') || '{}'); if ([7, 30, 90].indexOf(g.dias) >= 0) st.dias = g.dias; if (Array.isArray(g.fixos)) st.fixos = g.fixos.filter(function (x) { return typeof x === 'string'; }).slice(0, 12); } catch (e) { /* começa do padrão */ }
  function guardar() { try { localStorage.setItem('dash-ultron', JSON.stringify({ dias: st.dias, fixos: st.fixos })); } catch (e) { /* segue sem lembrar */ } }

  // Texto sempre por textContent: título e mensagem de commit nunca viram HTML
  function el(tag, cl, txt, pai) { var e = document.createElement(tag); if (cl) e.className = cl; if (txt != null) e.textContent = txt; if (pai) pai.appendChild(e); return e; }
  function bt(cl, txt, pai, f) { var b = el('button', cl, txt, pai); b.type = 'button'; b.addEventListener('click', f); return b; }
  function ic(d) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.innerHTML = d; return s; } // só recebe desenhos fixos daqui
  var IC = { visao: '<path d="M4 11.500 12 5l8 6.500V20h-5.500v-5h-5v5H4Z"/>', saude: '<path d="M12 20s-7.500-4.600-7.500-10A4.200 4.200 0 0 1 12 7.500 4.200 4.200 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10Z"/>', relatorio: '<path d="M12 3.500a8.500 8.500 0 1 0 8.500 8.500H12Z"/><path d="M15.500 3.800a8.500 8.500 0 0 1 4.700 4.700h-4.700Z"/>', atividade: '<path d="M5 6.500h14M5 12h14M5 17.500h9"/>',
    dias: '<rect x="4.500" y="5.500" width="15" height="14" rx="3"/><path d="M4.500 10h15M9 3.500v4M15 3.500v4"/>', linhas: '<path d="m8.500 8-4 4 4 4M15.500 8l4 4-4 4"/>', seq: '<path d="M13 3.500 6 13.500h5l-1 7 7.500-10.500h-5Z"/>', ses: '<path d="M6.500 4h8l3.500 3.500V20h-11.500Z"/><path d="M9.500 12h5M9.500 15.500h5"/>', menos: '<path d="M6 12h12"/>', media: '<path d="M4.500 17l5-5.500 3.500 3 6.500-7.500"/>', proj: '<path d="M4 6.500h6l2 2.500h8v9.500H4Z"/>' };

  // Número que conta até o valor, como no modelo. Curto: em meio segundo está pronto
  var calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function conta(e, v, casas) { if (calmo || !v) { e.textContent = GR.num(v, casas); return; } var t0 = performance.now(); (function f(t) { var u = Math.min(1, Math.max(0, (t - t0) / 550)), k = 1 - Math.pow(1 - u, 3); e.textContent = GR.num(casas ? v * k : Math.round(v * k), casas); if (u < 1) requestAnimationFrame(f); })(t0); e.dataset.v = v; }
  function selo(pai, k) { var p = el('p', 'compara', null, pai); if (k.delta === null || k.delta === undefined) { el('span', '', k.semBase || 'sem período anterior para comparar', p); return; } var s = el('b', k.neutro || !k.delta ? 'igual' : k.delta > 0 ? 'bom' : 'ruim', (k.delta > 0 ? '+' : '') + k.delta.toLocaleString('pt-BR') + '%', p); s.title = 'Comparado com os ' + st.dias + ' dias anteriores'; el('span', '', 'que antes', p); }
  function cartao(cl, pai, titulo) { var c = el('section', 'cartao entra ' + (cl || ''), null, pai); c.style.setProperty('--n', pai.children.length - 1); if (titulo) el('h2', '', titulo, c); return c; }
  function legenda(pai, l) { var g = el('p', 'leg', null, pai); l.forEach(function (x) { el('span', x[1], x[0], g); }); }
  function maiuscula(s) { return s ? s[0].toUpperCase() + s.slice(1) : ''; }
  function quando(t) { var a = new Date(t), h = new Date(), d = Math.round((new Date(h.getFullYear(), h.getMonth(), h.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5); return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : d < 30 ? 'há ' + d + ' dias' : a.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }); }

  // ---- Páginas ------------------------------------------------------------------------------------
  function visao(p) {
    var h = cartao('heroi', p), topo = el('div', 'linha', null, h); el('h2', '', M.heroi.rotulo + ' em ' + st.dias + ' dias', topo); if (M.ultimo) el('span', 'etq', 'último ' + quando(M.ultimo), topo);
    conta(el('strong', 'num grande', '', h), M.heroi.valor); selo(h, M.heroi);
    var a = el('div', 'acoes', null, h);
    if (M.github) link(a, 'preto', 'Abrir no GitHub', M.github); else bt('preto', 'Ver relatório', a, function () { ir('relatorio'); });
    if (M.obsidian) link(a, 'branco', 'Abrir a nota', M.obsidian); else bt('branco', 'Ver atividade', a, function () { ir('atividade'); });
    if (M.trio.length) { var t = el('div', 'dentro', null, h); el('h3', '', M.trioTitulo, t); var g = el('div', 'trio', null, t); M.trio.forEach(function (x) { var c = el('div', '', null, g); el('span', '', x[0], c); el('b', '', GR.num(x[1]), c); }); }

    var q = cartao('quatro', p); M.kpis.forEach(function (k, i) { kpi(q, k, ['dias', 'linhas', 'seq', 'ses'][i], !i); });

    var b = cartao('', p, M.temCodigo ? 'Ritmo de commits' : 'Ritmo'), db = el('div', 'dentro cheio', null, b);
    if (M.temCodigo) { legenda(db, [['Novidades', 'lcor'], ['Outros', 'lpreto']]); db.appendChild(GR.barras(M.fatias)); } else el('p', 'vago', 'Este assunto não tem código. O movimento dele aparece nas sessões do vault.', db);

    var r = cartao('', p, 'Esta semana'), rt = M.ritmo, mx = Math.max(rt.agora, rt.media, 1), tr = el('div', 'barra', null, r); el('i', '', null, tr).style.setProperty('--v', rt.agora / mx * 100 + '%'); if (rt.media) el('u', '', null, tr).style.left = 'min(calc(100% - 3px),' + rt.media / mx * 100 + '%)';
    var rl = el('p', 'linha pe', null, r); el('b', '', rt.agora + ' ' + (rt.agora === 1 ? rt.o.slice(0, -1) : rt.o), rl); el('span', '', rt.media ? 'média de ' + rt.media.toLocaleString('pt-BR') + ' por semana' : 'sem média ainda', rl);

    var at = cartao('larga tabela', p), lt = el('div', 'linha', null, at); el('h2', '', 'Últimas atividades', lt); bt('texto', 'Ver todas', lt, function () { ir('atividade'); }); tabela(at, M.eventos.slice(0, 6));

    var x = cartao('escuro', p, 'Próximo passo'); el('p', 'passo', M.proximo ? maiuscula(M.proximo.texto) : 'Nenhum próximo passo anotado no vault.', x); if (M.proximo) el('p', 'fim', M.proximo.de + (M.proximo.t ? ', anotado ' + quando(M.proximo.t) : ''), x);
  }
  function kpi(pai, k, icone, forte) { var c = el('div', 'kpi' + (forte ? ' forte' : ''), null, pai), l = el('div', 'linha', null, c); el('span', '', k.rotulo, l); var i = el('i', 'bola', null, l); i.appendChild(ic(IC[icone])); var v = el('p', 'num', '', c), n = el('strong', '', '', v); conta(n, k.valor, k.casas); if (k.sufixo) el('small', '', k.sufixo, v); selo(c, k.delta === null ? { delta: null, semBase: 'sem comparação' } : k); return c; }
  function link(pai, cl, txt, url) { // só abre GitHub e Obsidian
    if (!/^(https:\/\/github\.com\/|obsidian:\/\/open\?)/.test(url)) return; var a = el('a', cl, txt, pai); a.href = url; a.rel = 'noopener'; if (url[0] === 'h') a.target = '_blank';
  }
  function tabela(pai, l) {
    if (!l.length) { el('p', 'vago', 'Nada por aqui ainda.', pai); return; }
    var t = el('table', '', null, pai), c = el('tr', '', null, el('thead', '', null, t)), b = el('tbody', '', null, t); ['O que foi feito', st.assunto.tipo === 'projeto' ? null : 'Projeto', 'Tipo', 'Linhas', 'Quando'].forEach(function (x) { if (x) el('th', '', x, c); });
    l.forEach(function (e) { var r = el('tr', '', null, b), o = el('td', 'oq', maiuscula(e.texto) || 'Sem descrição', r); o.title = e.texto; if (st.assunto.tipo !== 'projeto') el('td', '', e.nome, r); var tp = el('td', '', null, r); el('span', 'tipo ' + (e.k === 'sessao' ? 'ses' : e.tipo), e.k === 'sessao' ? 'Sessão' : DB.TIPOS[e.tipo] || 'Outros', tp); el('td', 'n', e.k === 'commit' && (e.mais || e.menos) ? '+' + GR.num(e.mais) + ' / -' + GR.num(e.menos) : '', r); el('td', 'n', quando(e.t), r); });
  }
  function saude(p) {
    if (!M.saude.length) { el('p', 'vago', 'Este assunto não tem código, então não há saúde de projeto para medir.', cartao('toda', p)); return; }
    var unico = M.saude.length === 1, med = Math.round(M.saude.reduce(function (s, x) { return s + x.pct; }, 0) / M.saude.length), pior = M.saude.slice().sort(function (a, b) { return a.pct - b.pct; });
    var h = cartao('dupla', p, unico ? 'Itens em dia' : 'Média dos projetos'), v = el('p', 'num grande', '', h), n = el('strong', '', '', v); conta(n, med); el('small', '', '%', v);
    var pd = M.saude.reduce(function (s, x) { return s + x.pendentes; }, 0), en = M.saude.reduce(function (s, x) { return s + x.enviar; }, 0);
    el('p', 'compara', pd || en ? [pd ? pd + (pd === 1 ? ' arquivo sem commit' : ' arquivos sem commit') : '', en ? en + (en === 1 ? ' commit para enviar' : ' commits para enviar') : ''].filter(Boolean).join(' e ') : 'Nada esperando commit nem envio', h);
    var tr = el('div', 'barra', null, h); el('i', '', null, tr).style.setProperty('--v', med + '%');
    if (unico) { var u = M.saude[0], q = el('div', 'dentro', null, h), tq = el('div', 'trio', null, q); [['Arquivos de teste', u.testes], ['Commits no padrão', u.padrao + '%'], ['Sem commit', u.pendentes]].forEach(function (x) { var c = el('div', '', null, tq); el('span', '', x[0], c); el('b', '', String(x[1]), c); }); }
    var f = cartao('', p, unico ? 'O que tem e o que falta' : 'O que mais falta'), itens = unico ? M.saude[0].itens : M.saude[0].itens.map(function (i, k) { var q = M.saude.filter(function (s) { return !s.itens[k][1]; }); return [i[0], !q.length, q.length ? 'Falta em ' + (q.length > 2 ? q.length + ' projetos' : q.map(function (s) { return s.nome; }).join(' e ')) : 'Todos têm']; });
    itens.slice().sort(function (a, b) { return a[1] - b[1]; }).forEach(function (i) { var l = el('div', 'item', null, f), d = el('div', '', null, l); el('b', '', i[0], d); el('span', '', i[2], d); var c = el('i', 'chave' + (i[1] ? ' on' : ''), null, l); c.setAttribute('role', 'img'); c.setAttribute('aria-label', i[1] ? 'em dia' : 'falta'); });
    if (unico) { if (M.feitas + M.abertas) { var c = cartao('', p, 'Lista da nota'); c.appendChild(GR.anel(Math.round(M.feitas / (M.feitas + M.abertas) * 100))); el('p', 'fim meio', M.feitas + ' de ' + (M.feitas + M.abertas) + ' tarefas feitas', c); } }
    else { var g = el('div', 'aneis', null, h); pior.forEach(function (s) { var c = cartao('meta', g); el('b', 'nome', s.nome, c); c.appendChild(GR.anel(s.pct)); el('span', '', s.itens.filter(function (i) { return !i[1]; }).length ? 'Falta: ' + s.itens.filter(function (i) { return !i[1]; })[0][0] : 'Tudo em dia', c); bt('branco', 'Abrir', c, function () { abrir({ tipo: 'projeto', id: s.id }); }); }); }
  }
  function relatorio(p) {
    M.relatorio.forEach(function (k, i) { var c = cartao('quarto', p); c.appendChild(kpi(el('div'), k, ['linhas', 'menos', 'media', 'proj'][i])); });
    var l = cartao('tres', p), t = el('div', 'linha', null, l); el('h2', '', 'Linhas novas e removidas', t); legenda(t, [['Novas', 'lcor'], ['Removidas', 'lpreto']]); if (M.temCodigo) l.appendChild(GR.linhas(M.fatias)); else el('p', 'vago', 'Sem código neste assunto.', l);
    var r = cartao('', p, M.rosca.titulo), tot = M.rosca.itens.reduce(function (a, x) { return a + x[1]; }, 0);
    if (!tot) el('p', 'vago', 'Nada neste período.', r); else { r.appendChild(GR.rosca(M.rosca.itens, M.rosca.centro, M.rosca.rotulo)); M.rosca.itens.forEach(function (x, i) { var d = el('div', 'fat', null, r), pc = Math.round(x[1] / tot * 100); el('span', 'pt f' + i, x[0], d); var b = el('i', 'fio f' + i, null, d); b.style.setProperty('--v', pc + '%'); el('b', '', (pc || '<1') + '%', d); }); }
    var c = cartao('toda', p, 'Quando você produz'); if (M.temCodigo && M.heroi.valor) c.appendChild(GR.calor(M.calor)); else el('p', 'vago', 'Nenhum commit neste período.', c);
  }
  function atividade(p) {
    var c = cartao('toda tabela', p), l = el('div', 'linha', null, c), n = el('h2', '', '', l), i = el('input', '', null, l), cx = el('div', '', null, c); i.type = 'search'; i.placeholder = 'Filtrar'; i.value = filtro; i.setAttribute('aria-label', 'Filtrar atividades');
    function lista() { var q = DB.norm(filtro), r = q ? M.eventos.filter(function (e) { return DB.norm(e.texto + ' ' + e.nome + ' ' + (DB.TIPOS[e.tipo] || 'sessao')).indexOf(q) >= 0; }) : M.eventos; n.textContent = r.length + (r.length === 1 ? ' registro' : ' registros'); cx.textContent = ''; tabela(cx, r.slice(0, 80)); if (r.length > 80) el('p', 'fim meio', 'Mostrando os 80 mais recentes. Use o filtro para achar o resto.', cx); }
    i.addEventListener('input', function () { filtro = i.value; lista(); }); lista();
  }
  var PAG = { visao: ['Visão geral', visao], saude: ['Saúde do projeto', saude], relatorio: ['Relatório', relatorio], atividade: ['Atividade', atividade] };

  // ---- Moldura: título, período, menu lateral e abas de assunto ------------------------------------------
  function saudacao() { var h = new Date().getHours(); return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }
  function pintar(semAnimar) {
    if (!D) return;
    M = DB.montar(D, st.assunto, st.dias);
    var p = $('#pagina'); html.classList.toggle('semanimar', !!semAnimar); p.className = st.pagina; p.textContent = ''; if (!semAnimar) $('#painel').scrollTop = 0;
    $('#titulo').textContent = M.titulo; $('#sub').textContent = st.pagina === 'visao' && M.status ? M.status[0].toUpperCase() + M.status.slice(1) : PAG[st.pagina][0] + (st.pagina === 'visao' ? '. ' + saudacao() + ', Reynas.' : '');
    if (M.vazio) { var c = cartao('toda', p, 'Não achei nada sobre isso'); el('p', 'vago', 'Procurei em ' + D.projetos.length + ' projetos e em ' + D.sessoes.length + ' sessões do vault. Tente outra palavra ou escolha um projeto no botão +.', c); } else PAG[st.pagina][1](p);
    document.querySelectorAll('#lado button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.p === st.pagina); }); document.querySelectorAll('#periodo button').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.d === st.dias); });
    var fx = $('#fixar'), ch = chave(st.assunto); fx.hidden = ch === 'geral'; fx.setAttribute('aria-pressed', st.fixos.indexOf(ch) >= 0); fx.textContent = st.fixos.indexOf(ch) >= 0 ? 'Fixado' : 'Fixar'; doca();
    $('#fonte').textContent = exemplo ? 'Dados de exemplo. Rode o atualizar.bat para ver os seus.' : 'Dados de ' + new Date(D.gerado).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  function chave(a) { return a.tipo === 'geral' ? 'geral' : a.tipo + ':' + (a.id || a.termo); }
  function deChave(k) { var i = k.indexOf(':'); if (i < 0) return { tipo: 'geral' }; var v = k.slice(i + 1); return k.slice(0, i) === 'tema' ? { tipo: 'tema', termo: v } : { tipo: 'projeto', id: v }; }
  function nomeDe(a) { if (a.tipo === 'geral') return 'Todos'; if (a.tipo === 'tema') return a.termo[0].toUpperCase() + a.termo.slice(1); var p = D.projetos.filter(function (x) { return x.id === a.id; })[0]; return p ? p.nome : null; }
  function doca() {
    var d = $('#doca'), l = ['geral'].concat(st.fixos), at = chave(st.assunto); if (l.indexOf(at) < 0) l.push(at);
    DB.recentes(D).forEach(function (p) { if (p && l.length < (embutido ? 4 : 6) && l.indexOf('projeto:' + p.id) < 0) l.push('projeto:' + p.id); });
    d.textContent = ''; l.forEach(function (k) { var a = deChave(k), n = nomeDe(a); if (!n) return; var b = bt('', n, d, function () { abrir(a); }); b.setAttribute('aria-pressed', k === at); });
    var m = bt('mais', '+', d, function () { escolher(true); }); m.setAttribute('aria-label', 'Escolher outro assunto');
  }
  function ir(pg) { st.pagina = pg; filtro = ''; pintar(); }
  function abrir(a) { st.assunto = a; filtro = ''; escolher(false); pintar(); }
  function pedir(texto) { if (!D) return; var r = DB.entender(D, texto);
    // "do trimestre" ou "relatório" sem dizer de quê: continua no assunto que já está aberto
    if (!(r.assunto.tipo === 'geral' && (r.dias || r.pagina) && !/\b(dash\w*|painel|geral|tudo|todos|projetos)\b/.test(DB.norm(texto)))) st.assunto = r.assunto;
    if (r.dias) st.dias = r.dias; st.pagina = r.pagina || 'visao'; filtro = ''; escolher(false); pintar(); }

  // Lista de tudo o que dá para abrir
  function escolher(s) {
    var e = $('#escolha'); e.hidden = !s; if (!s) return; var i = $('#busca'), l = $('#opcoes'); i.value = '';
    function lista() { var q = DB.norm(i.value), v = DB.recentes(D).concat(D.projetos).filter(function (p, k, t) { return p && t.indexOf(p) === k && (!q || p.apelidos.join(' ').indexOf(q) >= 0); }); l.textContent = ''; if (q) { var b = bt('', '', l, function () { abrir({ tipo: 'tema', termo: i.value.trim() }); }); el('b', '', 'Tudo sobre "' + i.value.trim() + '"', b); el('span', '', 'procura em todos', b); } v.forEach(function (p) { var b = bt('', '', l, function () { abrir({ tipo: 'projeto', id: p.id }); }); el('b', '', p.nome, b); el('span', '', p.semcodigo ? 'só no vault' : p.commits.length + ' commits', b); }); }
    i.oninput = lista; i.onkeydown = function (ev) { if (ev.key === 'Enter' && i.value.trim()) pedir(i.value); }; lista(); i.focus();
  }

  // ---- Dados -------------------------------------------------------------------------------------------
  function carregar(arq, pronto) { var s = document.createElement('script'); s.src = arq + '?t=' + Date.now(); s.onload = function () { s.remove(); pronto(true); }; s.onerror = function () { s.remove(); pronto(false); }; document.head.appendChild(s); }
  function valido(d) { return d && Array.isArray(d.projetos) && Array.isArray(d.sessoes); }
  function atualizar(depois) {
    if (/[?&]exemplo=1/.test(location.search)) return usarExemplo(depois);
    carregar('dados.js', function (ok) { var n = window.DASH; if (ok && valido(n)) { var mudou = !D || exemplo || n.gerado !== D.gerado, primeira = !D; exemplo = false; if (mudou) { D = n; pintar(!primeira); } if (depois) depois(); } else if (!D) usarExemplo(depois); else if (depois) depois(); });
  }
  function usarExemplo(depois) { if (D) { if (depois) depois(); return; } carregar('exemplo/dados.js', function () { exemplo = true; D = valido(window.DASH) ? window.DASH : { projetos: [], sessoes: [], gerado: Date.now() }; pintar(); if (depois) depois(); }); }

  // ---- Ligações ------------------------------------------------------------------------------------------
  Object.keys(PAG).forEach(function (k) { var b = bt('', null, $('#lado'), function () { ir(k); }); b.dataset.p = k; b.appendChild(ic(IC[k])); el('span', '', PAG[k][0], b); });
  [[7, '7 dias'], [30, '30 dias'], [90, '90 dias']].forEach(function (x) { bt('', x[1], $('#periodo'), function () { st.dias = x[0]; guardar(); pintar(); }).dataset.d = x[0]; });
  $('#fixar').onclick = function () { var k = chave(st.assunto), i = st.fixos.indexOf(k); if (i >= 0) st.fixos.splice(i, 1); else st.fixos.push(k); guardar(); pintar(true); };
  $('#escolha').addEventListener('click', function (e) { if (e.target === this) escolher(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (!$('#escolha').hidden) escolher(false); else if (st.pagina !== 'visao') ir('visao'); else avisar('fechar'); return; }
    if (/INPUT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return; var n = +e.key; if (n >= 1 && n <= 4) ir(Object.keys(PAG)[n - 1]); if (e.key === '/') { e.preventDefault(); escolher(true); }
  });
  function modo(b) { html.classList.toggle('bruto', b); }
  function avisar(t) { if (embutido) window.parent.postMessage({ sb3d: t }, '*'); }
  if (embutido) addEventListener('message', function (e) {
    if (e.source !== window.parent || !e.data || typeof e.data.sb3d !== 'string') return; var t = String(e.data.texto || '').slice(0, 300);
    if (e.data.sb3d === 'mostrar') { visivel = true; html.classList.remove('parado'); requestAnimationFrame(function () { requestAnimationFrame(function () { avisar('visivel'); }); }); atualizar(); }
    else if (e.data.sb3d === 'dashboard') pedir(t); else if (e.data.sb3d === 'pausar') { visivel = false; html.classList.add('parado'); } else if (e.data.sb3d === 'modo') modo(t === 'bruto');
  });
  setInterval(function () { if (visivel && !document.hidden) atualizar(); }, 20000);
  atualizar(function () { avisar('pronto'); });
  window.DASHAPP = { pedir: pedir, ir: ir, estado: st, modelo: function () { return M; }, modo: modo };
})();
