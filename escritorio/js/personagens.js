/*
  Escritório do Ultron: os bonecos, o gato, o robô de limpeza e a bolinha (window.ES.criarBonecos).

  O que faz: monta cada um com caixinhas e dá movimento conforme a pose que a vida (vida.js) manda:
  andar, digitar, sentar, jogar, dançar, ler, apontar, conversar.
  Perguntas rápidas:
  - Quem é o chefe? Um personagem original, menor e mais cabeçudo, de gravata e prancheta. Não é mascote de marca.
  - Como mudo a cara de alguém? Cores e acessório em config.js. Acessórios: fone, antena, bone, coque.
*/
window.ES = window.ES || {};

ES.criarBonecos = function (cena, vida, R, natal) {
  'use strict';
  var mat = new THREE.MeshLambertMaterial({ vertexColors: true }), olho = new THREE.MeshBasicMaterial({ color: '#cfeaff' }), M = ES.mapa;
  var sombraT = (function () { var k = document.createElement('canvas'); k.width = k.height = 64; var g = k.getContext('2d'), d = g.createRadialGradient(32, 32, 4, 32, 32, 30); d.addColorStop(0, 'rgba(0,0,10,.55)'); d.addColorStop(1, 'rgba(0,0,10,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(k); })();
  var sombraG = new THREE.PlaneGeometry(1, 1); sombraG.rotateX(-Math.PI / 2);
  function sombra(tam) { var o = new THREE.Mesh(sombraG, new THREE.MeshBasicMaterial({ map: sombraT, transparent: true, depthWrite: false })); o.scale.setScalar(tam); cena.add(o); return o; }
  function peca(col, pai, x, y, z) { var o = new THREE.Mesh(col.pronto(), mat); o.position.set(x, y, z); pai.add(o); return o; }

  function montar(p) {
    var c = p.conf, g = new THREE.Group(), corpo = new THREE.Group(); g.add(corpo); cena.add(g);
    var f = { g: g, corpo: corpo, sombra: sombra(0.95), j: { pe: 0, pd: 0, be: 0, bd: 0, bez: 0, bdz: 0, inc: 0, cab: 0, cabx: 0, y: 0 }, pisca: R.entre(1, 5), fase: R() * 9 };
    f.pe = peca(ES.Coletor().cx(0, -0.38, 0, 0.17, 0.38, 0.19, c.calca).cx(0, -0.38, 0.05, 0.18, 0.09, 0.27, '#20212f'), corpo, -0.11, 0.38, 0);
    f.pd = peca(ES.Coletor().cx(0, -0.38, 0, 0.17, 0.38, 0.19, c.calca).cx(0, -0.38, 0.05, 0.18, 0.09, 0.27, '#20212f'), corpo, 0.11, 0.38, 0);
    f.tronco = new THREE.Group(); f.tronco.position.y = 0.38; corpo.add(f.tronco);
    var t = ES.Coletor().cx(0, 0, 0, 0.46, 0.42, 0.3, c.corpo).cx(0, 0.02, 0.003, 0.36, 0.06, 0.302, c.detalhe);
    if (c.chefe) t.cx(0, 0.3, 0.155, 0.12, 0.07, 0.03, '#e0567a').cx(0, 0.08, 0.158, 0.085, 0.24, 0.02, '#e0567a').cx(-0.1, 0.34, 0.15, 0.12, 0.05, 0.03, '#fff').cx(0.1, 0.34, 0.15, 0.12, 0.05, 0.03, '#fff');
    peca(t, f.tronco, 0, 0, 0);
    var bz = function (lado) { var k = ES.Coletor().cx(0, -0.34, 0, 0.13, 0.36, 0.16, c.corpo).cx(0, -0.42, 0, 0.14, 0.1, 0.17, c.detalhe); if (c.chefe && lado < 0) k.cx(0, -0.5, 0.14, 0.03, 0.3, 0.26, '#b9825a').cx(0.018, -0.48, 0.14, 0.012, 0.26, 0.22, '#fff'); return peca(k, f.tronco, lado * 0.3, 0.38, 0); };
    f.be = bz(-1); f.bd = bz(1);
    f.cab = new THREE.Group(); f.cab.position.y = 0.44; f.tronco.add(f.cab);
    var h = c.chefe ? 1.16 : 1, k = ES.Coletor().cx(0, 0, 0, 0.52 * h, 0.44 * h, 0.46 * h, c.corpo).cx(0, 0.44 * h, 0, 0.44 * h, 0.03, 0.38 * h, c.detalhe).cx(0, 0.07 * h, 0.225 * h, 0.42 * h, 0.28 * h, 0.03, c.rosto);
    if (c.acessorio === 'fone') k.cx(-0.29, 0.1, 0, 0.08, 0.22, 0.2, '#2b2e47').cx(0.29, 0.1, 0, 0.08, 0.22, 0.2, '#2b2e47').cx(0, 0.46, 0, 0.6, 0.05, 0.1, '#2b2e47').cx(-0.29, 0.3, 0, 0.05, 0.2, 0.08, '#2b2e47').cx(0.29, 0.3, 0, 0.05, 0.2, 0.08, '#2b2e47');
    if (c.acessorio === 'antena') k.cx(0, 0.46, 0, 0.04, 0.2, 0.04, '#dfe3f5').cx(0, 0.64, 0, 0.11, 0.11, 0.11, c.detalhe);
    if (c.acessorio === 'bone') k.cx(0, 0.4, -0.01, 0.55, 0.13, 0.49, c.calca).cx(0, 0.4, 0.33, 0.44, 0.04, 0.22, c.calca);
    if (c.acessorio === 'coque') k.cx(0, 0.36, -0.02, 0.56, 0.12, 0.5, c.detalhe).cx(0, 0.47, -0.1, 0.22, 0.17, 0.22, c.detalhe);
    if (c.chefe && natal) k.cx(0, 0.5, 0, 0.62, 0.1, 0.56, '#fff').cx(0, 0.59, 0, 0.5, 0.14, 0.44, '#d8394a').cx(0.05, 0.72, 0, 0.32, 0.13, 0.28, '#d8394a').cx(0.16, 0.84, 0, 0.17, 0.09, 0.15, '#d8394a').cx(0.26, 0.83, 0, 0.12, 0.12, 0.12, '#fff');
    peca(k, f.cab, 0, 0, 0);
    f.olhos = [-0.1, 0.1].map(function (x) { var o = new THREE.Mesh(new THREE.BoxGeometry(0.07 * h, 0.13 * h, 0.02), olho); o.position.set(x * h, 0.21 * h, 0.248 * h); f.cab.add(o); return o; });
    // Livro, raquete e taco aparecem só na hora de usar
    f.livro = peca(ES.Coletor().cx(-0.12, 0, 0, 0.23, 0.03, 0.3, '#e0567a', 0.12).cx(0.12, 0, 0, 0.23, 0.03, 0.3, '#e0567a', -0.12).cx(0, 0.03, 0, 0.42, 0.012, 0.26, '#fff'), f.tronco, 0, 0.2, 0.42);
    f.raquete = peca(ES.Coletor().cx(0, -0.56, 0.02, 0.05, 0.14, 0.05, '#8a5a3c').cx(0, -0.8, 0.02, 0.22, 0.25, 0.035, '#e04a4a'), f.bd, 0, 0, 0);
    f.taco = peca(ES.Coletor().cx(0, 0, 0, 0.035, 0.035, 1.5, '#d9b37a'), f.tronco, 0.18, 0.12, 0.75);
    if (c.chefe) g.scale.setScalar(c.escala);
    g.rotation.y = p.olha; g.position.set(p.x, 0.03, p.z);
    return f;
  }
  var bon = vida.gente.map(montar);

  function animar(p, f, t, dt) {
    var a = { pe: 0, pd: 0, be: 0.04, bd: 0.04, bez: 0, bdz: 0, inc: 0, cab: 0, cabx: 0, y: 0 }, w = t + f.fase, dx = 0, l = p.lugar, alto = l && p.estado !== 'andando' ? l.alto || 0 : 0, recuo = 0, giro = 0;
    var senta = p.pose === 'sentar' || p.pose === 'digitar';
    if (p.pose === 'andar') { var s = Math.sin(w * (p.trabalho ? 13 : 9)); a.pe = s * 0.75; a.pd = -s * 0.75; a.be = -s * 0.6; a.bd = s * 0.6; a.y = Math.abs(s) * 0.04; }
    else a.y = Math.sin(w * 2) * 0.008;
    if (senta && alto) { a.pe = a.pd = -1.45; a.y += alto - 0.3; recuo = l.recuo || 0; }
    if (p.pose === 'digitar') { a.be = -1.15 + Math.sin(w * 17) * 0.09; a.bd = -1.15 + Math.sin(w * 14 + 1) * 0.09; a.cab = Math.sin(w * 0.5) * 0.25; a.cabx = 0.06; a.inc = 0.05; }
    var cochilo = p.pose === 'sentar' && p.lugar && p.lugar.id === 'sofa1' && !p.com;
    if (p.pose === 'sentar') { a.be = a.bd = -0.5; a.inc = -0.14; a.cabx = cochilo ? 0.42 : Math.sin(w * 0.4) * 0.08; }
    if (p.pose === 'jogar') { a.be = -1.1 + Math.sin(w * 11) * 0.12; a.bd = -1.1 + Math.sin(w * 15) * 0.16; a.inc = 0.1; dx = Math.sin(w * 1.6) * 0.06; }
    if (p.pose === 'pong') { dx = Math.sin(w * 1.7) * 0.34; a.bd = -1 + Math.sin(t * 5.2 + (p.lugar && p.lugar.id === 'pong1' ? 0 : Math.PI)) * 0.8; a.be = -0.4; a.inc = 0.12; a.pe = Math.sin(w * 7) * 0.2; a.pd = -a.pe; }
    if (p.pose === 'sinuca') { var v = Math.sin(w * 0.55) > 0; if (v) { a.inc = 0.75; a.be = -1.5; a.bd = -0.7 + Math.sin(w * 4) * 0.35; a.cabx = -0.5; } else { a.bd = -0.35; a.cab = Math.sin(w) * 0.3; } }
    if (p.pose === 'dancar') { var b = w * 6.2; a.y = Math.abs(Math.sin(b)) * 0.13; a.be = -2.2 + Math.sin(b) * 0.7; a.bd = -2.2 - Math.sin(b) * 0.7; a.bez = -0.3; a.bdz = 0.3; a.pe = Math.sin(b) * 0.35; a.pd = -a.pe; giro = Math.sin(w * 1.5) * 0.9; a.cab = Math.sin(b) * 0.2; }
    if (p.pose === 'ler') { a.be = a.bd = -1.05; a.cabx = 0.3; }
    if (p.pose === 'usar') { a.bd = -1.35 + Math.sin(w * 3.4) * 0.28; a.cabx = 0.1; }
    if (p.pose === 'olhar') { a.cab = Math.sin(w * 0.6) * 0.45; a.cabx = -0.12; a.be = a.bd = 0.25; }
    if (p.pose === 'mandar') { a.bd = -1.55 + Math.sin(w * 6) * 0.22; a.be = -0.7; a.inc = 0.08; }
    if (p.fala && !senta && p.pose !== 'andar' && p.pose !== 'mandar') { a.bd = -0.8 + Math.sin(w * 7) * 0.4; a.bdz = 0.25; }
    if (p.fala) a.cabx += Math.sin(w * 11) * 0.05;
    var k = 1 - Math.exp(-dt * 13), j = f.j; for (var n in j) j[n] += (a[n] - j[n]) * k;
    f.pe.rotation.x = j.pe; f.pd.rotation.x = j.pd; f.be.rotation.set(j.be, 0, j.bez); f.bd.rotation.set(j.bd, 0, j.bdz); f.tronco.rotation.x = j.inc; f.cab.rotation.set(j.cabx, j.cab, 0);
    var alvo = p.olha + giro, d = Math.atan2(Math.sin(alvo - f.g.rotation.y), Math.cos(alvo - f.g.rotation.y)); f.g.rotation.y += d * (1 - Math.exp(-dt * 9));
    f.dx = (f.dx || 0) + (dx - (f.dx || 0)) * k; f.rec = (f.rec || 0) + (recuo - (f.rec || 0)) * k;
    var r = f.g.rotation.y; f.g.position.set(p.x + Math.cos(r) * f.dx + Math.sin(r) * f.rec, 0.03 + j.y, p.z - Math.sin(r) * f.dx + Math.cos(r) * f.rec);
    f.sombra.position.set(f.g.position.x, 0.06, f.g.position.z); f.sombra.visible = j.y < 0.2;
    f.livro.visible = p.pose === 'ler'; f.raquete.visible = p.pose === 'pong'; f.taco.visible = p.pose === 'sinuca';
    if ((f.pisca -= dt) < 0) f.pisca = R.entre(2, 6);
    var ab = cochilo ? 0.12 : f.pisca < 0.12 ? 0.1 : 1; f.olhos[0].scale.y = f.olhos[1].scale.y = ab;
  }

  // ---- Gato: anda, senta, dorme, e gosta de gente ---------------------------------
  var gato = { g: new THREE.Group(), x: 6, z: 0, rota: null, ate: 2, est: 'senta', sombra: sombra(0.6), olha: 0 }; cena.add(gato.g);
  peca(ES.Coletor().cx(0, 0.14, 0, 0.2, 0.18, 0.42, '#2a2c3e').cx(0, 0.14, 0.12, 0.14, 0.1, 0.19, '#e9e6de'), gato.g, 0, 0, 0);
  gato.cab = new THREE.Group(); gato.cab.position.set(0, 0.28, 0.24); gato.g.add(gato.cab); peca(ES.Coletor().cx(0, -0.02, 0, 0.23, 0.19, 0.19, '#2a2c3e').cx(-0.08, 0.17, 0, 0.06, 0.08, 0.05, '#2a2c3e').cx(0.08, 0.17, 0, 0.06, 0.08, 0.05, '#2a2c3e').cx(0, -0.02, 0.09, 0.1, 0.07, 0.03, '#e9e6de'), gato.cab, 0, 0, 0);
  gato.olhos = [-0.055, 0.055].map(function (x) { var o = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, 0.01), new THREE.MeshBasicMaterial({ color: '#b8ff7a' })); o.position.set(x, 0.1, 0.1); gato.cab.add(o); return o; });
  gato.pern = [[-0.07, 0.15], [0.07, 0.15], [-0.07, -0.15], [0.07, -0.15]].map(function (q) { return peca(ES.Coletor().cx(0, -0.15, 0, 0.055, 0.15, 0.055, '#e9e6de'), gato.g, q[0], 0.15, q[1]); });
  gato.rabo = peca(ES.Coletor().cx(0, 0, -0.02, 0.05, 0.34, 0.05, '#2a2c3e'), gato.g, 0, 0.26, -0.2);
  function vidaGato(t, dt) {
    if (gato.rota) {
      var a = gato.rota[0], d = Math.hypot(a.x - gato.x, a.z - gato.z), v = 1.5 * dt; if (d > 0.01) gato.olha = Math.atan2(a.x - gato.x, a.z - gato.z);
      if (d <= v) { gato.x = a.x; gato.z = a.z; gato.rota.shift(); if (!gato.rota.length) { gato.rota = null; gato.est = R() < 0.4 ? 'dorme' : 'senta'; gato.ate = t + R.entre(gato.est === 'dorme' ? 15 : 4, gato.est === 'dorme' ? 40 : 14); } }
      else { gato.x += (a.x - gato.x) / d * v; gato.z += (a.z - gato.z) / d * v; }
    } else if (t > gato.ate) {
      var o = R() < 0.45 ? R.um(vida.gente) : null, al = null; // às vezes vai atrás de alguém
      for (var k = 0; k < 15 && !al; k++) { var q = o ? { x: o.x + R.entre(-1.2, 1.2), z: o.z + R.entre(-1.2, 1.2) } : { x: R.entre(-11.5, 11.5), z: R.entre(-6.5, 7) }; if (M.livre(q.x, q.z)) al = q; }
      gato.rota = al && ES.caminho(gato, al); gato.ate = t + 3;
    }
    var an = !!gato.rota, dorme = !an && gato.est === 'dorme';
    gato.g.position.set(gato.x, dorme ? -0.09 : 0.03, gato.z); var df = Math.atan2(Math.sin(gato.olha - gato.g.rotation.y), Math.cos(gato.olha - gato.g.rotation.y)); gato.g.rotation.y += df * Math.min(1, dt * 8);
    gato.g.rotation.x = !an && !dorme ? -0.22 : 0; gato.pern.forEach(function (p, i) { p.rotation.x = an ? Math.sin(t * 13 + (i % 3 ? Math.PI : 0)) * 0.6 : 0; p.visible = !dorme; });
    gato.rabo.rotation.x = dorme ? -1.7 : -0.5; gato.rabo.rotation.z = Math.sin(t * 2.2) * (dorme ? 0.1 : 0.45); gato.cab.rotation.set(dorme ? 0.35 : 0, dorme ? 0.4 : Math.sin(t * 0.7) * 0.4, 0); gato.olhos.forEach(function (o) { o.scale.y = dorme || Math.sin(t * 1.3) > 0.985 ? 0.15 : 1; });
    gato.sombra.position.set(gato.x, 0.06, gato.z);
  }

  // ---- Robô de limpeza: anda reto, bate e vira --------------------------------------
  var robo = { g: new THREE.Group(), x: -3, z: 2, a: 1 }; cena.add(robo.g);
  peca(ES.Coletor().cil(0, 0.04, 0, 0.26, 0.1, '#d9dcea').cil(0, 0.14, 0, 0.2, 0.02, '#8f96b5'), robo.g, 0, 0, 0); var led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.06), new THREE.MeshBasicMaterial({ color: '#6fe3c4' })); led.position.set(0, 0.17, 0.12); robo.g.add(led);

  // ---- Bolinha do pingue-pongue e aviõezinhos de papel dos pedidos --------------------
  var bola = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff' })); cena.add(bola);
  var gAv = new THREE.BufferGeometry(); gAv.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .26, -.17, .05, -.16, 0, -.03, -.16, 0, 0, .26, 0, -.03, -.16, .17, .05, -.16], 3));
  var mAv = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), avioes = [];
  function pedir(p) { var c = vida.gente[0], o = new THREE.Mesh(gAv, mAv); cena.add(o); avioes.push({ o: o, u: 0, de: { x: c.x, z: c.z }, p: p }); }

  function atualizar(t, dt) {
    vida.gente.forEach(function (p, i) { animar(p, bon[i], t, dt); });
    vidaGato(t, dt);
    var nx = robo.x + Math.sin(robo.a) * dt * 0.7, nz = robo.z + Math.cos(robo.a) * dt * 0.7;
    if (M.livre(nx + Math.sin(robo.a) * 0.25, nz + Math.cos(robo.a) * 0.25)) { robo.x = nx; robo.z = nz; } else robo.a += R.entre(1.6, 3.4);
    robo.g.position.set(robo.x, 0.02, robo.z); robo.g.rotation.y = robo.a;
    var j1 = vida.ocupados.pong1, j2 = vida.ocupados.pong2, joga = j1 && j2 && j1.estado === 'usando' && j2.estado === 'usando'; bola.visible = !!joga;
    if (joga) { var u = (t * 0.83) % 2, k = u < 1 ? u : 2 - u; bola.position.set(-7.9 + k * 3, 0.86 + Math.abs(Math.sin((u % 1) * Math.PI * 2)) * 0.3 * (1 - 0.3 * (u % 1)), 5.1 + Math.sin(t * 1.7) * 0.35 * (k - 0.5) * 2); }
    avioes = avioes.filter(function (a) {
      a.u += dt / 1.3; if (a.u >= 1) { cena.remove(a.o); return false; }
      var x = a.de.x + (a.p.x - a.de.x) * a.u, z = a.de.z + (a.p.z - a.de.z) * a.u, y = 1.2 + Math.sin(a.u * Math.PI) * 1.7; a.o.lookAt(a.p.x, y + Math.cos(a.u * Math.PI) * 1.4, a.p.z); a.o.position.set(x, y, z); return true;
    });
  }
  return { atualizar: atualizar, pedir: pedir, topo: function (i, v) { var g = bon[i].g; return v.set(g.position.x, g.position.y + (vida.gente[i].chefe ? 1.35 : 1.5), g.position.z); } };
};
