/*
  Print da tela, sem o Ultron na frente.

  O que faz: fotografa o monitor onde o Ultron está e devolve a imagem em PNG. Não grava nada; quem grava é o executores.js.
  Como testar:  npm run test:janela

  Perguntas rápidas:
  - Por que o Ultron não aparece no print? Durante a foto, a janela dele fica marcada como protegida e o Windows a
    deixa de fora. Ela continua visível para você. Em tela cheia, o print mostra o que está atrás.
  - Com dois monitores, sai qual? Só o monitor onde o Ultron está.
*/
'use strict';
const { desktopCapturer, screen } = require('electron');

const ESPERA = 150; // ms para o Windows redesenhar a tela sem o Ultron

async function capturarTela(win) {
  const tela = screen.getDisplayMatching(win.getBounds());
  const tamanho = { width: Math.round(tela.bounds.width * tela.scaleFactor), height: Math.round(tela.bounds.height * tela.scaleFactor) };
  win.setContentProtection(true);
  try {
    await new Promise((r) => setTimeout(r, ESPERA));
    const fontes = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: tamanho });
    const fonte = fontes.find((f) => f.display_id === String(tela.id));
    if (!fonte || fonte.thumbnail.isEmpty()) throw new Error('o Windows não entregou a imagem deste monitor');
    return fonte.thumbnail.toPNG();
  } finally {
    if (!win.isDestroyed()) win.setContentProtection(false);
  }
}

module.exports = { capturarTela };
