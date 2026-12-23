/*
  Escritório do Ultron: o cenário (window.ES.criarCenario).

  O que faz: constrói a sala, os móveis (lendo a planta de mapa.js), o neon, a rua com árvores, e o prédio com a
  cobertura. Devolve { atualizar(t, dt, info), modo(bruto), predio(abrir), monitores(lista), placar(dados), andarGente }.

  Perguntas rápidas:
  - Por que tudo é feito de caixas? É o estilo (voxel) e é leve: centenas de caixas viram UM desenho só (Coletor).
  - Alguma imagem é baixada? Não. Telas, janelas e placas são desenhadas aqui num canvas.
  - Por que tem neve? Em dezembro (até Reis) entra o clima de Natal: neve, luzinhas e árvore. No resto do ano, parque verde.
  - A sombra pesa? A dos móveis é calculada uma vez só. Os personagens usam uma manchinha no chão.
*/
window.ES = window.ES || {};

// Junta muitas formas simples numa malha só, cada uma com sua cor
ES.Coletor = function () {
  var pos = [], nor = [], cor = [], c = new THREE.Color(), m = new THREE.Matrix4(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  var eu = {
    geo: function (g, matriz, hex) {
      g = g.index ? g.toNonIndexed() : g; c.set(hex); nm.getNormalMatrix(matriz);
      var p = g.attributes.position, n = g.attributes.normal;
      for (var i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(matriz); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); cor.push(c.r, c.g, c.b);
      }
      return eu;
    },
    // Caixa: centro em x e z, y é a BASE; giro opcional em volta do eixo vertical
    cx: function (x, y, z, w, h, d, hex, giro) { m.makeRotationY(giro || 0).setPosition(x, y + h / 2, z); return eu.geo(new THREE.BoxGeometry(w, h, d), m, hex); },
    cil: function (x, y, z, r, h, hex, r2, lados) { m.identity().setPosition(x, y + h / 2, z); return eu.geo(new THREE.CylinderGeometry(r2 == null ? r : r2, r, h, lados || 14), m, hex); },
    pronto: function () {
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
      return g;
    }
  };
  return eu;
};

ES.criarCenario = function (cena, R) {
  'use strict';
  var cfg = ES.config, S = cfg.sala, M = ES.mapa, agora = new Date(), LARG = S.x1 - S.x0, PROF = S.z1 - S.z0;
  var natal = agora.getMonth() === 11 || (agora.getMonth() === 0 && agora.getDate() <= 6);
  var matCor = new THREE.MeshLambertMaterial({ vertexColors: true });
  var matNeon = new THREE.MeshBasicMaterial({ color: cfg.neon.normal }), matNeon2 = new THREE.MeshBasicMaterial({ color: cfg.neonAlto.normal });
  var matLuz = new THREE.MeshBasicMaterial({ vertexColors: true });

  function malha(col, mat, pai, sombra) {
    var o = new THREE.Mesh(col.pronto ? col.pronto() : col, mat);
    if (sombra) { o.castShadow = true; o.receiveShadow = true; }
    (pai || cena).add(o); return o;
  }
  // Canvas que vira textura; redesenhar(f) pinta de novo e avisa a placa de vídeo
  function tela(w, h, f) {
    var k = document.createElement('canvas'); k.width = w; k.height = h;
    var g = k.getContext('2d'), t = new THREE.CanvasTexture(k); t.anisotropy = 4;
    f(g, w, h);
    return { tex: t, redesenhar: function (q) { q(g, w, h); t.needsUpdate = true; } };
  }
  function placa(w, h, tex, x, y, z, giro, pai, transp) {
    var o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: !!transp }));
    o.position.set(x, y, z); o.rotation.y = giro || 0; (pai || cena).add(o); return o;
  }

  // ---- Um andar: o que se repete no prédio inteiro ------------------------------
  var andar = new THREE.Group(); cena.add(andar);
  var a = ES.Coletor(), n1 = ES.Coletor(), n2 = ES.Coletor(), luz = ES.Coletor();
  var P = S.parede, ESC = '#191b2c', ESC2 = '#22253a', MET = '#31354f', MAD = '#6b4b3a';

  a.cx(0, -0.35, 0, LARG + 0.5, 0.35, PROF + 0.5, '#12131f');
  for (var i = 0; i < LARG; i += 2) for (var j = 0; j < PROF; j += 2) a.cx(S.x0 + i + 1, 0, S.z0 + j + 1, 1.97, 0.02, 1.97, (i + j) % 4 ? '#3a3d56' : '#373a52');
  // Piso de madeira na área de lazer
  for (i = 0; i < 26; i++) a.cx(S.x0 + i + 0.5, 0.02, 5.25, 0.97, 0.012, 5.4, i % 3 ? '#5a4550' : '#614a54');
  a.cx(0, 0, S.z0 - 0.12, LARG + 0.5, P, 0.24, ESC2).cx(S.x0 - 0.12, 0, 0, 0.24, P, PROF, ESC);
  for (i = 0; i < 14; i++) a.cx(S.x0 + 0.03, 0.1, S.z0 + 0.7 + i * 1.12, 0.05, P - 0.3, 0.5, i % 2 ? '#20223a' : '#1c1e33'); // ripas
  a.cx(0, 0, S.z1 + 0.1, LARG + 0.5, S.mureta, 0.2, '#1a1c2e').cx(S.x1 + 0.1, 0, 0, 0.2, S.mureta, PROF, '#1a1c2e');
  [[S.x0, S.z0], [S.x1, S.z0], [S.x0, S.z1]].forEach(function (c) { a.cx(c[0], 0, c[1], 0.36, P + 0.06, 0.36, '#2a2d46'); });
  // Neon no contorno
  n1.cx(0, P, S.z0 - 0.12, LARG + 0.6, 0.09, 0.12).cx(S.x0 - 0.12, P, 0, 0.12, 0.09, PROF + 0.2)
    .cx(0, S.mureta, S.z1 + 0.1, LARG + 0.5, 0.08, 0.1).cx(S.x1 + 0.1, S.mureta, 0, 0.1, 0.08, PROF + 0.2)
    .cx(0, -0.02, S.z1 + 0.27, LARG + 0.6, 0.06, 0.05).cx(S.x1 + 0.27, -0.02, 0, 0.05, 0.06, PROF + 0.5)
    .cx(S.x0, P / 2, S.z1 + 0.2, 0.05, P, 0.05).cx(S.x1 + 0.2, P / 2, S.z0, 0.05, P, 0.05);
  n1.cx(0, P - 0.45, S.z0 + 0.03, LARG - 0.6, 0.035, 0.03).cx(S.x0 + 0.03, P - 0.45, 0, 0.03, 0.035, PROF - 0.6);

  // Mesas: tampo, gavetas, dois monitores, teclado, caneca e cadeira. A luz de baixo muda de cor por dupla
  var CORMESA = ['#4fd8e8', '#8a7bff', '#ff9a5a', '#ff6fa5'];
  M.mesas.forEach(function (m, k) {
    a.cx(m.x, 0.7, m.z, 2.3, 0.07, 1, '#2b2e47').cx(m.x - 1.05, 0, m.z, 0.08, 0.7, 0.9, MET).cx(m.x + 0.85, 0, m.z, 0.5, 0.7, 0.85, '#262941');
    a.cx(m.x - 0.52, 0.77, m.z - 0.26, 0.1, 0.22, 0.1, MET).cx(m.x + 0.52, 0.77, m.z - 0.26, 0.1, 0.22, 0.1, MET);
    a.cx(m.x - 0.52, 0.93, m.z - 0.3, 0.98, 0.58, 0.05, '#0e0f1a').cx(m.x + 0.52, 0.93, m.z - 0.3, 0.98, 0.58, 0.05, '#0e0f1a');
    a.cx(m.x, 0.77, m.z + 0.22, 0.75, 0.03, 0.24, '#4a4e70').cx(m.x + 0.55, 0.77, m.z + 0.24, 0.12, 0.04, 0.17, '#5b608a');
    a.cil(m.x - 0.85, 0.77, m.z + 0.15, 0.07, 0.14, ['#e9e4d8', '#ff8a6a', '#7fd6c0', '#c7b2ff'][k % 4]);
    if (k % 3 === 0) a.cx(m.x + 0.98, 0.77, m.z - 0.2, 0.2, 0.12, 0.2, '#e8e2d4').cil(m.x + 0.98, 0.89, m.z - 0.2, 0.14, 0.22, '#57b46f', 0.03);
    if (k % 3 === 1) a.cx(m.x + 0.98, 0.77, m.z - 0.1, 0.24, 0.16, 0.32, '#8a5a6b').cx(m.x + 0.97, 0.93, m.z - 0.1, 0.22, 0.05, 0.3, '#5a7a9a');
    luz.cx(m.x, 0.66, m.z + 0.46, 2.2, 0.035, 0.03, CORMESA[(k % 4 >> 1) + (k > 3 ? 2 : 0)]).cx(m.x, 0.66, m.z - 0.46, 2.2, 0.035, 0.03, CORMESA[(k % 4 >> 1) + (k > 3 ? 2 : 0)]);
    var cz = m.z + 1.05;
    a.cil(m.x, 0, cz, 0.28, 0.05, '#1a1c2b').cil(m.x, 0.05, cz, 0.05, 0.3, MET).cx(m.x, 0.36, cz, 0.56, 0.08, 0.54, '#343856').cx(m.x, 0.44, cz + 0.27, 0.54, 0.46, 0.07, '#3c4064');
  });

  // Mesa do chefe, num tablado com tapete
  a.cx(-10.6, 0.02, -1.2, 4.2, 0.03, 3.6, '#2d2350').cx(-10.6, 0.05, -1.2, 3.8, 0.012, 3.2, '#3b2f6b');
  a.cx(-10.6, 0.72, -0.6, 2.8, 0.09, 1.1, MAD).cx(-10.6, 0.05, -0.12, 2.7, 0.67, 0.07, '#543a2e').cx(-11.9, 0.05, -0.6, 0.1, 0.67, 1, '#543a2e').cx(-9.3, 0.05, -0.6, 0.1, 0.67, 1, '#543a2e');
  a.cx(-11.2, 0.81, -0.5, 0.8, 0.5, 0.05, '#0e0f1a').cx(-9.9, 0.81, -0.55, 0.5, 0.05, 0.36, '#efe9da').cx(-9.86, 0.86, -0.57, 0.46, 0.04, 0.34, '#f8f4ea').cil(-9.45, 0.81, -0.5, 0.08, 0.15, '#6a63ff');
  a.cil(-10.6, 0.05, -1.75, 0.3, 0.05, '#1a1c2b').cil(-10.6, 0.1, -1.75, 0.05, 0.27, MET).cx(-10.6, 0.36, -1.75, 0.66, 0.09, 0.6, '#5a2f3d').cx(-10.6, 0.45, -2.07, 0.66, 0.82, 0.09, '#6b3848');
  n2.cx(-10.6, 0.68, -0.05, 2.7, 0.04, 0.03);

  // Café
  a.cx(5.6, 0, -7.4, 3, 0.95, 0.9, '#2f3350').cx(5.6, 0.95, -7.4, 3.1, 0.06, 1, '#8d6a50').cx(4.9, 1.01, -7.5, 0.6, 0.62, 0.5, '#b8bccd').cx(4.9, 1.12, -7.22, 0.36, 0.26, 0.08, '#1a1c2b').cx(6.3, 1.01, -7.5, 0.6, 0.62, 0.5, '#d65f5f').cx(6.3, 1.12, -7.22, 0.36, 0.26, 0.08, '#1a1c2b');
  [5.45, 5.62, 5.79].forEach(function (x, k) { a.cil(x, 1.01, -7.2, 0.065, 0.13, ['#fff', '#ffc9a0', '#bfe5ff'][k]); });
  a.cx(5.6, 2.1, -7.82, 2.9, 0.06, 0.32, '#8d6a50'); for (i = 0; i < 7; i++) a.cx(4.5 + i * 0.36, 2.16, -7.82, 0.16, 0.26 + (i % 3) * 0.06, 0.16, ['#e9d7b5', '#8fd0b0', '#d98f7a'][i % 3]);
  a.cx(7.55, 0, -7.45, 0.8, 1.9, 0.8, '#c9ced9').cx(7.55, 1.2, -7.04, 0.76, 0.02, 0.03, '#8890a5').cx(7.28, 1.3, -7.02, 0.05, 0.4, 0.05, '#7a8096');

  // Fliperamas
  [[9, '#7a3cff'], [10.5, '#ff4f88']].forEach(function (f) {
    a.cx(f[0], 0, -7.3, 0.9, 0.95, 0.9, f[1]).cx(f[0], 0.95, -7.55, 0.9, 1.05, 0.42, f[1]).cx(f[0], 0.95, -7.0, 0.86, 0.1, 0.3, '#1c1d2e').cx(f[0], 2, -7.45, 0.94, 0.3, 0.6, '#16172a');
    luz.cx(f[0], 2.05, -7.14, 0.8, 0.2, 0.02, '#ffe08a').cil(f[0] - 0.2, 1.05, -6.98, 0.035, 0.1, '#ff5a5a').cil(f[0] + 0.12, 1.05, -6.96, 0.04, 0.03, '#7affc0').cil(f[0] + 0.26, 1.05, -7, 0.04, 0.03, '#ffd75a');
  });

  // Pingue-pongue e sinuca
  a.cx(-6.4, 0.7, 5.1, 2.9, 0.07, 1.6, '#2f7d5b').cx(-6.4, 0.775, 5.1, 2.8, 0.004, 0.04, '#eafff4').cx(-6.4, 0.77, 5.1, 0.04, 0.2, 1.7, '#dfe6f5');
  [[-1.25, -0.6], [1.25, -0.6], [-1.25, 0.6], [1.25, 0.6]].forEach(function (p) { a.cx(-6.4 + p[0], 0, 5.1 + p[1], 0.08, 0.7, 0.08, MET); a.cx(-1.4 + p[0] * 0.96, 0, 5.1 + p[1] * 0.92, 0.2, 0.58, 0.2, '#4a2f24'); });
  a.cx(-1.4, 0.56, 5.1, 2.8, 0.2, 1.5, '#5b3a2b').cx(-1.4, 0.765, 5.1, 2.5, 0.012, 1.2, '#1f8a5c');
  [[-1.2, -0.56], [0, -0.58], [1.2, -0.56], [-1.2, 0.56], [0, 0.58], [1.2, 0.56]].forEach(function (p) { a.cil(-1.4 + p[0], 0.77, 5.1 + p[1], 0.075, 0.012, '#0b0b12'); });
  ['#ffd23f', '#3f7bff', '#ff4b4b', '#8a4bff', '#ff8b2f', '#2fbf6b', '#a03040', '#f5f5f5'].forEach(function (c, k) { a.geo(new THREE.SphereGeometry(0.06, 8, 6), new THREE.Matrix4().makeTranslation(-1.9 + [0, .13, .13, .26, .26, .26, 1.3, 1.6][k], 0.83, 5.1 + [0, .07, -.07, 0, .14, -.14, .3, -.1][k]), c); });

  // Estar: tapete, sofá, mesinha, pufes, abajur
  a.cx(9.3, 0.02, -2, 5.4, 0.025, 3.8, '#3d2f5e').cx(9.3, 0.045, -2, 4.9, 0.01, 3.3, '#4a3a70');
  a.cx(9.6, 0.05, -3.3, 3.2, 0.36, 1, '#6e64c9').cx(9.6, 0.4, -3.78, 3.2, 0.6, 0.28, '#7a70d8').cx(8.05, 0.4, -3.3, 0.26, 0.28, 1, '#7a70d8').cx(11.15, 0.4, -3.3, 0.26, 0.28, 1, '#7a70d8').cx(8.75, 0.41, -3.2, 1.2, 0.1, 0.8, '#8c83e6').cx(10.45, 0.41, -3.2, 1.2, 0.1, 0.8, '#8c83e6').cx(8.5, 0.52, -3.5, 0.42, 0.36, 0.14, '#ffb36b', 0.25);
  a.cx(9.6, 0.3, -1.4, 1.6, 0.07, 0.8, MAD).cx(9.6, 0.05, -1.4, 1.2, 0.25, 0.5, '#3b2b25').cx(9.3, 0.37, -1.4, 0.4, 0.05, 0.28, '#e85f7a', 0.3).cil(10.05, 0.37, -1.3, 0.12, 0.07, '#f2ead6');
  [[7.3, 1.1, '#e0607e'], [7.3, 2.9, '#3fae9e']].forEach(function (p) { a.cil(p[0], 0.02, p[1], 0.52, 0.2, p[2], 0.56).cil(p[0], 0.22, p[1], 0.56, 0.14, p[2], 0.36); });
  a.cil(12.2, 0, -3.6, 0.2, 0.04, '#1a1c2b').cil(12.2, 0.04, -3.6, 0.03, 1.5, MET); luz.cil(12.2, 1.5, -3.6, 0.3, 0.34, '#ffd9a0', 0.18);

  // Estante de livros
  a.cx(2.2, 0, -7.7, 2.6, 2.3, 0.4, '#4b352b');
  for (var q = 0; q < 4; q++) { a.cx(2.2, 0.12 + q * 0.55, -7.5, 2.4, 0.46, 0.06, '#241915'); for (i = 0; i < 15; i++) if ((i * 7 + q * 5) % 11) a.cx(1.1 + i * 0.158, 0.12 + q * 0.55, -7.47, 0.12, 0.28 + ((i * 13 + q * 7) % 5) * 0.035, 0.16, ['#d8574f', '#e8b34c', '#4f9bd8', '#63b27a', '#b06fd0', '#e6ddcf'][(i * 5 + q * 3) % 6]); }

  // Aquário, jukebox, troféu, quadro
  a.cx(-12.4, 0, 2.6, 0.75, 0.75, 2.4, '#2a2d46').cx(-12.4, 1.75, 2.6, 0.78, 0.06, 2.42, '#1a1c2b').cx(-12.4, 0.75, 2.6, 0.7, 0.1, 2.3, '#d9c08a').cx(-12.45, 0.85, 1.9, 0.14, 0.42, 0.14, '#3fae6e').cx(-12.4, 0.85, 3.3, 0.12, 0.55, 0.12, '#52c07a').cx(-12.4, 0.85, 2.7, 0.3, 0.2, 0.34, '#8a8fa8');
  a.cx(12.3, 0, 1.6, 0.6, 1.3, 1.2, '#7c2f4c').cx(12.3, 1.3, 1.6, 0.6, 0.24, 0.9, '#8d3858'); luz.cx(11.99, 0.75, 1.6, 0.02, 0.4, 0.9, '#ffd36b').cx(11.99, 0.25, 1.35, 0.02, 0.36, 0.1, '#6fe3ff').cx(11.99, 0.25, 1.6, 0.02, 0.36, 0.1, '#ff7fbf').cx(11.99, 0.25, 1.85, 0.02, 0.36, 0.1, '#9dff9a').cx(12.0, 1.36, 1.6, 0.02, 0.1, 0.8, '#ff9ad1');
  a.cx(4.1, 0, 5.2, 0.85, 0.6, 0.85, '#23263c').cil(4.1, 0.6, 5.2, 0.2, 0.08, '#c99a35').cil(4.1, 0.68, 5.2, 0.05, 0.2, '#e8b844').cil(4.1, 0.88, 5.2, 0.12, 0.36, '#ffcf57', 0.28).cx(3.76, 1, 5.2, 0.1, 0.18, 0.05, '#ffcf57').cx(4.44, 1, 5.2, 0.1, 0.18, 0.05, '#ffcf57');
  n2.cx(4.1, 0.56, 5.64, 0.85, 0.03, 0.02).cx(4.54, 0.56, 5.2, 0.02, 0.03, 0.85);
  a.cx(-7.2, 1.05, -7.94, 2.6, 1.5, 0.06, '#c4c9d8');

  // Vasos
  [[-12.3, 6.9, 1.1], [12.3, -5.6, 1.25], [12.2, 7.2, 0.9]].forEach(function (v) {
    a.cil(v[0], 0, v[1], 0.26, 0.42, '#e4ddcf', 0.34);
    for (var k = 0; k < 9; k++) { var m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.5 + (k % 3) * 0.22, k * 0.7, 0, 'YXZ')); m.setPosition(v[0], 0.42, v[1]); var g = new THREE.BoxGeometry(0.2, 0.9 * v[2], 0.03); g.translate(0, 0.45 * v[2], 0); a.geo(g, m, k % 2 ? '#3f9d63' : '#58b877'); }
  });
  a.cx(1.6, 0, 7.2, 1.6, 0.4, 0.5, '#e4ddcf'); for (i = 0; i < 7; i++) a.cil(1 + i * 0.2, 0.4, 7.2 + (i % 2) * 0.1 - 0.05, 0.12, 0.3 + (i % 3) * 0.12, i % 2 ? '#4caf73' : '#6cc787', 0.03, 6);

  // Janelas nas duas paredes altas: a vista muda com a hora
  // ?hora=21 na barra de endereço força um horário, para testar a luz
  var hf = /[?&]hora=(\d+)/.exec(location.search), hr = hf ? Math.min(23, +hf[1]) : agora.getHours() + agora.getMinutes() / 60, dia = Math.max(0, Math.min(1, Math.min(hr - 5, 18.5 - hr) / 1.6)), tarde = Math.max(0, 1 - Math.abs(hr - 17.6) / 1.4);
  var vista = tela(512, 256, function (g, w, h) {
    var d = g.createLinearGradient(0, 0, 0, h), mi = function (n, c) { return '#' + new THREE.Color(n).lerp(new THREE.Color(c), dia).getHexString(); };
    d.addColorStop(0, mi('#0b0d26', '#6fa4e8')); d.addColorStop(1, tarde > 0.3 ? '#ff9a78' : mi('#3a2f6e', '#d6e6fb')); g.fillStyle = d; g.fillRect(0, 0, w, h);
    for (var p = 0; p < 2; p++) for (var x = -10; x < w; x += 26 + R() * 26) { var al = 50 + R() * 90 - p * 28, lg = 22 + R() * 26; g.fillStyle = p ? mi('#0c0d1d', '#5f7196') : mi('#1b1c3c', '#8ea3c8'); g.fillRect(x, h - al, lg, al);
      if (dia < 0.6) { g.fillStyle = '#ffd98a'; for (var y = h - al + 6; y < h; y += 9) for (var u = x + 4; u < x + lg - 4; u += 7) if (R() < 0.32) g.fillRect(u, y, 3, 4); } }
  });
  [[-10.3, 2], [9.8, 3.4]].forEach(function (j) { placa(j[1], 1.5, vista.tex, j[0], 2.15, S.z0 + 0.03, 0, andar); a.cx(j[0], 1.34, S.z0 + 0.05, j[1] + 0.16, 0.06, 0.12, '#444a70').cx(j[0], 2.9, S.z0 + 0.05, j[1] + 0.16, 0.06, 0.1, '#444a70').cx(j[0], 1.4, S.z0 + 0.05, 0.05, 1.5, 0.06, '#444a70'); });
  placa(3.4, 1.7, vista.tex, S.x0 + 0.07, 2.1, 5.2, Math.PI / 2, andar); a.cx(S.x0 + 0.08, 1.2, 5.2, 0.12, 0.06, 3.5, '#444a70').cx(S.x0 + 0.08, 2.95, 5.2, 0.1, 0.06, 3.5, '#444a70').cx(S.x0 + 0.08, 1.25, 5.2, 0.06, 1.7, 0.05, '#444a70');

  // Luzinhas de Natal no alto das paredes
  if (natal) for (i = 0; i < 40; i++) { var co = ['#ff6b6b', '#ffd66b', '#7dff9e', '#7cc8ff'][i % 4]; if (i < 25) luz.cx(S.x0 + 0.6 + i * 1.03, P - 0.25 - Math.abs(Math.sin(i * 0.8)) * 0.16, S.z0 + 0.06, 0.09, 0.11, 0.09, co); else luz.cx(S.x0 + 0.06, P - 0.25 - Math.abs(Math.sin(i * 0.8)) * 0.16, S.z0 + 0.8 + (i - 25) * 1.03, 0.09, 0.11, 0.09, co); }

  var gA = a.pronto(), gN1 = n1.pronto(), gN2 = n2.pronto(), gL = luz.pronto();
  malha(gA, matCor, andar, true); malha(gN1, matNeon, andar); malha(gN2, matNeon2, andar); malha(gL, matLuz, andar);

  // ---- Só do andar principal ------------------------------------------------------
  // Telas dos monitores: quatro desenhos animados, divididos entre as mesas
  var telas = [0, 1, 2, 3].map(function (k) { return tela(256, 150, function (g, w, h) { g.fillStyle = '#0b0e1c'; g.fillRect(0, 0, w, h); }); });
  var linhasCod = telas.map(function () { return Array.from({ length: 13 }, function () { return [R() * 40, 30 + R() * 150, Math.floor(R() * 4)]; }); });
  function pintarTelas() {
    telas.forEach(function (tl, k) {
      var L = linhasCod[k]; L.shift(); L.push([Math.floor(R() * 4) * 14, 30 + R() * 160, Math.floor(R() * 4)]);
      tl.redesenhar(function (g, w, h) {
        g.fillStyle = '#0d1124'; g.fillRect(0, 0, w, h);
        if (k % 2) { g.fillStyle = '#6fe3c4'; for (var x = 0; x < 16; x++) { var al = 18 + Math.abs(Math.sin(x * 1.7 + performance.now() / 900)) * 86; g.fillRect(12 + x * 15, h - 14 - al, 10, al); } g.fillStyle = '#9fa8ff'; g.fillRect(12, 10, 90, 8); }
        else L.forEach(function (l, y) { g.fillStyle = ['#8a93ff', '#6fe3c4', '#ffb27a', '#e6e8ff'][l[2]]; g.fillRect(12 + l[0], 8 + y * 11, l[1], 5); });
      });
    });
  }
  var mon = M.mesas.map(function (m, k) {
    var mt = new THREE.MeshBasicMaterial({ map: telas[k % 4].tex, color: 0x333344 }), mt2 = new THREE.MeshBasicMaterial({ map: telas[(k + 1) % 4].tex, color: 0x333344 });
    [[-0.52, mt], [0.52, mt2]].forEach(function (d) { var o = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), d[1]); o.position.set(m.x + d[0], 1.22, m.z - 0.272); cena.add(o); });
    return [mt, mt2];
  });

  // Painel grande: pedidos do expediente e placar dos jogos (que é resultado das partidas deles mesmos)
  var painel = tela(1024, 340, function () {});
  placa(5.4, 1.8, painel.tex, -2.6, 2.1, S.z0 + 0.06, 0); malha(ES.Coletor().cx(-2.6, 1.13, S.z0 + 0.02, 5.6, 1.96, 0.06, '#0a0b14'), matCor);
  function placar(d) {
    painel.redesenhar(function (g, w, h) {
      g.fillStyle = '#0b0d1b'; g.fillRect(0, 0, w, h); g.textBaseline = 'alphabetic';
      g.fillStyle = '#a9b1ff'; g.font = '600 30px "Segoe UI",system-ui,sans-serif'; g.fillText(d.ativo ? 'Expediente' : 'Folga', 36, 56);
      g.fillStyle = '#fff'; g.font = '300 128px "Segoe UI",system-ui,sans-serif'; g.fillText(d.ativo ? String(d.abertos) : new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), 30, 186);
      g.fillStyle = '#7f88b8'; g.font = '26px "Segoe UI",system-ui,sans-serif'; g.fillText(d.ativo ? (d.abertos === 1 ? 'pedido em andamento' : 'pedidos em andamento') : 'cada um na sua', 36, 232);
      g.fillStyle = '#20244a'; g.fillRect(36, 272, 400, 12); g.fillStyle = d.ativo ? '#6fe3c4' : '#8a93ff'; g.fillRect(36, 272, 400 * Math.min(1, d.ativo ? d.abertos / 8 : Math.max(0.05, d.humor)), 12);
      g.fillStyle = '#a9b1ff'; g.font = '600 30px "Segoe UI",system-ui,sans-serif'; g.fillText('Vitórias nos jogos', 540, 56);
      d.vitorias.slice(0, 5).forEach(function (v, k) { var y = 100 + k * 46; g.fillStyle = '#eef0ff'; g.font = '28px "Segoe UI",system-ui,sans-serif'; g.fillText(v[0], 540, y); g.fillStyle = '#2a2f5c'; g.fillRect(670, y - 20, 250, 20); g.fillStyle = v[2]; g.fillRect(670, y - 20, 250 * v[1] / Math.max(1, d.vitorias[0][1]), 20); g.fillStyle = '#eef0ff'; g.fillText(v[1], 940, y); });
      if (!d.vitorias.length) { g.fillStyle = '#7f88b8'; g.font = '26px "Segoe UI",system-ui,sans-serif'; g.fillText('Ninguém jogou ainda', 540, 104); }
    });
  }
  // Quadro branco: rabiscos que ganham um traço de cada vez, quando alguém está desenhando
  var quadro = tela(512, 300, function (g, w, h) { g.fillStyle = '#c3c9da'; g.fillRect(0, 0, w, h); });
  placa(2.45, 1.36, quadro.tex, -7.2, 1.8, S.z0 + 0.1, 0);
  var tracos = 0;
  function rabiscar() {
    quadro.redesenhar(function (g, w, h) {
      if (++tracos > 26) { g.fillStyle = '#c3c9da'; g.fillRect(0, 0, w, h); tracos = 0; return; }
      g.strokeStyle = R.um(['#5a63ff', '#e0567a', '#2f9d74', '#2b2e47']); g.lineWidth = 5; g.lineCap = 'round'; g.beginPath();
      var x = 40 + R() * (w - 130), y = 40 + R() * (h - 110), f = R();
      if (f < 0.3) g.arc(x + 25, y + 25, 14 + R() * 20, 0, 6.3); else if (f < 0.55) g.rect(x, y, 40 + R() * 50, 26 + R() * 30); else { g.moveTo(x, y); for (var k = 0; k < 4; k++) g.quadraticCurveTo(x + k * 18 + 6, y + R.entre(-20, 20), x + k * 18 + 18, y + R.entre(-8, 8)); }
      g.stroke();
    });
  }

  // Pista de dança: 16 ladrilhos que piscam
  var pista = new THREE.InstancedMesh(new THREE.BoxGeometry(0.92, 0.05, 0.92), new THREE.MeshBasicMaterial(), 16), mt = new THREE.Matrix4(), cT = new THREE.Color(); cena.add(pista);
  for (i = 0; i < 16; i++) { mt.identity().setPosition(8.5 + (i % 4), 0.045, 3.7 + Math.floor(i / 4)); pista.setMatrixAt(i, mt); pista.setColorAt(i, cT.set('#2a2550')); }

  // Peixes e água
  var agua = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.92, 2.28), new THREE.MeshBasicMaterial({ color: '#4fb8ff', transparent: true, opacity: 0.26, depthWrite: false })); agua.position.set(-12.4, 1.28, 2.6); cena.add(agua);
  var peixes = ['#ff9a3c', '#ffe066', '#ff6fa5', '#9be8ff', '#ff9a3c'].map(function (c, k) { var o = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.2), new THREE.MeshBasicMaterial({ color: c })); cena.add(o); return { o: o, f: k * 1.7, y: 1 + k * 0.13, v: 0.3 + k * 0.07 }; });

  // Canto da árvore: de Natal em dezembro, planta grande no resto do ano
  var canto = ES.Coletor(), pisca = [];
  if (natal) {
    canto.cil(-11.8, 0, -6.9, 0.3, 0.4, '#7a4a3a', 0.36);
    [[0.95, 1.1, 0.4], [0.76, 1, 1.05], [0.54, 0.9, 1.65]].forEach(function (c) { canto.cil(-11.8, c[2], -6.9, c[0], c[1], '#2f8a5a', 0.06, 9); });
    for (i = 0; i < 26; i++) { var y = 0.55 + i * 0.068, rr = 0.92 - (y - 0.45) * 0.42, an = i * 2.4; pisca.push([-11.8 + Math.cos(an) * rr, y, -6.9 + Math.sin(an) * rr]); }
    [[-11.1, -6, '#e0567a', '#ffe08a'], [-12.2, -5.8, '#5a8bff', '#fff'], [-10.9, -6.9, '#49b98a', '#ff8080']].forEach(function (p) { canto.cx(p[0], 0, p[1], 0.42, 0.34, 0.42, p[2], 0.3).cx(p[0], 0, p[1], 0.44, 0.35, 0.09, p[3], 0.3); });
  } else { canto.cil(-11.8, 0, -6.9, 0.36, 0.55, '#e4ddcf', 0.46).cil(-11.8, 0.55, -6.9, 0.07, 1.2, '#7a5a44'); [[0, 1.9, 0, .7], [.4, 1.5, .2, .45], [-.35, 1.6, -.2, .5], [.05, 2.3, .1, .45]].forEach(function (b) { canto.geo(new THREE.IcosahedronGeometry(b[3], 1), new THREE.Matrix4().makeTranslation(-11.8 + b[0], b[1], -6.9 + b[2]), '#4aa86c'); }); }
  malha(canto, matCor, null, true);
  var bolas = null;
  if (natal) { bolas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), new THREE.MeshBasicMaterial(), pisca.length + 1); pisca.concat([[-11.8, 2.55, -6.9]]).forEach(function (p, k) { mt.identity(); if (k === pisca.length) mt.makeScale(2.4, 2.4, 2.4); mt.setPosition(p[0], p[1], p[2]); bolas.setMatrixAt(k, mt); bolas.setColorAt(k, cT.set('#fff')); }); cena.add(bolas); }

  // ---- Rua: chão, árvores, neve ------------------------------------------------------
  var rua = new THREE.Group(); cena.add(rua);
  var chaoCor = natal ? new THREE.Color('#4a5282').lerp(new THREE.Color('#7180b3'), dia) : new THREE.Color('#1f3a37').lerp(new THREE.Color('#4f8a63'), dia);
  var chao = new THREE.Mesh(new THREE.CircleGeometry(150, 48), new THREE.MeshLambertMaterial({ color: chaoCor })); chao.rotation.x = -Math.PI / 2; chao.position.y = -0.36; chao.receiveShadow = true; rua.add(chao);
  var calc = ES.Coletor(); calc.cx(0, -0.36, 10.7, 3, 0.07, 4.5, natal ? '#7c86ad' : '#8b8fa3').cx(0, -0.36, 14, 60, 0.07, 2, natal ? '#6a739b' : '#7a7e92'); malha(calc, matCor, rua, true);
  var pn = ES.Coletor();
  function pinheiro(x, z, e) {
    pn.cil(x, -0.36, z, 0.16 * e, 0.6 * e, '#4a3428');
    for (var k = 0; k < 4; k++) { var r = (1.25 - k * 0.27) * e, y = (0.15 + k * 0.72) * e; pn.cil(x, y, z, r, 1.05 * e, k % 2 ? '#1f5a45' : '#256650', r * 0.12, 7); if (natal) pn.cil(x, y + 0.4 * e, z, r * 0.74, 0.76 * e, '#b9c8ea', 0.02, 7); }
  }
  for (i = 0; i < 74; i++) {
    var ax = R.entre(-42, 34), az = R.entre(-42, 30);
    if (Math.abs(ax) < 16.5 && Math.abs(az) < 11.5 || (az > 9 && ax > -14 && R() < 0.75) || (ax > 15 && az > -6 && az < 18) || Math.abs(az - 14) < 2) continue;
    pinheiro(ax, az, R.entre(0.8, 1.65));
  }
  [[-11, 17.5, 1], [-6, 19, 1.2], [15.5, 16.8, 1], [7, 18.5, 0.9], [19, -12, 1.4], [-18, 10, 1.3]].forEach(function (p) { pinheiro(p[0], p[1], p[2]); });
  malha(pn, matCor, rua, true);
  var pst = ES.Coletor(), pl = ES.Coletor(); [-20, -7, 7, 20].forEach(function (x) { pst.cil(x, -0.36, 12.4, 0.07, 2.7, '#2a2d46'); pl.cx(x, 2.3, 12.4, 0.34, 0.34, 0.34, '#ffe2a8'); }); malha(pst, matCor, rua, true); malha(pl, matLuz, rua);
  var neve = null;
  if (natal) {
    var np = new Float32Array(900 * 3), nf = new Float32Array(900); for (i = 0; i < 900; i++) { np[i * 3] = R.entre(-45, 45); np[i * 3 + 1] = R() * 30; np[i * 3 + 2] = R.entre(-45, 45); nf[i] = R(); }
    var ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.BufferAttribute(np, 3)); ng.setAttribute('f', new THREE.BufferAttribute(nf, 1));
    // Dentro da sala não neva: o floco some sobre o piso
    neve = new THREE.Points(ng, new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, e: { value: 1 } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute float f; uniform float t, e; varying float a; void main(){ vec3 p = position; p.y = mod(p.y - t * (1.1 + f), 30.0); p.x += sin(t * 0.6 + f * 40.0) * 0.8; p.z += cos(t * 0.5 + f * 30.0) * 0.6; a = (abs(p.x) < 13.4 && abs(p.z) < 8.4) ? 0.0 : 0.75; vec4 m = modelViewMatrix * vec4(p, 1.0); gl_PointSize = e * (60.0 + 70.0 * f) / -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 1.0, 1.0, a * smoothstep(0.5, 0.15, d)); }' })); neve.frustumCulled = false; cena.add(neve);
  }

  // ---- Prédio: andares de cima, cobertura e cidade ------------------------------------
  var predio = new THREE.Group(), pisos = []; predio.visible = false; cena.add(predio);
  var gente = ES.Coletor(); gente.cx(0, 0.44, 0, 0.36, 0.42, 0.26, '#fff').cx(0, 0.88, 0.02, 0.44, 0.38, 0.4, '#fff');
  var gG = gente.pronto(), figs = [];
  for (var f = 1; f < cfg.andares; f++) {
    var an = new THREE.Group();
    [[gA, matCor], [gN1, matNeon], [gN2, matNeon2], [gL, matLuz]].forEach(function (p) { an.add(new THREE.Mesh(p[0], p[1])); });
    [[-10.3, 2], [9.8, 3.4]].forEach(function (j) { placa(j[1], 1.5, vista.tex, j[0], 2.15, S.z0 + 0.03, 0, an); });
    var im = new THREE.InstancedMesh(gG, new THREE.MeshLambertMaterial(), 12), lug = M.mesas.map(function (m) { return [m.x, m.z + 1.05, Math.PI]; }).concat([[9, 5, 0], [10.4, 4.4, 1], [-8.4, 5.1, 1.5], [-4.4, 5.1, -1.5]]);
    lug.forEach(function (l, k) { im.setColorAt(k, cT.set(R.um(cfg.equipe).corpo)); }); an.add(im); figs.push({ im: im, l: lug, f: R() * 9 });
    predio.add(an); pisos.push(an);
  }
  var cob = new THREE.Group(), cc = ES.Coletor(), cl = ES.Coletor(), cn = ES.Coletor();
  cc.cx(0, -0.35, 0, LARG + 0.9, 0.4, PROF + 0.9, '#23263c').cx(0, 0.05, 0, LARG, 0.03, PROF, '#4a4d66').cx(6, 0.08, 1.5, 12, 0.05, 10, '#8a6248').cx(6.5, 0.12, 0.6, 7.6, 0.1, 5, '#e8ecf5').cx(-11, 0.05, -5.8, 3, 2.2, 3, '#2b2e47').cil(-11, 2.25, -5.8, 0.06, 4, '#9aa0bd', 0.02);
  cl.cx(6.5, 0.2, 0.6, 7, 0.05, 4.4, '#46c6ff').cx(-11, 6.2, -5.8, 0.16, 0.16, 0.16, '#ff5a5a');
  [2.4, 4.2, 6, 7.8, 9.6].forEach(function (x, k) { cc.cx(x, 0.13, 4.6, 0.7, 0.16, 1.5, '#f1ede2').cx(x, 0.29, 5.25, 0.7, 0.4, 0.12, '#f1ede2'); if (k % 2) cc.cil(x + 0.8, 0.13, 4.9, 0.04, 1.9, '#cfd3e6').cil(x + 0.8, 1.9, 4.9, 0.95, 0.35, ['#e0567a', '#5a8bff'][k >> 1], 0.05, 8); });
  [[-7, 3], [-4, 4.5], [-8, 5.6]].forEach(function (p) { cc.cil(p[0], 0.05, p[1], 0.05, 0.75, '#9aa0bd').cil(p[0], 0.8, p[1], 0.55, 0.05, '#e9e4d8'); });
  cn.cx(0, 0.05, S.z1 + 0.45, LARG + 0.95, 0.12, 0.1).cx(0, 0.05, S.z0 - 0.45, LARG + 0.95, 0.12, 0.1).cx(S.x1 + 0.45, 0.05, 0, 0.1, 0.12, PROF + 0.95).cx(S.x0 - 0.45, 0.05, 0, 0.1, 0.12, PROF + 0.95);
  malha(cc, matCor, cob); malha(cl, matLuz, cob); malha(cn, matNeon, cob);
  var letreiro = tela(1024, 160, function (g, w, h) { g.clearRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '700 104px "Segoe UI",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#fff'; g.shadowBlur = 22; g.fillText('ESCRITÓRIO', w / 2, h / 2); });
  var let_ = placa(9.6, 1.5, letreiro.tex, -7.6, 0.98, S.z1 + 0.5, 0, cob, true);
  predio.add(cob); pisos.push(cob);
  var cidade = new THREE.Group(); cidade.visible = false; cena.add(cidade);
  var jan = tela(128, 256, function (g, w, h) { g.fillStyle = '#' + new THREE.Color('#141629').lerp(new THREE.Color('#5c6b92'), dia).getHexString(); g.fillRect(0, 0, w, h); for (var y = 8; y < h - 8; y += 16) for (var x = 8; x < w - 8; x += 16) { g.fillStyle = R() < 0.4 - dia * 0.2 ? '#ffdd9a' : '#' + new THREE.Color('#23273f').lerp(new THREE.Color('#8fa4cc'), dia).getHexString(); g.fillRect(x, y, 9, 10); } });
  var mj = new THREE.MeshBasicMaterial({ map: jan.tex }), teto = new THREE.MeshBasicMaterial({ color: natal ? '#8f9ac4' : '#2b2e47' });
  for (i = 0; i < 60; i++) { var bx = R.entre(-75, 60), bz = R.entre(-75, 40); if (bx > -24 && bx < 27 && bz > -20 || bx >= 27 && bz > -8) continue; var bh = R.entre(8, 32), ed = new THREE.Mesh(new THREE.BoxGeometry(R.entre(6, 11), bh, R.entre(6, 11)), [mj, mj, teto, teto, mj, mj]); ed.position.set(bx, bh / 2 - 0.4, bz); cidade.add(ed); }

  // ---- Luz geral ------------------------------------------------------------------------
  var ceu = new THREE.Color('#090a1c').lerp(new THREE.Color('#5c6fa8'), dia * 0.75); if (tarde > 0) ceu.lerp(new THREE.Color('#a0607e'), tarde * 0.45);
  cena.background = ceu; cena.fog = new THREE.Fog(ceu, 62, 150);
  cena.add(new THREE.HemisphereLight(0xc9d2ff, 0x54486e, 0.68 + dia * 0.06));
  var sol = new THREE.DirectionalLight(dia > 0.3 ? 0xfff1dd : 0xbcc6ff, 0.5 + dia * 0.16); sol.position.set(14, 26, 17); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -30, right: 30, top: 26, bottom: -26, near: 1, far: 80 }); sol.shadow.bias = -0.0012; sol.shadow.normalBias = 0.03; cena.add(sol);
  [[-10.6, 2.4, -0.4, '#9a86ff', 0.9, 7], [10, 2.2, 5.2, '#ff7fd0', 0.8, 7], [11.4, 1.9, -3.2, '#ffc58a', 0.9, 6], [-1.8, 2.8, -2.2, '#7fa8ff', 0.7, 11]].forEach(function (p) { var l = new THREE.PointLight(p[3], p[4], p[5], 1.6); l.position.set(p[0], p[1], p[2]); cena.add(l); });

  // ---- Movimento --------------------------------------------------------------------------
  var tT = 0, tP = 0, tQ = 0, aberto = 0, alvo = 0;
  placar({ ativo: false, abertos: 0, humor: 0.5, vitorias: [] }); pintarTelas();
  return {
    natal: natal, dia: dia, placar: placar,
    modo: function (bruto) { matNeon.color.set(cfg.neon[bruto ? 'bruto' : 'normal']); matNeon2.color.set(cfg.neonAlto[bruto ? 'bruto' : 'normal']); let_.material.color.set(bruto ? '#ff9a8e' : '#ffffff'); },
    monitores: function (acesos) { mon.forEach(function (m, i) { m.forEach(function (x) { x.color.set(acesos[i] ? 0xffffff : 0x3a3c52); }); }); },
    predio: function (s) { alvo = s ? 1 : 0; },
    atualizar: function (t, dt, info) {
      if ((tT -= dt) < 0) { tT = 0.16; pintarTelas(); }
      if (info.rabisco && (tQ -= dt) < 0) { tQ = 0.7; rabiscar(); }
      if ((tP -= dt) < 0) {
        tP = info.dancando ? 0.28 : 1.1;
        for (var i = 0; i < 16; i++) pista.setColorAt(i, cT.setHSL((R() * (info.bruto ? 0.14 : 0.35) + (info.bruto ? 0.93 : 0.62)) % 1, 0.85, info.dancando ? R.entre(0.3, 0.68) : R.entre(0.14, 0.26)));
        pista.instanceColor.needsUpdate = true;
        if (bolas) { for (i = 0; i < pisca.length; i++) bolas.setColorAt(i, cT.set(R() < 0.25 ? '#fff' : ['#ff6b6b', '#ffd66b', '#7dff9e', '#7cc8ff'][i % 4])); bolas.setColorAt(pisca.length, cT.set('#ffe27a')); bolas.instanceColor.needsUpdate = true; }
      }
      peixes.forEach(function (p) { var z = Math.sin(t * p.v + p.f); p.o.position.set(-12.4 + Math.sin(t * 0.7 + p.f) * 0.18, p.y + Math.sin(t * 1.1 + p.f) * 0.05, 2.6 + z * 0.95); p.o.rotation.y = Math.cos(t * p.v + p.f) > 0 ? 0 : Math.PI; });
      if (neve) neve.material.uniforms.t.value = t;
      // Andares descem do céu um por um
      if (aberto !== alvo) aberto = alvo > aberto ? Math.min(1, aberto + dt / 1.7) : Math.max(0, aberto - dt / 0.8);
      predio.visible = cidade.visible = aberto > 0.001; var arv = rua.children[2], ve = aberto < 0.6; if (arv.visible !== ve) { arv.visible = ve; if (info.refazSombra) info.refazSombra(); }
      if (predio.visible) {
        pisos.forEach(function (g, k) { var e = Math.max(0, Math.min(1, aberto * 1.9 - k * 0.18)); e = 1 - Math.pow(1 - e, 3); g.position.y = (k + 1) * cfg.alturaAndar + (1 - e) * 34; g.visible = e > 0.01; });
        figs.forEach(function (g) { g.l.forEach(function (l, k) { mt.makeRotationY(l[2] + Math.sin(t * 0.5 + k) * 0.15).setPosition(l[0], (k < 8 ? 0.02 : -0.4 + 0.42) + Math.abs(Math.sin(t * (k < 8 ? 1.4 : 5) + k + g.f)) * (k < 8 ? 0.02 : 0.1), l[1]); g.im.setMatrixAt(k, mt); }); g.im.instanceMatrix.needsUpdate = true; });
      }
    },
    escala: function (e) { if (neve) neve.material.uniforms.e.value = e; }
  };
};
