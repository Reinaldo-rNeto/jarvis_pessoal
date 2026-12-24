/*
  Mãos de mentira para os testes: 21 pontos montados por conta, sem imagem de ninguém.

  Como usar:
    mao('aberta', { x: 0.5, y: 0.6 })                  // uma mão, no formato que o detector entrega
    filme(gestos).segurar(700, mao('aberta'))          // repete a mão a 30 quadros por segundo

  x e y são o pulso na tela, de 0 a 1, já como a pessoa se vê (espelhado). tam é a palma em alturas de imagem.
*/
export const PROPORCAO = 4 / 3;

const BASES = [[0.38, 0.92], [0.12, 1], [-0.12, 0.93], [-0.34, 0.8]]; // base de cada dedo, em palmas, a partir do pulso
const ESTICADO = [1, 1.45, 1.7, 1.95], DOBRADO = [1, 1.3, 1.1, 0.85], CURVADO = [1, 1.35, 1.45, 1.4];
const POLEGARES = {
  aberta: [[0.3, 0.2], [0.55, 0.45], [0.8, 0.65], [1, 0.85]],
  garra: [[0.3, 0.2], [0.55, 0.45], [0.8, 0.6], [0.95, 0.75]],
  punho: [[0.3, 0.2], [0.45, 0.5], [0.4, 0.8], [0.2, 0.95]],
  joia: [[0.3, 0.2], [0.4, 0.55], [0.45, 1.1], [0.45, 1.7]],
  pinca: [[0.3, 0.2], [0.55, 0.45], [0.62, 0.7], [0.65, 0.95]],
};

export function mao(pose, { x = 0.5, y = 0.7, tam = 0.16, lado = 'direita' } = {}) {
  const dedos = BASES.flatMap(([bx, by], i) => {
    if (pose === 'pinca' && i === 0) return [[bx, by], [0.5, 1.2], [0.58, 1.15], [0.6, 1]];
    const forma = pose === 'punho' || pose === 'joia' ? DOBRADO : pose === 'garra' ? CURVADO : ESTICADO;
    return forma.map((f) => [bx * f, by * f]);
  });
  const vira = lado === 'direita' ? 1 : -1;
  const pontos = [[0, 0], ...POLEGARES[pose], ...dedos].map(([px, py]) => ({
    x: 1 - (x + (vira * px * tam) / PROPORCAO), y: y - py * tam, z: 0,
  }));
  return { pontos, lado };
}

// Passa quadros para o detector de gestos e junta o que ele devolveu
export function filme(gestos, { quadros = 30, inicio = 1000 } = {}) {
  let agora = inicio;
  const eventos = [];
  const f = {
    eventos,
    tipos: () => eventos.map((e) => e.tipo),
    quadro(...maos) { eventos.push(...gestos.quadro(maos, agora, PROPORCAO)); agora += 1000 / quadros; return f; },
    segurar(ms, ...maos) { for (let i = 0; i < Math.round((ms * quadros) / 1000); i++) f.quadro(...maos); return f; },
    // montar recebe de 0 a 1 e devolve as mãos daquele instante
    mover(ms, montar) {
      const n = Math.round((ms * quadros) / 1000);
      for (let i = 1; i <= n; i++) f.quadro(...[montar(i / n)].flat());
      return f;
    },
    esperar(ms) { agora += ms; return f; },
    get agora() { return agora; },
  };
  return f;
}
