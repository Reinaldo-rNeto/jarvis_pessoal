/*
  Conversa: leva para o cérebro o que a tela não entende e faz o Ultron falar em voz alta. Também cuida do botão do microfone.

  O que faz: manda a pergunta, mostra a resposta conforme ela chega, pulsa o núcleo com o volume da voz
  e entrega ao tela.js a ação que o cérebro sugerir.

  Perguntas rápidas:
  - O que vai para o cérebro? Só o que caía no "Ainda não sei fazer isso". O resto continua resolvido aqui.
  - Como calo o Ultron? Esc, outro pedido ou esconder a janela. O pânico também cala, e ainda desliga a câmera dos gestos.
  - Por que "comum"? Marca a frase que pode usar a voz da internet. Sem a marca, só o Faber, neste PC. É o caso da
    agenda, dos lembretes e das preferências. O voz/servico.py ainda confere a frase antes.
  - E sem a voz instalada? Tudo aparece só escrito, como antes.
  - Por que o texto espera um pouco? Para sair junto com a voz, com limite de 1,5 s (ver segurar.js). Até lá, o estado é "preparando".
  - Como falo com ele? Clique no microfone, espere o "Pode falar." e fale. Ele percebe o fim; outro clique também encerra.
  - Como desisto? Esc, esconder a janela, o pânico ou um pedido escrito: o microfone fecha e o som é jogado fora.
  - E o que falei vai para onde? Vira texto neste PC (voz/ouvir.py) e segue como um pedido escrito. Se ele não tiver certeza,
    o texto fica no campo, sem ir a lugar nenhum, até você apertar Enter.
  - Falar "sim" confirma uma ação? Não. A confirmação é só por clique ou teclado.
  - Ele ouviu errado. E agora? Diga ou escreva "não falei X, falei Y", ou clique no lápis e conserte no campo. Ele refaz o pedido;
    o que já tinha feito não é desfeito. Na segunda correção igual, passa a trocar sozinho (ver corrigir.js e correcoes.js).
  - E sem clicar? Ligue o "Ouvindo sempre" e diga "Ultron" em qualquer ponto da frase. Quem espera o nome é o voz/nome.py; aqui só chega
    o texto. Depois da resposta, ele ouve mais 8, 20 ou 30 segundos sem o nome (nos Ajustes). "Ultron, para" cala. O ponto vermelho mostra que ele está ouvindo.
  - Ele me chamou à toa, ou não veio? Diga "não te chamei" ou "te chamei e você não ouviu". Só soma os erros (ver chamados.js).
  - E se eu disser só "Ultron"? Ele responde "Oi?" ou "Estou aqui." e ouve o pedido. Se você já voltou a falar, ele só ouve.
  - Ele liga o "Ouvindo sempre" sozinho? Não. Oferece uma vez, na barra, e só o seu clique liga.
  - Com uma pergunta de confirmação na tela, o que vale pela voz? Só "não" ou "cancela". O "sim" é no clique.
  - O que é "vez"? O número do pedido atual. Resposta com outro número é de um pedido antigo e é ignorada.
*/
'use strict';
const NAO_SEI = 'Ainda não sei fazer isso. Entendo de abrir o que está cadastrado, volume, mídia e print.';
const voz = { pronta: false, ativa: false, vez: 0, texto: '', desde: 0, mic: '', ouvido: '', corrigindo: null, sempre: false, conversa: false, contexto: '', peloNome: false, espera: 0, sumico: null, atendendo: false, oferecer: false }; // peloNome: só enquanto o pedido chamado pelo nome começa. espera: ms até a barra sumir com a conversa aberta. sumico: esse sumiço marcado. atendendo: está dizendo "Oi?". oferecer: cabe a oferta do "Ouvindo sempre". sempre: "Ouvindo sempre" ligado. conversa: o último pedido veio pelo nome. contexto: o que você disse antes de chamar. ouvido: o último pedido falado. corrigindo: { texto, campo }, com o lápis em uso. ativa: há resposta chegando, voz tocando ou microfone em uso. mic: '', 'abrindo', 'aberto' ou 'lendo'
const modoDaVoz = () => (ult.bruto ? 'bruto' : 'normal');

// O texto que espera a voz. Só troca o estado e a frase: o ir() já arrumou o resto ao entrar em "preparando", e aqui cancelaria o sumiço marcado da barra.
const seguro = segurar.criar({ mostrar: (texto) => { voz.desde = Date.now(); ult.estado = 'falando'; dizer(NOMES.falando, texto); } });

function comecarVoz() { voz.vez++; voz.ativa = true; voz.texto = ''; voz.desde = Date.now(); ult.voz = 0; return voz.vez; }
function terminarVoz() { voz.ativa = false; voz.atendendo = false; ult.voz = null; microfone(''); }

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
  if (['pensando', 'preparando', 'ouvindo'].includes(ult.estado)) ir('dormindo'); else if (ult.estado === 'falando') descansar($('#txt').textContent);
}

// Fala uma frase da própria tela. Interrompe o que estava sendo falado. Devolve se havia voz para isso.
function dizerEmVoz(texto, comum, chamado = false) {
  calarVoz();
  voz.desde = Date.now();
  if (!voz.pronta || janela === 'escondido') return false;
  window.ultron.falar(comecarVoz(), texto, modoDaVoz(), comum, chamado);
  return true;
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
  ficar(); desceuSozinha = false; voz.corrigindo = null;
  ir('pensando', 'Abrindo o microfone.');
  const vez = comecarVoz(); microfone('abrindo');
  const foi = await window.ultron.ouvir(vez).catch(() => false);
  if (foi || vez !== voz.vez) return;
  terminarVoz();
  falarJa('Minha voz e meu ouvido não estão ligados. A instalação está no README.');
}

// ---- "Ouvindo sempre": o processo principal liga e desliga; aqui só aparece ----
// O tempo vem do ajustes.js, o mesmo que vai para o voz/nome.py. Aqui é só uma garantia: quem encerra a conversa é o "desistiu" de lá.
function esperarConversa(segundos) { voz.espera = (segundos + 2) * 1000; }
// O pedido veio pelo nome, com ele na barra? Então a lista aparece embaixo dela, sem abrir a tela cheia nem pegar o teclado.
const pelaBarra = () => voz.peloNome && ['barra', 'painel'].includes(janela);
function mostrarSempre({ ligada, situacao, motivo }) {
  const b = $('.sempre'), ouvindo = ligada && situacao === 'ligada';
  voz.sempre = ligada;
  corpo.classList.toggle('esperando', ouvindo);
  if (!ouvindo && ult.estado === 'ouvindo' && !voz.mic) ir('dormindo'); // a escuta fechou no meio, por exemplo por causa de um jogo
  b.setAttribute('aria-pressed', ligada); b.classList.toggle('falhou', ligada && !ouvindo);
  b.title = !ligada ? 'Ouvindo sempre: desligado' : ouvindo ? 'Ouvindo sempre: diga Ultron' : situacao === 'pausada' ? 'Ouvindo sempre: pausado, há outro programa em tela cheia' : motivo || 'Ouvindo sempre: ligando';
}
async function cuidarDaEscuta(e) {
  if (e.errou) {
    const n = await window.ultron.chamadoErrado(e.errou).catch(() => null), quantos = n && n[e.errou];
    voz.conversa = false;
    return ir('falando', !n ? 'Não consegui anotar.' : e.errou === 'falsos' ? `Engano meu. ${quantos} hoje.` : `Anotado: não ouvi ${quantos} hoje.`); // só escrito: não puxa conversa
  }
  const frase = await window.ultron.ouvirSempre(e.ligar).catch(() => null);
  ir('falando', frase || 'Não consegui mudar isso.');
}
// Uma vez só, com ele à vista e sem nada acontecendo. Quem lembra que já ofereceu é o ajustes.js.
function oferecerEscuta() {
  if (!voz.oferecer || !voz.pronta || voz.sempre || !apresentado || janela === 'escondido' || ocupado || naTela || ult.estado !== 'dormindo' || escrevendo()) return;
  voz.oferecer = false;
  window.ultron.mudarAjuste('oferecido', true).catch(() => {});
  avisarCom('Quer me chamar pelo nome, sem clicar?', { tipo: 'oferta' }, [['Ligar', () => cuidarDaEscuta({ ligar: true })], ['Agora não', () => ir('falando', 'Certo. Se mudar de ideia, está nos Ajustes.')]]);
}
// Dá para atender um chamado agora? No meio de outra coisa sua, como escrever um pedido, não.
const escrevendo = () => { const c = document.activeElement; return !!c && c.tagName === 'INPUT' && c.type === 'text' && c.value !== ''; };
const livre = () => !ocupado && !pendente && !voz.mic && !escrevendo();
function chamado(m) {
  if (!livre()) return;
  if (m.desceu) desceuSozinha = true;
  ir('ouvindo');
}
function pedidoPeloNome(m) {
  if (pendente) { if (/^(?:nao|cancela|cancelar|deixa|deixa pra la)$/.test(semAcento(m.valor || '').replace(/[\s,.!?]+$/, ''))) responder(false); return; } // o "sim" é só no clique
  if (!livre()) return;
  if (m.erro) return ir('falando', m.erro);
  if (!m.valor && m.so_nome === true) { // só o nome, e você está calado: responde e ouve o pedido
    falar(chamar.resposta('nome', ult.bruto), true, undefined, true);
    voz.conversa = true; voz.atendendo = voz.ativa;
    return;
  }
  if (!m.valor) return ir('ouvindo'); // já voltou a falar, ou só citou o nome: espera o resto
  const desceu = desceuSozinha;
  desceuSozinha = false; // senão o ouviu() já marcaria a hora de a barra sumir
  voz.corrigindo = null; voz.contexto = typeof m.contexto === 'string' ? m.contexto : '';
  voz.peloNome = true;
  try { ouviu({ valor: m.valor, certo: m.certo === true }); } finally { voz.peloNome = false; }
  voz.contexto = ''; voz.conversa = true; desceuSozinha = desceu;
}

// ---- Correções. A conta e o arquivo ficam no processo principal ----
const campoDoPedido = () => $(ult.mini ? '#cmd-barra' : '#cmd'); // mini: na barra, com ou sem a lista embaixo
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
  ficar(); desceuSozinha = false;
  if (pendente || voz.ativa) ir('dormindo'); // o campo some enquanto há uma pergunta, e um microfone aberto escreveria por cima
  if (ult.mini) window.ultron.teclado();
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
    if (!r || r.resultado !== 'feita') { campoDoPedido().value = texto; return falarJa('Não aprendi. Aperte Enter para refazer.'); }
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
  if (voz.contexto) texto = `${voz.contexto.slice(-600)} ${texto[0].toUpperCase()}${texto.slice(1)}`; // o assunto de antes entra como as primeiras frases
  ir('pensando');
  const vez = comecarVoz();
  const foi = await window.ultron.perguntar(vez, texto, modoDaVoz()).catch(() => false);
  if (foi || vez !== voz.vez) return;
  terminarVoz(); // sem o serviço de voz
  falarJa(NAO_SEI);
}

// Antes do primeiro som, o que chega fica seguro. Depois, aparece direto. ja: um erro, que não espera a voz.
function mostrarResposta(mais, ja = false) {
  if (!voz.texto.trim()) voz.desde = Date.now();
  voz.texto += mais;
  const texto = voz.texto.trim();
  if (!texto) return;
  if (ja || ult.estado === 'falando') return ir('falando', texto);
  if (!seguro.ativo()) ir('preparando');
  seguro.guardar(texto);
}

window.ultron.aoVoz((m) => {
  if (m.tipo === 'pronto') { voz.pronta = true; oferecerEscuta(); return; }
  if (m.tipo === 'escuta') return mostrarSempre(m);
  if (m.tipo === 'frase') { if (!pendente) ir('falando', m.valor); return; }
  if (m.tipo === 'ajustes') { if (!ocupado) abrirAjustes(); return; } // pelo menu da bandeja
  if (m.tipo === 'chamou') return chamado(m);
  if (m.tipo === 'pediu') return pedidoPeloNome(m);
  if (m.tipo === 'desistiu') { // acabou o tempo da conversa: a barra que desceu sozinha já pode subir
    voz.conversa = false;
    if (ult.estado === 'ouvindo' && !voz.mic) ir('dormindo'); else if (ult.estado === 'dormindo' && sumir && sumir === voz.sumico) sumirDepois(300);
    return;
  }
  if (m.tipo === 'parou') { if (voz.ativa) ir('dormindo'); return; }
  if (m.tipo === 'silencio') { // pânico: apaga a câmera dos gestos, cala a voz e tira a pergunta da tela
    if (AREAS.gestos.pronta) manda('gestos', 'desligar');
    if (voz.ativa || pendente) ir('dormindo');
    return;
  }
  if (m.tipo === 'soltar-camera') { if (AREAS.gestos.pronta) manda('gestos', 'desligar'); return; } // outro programa ocupou a tela
  if (m.tipo === 'caiu') {
    voz.pronta = false;
    if (!voz.ativa) { if (ult.estado === 'ouvindo') ir('dormindo'); return; }
    terminarVoz(); voz.vez++; seguro.soltar();
    if (['pensando', 'ouvindo'].includes(ult.estado)) falarJa('Perdi o fio. Peça de novo daqui a pouco.'); else if (ult.estado === 'falando') descansar($('#txt').textContent);
    return;
  }
  if (m.id !== voz.vez) return;
  if (m.tipo === 'origem') { voz.texto = ''; if (seguro.ativo()) { seguro.desistir(); ult.estado = 'pensando'; } } // a nuvem caiu no meio e o modelo do PC recomeçou
  else if (m.tipo === 'texto') mostrarResposta(m.valor);
  else if (m.tipo === 'volume') { if (voz.ativa) { ult.voz = m.valor; seguro.soltar(); } } // o primeiro volume é o primeiro som
  else if (m.tipo === 'ouvindo') { if (voz.ativa) mostrarEscuta('aberto', 'ouvindo', FRASES[modoDaVoz()].ouvindo); }
  else if (m.tipo === 'transcrevendo') { if (voz.ativa) mostrarEscuta('lendo', 'pensando', 'Entendendo o que você disse.'); }
  else if (m.tipo === 'ouvi') { if (voz.ativa) ouviu(m); }
  else if (m.tipo === 'aviso') { if (m.falado) mostrarResposta((voz.texto.trim() ? ' ' : '') + m.valor, true); else if (ult.estado === 'pensando') dizer(NOMES.pensando, m.valor); }
  else if (m.tipo === 'acao') fazerDoCerebro(m.valor);
  else if (m.tipo === 'acabou' && voz.ativa) {
    const atendeu = voz.atendendo;
    terminarVoz(); seguro.soltar(); // sem som nenhum, o texto ainda esperava
    if (atendeu) ir('ouvindo'); // disse "Oi?": agora é a sua vez, até o "desistiu"
    else if (ult.estado === 'falando') descansar($('#txt').textContent); else if (ult.estado === 'pensando') ir('dormindo');
  }
});

// A ação sugerida segue o caminho de um pedido comum: quem confere, pergunta e executa é o processo principal
async function fazerDoCerebro({ acao, parametros }) {
  await pedirAcao({ acao, parametros }, true);
  mostrarAgenda(); mostrarPreferencias(); // pode ter anotado um lembrete ou guardado uma preferência
}
