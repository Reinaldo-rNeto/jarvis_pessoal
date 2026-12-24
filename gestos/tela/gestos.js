/*
  Transforma as mãos de cada quadro em gestos. Não executa nada: devolve acontecimentos, e a página mostra o que pediria.

  Como usar:
    const gestos = criarGestos(ajuste, brincar);
    gestos.quadro(maos, agora, largura / altura);   // [{ tipo, ... }], quase sempre vazio
    gestos.estado(agora);                           // { travado, atento, pose } para a tela
    gestos.destravar();                             // só no clique da pessoa

  O que devolve:
    atencao | panico | fechar | print | trocar { sentido } | volume { sentido } | girar { graus, total } | zoom { fator, passo }

  Perguntas rápidas:
  - Por que nada acontece sem abrir a mão antes? Trava de atenção: os gestos só valem se começarem nos 5 segundos seguintes.
  - Um arrasto passa dos 5 segundos? Sim, se começou a tempo. Ele vai até soltar a pinça.
  - Girar ou volume? A primeira direção decide e fica travada até soltar.
  - O que é brincar? A função dos objetos do holograma: recebe as mãos e devolve as que estão mexendo em um objeto.
    Essas não viram comando.
  - O que passa por cima de tudo? O pânico, até sem atenção. Desligar a câmera não destrava.
*/
import { ehGarra, lerMao, PADRAO, poseDa } from './mao.js';

export const TEMPOS = {
  chamar: 600, atento: 5000, panico: 1000, punho: 400, joia: 600, // ms segurando, e a janela de atenção
  passada: 600, descanso: 900, // tempo máximo da passada, e a pausa para a volta da mão não contar
  sumiu: 200, buraco: 400,     // mão perdida por menos que isso continua; câmera parada por mais que isso recomeça
};
const CONFIRMA = 3;       // quadros iguais seguidos para aceitar uma pose
const SALTO = 2.5;        // palmas que a mesma mão pode andar entre dois quadros
const INICIO = 0.35;      // palmas até decidir entre girar e volume
const PASSO_VOLUME = 0.4; // palmas por passo de volume
const GRAUS = 60;         // graus por palma
const longe = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function criarGestos(ajuste = PADRAO, brincar = () => new Set()) {
  let trilhas, ultimo, chamada, arrasto, zoom, travado = false;
  // Esquece as mãos e a atenção. O pânico continua valendo.
  function limpar() { trilhas = []; ultimo = -Infinity; chamada = -Infinity; arrasto = zoom = null; }
  limpar();

  // O gesto começou dentro da janela de atenção?
  const aTempo = (t) => t >= chamada && t < chamada + TEMPOS.atento;

  // Liga cada mão do quadro à trilha mais próxima. Pelo lugar, porque o nome do lado às vezes troca.
  function seguir(maos, agora, proporcao) {
    const leituras = maos.map((m) => lerMao(m.pontos, proporcao)).filter(Boolean);
    const pares = trilhas.flatMap((t) => leituras.map((l) => ({ t, l, d: longe(t.centro, l.centro) / l.tam })))
      .filter((p) => p.d < SALTO).sort((a, b) => a.d - b.d);
    const usados = new Set();
    for (const { t, l } of pares) {
      if (usados.has(t) || usados.has(l)) continue;
      usados.add(t).add(l);
      atualizar(t, l, agora);
    }
    for (const l of leituras) {
      if (usados.has(l)) continue;
      const nova = { pose: null, crua: null, vezes: 0, desde: agora, ancora: { ...l.centro, t: agora }, pinca: l.pinca, rastro: [], descansa: 0 };
      atualizar(nova, l, agora);
      trilhas.push(nova);
    }
    trilhas = trilhas.filter((t) => agora - t.visto <= TEMPOS.sumiu);
  }

  function atualizar(t, l, agora) {
    const crua = poseDa(l, ajuste, t.crua);
    t.vezes = crua === t.crua ? t.vezes + 1 : 1;
    t.crua = crua;
    if (t.vezes >= CONFIRMA && t.pose !== crua) { t.pose = crua; t.desde = agora; t.usada = false; }
    // Parada: enquanto a mão não se afasta da âncora, o tempo corre. Um passo além do tremor recomeça a conta.
    if (longe(l.centro, t.ancora) > ajuste.tremor * l.tam) { t.ancora = { ...l.centro, t: agora }; if (t.pose === 'aberta') t.usada = false; }
    t.pinca = { x: (t.pinca.x + l.pinca.x) / 2, y: (t.pinca.y + l.pinca.y) / 2 }; // média suave contra tremor
    Object.assign(t, { centro: l.centro, tam: l.tam, ereta: l.ereta, garra: ehGarra(l, ajuste), visto: agora });
    t.rastro = agora < t.descansa ? [] : [...t.rastro.filter((r) => agora - r.t <= TEMPOS.passada), { ...l.centro, t: agora, crua }];
  }
  // Há quanto tempo a mão está na mesma pose e no mesmo lugar
  const firme = (t, agora) => agora - Math.max(t.desde, t.ancora.t);

  // Passada: começou com a mão aberta e andou para o lado bem mais do que para cima ou para baixo
  function sentidoDaPassada(t) {
    if (t.rastro.some((r) => r.crua && r.crua !== 'aberta')) return 0;
    for (const r of t.rastro) {
      const dx = (t.centro.x - r.x) / t.tam, dy = (t.centro.y - r.y) / t.tam;
      if (r.crua === 'aberta' && aTempo(r.t) && Math.abs(dx) >= ajuste.passada && Math.abs(dx) > 2 * Math.abs(dy)) return Math.sign(dx);
    }
    return 0;
  }

  // Uma pinça: espera a direção, depois gira ou mexe no volume
  function arrastar(t, eventos) {
    if (arrasto?.t !== t) arrasto = aTempo(t.desde) ? { t, origem: t.pinca, tipo: null, feito: 0 } : null;
    if (!arrasto) return;
    const dx = (t.pinca.x - arrasto.origem.x) / t.tam, dy = (arrasto.origem.y - t.pinca.y) / t.tam;
    if (!arrasto.tipo) {
      const [maior, menor] = [Math.abs(dx), Math.abs(dy)].sort((a, b) => b - a);
      if (maior < INICIO || maior < 1.3 * menor) return; // na diagonal, espera definir
      arrasto = { t, origem: t.pinca, tipo: Math.abs(dx) > Math.abs(dy) ? 'girar' : 'volume', feito: 0 };
      if (arrasto.tipo === 'volume') eventos.push({ tipo: 'volume', sentido: Math.sign(dy) });
      return;
    }
    if (arrasto.tipo === 'girar') {
      const total = dx * GRAUS;
      if (Math.abs(total - arrasto.feito) >= 1) { eventos.push({ tipo: 'girar', graus: total - arrasto.feito, total }); arrasto.feito = total; }
      return;
    }
    while (Math.abs(dy - arrasto.feito) >= PASSO_VOLUME) {
      const sentido = Math.sign(dy - arrasto.feito);
      arrasto.feito += sentido * PASSO_VOLUME;
      eventos.push({ tipo: 'volume', sentido });
    }
  }

  function quadro(maos, agora, proporcao) {
    const eventos = [];
    // Câmera parada: não dá para saber o que a mão fez no meio, então recomeça
    if (agora - ultimo > TEMPOS.buraco) { const c = chamada; limpar(); chamada = c; }
    ultimo = agora;
    if (travado) return eventos;
    seguir(maos, agora, proporcao);
    const ocupadas = brincar(trilhas, agora);

    // Pânico primeiro. Com as duas mãos abertas, nada mais conta.
    if (trilhas.length === 2 && trilhas.every((t) => t.pose === 'aberta')) {
      arrasto = zoom = null;
      if (trilhas.every((t) => t.visto === agora && firme(t, agora) >= TEMPOS.panico)) { travado = true; limpar(); eventos.push({ tipo: 'panico' }); }
      return eventos;
    }

    const pincas = trilhas.filter((t) => t.pose === 'pinca' && !ocupadas.has(t));
    // A pose demora CONFIRMA quadros para trocar. Se os dedos já abriram, o movimento não conta mais.
    const fechadas = pincas.every((t) => t.crua === 'pinca');
    if (pincas.length === 2) {
      const d = longe(pincas[0].pinca, pincas[1].pinca);
      if (!zoom && (arrasto || pincas.some((t) => aTempo(t.desde)))) zoom = { base: d, fator: 1 };
      arrasto = null;
      if (zoom && fechadas && Math.abs(d / zoom.base - zoom.fator) >= 0.02) { const antes = zoom.fator; zoom.fator = d / zoom.base; eventos.push({ tipo: 'zoom', fator: zoom.fator, passo: zoom.fator / antes }); }
      return eventos;
    }
    if (!pincas.length) arrasto = zoom = null;
    // Depois do zoom, a mão que sobrou em pinça não vira volume: precisa soltar antes
    else if (!zoom && fechadas) arrastar(pincas[0], eventos);

    // Daqui para baixo, só com uma mão na imagem
    const [t] = trilhas;
    if (trilhas.length !== 1 || t.visto !== agora || ocupadas.has(t)) return eventos;
    const sentido = sentidoDaPassada(t);
    if (sentido) {
      t.descansa = agora + TEMPOS.descanso;
      t.rastro = [];
      eventos.push({ tipo: 'trocar', sentido });
    } else if (!t.usada) {
      const pedir = (tipo) => { t.usada = true; eventos.push({ tipo }); };
      const segurou = firme(t, agora);
      if (t.pose === 'aberta' && t.ereta && segurou >= TEMPOS.chamar) { chamada = agora; t.rastro = []; pedir('atencao'); }
      else if (t.pose === 'punho' && segurou >= TEMPOS.punho && aTempo(t.desde)) pedir('fechar');
      else if (t.pose === 'joia' && segurou >= TEMPOS.joia && aTempo(t.desde)) pedir('print');
    }
    return eventos;
  }

  return {
    quadro,
    limpar,
    destravar() { travado = false; limpar(); },
    ajustar(novo) { ajuste = novo; limpar(); },
    // atento: quantos ms faltam para a atenção acabar
    estado: (agora) => ({ travado, atento: Math.max(0, chamada + TEMPOS.atento - agora), pose: trilhas.map((t) => t.pose) }),
  };
}
