/*
  Conversa: leva para o cérebro o que a tela não entende e faz o Ultron falar em voz alta.

  O que faz: manda a pergunta, mostra a resposta conforme ela chega, pulsa o núcleo com o volume da voz
  e entrega ao tela.js a ação que o cérebro sugerir.

  Perguntas rápidas:
  - O que vai para o cérebro? Só o que caía no "Ainda não sei fazer isso". O resto continua resolvido aqui.
  - Como calo o Ultron? Esc, outro pedido ou esconder a janela. O pânico também cala.
  - Por que "comum"? Marca a frase que pode usar a voz da internet. Sem a marca, só o Faber, neste PC. É o caso da
    agenda, dos lembretes e das preferências. O voz/servico.py ainda confere a frase antes.
  - E sem a voz instalada? Tudo aparece só escrito, como antes.
  - O que é "vez"? O número do pedido atual. Resposta com outro número é de um pedido antigo e é ignorada.
*/
'use strict';
const NAO_SEI = 'Ainda não sei fazer isso. Entendo de abrir o que está cadastrado, volume, mídia e print.';
const voz = { pronta: false, ativa: false, vez: 0, texto: '', desde: 0 }; // ativa: há resposta chegando ou voz tocando
const modoDaVoz = () => (ult.bruto ? 'bruto' : 'normal');

function comecarVoz() { voz.vez++; voz.ativa = true; voz.texto = ''; voz.desde = Date.now(); ult.voz = 0; return voz.vez; }
function terminarVoz() { voz.ativa = false; ult.voz = null; }

// Cala e invalida o que ainda ia chegar
function calarVoz() {
  voz.vez++;
  if (!voz.ativa) return;
  terminarVoz();
  window.ultron.calar(voz.vez);
}

// Chegou um pedido novo: cala a voz sem mexer numa pergunta que esteja na tela
function interromper() {
  if (!voz.ativa) return;
  calarVoz();
  if (ult.estado === 'pensando') ir('dormindo'); else if (ult.estado === 'falando') descansar($('#txt').textContent);
}

// Fala uma frase da própria tela. Interrompe o que estava sendo falado.
function dizerEmVoz(texto, comum) {
  calarVoz();
  voz.desde = Date.now();
  if (voz.pronta && janela !== 'escondido') window.ultron.falar(comecarVoz(), texto, modoDaVoz(), comum);
}

async function perguntarAoCerebro(texto) {
  ir('pensando');
  const vez = comecarVoz();
  const foi = await window.ultron.perguntar(vez, texto, modoDaVoz()).catch(() => false);
  if (foi || vez !== voz.vez) return;
  terminarVoz(); // sem o serviço de voz
  falar(NAO_SEI);
}

function mostrarResposta(mais) {
  if (!voz.texto.trim()) voz.desde = Date.now();
  voz.texto += mais;
  if (voz.texto.trim()) ir('falando', voz.texto.trim());
}

window.ultron.aoVoz((m) => {
  if (m.tipo === 'pronto') { voz.pronta = true; return; }
  if (m.tipo === 'silencio') { if (voz.ativa) ir('dormindo'); return; } // pânico
  if (m.tipo === 'caiu') {
    voz.pronta = false;
    if (!voz.ativa) return;
    terminarVoz(); voz.vez++;
    if (ult.estado === 'pensando') falar('Perdi o fio. Peça de novo daqui a pouco.'); else if (ult.estado === 'falando') descansar(voz.texto);
    return;
  }
  if (m.id !== voz.vez) return;
  if (m.tipo === 'origem') voz.texto = ''; // a nuvem caiu no meio e o modelo do PC recomeçou
  else if (m.tipo === 'texto') mostrarResposta(m.valor);
  else if (m.tipo === 'volume') { if (voz.ativa) ult.voz = m.valor; }
  else if (m.tipo === 'aviso') { if (m.falado) mostrarResposta((voz.texto.trim() ? ' ' : '') + m.valor); else if (ult.estado === 'pensando') dizer(NOMES.pensando, m.valor); }
  else if (m.tipo === 'acao') fazerDoCerebro(m.valor);
  else if (m.tipo === 'acabou' && voz.ativa) {
    terminarVoz();
    if (ult.estado === 'falando') descansar($('#txt').textContent); else if (ult.estado === 'pensando') ir('dormindo');
  }
});

// A ação sugerida segue o caminho de um pedido comum: quem confere, pergunta e executa é o processo principal
async function fazerDoCerebro({ acao, parametros }) {
  await pedirAcao({ acao, parametros }, true);
  mostrarAgenda(); mostrarPreferencias(); // pode ter anotado um lembrete ou guardado uma preferência
}
