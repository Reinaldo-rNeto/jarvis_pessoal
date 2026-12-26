/*
  Áreas do Ultron: segundo cérebro, escritório e dashboard, dentro da própria janela.

  O que faz: carrega as três páginas escondidas e paradas. Abrir é só mandar desenhar, por isso é na hora.
  Botão, tecla e pedido usam as mesmas funções: abrirArea(nome, extra) e fecharArea().

  extra:
    { procurar: 'texto' }                                        no segundo cérebro
    { vista: 'sala' ou 'predio', expediente: 'sim' ou 'nao' }    no escritório
    { dash: 'o pedido inteiro' }                                 no dashboard
    { diz: 'frase' }                                             o que o Ultron fala ao abrir

  Perguntas rápidas:
  - Parada ela gasta placa de vídeo? Não desenha nada. Só ocupa memória.
  - A área mexe na tela do Ultron? Não. Cada uma tem endereço próprio (ultron://cerebro, por exemplo), então
    o navegador só deixa trocar mensagens.
  - Abri pela barra. Ao fechar, volta para a barra? Sim. Se abriu na tela cheia, continua nela.
  - Onde fica a pasta do segundo cérebro? Ao lado do projeto, ou no campo segundoCerebro do config.json.
*/
'use strict';
const AREAS = {
  dashboard: { rotulo: 'Dashboard', falta: 'Não encontrei o dashboard. A pasta dashboard precisa estar dentro do meu projeto.', fala: ['O dashboard está na tela.', 'Os números. Eles não mentem por educação.'] },
  cerebro: { rotulo: 'Segundo cérebro', falta: 'Não encontrei o segundo cérebro. Confira a pasta no config.json.', fala: ['Seu segundo cérebro está na tela.', 'Seu segundo cérebro. O primeiro é por sua conta.'] },
  escritorio: { rotulo: 'Escritório', falta: 'Não encontrei o escritório. A pasta escritorio precisa estar dentro do meu projeto.', fala: ['O escritório está na tela.', 'O escritório. Alguém aqui precisa trabalhar.'] },
  gestos: { rotulo: 'Gestos (experimental)', falta: 'Não encontrei os gestos. Na pasta gestos, rode npm run baixar.', fala: ['Os gestos estão na tela, ainda em teste. A câmera só liga no seu clique.', 'Ainda em teste. Ligue a câmera e mande com a mão.'] },
};
const PRAZO = 20000; // ms para a página responder que está pronta
let area = null;         // nome da área aberta
let esperando = null;    // pedido que aguarda a página carregar ou a janela virar tela cheia
let veioDaBarra = false; // ao fechar, volta para onde a pessoa estava

const manda = (k, tipo, texto) => AREAS[k].f.contentWindow.postMessage({ sb3d: tipo, texto }, 'ultron://' + k);
const situacao = (k, texto) => { const s = document.querySelector(`.dir [data-area=${k}] small`); if (s) s.textContent = texto; else document.querySelector(`.pe [data-area=${k}]`).title = texto; };

function carregarArea(k) {
  const a = AREAS[k], f = a.f = document.createElement('iframe');
  f.className = 'area'; f.title = a.rotulo; f.tabIndex = -1;
  if (k === 'gestos') f.allow = 'camera'; // sem isso o navegador nega, mesmo com o main.js deixando
  f.setAttribute('aria-hidden', 'true');
  f.src = `ultron://${k}/index.html?embutido=1`;
  document.body.append(f);
  // Escondida, a janela não desenha e a página não termina de carregar: aí o prazo recomeça
  const vencer = () => {
    if (a.pronta) return;
    if (janela === 'escondido') { setTimeout(vencer, PRAZO); return; }
    a.falhou = true;
    situacao(k, 'Não encontrado');
    if (esperando && esperando.k === k) { esperando = null; falarJa(a.falta); }
  };
  setTimeout(vencer, PRAZO);
}

function abrirArea(k, extra = {}) {
  if (ocupado) return;
  const a = AREAS[k];
  esperando = null;
  if (a.falhou) { falarJa(a.falta); return; }
  if (!a.pronta) { esperando = { k, extra }; ir('pensando', 'Ainda estou carregando. Abro em um instante.'); return; }
  if (janela !== 'cheia') { esperando = { k, extra }; veioDaBarra = true; window.ultron.estado('cheia'); return; } // continua em janelaMudou
  mostrarArea(k, extra);
}

function mostrarArea(k, extra) {
  const a = AREAS[k], ja = area === k;
  clearTimeout(a.parar);
  manda(k, 'mostrar');
  manda(k, 'modo', ult.bruto ? 'bruto' : 'normal');
  if (!ja) {
    if (area) guardarArea(area);
    area = k;
    a.f.classList.add('aberta'); a.f.removeAttribute('aria-hidden'); a.f.tabIndex = 0;
    document.body.classList.add('na-area');
    ult.canto = true; onda = 0; // o núcleo encolhe para o canto e continua ouvindo
    trocarForma(); marcarBotoes();
  }
  if (extra.dash !== undefined) manda(k, 'dashboard', extra.dash);
  if (extra.vista) manda(k, 'vista', extra.vista);
  if (extra.expediente) manda(k, 'expediente', extra.expediente);
  if (extra.procurar) manda(k, 'procurar', extra.procurar);
  falar(extra.procurar ? `Procurando ${extra.procurar}.` : extra.diz || (ja ? 'Já está na tela.' : a.fala[+ult.bruto]));
}

// Tira de cena e, depois que sumiu, manda parar de desenhar
function guardarArea(k) {
  const f = AREAS[k].f;
  f.classList.remove('aberta'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
  if (document.activeElement === f) f.blur();
  AREAS[k].parar = setTimeout(() => manda(k, 'pausar'), 260);
}

// calado: outra coisa vai acontecer em seguida, então não fala nem troca de lugar
function fecharArea(calado) {
  const barra = veioDaBarra;
  esperando = null; veioDaBarra = false;
  if (!area) return;
  guardarArea(area);
  area = null; ult.canto = false;
  document.body.classList.remove('na-area');
  trocarForma(); marcarBotoes();
  if (calado) return;
  if (barra) { ir('dormindo'); window.ultron.estado('barra'); } else falar('Fechei. É só chamar de novo.');
}

function marcarBotoes() {
  document.querySelectorAll('.pe [data-area]').forEach((b) => { b.textContent = (b.dataset.area === area ? 'Fechar ' : '') + (b.dataset.area === area ? AREAS[b.dataset.area].rotulo.toLowerCase() : AREAS[b.dataset.area].rotulo); });
}

// O tela.js chama quando a janela troca de estado. Área só existe na tela cheia.
function janelaMudou(nome) {
  if (nome !== 'cheia' && AREAS.gestos.pronta) manda('gestos', 'desligar');
  if (nome !== 'cheia') { 
    if (area && ['falando', 'preparando'].includes(ult.estado)) ir('dormindo'); // a frase era sobre a área que está fechando
    if (area || nome === 'escondido') fecharArea(true);
    return;
  }
  if (esperando && AREAS[esperando.k].pronta) { const e = esperando; esperando = null; mostrarArea(e.k, e.extra); }
}

const alternarArea = (k) => { if (area === k) fecharArea(); else abrirArea(k, k === 'dashboard' ? { dash: '' } : k === 'escritorio' ? { vista: 'sala' } : {}); };

// Pedido escrito. Devolve true quando era com uma das áreas. texto: como a pessoa escreveu; t: sem acento.
function pedirArea(texto, t) {
  const p = entenderArea(t, area);
  if (!p) return false;
  if (p.fechar) fecharArea();
  else if (p.fechada) falar('Já está fechado.');
  else if (p.area === 'dashboard') abrirArea('dashboard', { dash: texto, diz: p.continua ? 'Certo.' : ult.bruto ? undefined : 'Aqui estão os números.' });
  else abrirArea(p.area, p);
  return true;
}

// Gestos da página ultron://gestos. A lista é esta: nada que peça confirmação, e nenhum gesto responde a uma pergunta.
const ORDEM = ['cerebro', 'escritorio', 'dashboard'];
function fazerGesto(tipo, sentido) {
  if (tipo === 'panico') { window.ultron.panico(); return; }
  if (janela !== 'cheia' || pendente) return; // com uma pergunta aberta, só o pânico vale
  const lado = sentido > 0 ? 1 : -1, i = ORDEM.indexOf(area);
  if (tipo === 'trocar') alternarArea(ORDEM[i < 0 ? (lado > 0 ? 0 : ORDEM.length - 1) : (i + lado + ORDEM.length) % ORDEM.length]);
  if (tipo === 'fechar') { veioDaBarra = false; fecharArea(); } // fica na tela cheia, senão a câmera desligaria
  const acao = tipo === 'volume' ? (lado > 0 ? 'volume_aumentar' : 'volume_baixar') : tipo === 'print' ? 'tirar_print' : null;
  // O volume manda vários passos seguidos: só fala quando não deu certo
  if (acao) window.ultron.acao(acao, {}).then((r) => { if (r.resultado !== 'feita' || tipo === 'print') comoFalar(r.resultado === 'feita')(r.texto); }).catch(() => {});
}

// Mensagens das páginas. Só vale a que vem de uma das três, do endereço dela.
addEventListener('message', (e) => {
  const k = Object.keys(AREAS).find((n) => AREAS[n].f && e.source === AREAS[n].f.contentWindow && e.origin === 'ultron://' + n);
  if (!k || !e.data) return;
  const a = AREAS[k], m = e.data.sb3d;
  if (m === 'pronto') {
    a.pronta = true; a.falhou = false;
    situacao(k, 'Pronto, abre na hora');
    if (esperando && esperando.k === k) abrirArea(k, esperando.extra);
  }
  if (k === 'gestos' && m === 'camera') document.querySelector('#camera').hidden = e.data.ligada !== true;
  if (k === 'gestos' && m === 'gesto') fazerGesto(e.data.tipo, e.data.sentido);
  if (area !== k) return;
  if (m === 'fechar') fecharArea();
  if (m === 'achou') falar(e.data.sim ? 'Achei. Está no centro da tela.' : 'Não achei nenhuma nota com isso.');
});

document.querySelectorAll('[data-area]').forEach((b) => { b.onclick = () => alternarArea(b.dataset.area); });
// Link dentro de uma área: o main.js abre só Obsidian e GitHub. O resto é barrado, por ele ou pelo navegador (frame-src).
const linkBarrado = () => { if (area) falar('Esse link eu não abro.'); };
window.ultron.aoLink((nome, abriu) => { if (!nome) linkBarrado(); else comoFalar(abriu)(abriu ? `Abri no ${nome}.` : `Não consegui abrir no ${nome}.`); });
document.addEventListener('securitypolicyviolation', (e) => { if (e.effectiveDirective === 'frame-src') linkBarrado(); });

// Uma de cada vez, depois do núcleo, para a barra não engasgar ao ligar
setTimeout(carregarArea, 150, 'dashboard');
setTimeout(carregarArea, 500, 'cerebro');
setTimeout(carregarArea, 2500, 'escritorio');
setTimeout(carregarArea, 4000, 'gestos');
