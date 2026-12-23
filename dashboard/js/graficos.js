/*
  Dashboard do Ultron: gráficos em SVG (window.GR), sem biblioteca.

  O que faz: barras empilhadas, linhas, rosca, anel de porcentagem e mapa de horários. Cada função devolve um elemento
  pronto; a animação de entrada é do CSS. Passar o mouse mostra o valor exato.
  Perguntas rápidas:
  - Por que não uma biblioteca pronta? Estes cinco gráficos cabem em poucas linhas, abrem na hora e sem internet.
*/
window.GR = (function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  function el(tag, at, pai, txt) { var e = document.createElementNS(NS, tag); for (var k in at) { if (k === 'style') e.style.cssText = at[k]; else e.setAttribute(k, at[k]); } /* style assim funciona na janela do Ultron, que barra estilo embutido */ if (txt != null) e.textContent = txt; if (pai) pai.appendChild(e); return e; }
  function num(v, casas) { return Math.abs(v) >= 10000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: Math.abs(v) >= 100000 ? 0 : 1 }) + ' mil' : v.toLocaleString('pt-BR', { minimumFractionDigits: casas || 0, maximumFractionDigits: casas || 0 }); }
  // Topo "redondo" do eixo, sempre divisível por 4 para as linhas não caírem em número quebrado
  function teto(v) { if (v <= 4) return 4; var p = Math.pow(10, Math.floor(Math.log10(v))); return [1, 1.2, 1.6, 2, 2.4, 3.2, 4, 6, 8, 10, 12].map(function (x) { return Math.round(x * p); }).filter(function (x) { return x >= v && x % 4 === 0; })[0] || Math.ceil(v / 4) * 4; }

  var dica = null;
  function mostrar(e, t) { if (!dica) { dica = document.createElement('div'); dica.id = 'dica'; document.body.appendChild(dica); } dica.textContent = t; dica.hidden = false; var w = dica.offsetWidth; dica.style.transform = 'translate(' + Math.max(6, Math.min(innerWidth - w - 6, e.clientX - w / 2)) + 'px,' + Math.max(6, e.clientY - 42) + 'px)'; }
  function ouvir(no, t) { no.addEventListener('pointermove', function (e) { mostrar(e, t); }); no.addEventListener('pointerleave', function () { if (dica) dica.hidden = true; }); }

  function eixo(s, W, H, b, max, xi) { for (var i = 0; i <= 4; i++) { var y = 10 + (b - 10) * i / 4; el('line', { x1: xi, x2: W - 4, y1: y, y2: y, class: 'grade' }, s); el('text', { x: xi - 8, y: y + 4, class: 'eixo', 'text-anchor': 'end' }, s, num(max * (4 - i) / 4)); } }
  function barras(l) {
    var W = 420, H = 230, b = 200, xi = 34, s = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Commits por período' }), max = teto(Math.max.apply(null, l.map(function (d) { return d.novas + d.outras; }))), pw = (W - xi - 4) / l.length, w = Math.min(26, pw * 0.62);
    eixo(s, W, H, b, max, xi);
    l.forEach(function (d, i) {
      var x = xi + pw * i + (pw - w) / 2, h1 = d.outras / max * (b - 10), h2 = d.novas / max * (b - 10), g = el('g', { class: 'sobe', style: '--i:' + i }, s);
      if (h1) el('rect', { x: x, y: b - h1, width: w, height: h1, rx: Math.min(5, h1 / 2), class: 'preto' }, g);
      if (h2) el('rect', { x: x, y: b - h1 - h2 - (h1 ? 3 : 0), width: w, height: h2, rx: Math.min(5, h2 / 2), class: 'cor' }, g);
      if (l.length <= 11 || i % 2 === (l.length - 1) % 2) el('text', { x: x + w / 2, y: H - 8, class: 'eixo', 'text-anchor': 'middle' }, s, d.rot);
      ouvir(el('rect', { x: xi + pw * i, y: 4, width: pw, height: b, fill: 'transparent' }, s), d.rot + ': ' + d.novas + (d.novas === 1 ? ' novidade, ' : ' novidades, ') + d.outras + (d.outras === 1 ? ' outro' : ' outros'));
    });
    return s;
  }
  function linhas(l) {
    var W = 860, H = 340, b = 304, xi = 58, s = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Linhas novas e removidas' }), max = teto(Math.max.apply(null, l.map(function (d) { return Math.max(d.mais, d.menos); }))), px = (W - xi - 24) / Math.max(1, l.length - 1);
    eixo(s, W, H, b, max, xi);
    function pt(k) { return l.map(function (d, i) { return [xi + 6 + px * i, b - d[k] / max * (b - 10)]; }); }
    // Curva suave que nunca passa do ponto: a subida e a descida não inventam pico
    function curva(p) { return p.map(function (q, i) { if (!i) return 'M' + q; var a = p[i - 1], m = (a[0] + q[0]) / 2; return 'C' + m + ',' + a[1] + ' ' + m + ',' + q[1] + ' ' + q; }).join(''); }
    var A = pt('mais'), B = pt('menos'), d = el('defs', {}, s), g = el('linearGradient', { id: 'sombraL', x2: 0, y2: 1 }, d); el('stop', { offset: 0, class: 's1' }, g); el('stop', { offset: 1, class: 's2' }, g);
    el('path', { d: curva(A) + 'L' + A[A.length - 1][0] + ',' + b + 'L' + A[0][0] + ',' + b + 'Z', fill: 'url(#sombraL)', class: 'surge' }, s);
    el('path', { d: curva(B), class: 'fio pretoF', pathLength: 1 }, s); el('path', { d: curva(A), class: 'fio corF', pathLength: 1 }, s);
    var mira = el('g', { class: 'mira' }, s), ml = el('line', { y1: 10, y2: b, class: 'grade forte' }, mira), m1 = el('circle', { r: 5, class: 'cor' }, mira), m2 = el('circle', { r: 5, class: 'preto' }, mira);
    l.forEach(function (q, i) {
      if (l.length <= 11 || i % 2 === (l.length - 1) % 2) el('text', { x: A[i][0], y: H - 10, class: 'eixo', 'text-anchor': 'middle' }, s, q.rot);
      var r = el('rect', { x: A[i][0] - px / 2, y: 0, width: px || W, height: b, fill: 'transparent' }, s); ouvir(r, q.rot + ': ' + num(q.mais) + ' novas, ' + num(q.menos) + ' removidas');
      r.addEventListener('pointerenter', function () { mira.classList.add('on'); ml.setAttribute('x1', A[i][0]); ml.setAttribute('x2', A[i][0]); m1.setAttribute('cx', A[i][0]); m1.setAttribute('cy', A[i][1]); m2.setAttribute('cx', B[i][0]); m2.setAttribute('cy', B[i][1]); }); r.addEventListener('pointerleave', function () { mira.classList.remove('on'); });
    });
    return s;
  }
  function rosca(itens, centro, rotulo) {
    var s = el('svg', { viewBox: '0 0 200 200', role: 'img', 'aria-label': 'Divisão por categoria', class: 'rosca' }), tot = itens.reduce(function (a, x) { return a + x[1]; }, 0) || 1, ac = 0, C = 2 * Math.PI * 80;
    itens.forEach(function (x, i) { var f = x[1] / tot, v = itens.length > 1 ? 3 : 0, c = el('circle', { cx: 100, cy: 100, r: 80, class: 'fatia f' + i, 'stroke-dasharray': Math.max(1, f * C - v) + ' ' + C, transform: 'rotate(' + (ac * 360 - 90) + ' 100 100)', style: '--i:' + i }, s); ac += f; ouvir(c, x[0] + ': ' + Math.round(f * 100) + '%'); });
    el('text', { x: 100, y: 102, class: 'centro', 'text-anchor': 'middle' }, s, num(centro)); el('text', { x: 100, y: 122, class: 'eixo', 'text-anchor': 'middle' }, s, rotulo); return s;
  }
  function anel(pct) { var s = el('svg', { viewBox: '0 0 100 100', class: 'anel', role: 'img', 'aria-label': pct + '%' }), C = 2 * Math.PI * 41; el('circle', { cx: 50, cy: 50, r: 41, class: 'trilho' }, s); if (pct) el('circle', { cx: 50, cy: 50, r: 41, class: 'volta', 'stroke-dasharray': C * pct / 100 + ' ' + C, transform: 'rotate(-90 50 50)' }, s); el('text', { x: 50, y: 57, class: 'pct', 'text-anchor': 'middle' }, s, pct + '%'); return s; }
  function calor(m) {
    var s = el('svg', { viewBox: '0 0 900 188', role: 'img', 'aria-label': 'Commits por dia da semana e hora', class: 'calorS' }), max = Math.max.apply(null, m.map(function (l) { return Math.max.apply(null, l); })) || 1, D = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
    m.forEach(function (l, i) { el('text', { x: 0, y: 17 + i * 23, class: 'eixo' }, s, D[i]); l.forEach(function (v, h) { var r = el('rect', { x: 40 + h * 35.8, y: 3 + i * 23, width: 31, height: 18, rx: 6, class: v ? 'cor' : 'nada', style: v ? 'opacity:' + (0.25 + 0.75 * v / max).toFixed(2) : '' }, s); ouvir(r, D[i] + ', ' + h + 'h: ' + v + (v === 1 ? ' commit' : ' commits')); }); });
    for (var h = 0; h < 24; h += 3) el('text', { x: 55 + h * 35.8, y: 183, class: 'eixo', 'text-anchor': 'middle' }, s, h + 'h'); return s;
  }
  return { barras: barras, linhas: linhas, rosca: rosca, anel: anel, calor: calor, num: num };
})();
