/*
  Tela provisória da parte 1. Liga os botões à janela e anima um ponto para provar que o desenho para
  quando o Ultron é escondido. A parte 2 troca este arquivo pelo visual do protótipo.

  Teclas na tela cheia: F ou Esc voltam para a barra.
*/
'use strict';
const $ = (s) => document.querySelector(s);
let estado = 'barra';

window.ultron.aoMudar((nome) => {
  estado = nome;
  document.body.classList.toggle('cheia', nome === 'cheia');
  $('#trocar').textContent = nome === 'cheia' ? 'Ver na barra' : 'Tela cheia';
  if (nome !== 'cheia') $('#cmd').blur();
});

$('#trocar').onclick = () => window.ultron.estado(estado === 'cheia' ? 'barra' : 'cheia');
$('#esconder').onclick = () => window.ultron.estado('escondido');
// Clicar no campo é o único jeito de a barra receber o teclado
$('#cmd').addEventListener('pointerdown', () => { if (estado === 'barra') window.ultron.teclado(); });
$('#pedido').onsubmit = (e) => { e.preventDefault(); $('#cmd').value = ''; };
addEventListener('keydown', (e) => {
  const digitando = e.target.tagName === 'INPUT';
  if (estado === 'cheia' && (e.key === 'Escape' || (!digitando && e.key.toLowerCase() === 'f'))) window.ultron.estado('barra');
});

// O contador de quadros é lido pelo teste: escondido, ele precisa ficar parado
let quadros = 0;
(function desenhar(ms) {
  requestAnimationFrame(desenhar);
  document.body.dataset.quadros = ++quadros;
  $('#pulso').style.opacity = 0.65 + 0.35 * Math.sin((ms || 0) / 400);
})();
