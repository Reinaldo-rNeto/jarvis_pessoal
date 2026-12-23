/*
  Vidro líquido: a lente que entorta a borda de cada peça.

  O que faz: para cada tamanho de peça, desenha uma imagem que diz, ponto a ponto, para que lado puxar o que
  está atrás. Vermelho = horizontal, verde = vertical, cinza médio = não mexe. Só a borda puxa, e puxa para
  dentro, como a quina arredondada de um vidro grosso. O tela.css usa o resultado em --lente.

  Perguntas rápidas:
  - Onde mudo a força? Em LENTE, logo abaixo.
  - Pesa? A lente é feita uma vez por tamanho e fica guardada.
*/
'use strict';
const LENTE = { borda: .46, max: 46, forca: 1.75, cor: .12 }; // borda: parte da altura que entorta; max em px; cor: arco-íris leve na quina
const feitas = new Map(), svgL = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
svgL.setAttribute('width', 0); svgL.setAttribute('height', 0); svgL.style.position = 'absolute';
document.body.append(svgL);

function lente(w, h, r) {
  const chave = `${w}x${h}x${r}`;
  if (feitas.has(chave)) return feitas.get(chave);
  const b = Math.min(LENTE.max, Math.min(w, h) * LENTE.borda), e = Math.min(1, 400 / Math.max(w, h)); // desenha pequeno e estica
  const W = Math.max(8, Math.round(w * e)), H = Math.max(8, Math.round(h * e));
  const k = document.createElement('canvas'), q = k.getContext('2d');
  k.width = W; k.height = H;
  const im = q.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = (x + .5) / e - w / 2, Y = (y + .5) / e - h / 2, ax = Math.abs(X) - w / 2 + r, ay = Math.abs(Y) - h / 2 + r;
    const fx = Math.max(ax, 0), fy = Math.max(ay, 0), c = Math.hypot(fx, fy), d = r - c - Math.min(Math.max(ax, ay), 0); // d: distância até a borda
    let nx = 0, ny = 0;
    if (c > 0) { nx = fx / c; ny = fy / c; } else if (ax > ay) nx = 1; else ny = 1;
    const t = Math.max(0, 1 - d / b), m = t * t * (.55 + .45 * t), i = (y * W + x) * 4;
    im.data[i] = 127.5 - nx * Math.sign(X) * m * 127;
    im.data[i + 1] = 127.5 - ny * Math.sign(Y) * m * 127;
    im.data[i + 2] = 128; im.data[i + 3] = 255;
  }
  q.putImageData(im, 0, 0);
  const id = 'lente' + feitas.size, F = b * LENTE.forca * 2;
  // Peça grande: vermelho, verde e azul entortam um pouco diferente (o arco-íris da quina). Peça pequena: uma passada só.
  const passo = (f, c, n) => `<feDisplacementMap in="SourceGraphic" in2="m" scale="${f}" xChannelSelector="R" yChannelSelector="G" result="d${n}"/><feColorMatrix in="d${n}" values="${c}" result="c${n}"/>`;
  svgL.insertAdjacentHTML('beforeend', `<filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}" color-interpolation-filters="sRGB"><feImage href="${k.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/>`
    + (h > 70
      ? passo(F * (1 - LENTE.cor), '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0', 1) + passo(F, '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0', 2) + passo(F * (1 + LENTE.cor), '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0', 3)
        + '<feBlend in="c1" in2="c2" mode="screen" result="s"/><feBlend in="s" in2="c3" mode="screen"/>'
      : `<feDisplacementMap in="SourceGraphic" in2="m" scale="${F}" xChannelSelector="R" yChannelSelector="G"/>`) + '</filter>');
  feitas.set(chave, `url(#${id})`);
  return feitas.get(chave);
}

// Refaz a lente quando a peça muda de tamanho, depois que a animação para
const esperaL = new WeakMap();
const olhaL = new ResizeObserver((lista) => lista.forEach(({ target: o }) => {
  clearTimeout(esperaL.get(o));
  esperaL.set(o, setTimeout(() => {
    const w = o.offsetWidth, h = o.offsetHeight;
    if (!w || !h) return;
    const raio = parseFloat(getComputedStyle(o).borderBottomLeftRadius) * (o.classList.contains('app') ? 99 : 1) || 0;
    o.style.setProperty('--lente', lente(w, h, Math.min(raio, w / 2, h / 2)));
  }, 90));
}));
const envidracar = () => document.querySelectorAll('.vidro, .pe button, .pe input, .app, #janela').forEach((o) => olhaL.observe(o));

// O fio de luz da borda acompanha o mouse
addEventListener('pointermove', (e) => document.documentElement.style.setProperty('--luz', Math.round(-50 + (e.clientX / innerWidth - .5) * 110 + (e.clientY / innerHeight - .5) * 50) + 'deg'), { passive: true });
