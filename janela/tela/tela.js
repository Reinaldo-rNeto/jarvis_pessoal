/*
  Comportamento da tela do Ultron: estados, falas, pedidos escritos e a conversa com a janela.

  O que dá para pedir (na barra ou na tela cheia):
    "abre o spotify"            animação de abrir aplicativo
    "ativa o modo bruto"        vermelho e mais agressivo; volta só com "modo normal"
    "mais instável", "fica mais calmo", "instabilidade em 80"
    "tela cheia", "volta pra barra", "some"
    "mostra o second brain", "procura docker no segundo cérebro"
    "mostra o escritório", "manda eles trabalharem", "mostra o prédio"
    "dashboard do missões", "dashboard da semana"; com ele aberto, basta "e o missões?"
    "fecha"                      fecha a área aberta
    "desliga o pc"              mostra a confirmação em âmbar; não desliga nada
    "estado pensando"           mostra um estado (dormindo, ouvindo, pensando, falando, confirmar, mudo)

  Teclas na tela cheia: C segundo cérebro, E escritório, D dashboard. Esc fecha a área; sem área, F ou Esc
  voltam para a barra.

  Perguntas rápidas:
  - Ele já me ouve? Não. A voz entra em outra etapa; por enquanto, só escrito.
  - O que fica guardado? O modo e a instabilidade, no armazenamento da própria janela.
*/
'use strict';
const $ = (s) => document.querySelector(s), corpo = document.body, raiz = document.documentElement;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const guardado = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lembrar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* segue sem guardar */ } };

const NOMES = { dormindo: 'Dormindo', ouvindo: 'Ouvindo', pensando: 'Pensando', falando: 'Falando', confirmar: 'Precisa do seu ok', mudo: 'Microfone desligado' };
const FRASES = {
  normal: { dormindo: 'Estou aqui. Escreva quando precisar.', ouvindo: 'Pode falar.', pensando: 'Um instante.', falando: 'Pronto.', confirmar: 'Você pediu para desligar o PC. Posso continuar?', mudo: 'Não estou ouvindo.' },
  bruto: { dormindo: 'Estou aqui.', ouvindo: 'Fala.', pensando: 'Um segundo.', falando: 'Feito.', confirmar: 'Isso desliga o PC. Confirma?', mudo: 'Não estou ouvindo.' },
};
let janela = 'escondido', papelAtual = null, temPapel = false, calar, sumir;

function dizer(titulo, texto) { $('#est').textContent = titulo; $('#txt').textContent = texto; $('#txt2').textContent = texto; $('#txt2').title = texto; }

// Troca o estado: cor, núcleo e frase. Depois de falar, volta a dormir sozinho.
function ir(estado, texto) {
  clearTimeout(calar); clearTimeout(sumir);
  ult.estado = estado;
  dizer(NOMES[estado], texto || FRASES[ult.bruto ? 'bruto' : 'normal'][estado]);
  corpo.classList.toggle('confirmar', estado === 'confirmar');
  corpo.classList.toggle('quieto', estado === 'dormindo'); // com uma área aberta, a fala sai da frente
  raiz.style.setProperty('--cor', estado === 'confirmar' ? '#ffb03a' : estado === 'mudo' ? '#a5a7b3' : ult.bruto ? '#ff5a4b' : '#8c92ff');
  if (estado === 'falando') calar = setTimeout(() => ir('dormindo'), area ? 4500 : 6000);
}
const falar = (texto) => ir('falando', texto);

// Depois de abrir um aplicativo, some sozinho. Qualquer novo pedido ou clique no campo cancela.
function sumirDepois(ms) { clearTimeout(sumir); sumir = setTimeout(() => { if (janela === 'barra') window.ultron.estado('escondido'); }, ms); }

// ---- Modo bruto: só muda quando pedem, e fica guardado. Muda aparência e fala, nunca as confirmações ----
function vestir() { raiz.classList.toggle('bruto', ult.bruto); $('#bruto').textContent = ult.bruto ? 'Modo normal' : 'Modo bruto'; }
function trocarModo(bruto) {
  if (bruto === ult.bruto) return falar(bruto ? 'Já estou no modo bruto.' : 'Já estou no modo normal.');
  ult.bruto = bruto;
  lembrar('ultron-modo', bruto ? 'bruto' : 'normal');
  vestir(); chocar(bruto);
  if (area) manda(area, 'modo', bruto ? 'bruto' : 'normal');
  falar(bruto ? 'Modo bruto ativado.' : 'Modo normal. Voltei.');
}

// ---- Instabilidade, de 0 a 100 ----
function instabilidade(v) {
  v = Math.round(Math.max(0, Math.min(100, v)));
  ult.dose = v * .03;
  $('#inst').value = v; $('#instv').textContent = v + '%';
  lembrar('ultron-instabilidade', v);
  return v;
}

// ---- Pedidos ----
function pedir(texto) {
  if (ocupado) return;
  const t = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim(); // sem acento e em minúsculas
  if (!t) return;
  if (/\bmodo (normal|padrao)\b|\b(sai|sair|desativ\w*|deslig\w*|tira\w*)\b.*\bbrut/.test(t)) return trocarModo(false);
  if (/\bmodo brut/.test(t)) return trocarModo(true);
  const num = t.match(/instabilidade\D*(\d{1,3})/), mais = /mais instavel|mais agitado|menos calmo/.test(t), menos = /mais calmo|menos instavel|mais estavel|se acalma/.test(t);
  if (num || mais || menos) {
    const v = instabilidade(num ? +num[1] : +$('#inst').value + (mais ? 20 : -20));
    return falar(v === 100 ? 'Instabilidade no máximo.' : v === 0 ? 'Totalmente calmo.' : `Instabilidade em ${v}%.`);
  }
  const est = t.match(/^estado (\w+)$/);
  if (est && Object.hasOwn(ES, est[1])) return ir(est[1]);
  if (/\b(volta|vai)\b.*\bbarra\b/.test(t)) return window.ultron.estado('barra');
  if (pedirArea(texto, t)) return;
  if (/\btela cheia\b/.test(t)) return window.ultron.estado('cheia');
  if (/^(ultron[ ,]*)?(some|suma|esconde|se esconde)\b/.test(t)) return window.ultron.estado('escondido');
  if (/\b(deslig\w*|reinici\w*)\b.*\b(pc|computador|maquina)\b/.test(t)) return ir('confirmar');
  const palavras = t.split(/[^a-z0-9]+/), i = APPS.findIndex((a) => a[1].some((w) => palavras.includes(w)));
  if (i >= 0) return abrir(i);
  falar('Ainda não sei fazer isso. Por enquanto conheço: ' + APPS.map((a) => a[0].toLowerCase()).join(', ') + '.');
}

// ---- Papel de parede: carrega antes de mostrar, para não piscar ----
async function vestirPapel(versao) {
  if (versao === papelAtual) return;
  papelAtual = versao;
  temPapel = false;
  if (versao) {
    const im = new Image(), url = 'ultron://app/papel-de-parede?v=' + encodeURIComponent(versao);
    im.src = url;
    try { await im.decode(); if (versao !== papelAtual) return; temPapel = true; raiz.style.setProperty('--papel', `url("${url}")`); return; } catch { /* fica com o fundo próprio */ }
  }
  if (versao === papelAtual) raiz.style.removeProperty('--papel');
}

// ---- A janela mudou: escondido, barra, painel (barra alta) ou cheia ----
window.ultron.aoMudar((nome, m) => {
  janela = nome;
  vestirPapel(m.papel);
  corpo.classList.toggle('visivel', nome !== 'escondido');
  if (nome === 'painel') return;            // quem pediu o painel foi a própria animação
  if (ocupado) { limparBusca(); ir('dormindo'); } // mudou no meio da animação: ela para
  janelaMudou(nome);
  if (nome !== 'barra') clearTimeout(sumir); // foi para outro lugar: esquece o sumiço marcado
  if (nome === 'escondido') { document.activeElement.blur(); return; }
  for (const [k, v] of [['--jx', m.x], ['--jy', m.y], ['--ml', m.largura], ['--ma', m.altura]]) if (nome === 'barra') raiz.style.setProperty(k, v + 'px');
  ult.mini = nome === 'barra';
  corpo.classList.toggle('mini', ult.mini);
  corpo.classList.toggle('cheia-tela', !ult.mini);
  trocarForma();
  if (ult.mini) document.activeElement.blur(); else relogio();
});

// ---- Botões, campos e teclas ----
document.querySelectorAll('.pedido').forEach((f) => { f.onsubmit = (e) => { e.preventDefault(); const c = f.querySelector('input'), t = c.value; if (!ocupado) c.value = ''; pedir(t); }; });
// Clicar no campo é o único jeito de a barra receber o teclado
$('#cmd-barra').addEventListener('pointerdown', () => { clearTimeout(sumir); if (janela === 'barra') window.ultron.teclado(); });
$('#trocar').onclick = () => window.ultron.estado('cheia');
$('#tela').onclick = () => window.ultron.estado('barra');
document.querySelectorAll('.esconder').forEach((b) => { b.onclick = () => window.ultron.estado('escondido'); });
$('#bruto').onclick = () => { if (!ocupado) trocarModo(!ult.bruto); };
document.querySelectorAll('.bt.nao').forEach((b) => { b.onclick = () => falar('Certo, não desliguei nada.'); });
document.querySelectorAll('.bt.sim').forEach((b) => { b.onclick = () => falar('Combinado. Por enquanto eu só finjo que desligo.'); });
$('#inst').oninput = (e) => instabilidade(+e.target.value);
addEventListener('keydown', (e) => {
  if (janela !== 'cheia') return;
  if (e.key === 'Escape') { if (area) fecharArea(); else window.ultron.estado('barra'); return; }
  if ((e.target.tagName === 'INPUT' && e.target.type === 'text') || e.ctrlKey || e.altKey || e.metaKey) return;
  const tecla = e.key.toLowerCase(), k = { c: 'cerebro', e: 'escritorio', d: 'dashboard' }[tecla];
  if (tecla === 'f') window.ultron.estado('barra'); else if (k) alternarArea(k);
});

// ---- Relógio de verdade e medidas de exemplo ----
const PC = [['Processador', 18], ['Memória', 61], ['Placa de vídeo', 24], ['Memória de vídeo', 38], ['Disco', 47]];
$('#pc').innerHTML = PC.map((p) => `<div class="med">${p[0]}<b></b><i></i></div>`).join('') + '<div class="med">Temperatura<b>58 °C</b></div>';
function relogio() {
  if (janela !== 'cheia') return;
  const d = new Date(), t = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#hora').textContent = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  $('#data').textContent = t[0].toUpperCase() + t.slice(1);
  document.querySelectorAll('#pc .med').forEach((m, i) => {
    if (!PC[i]) return;
    const v = Math.round(PC[i][1] + (i < 3 ? Math.random() * 7 - 3 : 0));
    m.querySelector('b').textContent = v + '%';
    m.querySelector('i').style.setProperty('--v', v + '%');
  });
}
setInterval(relogio, 2000);

// ---- Começo ----
ult.bruto = guardado('ultron-modo') === 'bruto';
const inicial = guardado('ultron-instabilidade');
instabilidade(inicial !== null && Number.isFinite(+inicial) ? +inicial : 57);
vestir(); envidracar(); ir('dormindo'); trocarForma();
requestAnimationFrame(quadro);
