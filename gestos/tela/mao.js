/*
  Lê a forma da mão em um quadro: tamanho, dedos, pinça e polegar. Só contas, sem memória do quadro anterior.

  Como usar:
    const leitura = lerMao(pontos, largura / altura);   // null se os pontos não formam uma mão
    poseDa(leitura, ajuste);                            // 'aberta', 'punho', 'joia', 'pinca' ou null
    ehGarra(leitura, ajuste);                           // dedos curvados, como quem segura uma bola

  Perguntas rápidas:
  - Em que unidade? Posições em alturas de imagem, já espelhadas (direita da pessoa é direita da tela).
    Distâncias da mão em palmas, para valer igual de perto e de longe.
  - Por que às vezes a pose é null? Na dúvida, nada: melhor repetir o gesto do que fazer um pedido errado.
  - De onde vêm os limites? PADRAO é um ponto de partida; a calibração troca pelos da sua mão.
*/
export const PADRAO = Object.freeze({
  dobrado: 0.95, esticado: 1.12,          // ponta do dedo / junta do meio, medidos a partir do pulso
  pincaFecha: 0.25, pincaAbre: 0.4,       // entre as pontas do polegar e do indicador
  polegarDentro: 0.55, polegarFora: 0.65, // da ponta do polegar até a base do indicador
  tremor: 0.25,                           // quanto a mão pode mexer e ainda contar como parada
  passada: 1.5,                           // quanto a mão anda para o lado em uma passada
});

const PALMA = [0, 5, 9, 13, 17];
const DEDOS = [[8, 6], [12, 10], [16, 14], [20, 18]]; // ponta e junta do meio: indicador, médio, anelar, mínimo

export function lerMao(pontos, proporcao) {
  const p = pontos.map(({ x, y }) => ({ x: (1 - x) * proporcao, y }));
  const longe = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y);
  // Mão inclinada encurta uma das medidas; vale a menos encurtada
  const tam = Math.max(longe(0, 9), longe(5, 17) * 1.27);
  if (!(tam > 0.01)) return null;
  const media = (quais, eixo) => quais.reduce((s, i) => s + p[i][eixo], 0) / quais.length;
  return {
    tam,
    centro: { x: media(PALMA, 'x'), y: media(PALMA, 'y') },
    pinca: { x: media([4, 8], 'x'), y: media([4, 8], 'y') },
    dedos: DEDOS.map(([ponta, junta]) => longe(ponta, 0) / longe(junta, 0)),
    juntos: longe(4, 8) / tam,
    polegar: longe(4, 5) / tam,
    polegarAcima: (p[5].y - p[4].y) / tam,
    ereta: (p[0].y - p[12].y) / tam > 1,
    // Palma cortada pela borda: o modelo inventa o resto, então a pose não vale
    inteira: PALMA.every((i) => pontos[i].x >= 0 && pontos[i].x <= 1 && pontos[i].y >= 0 && pontos[i].y <= 1),
  };
}

// Garra: nem esticada nem fechada. Só serve para brincar com os objetos, então fica fora das poses de comando.
export const ehGarra = (l, ajuste) => Boolean(l?.inteira) && l.juntos > ajuste.pincaAbre && l.dedos.every((d) => d > ajuste.dobrado && d < ajuste.esticado);

// anterior: a pose do quadro passado. A pinça solta mais longe do que fecha, para não piscar no limite.
export function poseDa(l, ajuste, anterior = null) {
  if (!l?.inteira) return null;
  if (l.dedos.every((d) => d < ajuste.dobrado)) {
    // Mesma mão fechada nos dois casos: o polegar decide, e no meio do caminho não é nenhum
    if (l.polegar < ajuste.polegarDentro) return 'punho';
    return l.polegar > ajuste.polegarFora && l.polegarAcima > 0.35 ? 'joia' : null;
  }
  // Fechar o punho também junta polegar e indicador; por isso a pinça pede os outros dedos abertos
  const outros = l.dedos.slice(1).filter((d) => d > ajuste.dobrado).length;
  if (l.juntos < (anterior === 'pinca' ? ajuste.pincaAbre : ajuste.pincaFecha) && outros >= 2) return 'pinca';
  return l.juntos > ajuste.pincaAbre && l.dedos.every((d) => d > ajuste.esticado) ? 'aberta' : null;
}
