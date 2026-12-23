/*
  Escritório do Ultron: a planta (window.ES.mapa) e o caminho entre dois pontos (ES.caminho).

  O que faz: diz onde fica cada móvel, quais lugares dá pra usar e o que cada um oferece, e calcula por onde andar.
  Não desenha nada: quem desenha é cenario.js, lendo esta mesma planta. Assim o desenho e o caminho nunca discordam.

  Como testar: node tests/test_vida.js

  Perguntas rápidas:
  - O que é um "lugar"? Um ponto de uso: onde o personagem para (x, z), para onde olha (olha) e em que pose fica.
  - O que é "da"? O que aquele lugar satisfaz: social, diversao, cafe, sossego ou curioso.
  - O que é "par"? Lugar que só tem graça a dois (pingue-pongue, sinuca). Quem chega sozinho chama alguém.
*/
window.ES = window.ES || {};

ES.mapa = (function () {
  'use strict';
  var N = Math.PI, S = 0, L = Math.PI / 2, O = -Math.PI / 2; // olhar para: fundo, frente, direita, esquerda

  // Mesas de trabalho: monitor virado para a frente, cadeira na frente da mesa
  var mesas = [];
  [-3.7, -0.3].forEach(function (z) { [-6.6, -3.4, -0.2, 3].forEach(function (x) { mesas.push({ x: x, z: z }); }); });

  // Móveis que ocupam o chão: [x, z, largura, profundidade]
  var moveis = mesas.map(function (m) { return [m.x, m.z, 2.3, 1]; }).concat([
    [-10.6, -0.6, 2.8, 1.1],                       // mesa do chefe
    [-6.4, 5.1, 2.9, 1.6], [-1.4, 5.1, 2.8, 1.5],  // pingue-pongue, sinuca
    [9, -7.2, 1, 1.1], [10.5, -7.2, 1, 1.1],       // fliperamas
    [5.6, -7.4, 3, 0.9],                           // balcão do café
    [9.6, -3.4, 3.2, 1.2], [9.6, -1.4, 1.6, 0.8],  // sofá e mesinha
    [2.2, -7.6, 2.6, 0.6],                         // estante
    [-12.4, 2.6, 0.8, 2.4],                        // aquário
    [-11.8, -6.9, 1.8, 1.8],                       // árvore ou planta grande
    [12.3, 1.6, 0.7, 1.3],                         // jukebox
    [4.1, 5.2, 0.9, 0.9],                          // troféu
    [-12.3, 6.9, 1, 1], [12.3, -5.6, 0.9, 0.9], [12.2, 7.2, 0.9, 0.9], [1.6, 7.2, 1.6, 0.6]  // vasos
  ]);

  var lugares = [
    { id: 'cafe', nome: 'pegar um café', x: 5, z: -6.35, olha: N, pose: 'usar', da: { cafe: 1 }, dura: [6, 10] },
    { id: 'cafe2', nome: 'pegar um café', x: 6.3, z: -6.35, olha: N, pose: 'usar', da: { cafe: 1 }, dura: [6, 10] },
    { id: 'fliper1', nome: 'jogar fliperama', x: 9, z: -6.1, olha: N, pose: 'jogar', da: { diversao: 0.8 }, dura: [12, 26] },
    { id: 'fliper2', nome: 'jogar fliperama', x: 10.5, z: -6.1, olha: N, pose: 'jogar', da: { diversao: 0.8 }, dura: [12, 26] },
    { id: 'pong1', nome: 'jogar pingue-pongue', x: -8.5, z: 5.1, olha: L, pose: 'pong', da: { diversao: 0.75, social: 0.3 }, dura: [18, 32], par: 'pong2' },
    { id: 'pong2', nome: 'jogar pingue-pongue', x: -4.35, z: 5.1, olha: O, pose: 'pong', da: { diversao: 0.75, social: 0.3 }, dura: [18, 32], par: 'pong1' },
    { id: 'sinuca1', nome: 'jogar sinuca', x: -1.4, z: 6.4, olha: N, pose: 'sinuca', da: { diversao: 0.65, social: 0.3 }, dura: [18, 32], par: 'sinuca2' },
    { id: 'sinuca2', nome: 'jogar sinuca', x: -0.6, z: 3.8, olha: S, pose: 'sinuca', da: { diversao: 0.65, social: 0.3 }, dura: [18, 32], par: 'sinuca1' },
    { id: 'sofa1', nome: 'cochilar no sofá', x: 8.7, z: -2.5, olha: S, pose: 'sentar', alto: 0.42, recuo: -0.75, da: { sossego: 1 }, dura: [16, 34] },
    { id: 'sofa2', nome: 'descansar no sofá', x: 10.5, z: -2.5, olha: S, pose: 'sentar', alto: 0.42, recuo: -0.75, da: { sossego: 0.9, social: 0.2 }, dura: [14, 28] },
    { id: 'puff1', nome: 'relaxar no pufe', x: 7.3, z: 1.1, olha: L, pose: 'sentar', alto: 0.3, da: { sossego: 0.8 }, dura: [12, 26] },
    { id: 'puff2', nome: 'relaxar no pufe', x: 7.3, z: 2.9, olha: L, pose: 'sentar', alto: 0.3, da: { sossego: 0.8 }, dura: [12, 26] },
    { id: 'estante', nome: 'folhear um livro', x: 2.2, z: -6.7, olha: N, pose: 'ler', da: { curioso: 1, sossego: 0.3 }, dura: [10, 22] },
    { id: 'aquario', nome: 'olhar os peixes', x: -11.3, z: 2.6, olha: O, pose: 'olhar', da: { curioso: 0.7, sossego: 0.6 }, dura: [8, 18] },
    { id: 'janela1', nome: 'olhar pela janela', x: -12.2, z: 5.2, olha: O, pose: 'olhar', da: { curioso: 0.8, sossego: 0.5 }, dura: [8, 18] },
    { id: 'painel', nome: 'olhar o painel', x: -2.6, z: -6.6, olha: N, pose: 'olhar', da: { curioso: 0.9 }, dura: [7, 15] },
    { id: 'quadro', nome: 'rabiscar no quadro', x: -7.2, z: -7, olha: N, pose: 'usar', da: { curioso: 1.1, diversao: 0.2 }, dura: [9, 18] },
    { id: 'danca1', nome: 'dançar', x: 9, z: 5.2, olha: S, pose: 'dancar', da: { diversao: 0.9, social: 0.3 }, dura: [10, 22] },
    { id: 'danca2', nome: 'dançar', x: 10.6, z: 6, olha: O, pose: 'dancar', da: { diversao: 0.9, social: 0.3 }, dura: [10, 22] },
    { id: 'danca3', nome: 'dançar', x: 10.4, z: 4.3, olha: S, pose: 'dancar', da: { diversao: 0.9, social: 0.3 }, dura: [10, 22] },
    { id: 'juke', nome: 'escolher uma música', x: 11.4, z: 1.6, olha: L, pose: 'usar', da: { diversao: 0.5, curioso: 0.4 }, dura: [5, 9] },
    { id: 'planta', nome: 'regar as plantas', x: 1.6, z: 6.4, olha: S, pose: 'usar', da: { sossego: 0.6, curioso: 0.4 }, dura: [7, 13] },
    { id: 'trofeu', nome: 'polir o troféu', x: 4.1, z: 6.1, olha: N, pose: 'usar', da: { curioso: 0.4, sossego: 0.3 }, dura: [6, 11] },
    { id: 'arvore', nome: 'admirar a decoração', x: -10.3, z: -6.4, olha: O, pose: 'olhar', da: { curioso: 0.6, sossego: 0.4 }, dura: [6, 13] }
  ];
  var porId = {};
  lugares.forEach(function (l) { porId[l.id] = l; });

  // Onde cada um senta para trabalhar
  mesas.forEach(function (m, i) { m.lugar = { id: 'mesa' + i, nome: 'trabalhar', x: m.x, z: m.z + 1.05, olha: N, pose: 'digitar', alto: 0.44, lado: { x: m.x + 1.15, z: m.z + 1.7 } }; });
  var chefe = { id: 'chefe', nome: 'comandar', x: -10.6, z: -1.75, olha: S, pose: 'digitar', alto: 0.44 };

  // ---- Grade para andar: quadradinhos de meio passo ---------------------------
  var C = ES.config.sala, T = 0.5, W = Math.round((C.x1 - C.x0) / T), H = Math.round((C.z1 - C.z0) / T);
  var cheio = new Uint8Array(W * H);
  function cel(x, z) { return [Math.max(0, Math.min(W - 1, Math.floor((x - C.x0) / T))), Math.max(0, Math.min(H - 1, Math.floor((z - C.z0) / T)))]; }
  for (var j = 0; j < H; j++) for (var i = 0; i < W; i++) {
    var x = C.x0 + (i + 0.5) * T, z = C.z0 + (j + 0.5) * T;
    if (x < C.x0 + 0.4 || x > C.x1 - 0.4 || z < C.z0 + 0.4 || z > C.z1 - 0.4 ||
      moveis.some(function (m) { return Math.abs(x - m[0]) < m[2] / 2 + 0.18 && Math.abs(z - m[1]) < m[3] / 2 + 0.18; })) cheio[j * W + i] = 1;
  }

  return { mesas: mesas, moveis: moveis, lugares: lugares, porId: porId, chefe: chefe, W: W, H: H, T: T, cheio: cheio, cel: cel,
    ponto: function (i, j) { return { x: C.x0 + (i + 0.5) * T, z: C.z0 + (j + 0.5) * T }; },
    livre: function (x, z) { var c = cel(x, z); return !cheio[c[1] * W + c[0]]; } };
})();

/* Caminho mais curto (A*). Devolve a lista de pontos, já com o destino exato no fim; null se não houver.
   Pode sair de um quadrado ocupado (levantar da cadeira) e chegar num ocupado (sentar no sofá). */
ES.caminho = function (de, ate) {
  'use strict';
  var M = ES.mapa, W = M.W, H = M.H, a = M.cel(de.x, de.z), b = M.cel(ate.x, ate.z);
  var ini = a[1] * W + a[0], fim = b[1] * W + b[0];
  if (ini === fim) return [{ x: ate.x, z: ate.z }];
  var g = new Float32Array(W * H).fill(Infinity), pai = new Int32Array(W * H).fill(-1), aberta = [[0, ini]], feito = new Uint8Array(W * H);
  g[ini] = 0;
  function h(n) { return Math.hypot(n % W - b[0], Math.floor(n / W) - b[1]); }
  while (aberta.length) {
    var m = 0;
    for (var q = 1; q < aberta.length; q++) if (aberta[q][0] < aberta[m][0]) m = q;
    var n = aberta.splice(m, 1)[0][1];
    if (n === fim) break;
    if (feito[n]) continue;
    feito[n] = 1;
    var x = n % W, y = Math.floor(n / W);
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      var X = x + dx, Y = y + dy, k = Y * W + X;
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      // Quadrado ocupado só vale se for o destino ou se já estamos dentro de um (saindo do móvel)
      if (M.cheio[k] && k !== fim && !M.cheio[n]) continue;
      if (dx && dy && (M.cheio[y * W + X] || M.cheio[Y * W + x]) && !M.cheio[n]) continue; // não corta quina
      var custo = g[n] + (dx && dy ? 1.414 : 1) * (M.cheio[k] ? 4 : 1);
      if (custo < g[k]) { g[k] = custo; pai[k] = n; aberta.push([custo + h(k), k]); }
    }
  }
  if (pai[fim] < 0) return null;
  var c = [{ x: ate.x, z: ate.z }], p = pai[fim];
  while (p !== ini && p >= 0) { c.unshift(M.ponto(p % W, Math.floor(p / W))); p = pai[p]; }
  // Tira os pontos do meio de cada reta, para andar liso
  for (var r = c.length - 2; r > 0; r--) {
    var A = c[r - 1], B = c[r], D = c[r + 1];
    if (Math.abs((B.x - A.x) * (D.z - B.z) - (B.z - A.z) * (D.x - B.x)) < 1e-6) c.splice(r, 1);
  }
  return c;
};
