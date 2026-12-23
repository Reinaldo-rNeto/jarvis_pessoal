/*
  Aplicativos nos arcos: os ícones e a animação de abrir.

  O que faz: a luz passa por alguns ícones e para no certo, que vai para o centro, cresce e carrega.
  Na tela cheia ele ainda vira uma janela. Depois o Ultron volta para a barra e some.

  Perguntas rápidas:
  - Abre o programa de verdade? Não. É só a animação; quem confere e executa é o processo principal (acoes.js).
  - E se o programa cadastrado não tiver desenho aqui? O Ultron responde sem animação.
  - Onde ponho outro aplicativo? Em APPS: nome, palavras que chamam e o desenho. Hoje são oito lugares nos arcos.
*/
'use strict';
const APPS = [
 ['Navegador',['chrome','navegador','internet','edge'],'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'],
 ['Música',['spotify','musica','tocar'],'<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>'],
 ['Código',['code','vscode','codigo','programar'],'<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>'],
 ['Notas',['obsidian','nota','notas','vault'],'<path d="M6 3h9l4 4v14H6ZM15 3v4h4M9 12h7M9 16h7"/>'],
 ['Arquivos',['arquivo','arquivos','pasta','explorador'],'<path d="M3 6h6l2 3h10v10H3Z"/>'],
 ['Jogos',['steam','jogo','jogos'],'<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10.500v4M5 12.500h4M16 11h.01M18 14h.01"/>'],
 ['Agenda',['agenda','calendario','compromisso'],'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>'],
 ['Mensagens',['whatsapp','mensagem','mensagens','zap'],'<path d="M4 5h16v11H10l-5 4v-4H4Z"/>']];
const ANGULOS = [2.55, 1.98, 2.3, 1.57, 1.16, 1.72, .6, .58]; // onde cada um fica no arco, em radianos
const icones = APPS.map(([nome, , desenho], i) => {
  const d = document.createElement('div');
  d.className = 'app';
  d.innerHTML = `<svg viewBox="0 0 24 24">${desenho}</svg><svg class="volta" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.915" fill="none"/></svg><span>${nome}</span>`;
  document.body.append(d);
  return { d, o: i % 3, b: ANGULOS[i], x: 0, y: 0 };
});
const raio = document.querySelector('#raio');
let ocupado = false, tentativa = 0; // tentativa: trocar o número cancela a animação em curso
let ap = 0, alvo = -1, foco = 0;    // ap: quanto os ícones apareceram; alvo: o escolhido; foco: quanto ele já foi para o centro

// Posiciona os ícones a cada quadro. X e Y: centro do núcleo na tela. S: tamanho do núcleo. rap: pressa.
function desenharIcones(ms, dt, X, Y, S, rap, topo, altura) {
  ap += ((ult.busca ? 1 : 0) - ap) * (1 - Math.pow(.05, dt * rap));
  foco += ((alvo >= 0 ? 1 : 0) - foco) * (1 - Math.pow(.004, dt * rap));
  icones.forEach((c, i) => {
    if (!ult.busca) { c.d.style.opacity = 0; return; }
    const e = Math.max(0, Math.min(1, ap * 2.3 - i * .13)), an = c.b + Math.sin(ms / 2600 + c.o * 2) * .1 * (1 - foco) + (1 - e) * .5, r = ARCO[c.o] * S * (.75 + .25 * e);
    let x = X + Math.cos(an) * r, y = Y - Math.sin(an) * r, z = .6 + .4 * e, o = e;
    if (i === alvo) {
      x += (X - x) * foco;
      y += ((ult.mini ? topo + altura * .42 : Y - S * 1.02) - y) * foco;
      z += (ult.mini ? .55 : 1.05) * foco;
    } else if (alvo >= 0) { o *= 1 - foco * .9; z *= 1 - foco * .25; }
    c.x = x; c.y = y;
    c.d.style.transform = `translate(${x}px,${y}px) scale(${z})`;
    c.d.style.opacity = o;
  });
  if (alvo < 0 || !ult.busca) { raio.style.opacity = 0; return; }
  // Raio de luz do núcleo até o escolhido
  const c = icones[alvo], y0 = Y - S * F.k * .6, h = Math.max(0, Math.hypot(X - c.x, y0 - c.y) - (ult.mini ? 42 : 60 + 62 * foco));
  raio.style.opacity = foco * .9;
  raio.style.height = h + 'px';
  raio.style.transform = `translate(${X - 1.5}px,${y0 - h}px) rotate(${Math.atan2(c.x - X, y0 - c.y)}rad)`;
}

// Tira tudo da animação de cena. Serve para o fim normal e para quando alguém interrompe.
function limparBusca() {
  tentativa++; ocupado = false; ult.busca = false; alvo = -1; ap = 0; foco = 0;
  document.body.classList.remove('busca', 'abrindo');
  icones.forEach((c) => c.d.classList.remove('luz', 'certo'));
  $('#janela').hidden = true;
  trocarForma();
}

// Qual desenho serve para o item cadastrado. -1 quando nenhum serve.
function iconeDe(item) {
  if (item.tipo !== 'programa') return item.tipo === 'pasta' ? 4 : 0; // Arquivos ou Navegador
  const palavras = [item.id, item.nome, ...item.apelidos].flatMap((n) => semAcento(n).split(/[^a-z0-9]+/));
  return APPS.findIndex((a) => a[1].some((w) => palavras.includes(w)));
}

// i: qual desenho. nome: o que aparece escrito. titulo: "Abrindo" ou "Simulando". fala: a resposta no fim.
async function abrir(i, nome, titulo, fala) {
  if (ocupado) return;
  fecharArea(true);
  limparBusca();
  const minha = tentativa, segue = async (ms) => { await espera(ms); return minha === tentativa; };
  const naBarra = ult.mini, q = naBarra ? .33 : calmo ? .5 : 1; // na barra: cerca de 1 segundo
  ocupado = true;
  if (naBarra) window.ultron.estado('painel');
  ir('pensando', 'Procurando: ' + nome);
  ult.busca = true;
  document.body.classList.add('busca');
  if (naBarra) trocarForma({ arc: 0 });
  if (!await segue(1250 * q)) return;                       // 1. arcos e ícones aparecem
  for (const j of [(i + 3) % 8, (i + 6) % 8, (i + 1) % 8, (i + 5) % 8, i]) { // 2. a luz passa por alguns e para no certo
    icones.forEach((c, k) => c.d.classList.toggle('luz', k === j));
    if (!await segue((j === i ? 260 : 150) * q)) return;
  }
  icones[i].d.classList.remove('luz');
  icones[i].d.classList.add('certo');                       // 3. ele cresce e carrega
  alvo = i;
  dizer(titulo, nome);
  if (!await segue(1050 * q)) return;
  if (!naBarra) {                                           // 4. na tela cheia, o ícone vira a janela
    const { x, y } = icones[i], j = $('#janela');
    j.querySelector('header').innerHTML = `<svg viewBox="0 0 24 24">${APPS[i][2]}</svg>`;
    j.querySelector('header').append(nome); // o nome vem do config.json: entra como texto, nunca como HTML
    ult.busca = false; alvo = -1;
    document.body.classList.replace('busca', 'abrindo');
    j.hidden = false;
    const r = j.getBoundingClientRect();
    j.animate([{ transform: `translate(-50%,-50%) translate(${x - r.left - r.width / 2}px,${y - r.top - r.height / 2}px) scale(.06,.09)`, borderRadius: '50%', opacity: .4 },
      { transform: 'translate(-50%,-50%)', borderRadius: '26px', opacity: 1 }], { duration: 520 * q, easing: 'cubic-bezier(.2,.85,.25,1)' });
    if (!await segue(1500)) return;
  }
  limparBusca();                                            // 5. volta para a barra e, sem novo pedido, some
  window.ultron.estado('barra');
  ir('falando', fala);
  sumirDepois(4500);
}
