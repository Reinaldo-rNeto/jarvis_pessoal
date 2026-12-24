/*
  Os três objetos do holograma e a física deles: cristal (leve), cubo (médio) e anel (pesado). Só contas, sem desenho.

  Como usar:
    const objetos = criarObjetos(largura / altura);
    criarGestos(ajuste, objetos.maos);   // os gestos avisam onde estão as mãos e respeitam as que estão brincando
    objetos.passo(segundos);             // a cada quadro desenhado
    objetos.lista;                       // [{ nome, x, y, raio, preso, perto, amasso, sumido, ... }]

  O que cada mão faz:
    punho em cima      pega; abrir solta, e abrir em movimento joga
    pinça em cima      amassa; depois de meio segundo o objeto se desfaz e volta sozinho
    garra parada       carrega; ao fechar o punho, puxa de longe o objeto mais próximo

  Perguntas rápidas:
  - Em que unidade? Alturas de imagem, a mesma de mao.js: x cresce para a direita da pessoa, y para baixo.
  - Pegar um objeto pode virar "fechar área"? Não. O lugar onde o punho fecha decide: em cima é brincadeira, longe é comando.
  - Onde aparece o peso? O pesado demora a acompanhar a mão, voa menos e quase não quica.
  - Os objetos batem entre si? Só se afastam de leve quando param no mesmo lugar. Batida mesmo, no chão, no teto e nas paredes.
*/
export const CHAO = 0.8;    // altura do chão: alcançável sem a palma sair da imagem
export const VOLTA = 800;   // ms até o objeto amassado voltar
const GRAVIDADE = 2.4;      // alturas por segundo, a cada segundo
const FORCA = 26;           // firmeza com que o objeto segue a mão; o peso diminui
const AMASSAR = 0.5;        // segundos de pinça até desfazer
const CARREGAR = 1.2, DESCARREGAR = 0.5; // segundos da garra
const RASTRO = 250;         // ms olhados para trás ao soltar: a mão freia antes de a câmera confirmar que abriu
const MINIMO = 0.5;         // mais devagar que isso, só larga
const MAXIMO = 4;           // velocidade máxima de um arremesso
const PASSO = 1 / 120;      // a física anda em passos curtos, para não depender da velocidade da tela

// casa: lugar de origem, em fração da largura
const TIPOS = [
  { nome: 'cristal', raio: 0.065, massa: 0.6, quica: 0.6, casa: 0.2 },
  { nome: 'cubo', raio: 0.065, massa: 1, quica: 0.35, casa: 0.5 },
  { nome: 'anel', raio: 0.075, massa: 2.2, quica: 0.12, casa: 0.8 },
];
const longe = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const entre = (v, min, max) => Math.min(max, Math.max(min, v));

export function criarObjetos(largura = 4 / 3) {
  const lista = TIPOS.map((t) => ({ ...t, x: t.casa * largura, y: CHAO - t.raio, vx: 0, vy: 0, preso: false, perto: false, amasso: 0, sumido: false, volta: 0 }));
  let maosEm = new Map(); // mão -> { pose, objeto, rastro }: o que ela começou a fazer, até mudar de pose
  let carga = 0, garra = null, puxado = null; // puxado: o objeto que a garra atrai

  const alcance = (o, t) => o.raio + t.tam * 0.5;
  function maisPerto(ponto, dentro) {
    return lista.filter((o) => !o.sumido && !o.preso && dentro(o)).sort((a, b) => longe(a, ponto) - longe(b, ponto))[0] ?? null;
  }

  // Pico de velocidade do fim do movimento. Compara com dois quadros atrás, para o tremor não virar arremesso.
  function velocidade(rastro) {
    let pico = { x: 0, y: 0, v: 0 };
    for (let i = 2; i < rastro.length; i++) {
      const a = rastro[i - 2], b = rastro[i], s = (b.t - a.t) / 1000;
      const x = (b.x - a.x) / s, y = (b.y - a.y) / s, v = Math.hypot(x, y);
      if (v > pico.v) pico = { x, y, v };
    }
    return pico;
  }

  function largar(uso, jogando) {
    const o = uso.objeto;
    if (!o || uso.pose !== 'punho' || !o.preso) return;
    o.preso = false;
    const pico = jogando ? velocidade(uso.rastro) : { v: 0 };
    if (pico.v < MINIMO) { o.vx = o.vy = 0; return; }
    const forca = Math.min(MAXIMO, pico.v / Math.sqrt(Math.max(1, o.massa))) / pico.v;
    o.vx = pico.x * forca; o.vy = pico.y * forca;
  }

  // Recebe as mãos do quadro (as trilhas de gestos.js) e devolve as que estão brincando, para não virarem comando
  function maos(trilhas, agora) {
    const antes = maosEm;
    maosEm = new Map();
    garra = trilhas.find((t) => t.garra) ?? null;
    puxado = garra && maisPerto(garra.centro, () => true);
    for (const o of lista) o.perto = false;
    for (const t of trilhas) {
      const ponto = t.pose === 'pinca' ? t.pinca : t.centro;
      let uso = antes.get(t);
      if (uso?.pose !== t.pose) {
        if (uso) largar(uso, true);
        // Só vale o lugar onde a pose começou. Com a garra carregada, qualquer distância serve.
        const longeServe = t.pose === 'punho' && carga > 0.5;
        const objeto = t.pose === 'punho' || t.pose === 'pinca' ? maisPerto(ponto, (o) => longeServe || longe(o, ponto) < alcance(o, t)) : null;
        uso = { pose: t.pose, objeto, rastro: [] };
        if (objeto && t.pose === 'punho') { objeto.preso = true; carga = 0; }
      }
      if (t.visto === agora) uso.rastro = [...uso.rastro.filter((r) => agora - r.t <= RASTRO), { ...t.centro, t: agora }];
      maosEm.set(t, uso);
      if (!uso.objeto) { const o = maisPerto(ponto, (x) => longe(x, ponto) < alcance(x, t)); if (o) o.perto = true; }
    }
    for (const [t, uso] of antes) if (!maosEm.has(t)) largar(uso, false); // a mão saiu da imagem
    return new Set([...maosEm].filter(([, uso]) => uso.objeto).map(([t]) => t));
  }

  function desfazer(o) { Object.assign(o, { sumido: true, preso: false, perto: false, volta: VOLTA / 1000, vx: 0, vy: 0 }); }
  function voltar(o) { Object.assign(o, { sumido: false, amasso: 0, x: o.casa * largura, y: CHAO - o.raio * 2.5 }); }

  function mover(o, alvo, s) {
    if (alvo) {
      // Mola sem balanço: puxa para a mão e freia na mesma medida
      const f = FORCA / Math.sqrt(o.massa);
      o.vx += (f * f * (alvo.x - o.x) - 2 * f * o.vx) * s;
      o.vy += (f * f * (alvo.y - o.y) - 2 * f * o.vy) * s;
    } else {
      o.vy += GRAVIDADE * s;
      if (o === puxado && carga > 0.2) { // a garra carregando já atrai de leve
        o.vx += (garra.centro.x - o.x) * carga * 2 * s;
        o.vy += (garra.centro.y - o.y) * carga * 2 * s;
      }
    }
    o.x += o.vx * s; o.y += o.vy * s;
    const direita = largura - o.raio, embaixo = CHAO - o.raio;
    if (o.x < o.raio || o.x > direita) { o.x = entre(o.x, o.raio, direita); o.vx *= -o.quica; }
    if (o.y < o.raio) { o.y = o.raio; o.vy *= -o.quica; }
    if (o.y > embaixo) {
      o.y = embaixo;
      o.vy = o.vy > 0.15 ? -o.vy * o.quica : 0; // quique pequeno demais para ver acaba aqui
      o.vx *= Math.exp(-5 * s);                 // atrito do chão
    }
  }

  // Dois soltos no mesmo lugar escorregam para os lados; o leve cede mais. A força é fraca: quem passa voando quase não desvia.
  function afastar(s) {
    const soltos = lista.filter((o) => !o.sumido && !o.preso);
    soltos.forEach((a, i) => {
      for (const b of soltos.slice(i + 1)) {
        const sobra = a.raio + b.raio - longe(a, b);
        if (sobra <= 0) continue;
        const forca = (a.x <= b.x ? -1 : 1) * (sobra * 60 + 0.2) * s;
        a.vx += forca / a.massa; b.vx -= forca / b.massa;
      }
    });
  }

  function passo(segundos) {
    const usos = [...maosEm];
    // Página que travou por segundos não simula tudo de uma vez
    let falta = Math.min(segundos, 0.1);
    while (falta > 1e-9) {
      const s = Math.min(PASSO, falta);
      falta -= s;
      carga = entre(carga + (garra ? s / CARREGAR : -s / DESCARREGAR), 0, 1);
      afastar(s);
      for (const o of lista) {
        if (o.sumido) { o.volta -= s; if (o.volta <= 0) voltar(o); continue; }
        const apertado = usos.some(([, u]) => u.objeto === o && u.pose === 'pinca');
        o.amasso = Math.max(0, o.amasso + (apertado ? s / AMASSAR : -s * 4));
        if (o.amasso >= 1) { desfazer(o); for (const [, u] of usos) if (u.objeto === o && u.pose === 'punho') u.objeto = null; continue; }
        mover(o, o.preso ? usos.find(([, u]) => u.objeto === o && u.pose === 'punho')?.[0].centro : null, s);
      }
    }
  }

  return {
    lista, maos, passo,
    get carga() { return carga; },
    // Larga tudo: pânico, câmera desligada ou calibração
    soltar() { for (const o of lista) { o.preso = o.perto = false; } maosEm = new Map(); garra = puxado = null; carga = 0; },
    // A câmera define a largura do palco; quem está solto volta para o lugar de origem na medida nova
    proporcao(nova) {
      if (!(nova > 0) || nova === largura) return;
      largura = nova;
      for (const o of lista) if (!o.preso) { o.x = o.casa * largura; o.vx = 0; }
    },
  };
}
