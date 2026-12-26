/*
  Listar: mostra uma lista embaixo da barra, sem abrir a tela cheia e sem pegar o teclado.

  O que faz: quando você pede pelo nome ("Ultron, quais as notícias?"), a barra cresce para baixo e mostra as linhas.
  Usa a mesma janela alta da animação dos aplicativos ('painel'), que nunca recebe o foco.

  mostrarLista(titulo, itens)   itens: [{ titulo, pe, abrir }]. pe: a linha menor. abrir: o que o clique faz, se fizer algo
  respostaInteira(texto)        com a lista aberta, mostra em cima dela a frase que não coube na barra, como a resposta de uma notícia
  tirarLista()                  tira da tela. Com true, também devolve a barra ao tamanho normal

  Perguntas rápidas:
  - Quando ela some? Junto com a barra, no Fechar, no próximo pedido ou depois de FICA.
  - E se eu escrever o pedido, ou já estiver na tela cheia? Nada muda: a lista aparece nos painéis da tela cheia (ver tela.js).
  - Um título pode trazer código? Não. Tudo entra como texto.
*/
'use strict';
const FICA = 45000; // ms que a lista fica, quando a barra já estava à vista e não vai sumir sozinha
let listando = false, fecharDepois;

function mostrarLista(titulo, itens) {
  clearTimeout(fecharDepois);
  document.querySelector('#lista-titulo').textContent = titulo;
  document.querySelector('#lista-itens').replaceChildren(...itens.map(({ titulo: texto, pe, abrir }) => {
    const linha = document.createElement(abrir ? 'button' : 'div'), nome = document.createElement('span');
    if (abrir) { linha.type = 'button'; linha.onclick = abrir; }
    linha.className = 'item'; nome.textContent = texto; linha.append(nome);
    if (pe) { const x = document.createElement('small'); x.textContent = pe; linha.append(x); }
    return linha;
  }));
  document.querySelector('#lista-resposta').hidden = true; // a resposta era da lista anterior
  document.querySelector('#lista').hidden = false;
  document.querySelector('#lista-itens').scrollTop = 0;
  listando = true;
  document.body.classList.add('listando');
  window.ultron.estado('painel');
  fecharDepois = setTimeout(() => tirarLista(true), FICA);
}
// Só entra a frase que a barra cortou. Uma frase curta depois dela não a apaga: você ainda pode estar lendo.
function respostaInteira(texto) {
  const naBarra = document.querySelector('#txt2'), inteira = document.querySelector('#lista-resposta');
  if (!listando || naBarra.scrollWidth <= naBarra.clientWidth) return;
  inteira.textContent = texto; inteira.hidden = false;
}
function tirarLista(encolher = false) {
  if (!listando) return;
  clearTimeout(fecharDepois);
  listando = false;
  document.body.classList.remove('listando');
  document.querySelector('#lista').hidden = true;
  document.querySelector('#lista-itens').replaceChildren(); // o texto dos e-mails sai da memória da tela
  if (encolher && janela === 'painel') window.ultron.estado('barra');
}
document.querySelector('#lista-fechar').onclick = () => tirarLista(true);
