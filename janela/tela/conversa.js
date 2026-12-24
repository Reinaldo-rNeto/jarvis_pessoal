/*
  Conversa: leva para o cérebro o que a tela não entende e faz o Ultron falar em voz alta. Também cuida do botão do microfone.

  O que faz: manda a pergunta, mostra a resposta conforme ela chega, pulsa o núcleo com o volume da voz
  e entrega ao tela.js a ação que o cérebro sugerir.

  Perguntas rápidas:
  - O que vai para o cérebro? Só o que caía no "Ainda não sei fazer isso". O resto continua resolvido aqui.
  - Como calo o Ultron? Esc, outro pedido ou esconder a janela. O pânico também cala.
  - Por que "comum"? Marca a frase que pode usar a voz da internet. Sem a marca, só o Faber, neste PC. É o caso da
    agenda, dos lembretes e das preferências. O voz/servico.py ainda confere a frase antes.
  - E sem a voz instalada? Tudo aparece só escrito, como antes.
  - Como falo com ele? Clique no microfone, espere o "Pode falar." e fale. Ele percebe o fim; outro clique também encerra.
  - Como desisto? Esc, esconder a janela, o pânico ou um pedido escrito: o microfone fecha e o som é jogado fora.
  - E o que falei vai para onde? Vira texto neste PC (voz/ouvir.py) e segue como um pedido escrito. Se ele não tiver certeza,
    o texto fica no campo, sem ir a lugar nenhum, até você apertar Enter.
  - Falar "sim" confirma uma ação? Não. A confirmação é só por clique ou teclado.
  - Ele ouviu errado. E agora? Diga ou escreva "não falei X, falei Y", ou clique no lápis e conserte no campo. Ele refaz o pedido;
    o que já tinha feito não é desfeito. Na segunda correção igual, passa a trocar sozinho (ver corrigir.js e correcoes.js).
  - O que é "vez"? O número do pedido atual. Resposta com outro número é de um pedido antigo e é ignorada.
*/
'use strict';
const NAO_SEI = 'Ainda não sei fazer isso. Entendo de abrir o que está cadastrado, volume, mídia e print.';
const voz = { pronta: false, ativa: false, vez: 0, texto: '', desde: 0, mic: '', ouvido: '', corrigindo: null }; // ouvido: o último pedido falado. corrigindo: { texto, campo }, com o lápis em uso. ativa: há resposta chegando, voz tocando ou microfone em uso. mic: '', 'abrindo', 'aberto' ou 'lendo'
const modoDaVoz = () => (ult.bruto ? 'bruto' : 'normal');

function comecarVoz() { voz.vez++; voz.ativa = true; voz.texto = ''; voz.desde = Date.now(); ult.voz = 0; return voz.vez; }
function terminarVoz() { voz.ativa = false; ult.voz = null; microfone(''); }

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
  if (['pensando', 'ouvindo'].includes(ult.estado)) ir('dormindo'); else if (ult.estado === 'falando') descansar($('#txt').textContent);
}

// Fala uma frase da própria tela. Interrompe o que estava sendo falado.
function dizerEmVoz(texto, comum) {
  calarVoz();
  voz.desde = Date.now();
  if (voz.pronta && janela !== 'escondido') window.ultron.falar(comecarVoz(), texto, modoDaVoz(), comum);
}

// ---- Microfone ----
// O botão só acende com o microfone aberto de verdade: quem avisa é o serviço de voz
function microfone(situacao) {
  voz.mic = situacao;
  document.querySelectorAll('.ouvir').forEach((b) => { b.setAttribute('aria-pressed', situacao === 'aberto'); b.title = situacao === 'aberto' ? 'Terminei de falar' : 'Falar'; });
}
// Troca o que aparece sem passar pelo ir(), que cancelaria a escuta
function mostrarEscuta(situacao, estado, texto) { microfone(situacao); ult.estado = estado; ult.voz = 0; dizer(NOMES[estado], texto); }

async function cliqueNoMicrofone() {
  if (ocupado) return;
  if (voz.mic === 'aberto') return window.ultron.pararDeOuvir(voz.vez);
  if (voz.mic) return ir('dormindo'); // abrindo ou transcrevendo: desiste
  clearTimeout(sumir); desceuSozinha = false; voz.corrigindo = null;
  ir('pensando', 'Abrindo o microfone.');
  const vez = comecarVoz(); microfone('abrindo');
  const foi = await window.ultron.ouvir(vez).catch(() => false);
  if (foi || vez !== voz.vez) return;
  terminarVoz();
  falar('Minha voz e meu ouvido não estão ligados. A instalação está no README.');
}

// ---- Correções. A conta e o arquivo ficam no processo principal ----
const campoDoPedido = () => $(janela === 'barra' ? '#cmd-barra' : '#cmd');
function lembrarOuvido(texto) { voz.ouvido = texto; document.querySelectorAll('.corrigir').forEach((b) => { b.hidden = !texto; }); }
// Mostra no campo por um instante, para dar tempo de ver o que ele entendeu
function mostrarNoCampo(texto) {
  const campo = campoDoPedido();
  campo.value = texto;
  setTimeout(() => { if (campo.value === texto && !voz.corrigindo) campo.value = ''; }, 2500);
}

// O lápis: põe no campo o último pedido falado
function cliqueNoLapis() {
  if (ocupado || !voz.ouvido) return;
  clearTimeout(sumir); desceuSozinha = false;
  if (pendente || voz.ativa) ir('dormindo'); // o campo some enquanto há uma pergunta, e um microfone aberto escreveria por cima
  if (janela === 'barra') window.ultron.teclado();
  const campo = campoDoPedido();
  campo.value = voz.ouvido; voz.corrigindo = { texto: voz.ouvido, campo };
  campo.focus(); campo.select();
}
// Enter depois do lápis: aprende o que mudou e refaz
function consertar(antes, texto) {
  const troca = corrigir.diferenca(antes, texto);
  return troca ? refazer(texto, troca) : pedir(texto);
}

async function cuidarDaCorrecao(c) {
  if (c.lista) return cuidarDaPreferencia({ lista: true });
  if (c.desfazer) { await pedirAcao({ acao: 'desfazer_correcao', parametros: {} }); return mostrarPreferencias(); }
  if (c.esquecer) {
    const achada = (await lerCorrecoes() || []).find((i) => corrigir.igual(i.para, c.esquecer) || corrigir.igual(i.de, c.esquecer));
    return achada ? esquecerCorrecao(achada.de) : falar('Não achei essa correção.');
  }
  if (!voz.ouvido) return falar('Ainda não ouvi nada para corrigir.');
  if (c.de === null) return refazer(c.para, null);
  if (corrigir.igual(c.de, c.para)) return falar('Ouvi igual. Corrija pelo lápis.');
  const novo = corrigir.trocar(voz.ouvido, [c]);
  return novo ? refazer(novo, c) : falar('Não ouvi essa palavra. Use o lápis.');
}
async function esquecerCorrecao(de) { await pedirAcao({ acao: 'esquecer_correcao', parametros: { de } }); mostrarPreferencias(); }

// ---- Atalhos: uma frase sua que leva a um pedido. Aqui só se ensina e se apaga; quem usa é o pedir, no tela.js ----
async function cuidarDoAtalho(a) {
  if (a.lista) return cuidarDaPreferencia({ lista: true });
  if (a.falta) return falar('Diga: quando eu disser X, faz Y.');
  if (a.desfazer) { await pedirAcao({ acao: 'desfazer_atalho', parametros: {} }); return mostrarPreferencias(); }
  if (a.esquecer) {
    const achado = atalhar.achar(a.esquecer, await lerAtalhos());
    return achado ? esquecerAtalho(achado.frase) : falar('Não achei esse atalho.');
  }
  const frase = a.frase ?? atalhar.enxugar(voz.ouvido || '');
  return frase ? guardarAtalho(frase, a.pedido) : falar('Ainda não ouvi nada para ligar a isso.');
}
// Só guarda se ele souber fazer o pedido. Ensinar não executa nada.
async function guardarAtalho(frase, pedido) {
  if (!conheco(pedido)) return falar('Esse pedido eu não conheço. Não guardei.');
  await pedirAcao({ acao: 'guardar_atalho', parametros: { frase, pedido } });
  return mostrarPreferencias();
}
async function esquecerAtalho(frase) { await pedirAcao({ acao: 'esquecer_atalho', parametros: { frase } }); mostrarPreferencias(); }

// ---- Estilo de fala: vale para as respostas do cérebro. Quem guarda e manda junto da pergunta é o processo principal ----
async function cuidarDoEstilo(e) {
  if (e.outro) return falar(estilos.QUAIS, true);
  await pedirAcao(e.normal ? { acao: 'esquecer_estilo', parametros: {} } : { acao: 'guardar_estilo', parametros: { estilo: e.estilo } });
  return mostrarPreferencias();
}

// Aprende a troca, se der, e faz o pedido de novo. O que o pedido errado já fez não é desfeito.
async function refazer(texto, troca) {
  lembrarOuvido(texto);
  // Palavra pequena ou dado sensível: vale para este pedido, mas não é guardado
  if (troca && corrigir.aprendivel(troca.de, troca.para) && !preferir.ehSensivel(troca.de) && !preferir.ehSensivel(troca.para)) {
    const r = await window.ultron.acao('guardar_correcao', { de: troca.de, para: troca.para }).catch(() => null);
    if (!r || r.resultado !== 'feita') { campoDoPedido().value = texto; return falar('Não aprendi. Aperte Enter para refazer.'); }
    mostrarPreferencias();
  }
  mostrarNoCampo(texto);
  return pedir(texto);
}

// Chegou o texto: segue como um pedido escrito, ou espera o seu Enter se houver dúvida
function ouviu(m) {
  terminarVoz();
  if (m.erro) return ir('falando', m.erro);
  const texto = m.valor.replace(/[.!\s]+$/, ''), campo = campoDoPedido();
  campo.value = texto;
  if (!corrigir.entenderCorrecao(texto) && !atalhar.entenderAtalho(texto)) lembrarOuvido(texto); // a correção e o "quando eu disser isso" falam do pedido anterior, então não tomam o lugar dele
  if (!m.certo || ocupado) return ir('falando', 'Não tenho certeza do que ouvi. Confira no campo e aperte Enter.');
  ir('dormindo');
  mostrarNoCampo(texto);
  pedir(texto);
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
    if (['pensando', 'ouvindo'].includes(ult.estado)) falar('Perdi o fio. Peça de novo daqui a pouco.'); else if (ult.estado === 'falando') descansar(voz.texto);
    return;
  }
  if (m.id !== voz.vez) return;
  if (m.tipo === 'origem') voz.texto = ''; // a nuvem caiu no meio e o modelo do PC recomeçou
  else if (m.tipo === 'texto') mostrarResposta(m.valor);
  else if (m.tipo === 'volume') { if (voz.ativa) ult.voz = m.valor; }
  else if (m.tipo === 'ouvindo') { if (voz.ativa) mostrarEscuta('aberto', 'ouvindo', FRASES[modoDaVoz()].ouvindo); }
  else if (m.tipo === 'transcrevendo') { if (voz.ativa) mostrarEscuta('lendo', 'pensando', 'Entendendo o que você disse.'); }
  else if (m.tipo === 'ouvi') { if (voz.ativa) ouviu(m); }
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
