/*
  Desenha os pontos da mão, espelhados: mexeu para a direita, vai para a direita na tela.
  Azul é a mão esquerda; roxo, a direita. Não desenha a imagem da câmera.
*/
const LINHAS = [
  [0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17],
];
const CORES = { esquerda: '#6fa8ff', direita: '#b58cff' };

export function desenharMaos(ctx, maos) {
  const { width: l, height: a } = ctx.canvas;
  ctx.clearRect(0, 0, l, a);
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const { pontos, lado } of maos) {
    const x = (p) => (1 - p.x) * l, y = (p) => p.y * a;
    ctx.strokeStyle = ctx.shadowColor = CORES[lado];
    ctx.lineWidth = l / 210;
    ctx.shadowBlur = l / 45;
    ctx.beginPath();
    for (const linha of LINHAS) linha.forEach((n, i) => ctx[i ? 'lineTo' : 'moveTo'](x(pontos[n]), y(pontos[n])));
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#eef0ff';
    for (const p of pontos) { ctx.beginPath(); ctx.arc(x(p), y(p), l / 170, 0, 7); ctx.fill(); }
  }
}
