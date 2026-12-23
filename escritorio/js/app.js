/*
  Escritório do Ultron: junta tudo (cena, câmera, vida, expediente, balões, ficha) e o loop de desenho.

  Como usar: último script do index.html. No console do navegador, ES.app mostra tudo por dentro.
  Mensagens com o Ultron (quando aberto com ?embutido=1), iguais às do Second Brain 3D:
    chegam: { sb3d: 'mostrar' }, { sb3d: 'pausar' }, { sb3d: 'modo', texto: 'bruto' | 'normal' },
            { sb3d: 'vista', texto: 'predio' | 'sala' }, { sb3d: 'expediente', texto: 'sim' | 'nao' }
    saem:   'pronto', 'visivel' e 'fechar'

  Perguntas rápidas:
  - A vida para quando o escritório está fechado? Sim, tudo pausa. Ao reabrir, continua de onde estava.
  - O que fica guardado no navegador? Só as amizades, o humor e as vitórias (chave escritorio-memoria).
  - Precisa de internet ou servidor? Não. Abre com dois cliques.
*/
(function () {
  'use strict';
  var cfg = ES.config, $ = function (q) { return document.querySelector(q); }, embutido = /[?&]embutido=1/.test(location.search) && window.parent !== window;
  if (embutido) document.documentElement.classList.add('embutido');
  var renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('#erro').hidden = false; return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  $('#cena').appendChild(renderer.domElement);
  var tela = renderer.domElement, cena = new THREE.Scene(), camera = new THREE.PerspectiveCamera(cfg.camera.fov, 1, 0.5, 260);
  camera.position.fromArray(cfg.camera.pos);
  var ctl = new THREE.OrbitControls(camera, tela);
  ctl.target.fromArray(cfg.camera.alvo); ctl.enableDamping = true; ctl.dampingFactor = 0.07; ctl.minDistance = cfg.camera.min; ctl.maxDistance = cfg.camera.max;
  // Só gira pelo lado aberto: por trás, as paredes altas tapariam tudo
  ctl.minAzimuthAngle = -0.35; ctl.maxAzimuthAngle = 1.5; ctl.minPolarAngle = 0.35; ctl.maxPolarAngle = 1.36; ctl.screenSpacePanning = true;

  var R = ES.sorteio(), cenario = ES.criarCenario(cena, R), feed = [], vitorias = {}, bonecos, sel = null, sobre = null, noPredio = false, voo = null, bruto = false;
  var vida = ES.criarVida({ sorte: R, aoContar: contar, aoPedir: function (p) { bonecos.pedir(p); } });
  bonecos = ES.criarBonecos(cena, vida, R, cenario.natal);
  var exp = ES.criarExpediente(R, vida);

  // ---- Memória: amizades, humor e vitórias ------------------------------------------
  try { var m = JSON.parse(localStorage.getItem('escritorio-memoria') || 'null'); if (m) { vida.lembrar(m.gente); vida.gente.forEach(function (p) { var v = m.vitorias && m.vitorias[p.nome]; if (Number.isInteger(v) && v > 0) vitorias[p.nome] = Math.min(v, 99999); }); } } catch (e) { /* começa do zero */ }
  function guardar() { try { localStorage.setItem('escritorio-memoria', JSON.stringify({ gente: vida.memoria(), vitorias: vitorias })); } catch (e) { /* sem armazenamento, segue */ } }
  addEventListener('pagehide', guardar);

  function contar(e) {
    var g = /^(\S+) ganhou de/.exec(e.texto); if (g) vitorias[g[1]] = (vitorias[g[1]] || 0) + 1;
    feed.unshift(e); feed.length = Math.min(feed.length, 5);
    var u = $('#feed ul'); u.textContent = '';
    feed.forEach(function (f) { var li = document.createElement('li'); li.className = f.tipo; li.textContent = f.texto; u.appendChild(li); });
    $('#feed').hidden = false;
  }

  // ---- Balões e etiquetas: HTML por cima da cena --------------------------------------
  var v3 = new THREE.Vector3(), caixa = $('#baloes');
  var etq = vida.gente.map(function (p) { var d = document.createElement('div'); d.className = 'pessoa'; var f = document.createElement('p'), n = document.createElement('span'); n.style.setProperty('--c', p.conf.chefe ? p.conf.detalhe : p.conf.corpo); d.appendChild(f); d.appendChild(n); caixa.appendChild(d); return { d: d, f: f, n: n }; });
  function txt(e, s) { if (e.textContent !== s) e.textContent = s; }
  function etiquetas() {
    var w = innerWidth, h = innerHeight, postas = [];
    vida.gente.forEach(function (p, i) {
      var e = etq[i]; bonecos.topo(i, v3).project(camera);
      var fala = !noPredio && p.fala, nome = !noPredio && (p === sel || p === sobre || (p.trabalho && !p.chefe) || (p.chefe && p.trabalho));
      e.d.hidden = v3.z > 1 || !(fala || nome); if (e.d.hidden) return;
      e.f.hidden = !fala; if (fala) txt(e.f, fala);
      e.n.hidden = !nome; if (nome) txt(e.n, p.trabalho && !p.chefe ? p.trabalho.nome : p.nome);
      e.x = (v3.x + 1) / 2 * w; e.y = (1 - v3.y) / 2 * h; e.w = Math.max(fala ? fala.length * 7 + 26 : 0, nome ? e.n.textContent.length * 6.4 + 20 : 0); e.h = (fala ? 34 : 0) + (nome ? 22 : 0); postas.push(e); e.d.style.zIndex = fala ? 3 : 1;
    });
    // De baixo para cima: quem bateria em outra etiqueta sobe um pouco, sem pular de um quadro para o outro
    postas.sort(function (a, b) { return b.y - a.y; }).forEach(function (e, i) {
      var y = e.y;
      for (var k = 0; k < i; k++) { var o = postas[k]; if (Math.abs(o.x - e.x) < (o.w + e.w) / 2 && y > o.fy - o.h - 2 && y - e.h < o.fy) y = o.fy - o.h - 3; }
      e.fy = y; e.sobe = (e.sobe || 0) + (e.y - y - (e.sobe || 0)) * 0.2;
      e.d.style.transform = 'translate(' + e.x.toFixed(1) + 'px,' + (e.y - e.sobe).toFixed(1) + 'px) translate(-50%,-100%)';
    });
  }

  // ---- Ficha de quem foi clicado --------------------------------------------------------
  var ficha = $('#ficha'), NOMES = { social: 'Vontade de conversar', diversao: 'Vontade de brincar', cafe: 'Vontade de café', sossego: 'Cansaço', curioso: 'Curiosidade' }, tF = 0;
  Object.keys(NOMES).forEach(function (k) { var d = document.createElement('div'); d.className = 'nec'; d.dataset.k = k; d.innerHTML = '<span></span><i></i>'; d.firstChild.textContent = NOMES[k]; $('#necs').appendChild(d); });
  function pintarFicha() {
    ficha.hidden = !sel || noPredio; if (ficha.hidden) return;
    var r = vida.relacao(sel), hu = sel.humor;
    txt($('#fnome'), sel.nome); $('#fnome').style.setProperty('--c', sel.chefe ? sel.conf.detalhe : sel.conf.corpo);
    var fz = sel.trabalho ? (sel.chefe ? sel.fazendo : 'trabalhando: ' + sel.trabalho.nome) : sel.fazendo || 'pensando no que fazer'; txt($('#ffaz'), fz[0].toUpperCase() + fz.slice(1));
    txt($('#frel'), (hu > 0.45 ? 'De ótimo humor' : hu > 0.05 ? 'De bom humor' : hu > -0.25 ? 'Meio quieto hoje' : 'De mau humor') + (r.amigo ? '. Se dá bem com ' + r.amigo : '') + (r.rival ? '. Evita ' + r.rival : '') + (vitorias[sel.nome] ? '. ' + vitorias[sel.nome] + (vitorias[sel.nome] === 1 ? ' vitória' : ' vitórias') + ' nos jogos.' : '.'));
    document.querySelectorAll('.nec').forEach(function (d) { d.lastChild.style.setProperty('--v', Math.round(sel.nec[d.dataset.k] * 100) + '%'); });
  }
  function escolher(p) { sel = p; pintarFicha(); }

  // ---- Mouse e toque ------------------------------------------------------------------------
  var ini = null;
  function achar(x, y, raio) {
    if (noPredio) return null; var melhor = null, d0 = raio;
    vida.gente.forEach(function (p, i) { bonecos.topo(i, v3); v3.y -= 0.75; v3.project(camera); var d = Math.hypot((v3.x + 1) / 2 * innerWidth - x, (1 - v3.y) / 2 * innerHeight - y); if (d < d0) { d0 = d; melhor = p; } }); return melhor;
  }
  tela.addEventListener('pointerdown', function (e) { ini = { x: e.clientX, y: e.clientY }; voo = null; });
  tela.addEventListener('pointerup', function (e) { if (ini && Math.hypot(e.clientX - ini.x, e.clientY - ini.y) < 6) { if (noPredio) vista(false); else escolher(achar(e.clientX, e.clientY, 34)); } ini = null; });
  tela.addEventListener('pointermove', function (e) { if (e.pointerType !== 'mouse' || e.buttons) return; sobre = achar(e.clientX, e.clientY, 26); tela.style.cursor = sobre || noPredio ? 'pointer' : 'grab'; });
  tela.addEventListener('pointerleave', function () { sobre = null; });

  // ---- Escritório ou prédio --------------------------------------------------------------------
  function vista(predio) {
    if (predio === noPredio) return;
    noPredio = predio; cenario.predio(predio); if (predio) escolher(null);
    var c = predio ? cfg.cameraPredio : cfg.camera, z = afastar();
    voo = { u: 0, p0: camera.position.clone(), a0: ctl.target.clone(), a1: new THREE.Vector3().fromArray(c.alvo) }; voo.p1 = new THREE.Vector3().fromArray(c.pos).sub(voo.a1).multiplyScalar(z).add(voo.a1);
    $('#bsala').setAttribute('aria-pressed', !predio); $('#bpredio').setAttribute('aria-pressed', predio);
  }
  $('#bsala').onclick = function () { vista(false); }; $('#bpredio').onclick = function () { vista(true); };
  $('#bexp').onclick = function () { exp.ativo() ? exp.folga() : exp.comecar(); estado(); };
  $('#fx').onclick = function () { escolher(null); };
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return; var k = e.key.toLowerCase();
    if (k === 'p') vista(!noPredio); else if (k === 't') $('#bexp').click();
    else if (k === 'escape') { if (sel) escolher(null); else if (noPredio) vista(false); else avisar('fechar'); }
  });
  var tE = 0;
  function estado() {
    var n = exp.abertos(), at = exp.ativo();
    txt($('#estado'), at ? (n ? n + (n === 1 ? ' pedido em andamento' : ' pedidos em andamento') : 'O chefe está separando os pedidos') : 'Folga: cada um na sua');
    txt($('#bexp'), at ? 'Dar folga' : 'Chamar pro trabalho'); document.documentElement.classList.toggle('ativo', at);
    var h = vida.gente.reduce(function (s, p) { return s + p.humor; }, 0) / vida.gente.length;
    cenario.placar({ ativo: at, abertos: n, humor: (h + 1) / 2, vitorias: Object.keys(vitorias).map(function (k) { var q = vida.gente.filter(function (p) { return p.nome === k; })[0]; return [k, vitorias[k], q.chefe ? q.conf.detalhe : q.conf.corpo]; }).sort(function (a, b) { return b[1] - a[1]; }) });
    cenario.monitores(ES.mapa.mesas.map(function (m) { return vida.gente.some(function (p) { return p.mesa === m && p.estado === 'trabalhando'; }); }));
  }

  // ---- Brilho e tamanho -----------------------------------------------------------------------------
  var composer = new THREE.EffectComposer(renderer); composer.renderTarget1.samples = composer.renderTarget2.samples = 4;
  composer.addPass(new THREE.RenderPass(cena, camera)); var bloom = new THREE.UnrealBloomPass(new THREE.Vector2(1, 1), 0.34, 0.45, 0.8); composer.addPass(bloom);
  function afastar() { return Math.max(1, 1.62 / camera.aspect); } // tela em pé: câmera mais longe
  function tamanho() {
    var w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, 1.5); if (!w || !h) return;
    camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setPixelRatio(pr); renderer.setSize(w, h); composer.setPixelRatio(pr); composer.setSize(w, h); bloom.setSize(w * pr / 2, h * pr / 2); cenario.escala(pr * h / 900);
    ctl.maxDistance = cfg.camera.max * afastar();
  }
  addEventListener('resize', tamanho); tamanho();
  camera.position.sub(ctl.target).multiplyScalar(afastar()).add(ctl.target);

  // ---- Loop --------------------------------------------------------------------------------------------
  var relogio = new THREE.Clock(), t = 0, quadros = 0, pausado = false, pedido = 0, avisos = [], tG = 0;
  function quadro() {
    pedido = pausado ? 0 : requestAnimationFrame(quadro);
    var dt = Math.min(relogio.getDelta(), 0.08); t += dt; quadros++;
    exp.passo(dt); vida.passo(dt); bonecos.atualizar(t, dt);
    cenario.atualizar(t, dt, { refazSombra: function () { renderer.shadowMap.needsUpdate = true; }, bruto: bruto, rabisco: vida.ocupados.quadro && vida.ocupados.quadro.estado === 'usando', dancando: vida.gente.some(function (p) { return p.pose === 'dancar'; }) });
    if (voo) { voo.u = Math.min(1, voo.u + dt / 1.7); var k = voo.u * voo.u * (3 - 2 * voo.u); camera.position.lerpVectors(voo.p0, voo.p1, k); ctl.target.lerpVectors(voo.a0, voo.a1, k); if (voo.u >= 1) voo = null; }
    else if (sel) { var s = 1 - Math.exp(-dt * 2.2), dx = (sel.x - ctl.target.x) * s, dz = (sel.z - ctl.target.z) * s; ctl.target.x += dx; ctl.target.z += dz; camera.position.x += dx; camera.position.z += dz; } // segue quem foi clicado
    else if (noPredio && !ini) camera.position.sub(ctl.target).applyAxisAngle(camera.up, Math.sin(t * 0.12) * dt * 0.05).add(ctl.target);
    ctl.update();
    if ((tE -= dt) < 0) { tE = 0.5; estado(); } if ((tF -= dt) < 0) { tF = 0.25; pintarFicha(); } if ((tG += dt) > 20) { tG = 0; guardar(); }
    etiquetas(); composer.render(dt);
    if (avisos.length) avisos.splice(0).forEach(function (f) { f(); });
  }
  function pausar() { pausado = true; cancelAnimationFrame(pedido); pedido = 0; sobre = null; guardar(); }
  function retomar(f) { if (f) avisos.push(f); if (!pausado) return; pausado = false; relogio.getDelta(); quadro(); }
  function modo(b) { bruto = b; document.documentElement.classList.toggle('bruto', b); cenario.modo(b); }
  function avisar(tipo) { if (embutido) window.parent.postMessage({ sb3d: tipo }, '*'); }
  estado(); quadro();

  ES.app = { vida: vida, exp: exp, camera: camera, ctl: ctl, vista: vista, escolher: escolher, modo: modo, pausar: pausar, retomar: retomar, quadros: function () { return quadros; } };
  if (embutido) {
    addEventListener('message', function (e) {
      if (e.source !== window.parent || !e.data || typeof e.data.sb3d !== 'string') return; var q = e.data.texto;
      if (e.data.sb3d === 'mostrar') retomar(function () { avisar('visivel'); }); else if (e.data.sb3d === 'pausar') pausar();
      else if (e.data.sb3d === 'modo') modo(q === 'bruto'); else if (e.data.sb3d === 'vista') vista(q === 'predio');
      else if (e.data.sb3d === 'expediente') { q === 'sim' ? exp.comecar() : exp.folga(); }
    });
    (function ver() { if (quadros >= 8) { pausar(); avisar('pronto'); } else requestAnimationFrame(ver); })();
  }
})();
