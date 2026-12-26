/*
  Comportamento da tela do Ultron: estados, falas, pedidos escritos e a conversa com a janela.

  O que dá para pedir (na barra ou na tela cheia):
    "abre o spotify"            programa, pasta ou site cadastrado no config.json; também "fecha o spotify"
    "aumenta o volume", "volume em 40", "tira o som", "pausa", "próxima música", "tira um print"
    "abre uma aba do youtube", "abre as abas do gmail e do github", "nova aba", "pesquisa bolo no youtube", "digita bom dia no chrome"   ver navegar.js
    "bloqueia a tela", "suspende o pc"   estes e "fecha o spotify" pedem o seu ok, por 15 segundos
    "ativa o modo bruto"        vermelho e mais agressivo; volta só com "modo normal"
    "mais instável", "fica mais calmo", "instabilidade em 80"
    "tela cheia", "volta pra barra", "some"
    "mostra o second brain", "procura docker no segundo cérebro"
    "mostra o escritório", "manda eles trabalharem", "mostra o prédio"
    "dashboard do missões", "dashboard da semana"; com ele aberto, basta "e o missões?"
    "fecha"                      fecha a área aberta
    "está aí?", "está me ouvindo?"   responde na hora, sem IA (ver chamar.js)
    "como está meu pc?"         mede na hora e avisa se algo está no limite
    "como está o tempo?", "vai chover?"
    "quais as notícias?", "notícias de economia", "tem notícia sobre eclipse?"   mostra as manchetes e lê as primeiras (ver noticiar.js)
    "o que houve com a Nvidia?", "quem ganhou o jogo do Sport?"   mostra as manchetes, e a IA responde só com elas
    "me explica essa notícia", "e a segunda?", "quem publicou?", "abre a terceira"   sobre a última lista, por 10 minutos
    "o que tenho hoje?"         o próximo compromisso; o painel "Hoje" mostra os outros
    "me lembra de ligar pro banco amanhã às 15h", "me lembra em 20 minutos de tirar o bolo", "quais meus lembretes?"
    "lembra que eu prefiro café sem açúcar", "o que você sabe sobre mim?"
    "esquece isso", "esquece o café"   apaga uma preferência, e pede o seu ok
    "não falei doquer, falei Docker"   corrige o último pedido falado e o refaz; "desfaz a última correção", "quais as correções?"
    "quando eu disser hora do jogo, faz abre o spotify"   liga uma frase sua a um pedido; "apaga o atalho hora do jogo", "quais os atalhos?"
    "liga o ouvindo sempre", "para de me ouvir"   espera você dizer "Ultron"; "não te chamei" e "te chamei e você não ouviu" contam os erros
    "fala mais curto", "explica mais", "fala mais simples", "sem ironia"   muda as respostas do cérebro; "volta ao normal" desfaz
    Quando um lembrete vence ou um compromisso está a 10 minutos, a barra desce sozinha: "Feito" e "Adiar 10 min", ou "Ok"
    "ajustes", "conexões", "liga o modo leve", "o que você sabe fazer?"   abrem ou mudam os painéis do ajustar.js
    "desliga o pc"              ele responde que não faz isso
    "estado pensando"           mostra um estado (dormindo, ouvindo, pensando, falando, confirmar, mudo)

  Teclas na tela cheia: C segundo cérebro, E escritório, D dashboard. Esc cancela uma confirmação ou fecha a área; sem nada disso, F ou Esc
  voltam para a barra. Com o Ultron falando ou pensando na resposta, o primeiro Esc só o cala, também na barra.

  Perguntas rápidas:
  - Ele já me ouve? Quando você clica no microfone ou, com "Ouvindo sempre" ligado, quando diz "Ultron" (ver conversa.js). O que você fala vira um pedido igual ao escrito.
  - Pedi uma lista pelo nome, com ele escondido. Onde aparece? Embaixo da barra, sem pegar o teclado (ver listar.js). Escrito ou na
    tela cheia, nos painéis de sempre.
  - E o que ele não entende aqui? Vai para o cérebro, pelo conversa.js. Se ele sugerir uma ação, ela passa pela mesma conferência.
  - Ele já mexe no PC? Só com o modo real ligado. A tela apenas pede; quem confere e faz é o processo principal.
  - Os números do painel são de verdade? Sim, medidos a cada 3 segundos, só com a tela cheia à vista. "—" é sem leitura.
  - E o clima e as notícias? Também, renovados a cada 30 minutos pelo noticias_clima.js. Dado antigo aparece com a hora dele.
  - E a agenda? Vem do Google Agenda, só leitura, pelo agenda.js. O painel tira o que já acabou.
  - E os lembretes? Ficam na nota pessoal/Lembretes.md do vault. No painel têm uma caixinha e saem no "Feito" do aviso ou quando você marca na nota.
  - E as preferências? Ficam na nota pessoal/Preferências do Ultron.md do vault. Ele só guarda o que você manda guardar.
  - E as correções? Ficam só neste PC (ver correcoes.js) e aparecem no mesmo painel das preferências, com Editar e Apagar.
  - E os atalhos? Também só neste PC, no mesmo arquivo e no mesmo painel. Só vale para um pedido que está na lista acima.
  - E o estilo de fala? Também só neste PC, um por vez, no mesmo painel, com o botão Tirar. Não mexe no modo bruto (ver estilos.js).
  - Chegaram vários avisos juntos? Aparece um por vez. Pedir outra coisa não perde o aviso: ele volta depois da resposta.
  - Clicar numa manchete faz o quê? Abre a matéria no navegador, e o Ultron vira barra.
  - O que fica guardado? O modo, a instabilidade e a vez do comentário do bom dia, no armazenamento da própria janela.
*/
'use strict';
const $ = (s) => document.querySelector(s), corpo = document.body, raiz = document.documentElement;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const guardado = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* segue sem guardar */ } };

const NOMES = { dormindo: 'Dormindo', ouvindo: 'Ouvindo', pensando: 'Pensando', preparando: 'Preparando', falando: 'Falando', confirmar: 'Precisa do seu ok', mudo: 'Microfone desligado' };
const FRASES = {
  normal: { dormindo: 'Estou aqui. Escreva quando precisar.', ouvindo: 'Pode falar.', pensando: 'Um instante.', preparando: 'Um instante.', falando: 'Pronto.', confirmar: 'Preciso da sua confirmação.', mudo: 'Não estou ouvindo.' },
  bruto: { dormindo: 'Estou aqui.', ouvindo: 'Fala.', pensando: 'Um segundo.', preparando: 'Um segundo.', falando: 'Feito.', confirmar: 'Preciso da sua confirmação.', mudo: 'Não estou ouvindo.' },
};
let cadastro = []; // nomes e apelidos do que está no config.json, sem os caminhos
let rotinas = []; // { id, nome, frases } de cada rotina, sem os passos
let janela = 'escondido', papelAtual = null, temPapel = false, calar, sumir;
let pendente = null; // a pergunta aberta: { codigo, relogio }
let avisos = [], naTela = null, desceuSozinha = false; // avisos por responder, o que está à vista e se a barra só desceu por causa deles

function dizer(titulo, texto) { $('#est').textContent = titulo; $('#txt').textContent = texto; $('#txt2').textContent = texto; $('#txt2').title = texto; respostaInteira(texto); }

// Troca o estado: cor, núcleo e frase. Depois de falar, volta a dormir sozinho.
function ir(estado, texto, aviso = null) {
  clearTimeout(calar); ficar(); seguro.desistir();
  const aberta = largar(); // qualquer outra fala tira a pergunta da tela, então ela é cancelada junto
  if (aberta) window.ultron.responder(aberta, false).catch(() => {});
  if (estado !== 'falando' && estado !== 'preparando') calarVoz(); // qualquer outra coisa interrompe a voz
  if (estado === 'dormindo' && avisos.length && janela !== 'escondido') return mostrarAviso(); // em vez de descansar, o próximo aviso
  ult.estado = estado; naTela = aviso;
  dizer(aviso ? 'Aviso' : NOMES[estado], texto || FRASES[ult.bruto ? 'bruto' : 'normal'][estado]);
  corpo.classList.toggle('confirmar', estado === 'confirmar' && !aviso);
  corpo.classList.toggle('avisando', !!aviso);
  corpo.classList.toggle('quieto', estado === 'dormindo'); // com uma área aberta, a fala sai da frente
  raiz.style.setProperty('--cor', estado === 'confirmar' ? '#ffb03a' : estado === 'mudo' ? '#a5a7b3' : ult.bruto ? '#ff5a4b' : '#8c92ff');
  if (estado === 'dormindo' && desceuSozinha) { desceuSozinha = false; sumirDepois(voz.conversa ? voz.espera : 300); if (voz.conversa) voz.sumico = sumir; }
  if (estado === 'dormindo') voz.conversa = false; // respondeu tudo: a barra volta para onde estava
  if (estado === 'falando' && !voz.ativa) { voz.desde = Date.now(); descansar(texto); } // com voz, espera ela acabar
}
// Marca a hora de voltar a dormir: o tempo de ler, contado desde que a frase apareceu. Frase longa, como a do bom dia, fica mais tempo
function descansar(texto) {
  const ler = area ? 4500 : Math.max(6000, (texto || '').length * 80);
  clearTimeout(calar);
  calar = setTimeout(() => ir('dormindo'), Math.max(1500, voz.desde + ler - Date.now()));
}
// comum: a frase pode usar a voz da internet (ver conversa.js). Sem isso, só a voz deste PC.
// emVoz: quando a voz diz mais do que cabe escrito, como nos e-mails
// O texto espera a voz começar, até 1,5 s (ver segurar.js). Erro não espera: use falarJa.
// chamado: é o "Oi?" a quem só disse o nome, e a escuta continua aberta
function falar(texto, comum = false, emVoz = texto, chamado = false) {
  if (!dizerEmVoz(emVoz, comum, chamado)) return ir('falando', texto);
  ir('preparando');
  seguro.guardar(texto);
}
function falarJa(texto, comum = false) { dizerEmVoz(texto, comum); ir('falando', texto); }
const comoFalar = (deuCerto) => (deuCerto ? falar : falarJa);

// Depois de abrir um aplicativo, some sozinho. Qualquer novo pedido ou clique no campo cancela.
function ficar() { clearTimeout(sumir); sumir = null; }
function sumirDepois(ms) { ficar(); sumir = setTimeout(() => { if (voz.ativa) sumirDepois(1000); else if (avisos.length) ir('dormindo'); else if (['barra', 'painel'].includes(janela)) window.ultron.estado('escondido'); }, ms); }

// ---- Modo bruto: só muda quando pedem, e fica guardado. Muda aparência e fala, nunca as confirmações ----
function vestir() { raiz.classList.toggle('bruto', ult.bruto); $('#bruto').textContent = ult.bruto ? 'Modo normal' : 'Modo bruto'; }
function trocarModo(bruto) {
  if (bruto === ult.bruto) return falar(bruto ? 'Já estou no modo bruto.' : 'Já estou no modo normal.', true);
  ult.bruto = bruto;
  gravar('ultron-modo', bruto ? 'bruto' : 'normal');
  vestir(); chocar(bruto);
  if (area) manda(area, 'modo', bruto ? 'bruto' : 'normal');
  falar(bruto ? 'Modo bruto ativado.' : 'Modo normal. Voltei.', true);
}

// ---- Instabilidade, de 0 a 100 ----
function instabilidade(v) {
  v = Math.round(Math.max(0, Math.min(100, v)));
  ult.dose = v * .03;
  $('#inst').value = v; $('#instv').textContent = v + '%';
  gravar('ultron-instabilidade', v);
  return v;
}

// ---- Ações no PC: a tela só pede. A resposta vem do processo principal, que confere tudo de novo ----
// doCerebro: o pedido veio da resposta do modelo, que já traz a própria frase
async function pedirAcao(p, doCerebro = false) {
  if (p.recusa) return falar('Isso eu não faço. Desligar fica com você.');
  if (p.duvida) return falar(`Qual deles: ${p.duvida.join(' ou ')}?`);
  if (p.semCadastro) return falar(`Falta cadastrar ${p.semCadastro.slice(0, 40)}. Inclua no config.json, seguindo o config.exemplo.json.`);
  let r;
  try { r = await window.ultron.acao(p.acao, p.parametros); } catch { return falarJa('Não consegui fazer esse pedido. Tente de novo.'); }
  if (r.resultado === 'confirmar') return perguntar(r);
  const tipo = p.acao.startsWith('abrir_') && p.acao.slice(6), item = tipo && cadastro.find((c) => c.tipo === tipo && c.id === p.parametros[tipo]);
  const i = item && ['simulada', 'feita'].includes(r.resultado) ? iconeDe(item) : -1;
  if (i >= 0) abrir(i, item.nome, r.resultado === 'feita' ? 'Abrindo' : 'Simulando', r.texto);
  else if (!(doCerebro && r.resultado === 'feita' && voz.texto.trim())) comoFalar(['feita', 'simulada'].includes(r.resultado))(r.texto, !/lembrete|preferencia|correcao|atalho|rotina/.test(p.acao)); // não deu certo ou foi simulado: a frase dele não vale
}

// ---- Chrome: uma ação, ou várias abas em sequência ----
async function cuidarDoChrome(c) {
  if (c.falta) return falar('Digitar o quê? Peça de novo, com o texto.');
  if (c.longo) return falar('Ficou longo. Digito até 500 letras por vez.');
  if (c.acoes.length === 1) return pedirAcao(c.acoes[0]);
  let abertas = 0, ultima = null;
  for (const { acao, parametros } of c.acoes) { // uma de cada vez, para as abas ficarem na ordem pedida
    ultima = await window.ultron.acao(acao, parametros).catch(() => null);
    if (!ultima || ultima.resultado !== 'feita') break; // simulado, travado ou falhou: não insiste nas outras
    abertas++;
  }
  comoFalar(abertas === c.acoes.length)(abertas === c.acoes.length ? `Abri ${abertas} abas.` : abertas ? `Abri ${abertas} de ${c.acoes.length} abas.` : ultima ? ultima.texto : 'Não consegui fazer esse pedido. Tente de novo.');
}

// ---- Saúde do PC: quem mede é o processo principal ----
const lerPC = () => window.ultron.saude().catch(() => null);
async function contarSaude() {
  ir('pensando');
  const m = await lerPC();
  if (ult.estado === 'pensando') comoFalar(m)(fraseDaSaude(m), true); // se você pediu outra coisa no meio, não atropela
}

// ---- Clima e notícias: quem busca é o processo principal ----
const lerFora = (pediu = false) => window.ultron.noticiasClima(pediu).catch(() => null);
async function contarFora(tipo) {
  ir('pensando');
  const d = await lerFora();
  if (ult.estado !== 'pensando') return; // você pediu outra coisa no meio
  comoFalar(d && d.clima)(tipo === 'chuva' ? fraseDaChuva(d && d.clima) : fraseDoClima(d && d.clima), true);
}
const peDaNoticia = (n) => n.fonte + (n.quando ? `, ${quandoFoi(n.quando)}` : '');
let perguntada = null; // as manchetes de um tema ou assunto ficam no painel até você sair da tela cheia ou pedir as principais
// A última lista que você pediu, para "e a segunda?" e "abre a terceira". vista: a posição da última citada
const CONTINUA = 10 * 60000;
let pauta = null; // { noticias, vista, ate }
const naPauta = () => (pauta && Date.now() < pauta.ate ? pauta.noticias.length : 0);
async function contarNoticias(p, texto) {
  if (p.outroDia) return falar('Só tenho as notícias mais recentes.', true);
  if (p.continua) return continuarNoticia(p, texto);
  const naBarra = pelaBarra();
  ir('pensando', 'Buscando as notícias.');
  const vez = voz.vez; // o ir() acabou de trocar o número: se ele mudar de novo, você pediu outra coisa no meio
  const d = p.geral ? await lerFora(true) : await window.ultron.noticias(p.tema || null, p.assunto || null).catch(() => null);
  if (ult.estado !== 'pensando' || vez !== voz.vez) return;
  if (d && d.barrou) return falarJa(noticiar.fraseDoFiltro(d.barrou));
  if (d && d.noticias.length) {
    pauta = { noticias: d.noticias, vista: 0, ate: Date.now() + CONTINUA };
    if (naBarra) mostrarLista(noticiar.titulo(p), d.noticias.map((n) => ({ titulo: n.titulo, pe: peDaNoticia(n), abrir: () => window.ultron.abrirNoticia(n.link) })));
    else {
      if (area) fecharArea(true); // as manchetes ficam no painel, atrás da área
      if (janela !== 'cheia') window.ultron.estado('cheia');
      perguntada = p.geral ? null : { titulo: noticiar.titulo(p), ...d };
      if (p.geral) escreverFora(d); else escreverNoticias();
    }
  }
  if (p.pergunta && d && d.noticias.length) return perguntarDaNoticia(texto, d.noticias);
  // Um assunto que você citou só é falado pela voz deste PC; manchete de tema é pública e pode usar a da internet
  comoFalar(d && (d.noticias.length || p.assunto))(noticiar.fraseDasNoticias(d, p), !p.assunto, noticiar.falaDasNoticias(d, p));
}

// A IA responde só com estas manchetes, que já estão na tela
async function perguntarDaNoticia(texto, noticias) {
  ir('pensando', 'Lendo as notícias.');
  const vez = comecarVoz();
  const foi = await window.ultron.perguntarDaNoticia(vez, texto, modoDaVoz(), noticias.map((n) => n.link)).catch(() => false);
  if (foi || vez !== voz.vez) return;
  terminarVoz(); // sem o serviço de voz
  falarJa('Minha IA não está ligada. As notícias estão na tela.');
}
// "me explica essa notícia", "e a segunda?", "quem publicou?", "abre a terceira": sobre a última lista, sem buscar de novo
function continuarNoticia(p, texto) {
  const total = naPauta();
  if (!total) return falar('Peça as notícias primeiro.', true);
  const i = p.n === null ? pauta.vista : p.n < 0 ? total - 1 : p.n - 1, n = pauta.noticias[i];
  if (!n) return falar(total > 1 ? `São só ${total} notícias.` : 'É só uma notícia.', true);
  pauta.vista = i;
  if (p.continua === 'abrir') return window.ultron.abrirNoticia(n.link);
  if (p.continua === 'quem') return falar(n.quando ? `${n.fonte}, ${quandoFoi(n.quando)}.` : `${n.fonte}.`, true);
  return perguntarDaNoticia(p.n === null ? texto : 'Me explica esta notícia.', [n]); // só ela vai: "a segunda" confundiria a IA
}

// ---- Agenda: quem busca é o processo principal ----
const lerAgenda = () => window.ultron.agenda().catch(() => null);
async function contarAgenda() {
  const naBarra = pelaBarra();
  ir('pensando');
  const a = await lerAgenda();
  if (ult.estado !== 'pensando') return;
  if (naBarra) listarAgenda(a);
  comoFalar(a && a.eventos)(fraseDaAgenda(a));
}
// Um compromisso só já cabe na frase
function listarAgenda(a) {
  const restam = a && a.eventos ? aindaVale(a.eventos, Date.now()) : [];
  if (restam.length > 1) mostrarLista('Hoje', restam.map((e) => ({ titulo: e.titulo, pe: e.diaTodo ? 'dia todo' : quandoFoi(e.inicio) })));
}

// ---- E-mails: quem lê e resume é o processo principal. A voz é só a deste PC, porque a frase não é marcada como comum ----
async function contarEmails(p) {
  if (p.recusa) return falar('Só leio e-mails. Não envio nem apago.', true);
  if (p.outro) return falar('Só leio os importantes, de hoje ou de alguém.', true);
  const naBarra = pelaBarra();
  ir('pensando', 'Lendo seus e-mails.');
  const vez = comecarVoz(); // o resumo demora: assim Esc, pânico, esconder ou outro pedido cancelam, como numa pergunta
  const r = await window.ultron.emails(p.tipo, p.nome).catch(() => null);
  if (vez !== voz.vez) return;
  terminarVoz();
  if (naBarra && r && r.emails && r.emails.length) mostrarLista('E-mails', r.emails.map((e) => ({ titulo: e.assunto, pe: `${e.remetente}. ${e.frase}` })));
  else if (r && r.emails && r.emails.length) {
    if (area) fecharArea(true); // o painel fica atrás da área
    if (janela !== 'cheia') window.ultron.estado('cheia');
    escreverEmails(r);
  }
  comoFalar(r && r.emails)(fraseDosEmails(r, p), false, falaDosEmails(r, p));
}
// Tudo entra com textContent: o que vem num e-mail nunca vira HTML nem link
function escreverEmails({ emails, aviso }) {
  fecharLaterais('emails'); // todos usam o mesmo espaço
  $('#emails-nota').textContent = aviso ? `${aviso} Este é o começo de cada um.` : ''; $('#emails-nota').hidden = !aviso;
  $('#emails-lista').replaceChildren(...emails.map((e) => {
    const linha = document.createElement('div');
    linha.className = 'item';
    linha.append(...[['b', e.assunto], ['small', e.remetente], ['span', e.frase]].map(([tag, texto]) => { const x = document.createElement(tag); x.textContent = texto; return x; }));
    return linha;
  }));
  $('#emails-lista').scrollTop = 0;
  $('#emails').hidden = false;
}
function fecharEmails() { $('#emails').hidden = true; $('#emails-lista').replaceChildren(); } // fechou: o texto sai da memória da tela
$('#emails-fechar').onclick = fecharEmails;

// ---- Rotinas e bom dia ----
const rodarRotina = (rotina) => window.ultron.acao('rodar_rotina', { rotina }).catch(() => ({ resultado: 'falhou', texto: 'Não consegui rodar a rotina. Tente de novo.' }));
async function contarRotina(id) {
  ir('pensando');
  const r = await rodarRotina(id);
  if (!pendente) comoFalar(['feita', 'simulada'].includes(r.resultado))(r.texto); // se já há uma pergunta na tela, ela não é apagada
}
// Abre a tela cheia, onde estão os painéis, e resume o dia. id: rotina que usa a mesma frase, ou null.
async function contarDia(cumprimento, id) {
  const naBarra = pelaBarra();
  ir('pensando');
  if (area) fecharArea(true); // os painéis ficam atrás da área
  if (janela !== 'cheia' && !naBarra) window.ultron.estado('cheia');
  const [fora, agenda, lembretes, rotina] = await Promise.all([lerFora(), lerAgenda(), lerLembretes(), id && rodarRotina(id)]);
  escreverFora(fora); escreverAgenda(agenda, lembretes);
  if (ult.estado !== 'pensando') return; // você pediu outra coisa no meio
  if (naBarra) listarAgenda(agenda);
  const vez = Number(guardado('ultron-vez')) || 0;
  gravar('ultron-vez', vez + 1);
  falar(dia.fraseDoDia(cumprimento, { clima: fora && fora.clima, agenda, lembretes }, { bruto: ult.bruto, vez, rotina }));
}

// ---- Lembretes: aqui só se entende o pedido. Quem grava é o processo principal ----
const lerLembretes = () => window.ultron.lembretes().catch(() => null);
let semQuando = null; // o lembrete que espera o "quando": { texto, ate }. Vale 1 minuto e só para o próximo pedido.
async function cuidarDoLembrete(l) {
  if (l.lista) {
    ir('pensando');
    const r = await lerLembretes();
    if (ult.estado === 'pensando') comoFalar(r && r.itens)(lembrar.fraseDosLembretes(r, l.lista));
    return;
  }
  if (l.falta === 'texto') return falar('Lembrar de quê? Peça de novo, com o assunto.');
  if (!l.quando) {
    semQuando = { texto: l.texto, ate: Date.now() + 60000 };
    return falar(l.passou ? 'Esse horário já passou. Quando, então?' : 'Quando? Por exemplo: amanhã às 15h.');
  }
  await pedirAcao({ acao: 'anotar_lembrete', parametros: { texto: l.texto, quando: l.quando } });
  mostrarAgenda();
}

// ---- Preferências: aqui só se entende o pedido. Quem confere e grava é o processo principal ----
const lerPreferencias = () => window.ultron.preferencias().catch(() => null);
const lerCorrecoes = () => window.ultron.correcoes().catch(() => null);
let atalhos = []; // [{ frase, pedido }]: relidos quando a janela aparece e depois de cada mudança
const lerAtalhos = async () => (atalhos = await window.ultron.atalhos().catch(() => null) || []);
const lerEstilo = () => window.ultron.estilo().catch(() => null);
let citada = null; // a última preferência que passou pela conversa: é ela que o "esquece isso" apaga
let qualDelas = null; // as que combinaram com um "esquece": { itens, ate }. Vale 1 minuto e só para o próximo pedido.
async function cuidarDaPreferencia(p) {
  if (p.falta) return falar('Guardar o quê? Peça de novo, com o assunto.');
  if (p.longo) return falar('Ficou longo. Resuma em até 120 letras.');
  if (p.guardar) {
    citada = p.guardar;
    await pedirAcao({ acao: 'guardar_preferencia', parametros: { texto: p.guardar } });
    return mostrarPreferencias();
  }
  ir('pensando');
  const [r, c, at, estilo] = await Promise.all([lerPreferencias(), p.lista ? lerCorrecoes() : null, p.lista ? lerAtalhos() : [], p.lista ? lerEstilo() : null]);
  if (ult.estado !== 'pensando') return; // você pediu outra coisa no meio
  if (p.lista) {
    const tem = !!(r && r.itens && r.itens.length), quantas = c ? c.length : 0;
    if (tem || quantas || at.length || estilo) {
      if (area) fecharArea(true); // o painel fica atrás da área
      fecharLaterais('sabe'); $('#sabe').hidden = false; escreverPreferencias(r, c, at, estilo);
      if (janela !== 'cheia') window.ultron.estado('cheia');
    }
    if (estilo && !tem && !quantas && !at.length && r && r.itens) return falar(`${estilos.linha(estilos.ESTILOS[estilo].nome)}.`); // só há o estilo para contar
    return falar(corrigir.comCorrecoes(preferir.fraseDasPreferencias(r), quantas, tem, at.length));
  }
  if (!r || !r.itens || !r.itens.length) return comoFalar(r && r.itens)(preferir.fraseDasPreferencias(r));
  const achadas = p.esquecer === null ? [r.itens.includes(citada) ? citada : r.itens[r.itens.length - 1]] : preferir.procurar(p.esquecer, r.itens);
  if (!achadas.length) return falar('Não achei isso nas preferências.');
  if (achadas.length > 1) {
    qualDelas = { itens: achadas, ate: Date.now() + 60000 };
    return falar(`Achei ${achadas.length}. Qual? Diga mais uma palavra dela.`);
  }
  return esquecerPreferencia(achadas[0]);
}
function esquecerPreferencia(texto) { citada = texto; return pedirAcao({ acao: 'esquecer_preferencia', parametros: { texto } }); }
// A lista entra só como texto, nunca como HTML
function escreverPreferencias(r, correcoes, atalhos, estilo) {
  const itens = r && r.itens ? r.itens : [], nota = r && r.itens ? (r.conflito ? 'A nota tem conflito. Junte as duas cópias no Obsidian.' : itens.length || (correcoes && correcoes.length) || atalhos.length || estilo ? '' : 'Nada guardado.') : 'Não consegui ler a nota.';
  $('#sabe-nota').textContent = nota; $('#sabe-nota').hidden = !nota;
  // O estilo, as correções e os atalhos vêm primeiro: a lista de preferências pode ser comprida
  $('#sabe-lista').replaceChildren(...(estilo ? [linhaDoEstilo(estilo)] : []), ...(correcoes || []).map(linhaDaCorrecao), ...atalhos.map(linhaDoAtalho), ...itens.map((texto) => {
    const linha = document.createElement('div'), nome = document.createElement('span'), b = document.createElement('button');
    linha.className = 'item'; nome.textContent = texto;
    b.type = 'button'; b.textContent = 'Esquecer'; b.setAttribute('aria-label', `Esquecer: ${texto}`);
    b.onclick = () => { if (!ocupado) esquecerPreferencia(texto); };
    linha.append(nome, b);
    return linha;
  }));
}
function linhaDoEstilo(estilo) {
  const linha = document.createElement('div'), nome = document.createElement('span'), b = document.createElement('button');
  linha.className = 'item estilo'; nome.textContent = estilos.linha(estilos.ESTILOS[estilo].nome);
  b.type = 'button'; b.textContent = 'Tirar'; b.setAttribute('aria-label', 'Tirar o estilo e voltar ao normal');
  b.onclick = () => { if (!ocupado) cuidarDoEstilo({ normal: true }); };
  linha.append(nome, b);
  return linha;
}
function linhaDaCorrecao({ de, para, vezes }) {
  return linhaEditavel({ classe: 'correcao', nome: `a correção: ${de}`, texto: `Ouvi "${de}", era "${para}"${vezes < corrigir.SOZINHA ? ' (ainda não troco sozinho)' : ''}`, valor: para, maximo: 60,
    mudar: (novo) => pedirAcao({ acao: 'editar_correcao', parametros: { de, para: novo } }), apagar: () => esquecerCorrecao(de) });
}
function linhaDoAtalho({ frase, pedido }) {
  return linhaEditavel({ classe: 'atalho', nome: `o atalho: ${frase}`, texto: `"${frase}" faz "${pedido}"`, valor: pedido, maximo: atalhar.PEDIDO,
    mudar: (novo) => guardarAtalho(frase, novo), apagar: () => esquecerAtalho(frase) });
}
// Uma linha do painel. "Editar" troca o texto por um campo: Enter grava, Esc desiste.
function linhaEditavel({ classe, nome: qual, texto: escrito, valor, maximo, mudar, apagar }) {
  const linha = document.createElement('div'), nome = document.createElement('span');
  const botao = (texto, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = texto; b.setAttribute('aria-label', `${texto} ${qual}`); b.onclick = () => { if (!ocupado) fn(); }; return b; };
  linha.className = `item ${classe}`;
  nome.textContent = escrito;
  const editar = botao('Editar', () => {
    const campo = document.createElement('input');
    campo.type = 'text'; campo.maxLength = maximo; campo.value = valor; campo.setAttribute('aria-label', `O novo texto para ${qual}`);
    campo.onkeydown = async (e) => {
      if (!['Enter', 'Escape'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation(); // aqui o Esc só desiste da edição, sem sair da tela cheia
      const novo = campo.value.trim();
      if (e.key === 'Enter' && novo && novo !== valor) await mudar(novo);
      mostrarPreferencias();
    };
    nome.replaceWith(campo); editar.remove(); campo.focus(); campo.select();
  });
  linha.append(nome, editar, botao('Apagar', apagar));
  return linha;
}
async function mostrarPreferencias() {
  const at = await lerAtalhos(); // mesmo com o painel fechado, o próximo pedido precisa da lista nova
  if (!$('#sabe').hidden) {
    const [r, c, estilo] = await Promise.all([lerPreferencias(), lerCorrecoes(), lerEstilo()]);
    escreverPreferencias(r, c, at, estilo);
  }
}
$('#sabe-fechar').onclick = () => { $('#sabe').hidden = true; };

// ---- Confirmação: a pergunta fica na tela por 15 segundos. O prazo que vale é o do processo principal ----
const contagem = (texto) => document.querySelectorAll('.bt.nao').forEach((b) => { b.textContent = texto; });
// Tira a pergunta da tela e devolve o código dela, ou null se não havia nenhuma
function largar() {
  if (!pendente) return null;
  const { codigo, relogio } = pendente;
  clearInterval(relogio); contagem('Cancelar');
  pendente = null;
  return codigo;
}
function perguntar({ texto, codigo, prazo }) {
  ir('confirmar', texto);
  const fim = Date.now() + prazo;
  const contar = () => { const falta = Math.ceil((fim - Date.now()) / 1000); if (falta > 0) contagem(`Cancelar (${falta})`); else responder(false); };
  pendente = { codigo, relogio: setInterval(contar, 250) };
  contar();
  dizerEmVoz(texto, false);
}
async function responder(sim) {
  const codigo = largar();
  if (!codigo) return falar(sim ? 'Não há nada para confirmar agora.' : 'Certo, não fiz nada.');
  if (sim) ir('pensando'); // fechar um programa pode levar alguns segundos
  let r;
  try { r = await window.ultron.responder(codigo, sim); } catch { r = { texto: 'Não consegui fazer esse pedido. Tente de novo.' }; }
  if (!pendente) comoFalar(['feita', 'cancelada'].includes(r.resultado))(r.texto); // se já há outra pergunta na tela, ela não é apagada
  mostrarPreferencias(); // o ok pode ter apagado uma
}

// ---- Avisos: quem decide a hora é o processo principal. Usa a cor da confirmação, com os próprios botões ----
function mostrarAviso() {
  const a = avisos[0];
  avisarCom(lembrar.fraseDoAviso(a), a, a.tipo === 'evento' ? [['Ok', () => window.ultron.avisoVisto(a.codigo)]]
    : [['Feito', () => cuidarDoAviso('concluir_lembrete', a)], ['Adiar 10 min', () => cuidarDoAviso('adiar_lembrete', a)]]);
}
// Uma frase com os próprios botões: [[nome, função]]. O primeiro vem em destaque
function avisarCom(texto, aviso, botoes) {
  document.querySelectorAll('.avisa').forEach((caixa) => caixa.replaceChildren(...botoes.map(([nome, fn], i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = i ? 'bt' : 'bt sim'; b.textContent = nome; b.onclick = fn;
    return b;
  })));
  ir('confirmar', texto, aviso);
}
async function cuidarDoAviso(acao, a) {
  if (naTela !== a) return; // clique repetido
  naTela = null;
  await pedirAcao({ acao, parametros: { aviso: a.codigo } });
  mostrarAgenda();
}
window.ultron.aoAvisar((lista, desceu) => {
  avisos = lista;
  if (desceu) desceuSozinha = true;
  const mesmo = naTela && avisos.find((a) => a.codigo === naTela.codigo);
  if (mesmo) { avisos = [mesmo, ...avisos.filter((a) => a !== mesmo)]; naTela = null; mostrarAviso(); return; } // não troca o aviso debaixo do seu clique
  if ((naTela || ult.estado === 'dormindo') && !ocupado) ir('dormindo'); // no meio de outra coisa, ele espera a vez
});

// ---- Pedidos ----
function pedir(texto) {
  if (ocupado) return;
  let t = semAcento(texto); // em minúsculas
  if (!t) return;
  tirarLista(true);
  interromper();
  const escuta = entenderEscuta(t);
  if (escuta) return cuidarDaEscuta(escuta);
  const correcao = corrigir.entenderCorrecao(texto);
  if (correcao) return cuidarDaCorrecao(correcao);
  const ensino = atalhar.entenderAtalho(texto);
  if (ensino) return cuidarDoAtalho(ensino);
  // A resposta ao "Qual?": precisa combinar com uma só das que ele achou
  const escolha = qualDelas && Date.now() < qualDelas.ate ? preferir.procurar(t, qualDelas.itens) : []; qualDelas = null;
  if (escolha.length === 1) return esquecerPreferencia(escolha[0]);
  // Uma frase que você ensinou: daqui em diante vale o pedido ligado a ela, uma vez só
  const atalho = atalhar.achar(texto, atalhos);
  if (atalho) { texto = atalho.pedido; t = semAcento(texto); }
  // Antes dos outros: o assunto do lembrete pode citar qualquer outro pedido ("me lembra de abrir o spotify às 15h")
  const incompleto = semQuando; semQuando = null;
  const quando = incompleto && Date.now() < incompleto.ate ? lembrar.entenderQuando(t) : null;
  const lembrete = quando ? { ...quando, texto: incompleto.texto } : lembrar.entenderLembrete(texto, t);
  const preferencia = quando ? null : preferir.entenderPreferencia(texto, t, !!lembrete && !lembrete.falta);
  if (preferencia && preferencia.esquecer === null && incompleto && Date.now() < incompleto.ate) return falar('Certo, não anotei o lembrete.');
  if (preferencia) return cuidarDaPreferencia(preferencia);
  if (lembrete) return cuidarDoLembrete(lembrete);
  return (caminho(texto, t, area)?.fazer || (() => perguntarAoCerebro(texto.trim())))();
}

// Descobre o que um pedido comum faria, sem fazer. Devolve { fazer, falha }, ou null se é com o cérebro.
// falha: ele entende, mas não tem como atender (sem cadastro, dois com o mesmo nome, desligar o PC).
function caminho(texto, t, aberta) {
  const faz = (fazer, falha = false) => ({ fazer, falha });
  // A frase de uma rotina foi escolhida por você, então vale mais que os pedidos daqui para baixo
  const cumprimento = dia.entenderCumprimento(t), rotina = entenderRotina(t, rotinas);
  if (cumprimento) return faz(() => contarDia(cumprimento, rotina));
  if (rotina) return faz(() => contarRotina(rotina));
  if (/\bmodo (normal|padrao)\b|\b(sai|sair|desativ\w*|deslig\w*|tira\w*)\b.*\bbrut/.test(t)) return faz(() => trocarModo(false));
  if (/\bmodo brut/.test(t)) return faz(() => trocarModo(true));
  const ajuste = entenderAjuste(t);
  if (ajuste) return faz(() => cuidarDoAjuste(ajuste));
  const estilo = estilos.entenderEstilo(texto);
  if (estilo) return faz(() => cuidarDoEstilo(estilo), !!estilo.outro);
  const chrome = navegar.entenderChrome(texto, cadastro, aberta === 'cerebro');
  if (chrome) return faz(() => cuidarDoChrome(chrome), !chrome.acoes);
  if (chamar.entenderChamado(t)) return faz(() => falar(chamar.resposta('pergunta', ult.bruto), true));
  const num = t.match(/instabilidade\D*(\d{1,3})/), mais = /mais instavel|mais agitado|menos calmo/.test(t), menos = /mais calmo|menos instavel|mais estavel|se acalma/.test(t);
  if (num || mais || menos) return faz(() => {
    const v = instabilidade(num ? +num[1] : +$('#inst').value + (mais ? 20 : -20));
    return falar(v === 100 ? 'Instabilidade no máximo.' : v === 0 ? 'Totalmente calmo.' : `Instabilidade em ${v}%.`, true);
  });
  const est = t.match(/^estado (\w+)$/);
  if (est && Object.hasOwn(ES, est[1])) return faz(() => ir(est[1]));
  if (entenderSaude(t)) return faz(contarSaude);
  const deFora = entenderFora(t);
  if (deFora) return faz(() => contarFora(deFora));
  const noticia = noticiar.entenderNoticia(texto, t, aberta === 'cerebro', naPauta() > 0);
  if (noticia) return faz(() => contarNoticias(noticia, texto.trim()), !!noticia.continua); // "abre a terceira" depende da lista de agora: não serve para um atalho
  if (entenderAgenda(t)) return faz(() => { pauta = null; return contarAgenda(); }); // "a segunda" passa a ser outra coisa
  const email = entenderEmail(t);
  if (email) return faz(() => { pauta = null; return contarEmails(email); }, !email.tipo);
  const acao = entenderAcao(t, cadastro);
  if (acao && !acao.semCadastro) return faz(() => pedirAcao(acao), !acao.acao);
  if (/\b(volta|vai)\b.*\bbarra\b/.test(t)) return faz(() => window.ultron.estado('barra'));
  if (entenderArea(t, aberta)) return faz(() => { pedirArea(texto, t); });
  if (/\btela cheia\b/.test(t)) return faz(() => window.ultron.estado('cheia'));
  if (/^(ultron[ ,]*)?(some|suma|esconde|se esconde)\b/.test(t)) return faz(() => window.ultron.estado('escondido'));
  if (acao) return faz(() => pedirAcao(acao), true); // "abre X" sem cadastro: só depois de ver que não era uma área nem a tela
  return null;
}
// Dá para ligar um atalho a este pedido? Sem contar com a área aberta agora, que pode não estar lá depois.
function conheco(texto) {
  const t = semAcento(texto);
  if (corrigir.entenderCorrecao(texto) || atalhar.entenderAtalho(texto)) return false;
  const lembrete = lembrar.entenderLembrete(texto, t), preferencia = preferir.entenderPreferencia(texto, t, !!lembrete && !lembrete.falta);
  if (preferencia) return !!preferencia.lista; // guardar e esquecer dependem do que você diz na hora
  if (lembrete) return !lembrete.falta && !lembrete.passou;
  const c = caminho(texto, t, null);
  return !!c && !c.falha;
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
  cadastro = m.cadastro; rotinas = m.rotinas; voz.pronta = m.voz; mostrarSempre(m.escuta); lerAtalhos();
  voz.oferecer = m.oferecer; esperarConversa(m.conversa);
  apresentado = m.apresentado; if (m.leve !== ult.leve) vestirLeve(m.leve);
  vestirPapel(m.papel);
  corpo.classList.toggle('visivel', nome !== 'escondido');
  if (nome === 'painel') return;            // quem pediu o painel foi a própria animação, ou a lista
  tirarLista();
  if (ocupado) { limparBusca(); ir('dormindo'); } // mudou no meio da animação: ela para
  janelaMudou(nome);
  if (nome !== 'cheia') { fecharLaterais(); perguntada = null; }
  if (nome !== 'barra') { ficar(); desceuSozinha = false; } // foi para outro lugar: esquece o sumiço marcado
  if (nome === 'escondido') { avisos = []; desceuSozinha = false; if (pendente || naTela || voz.ativa) ir('dormindo'); document.activeElement.blur(); return; } // escondeu: a pergunta é cancelada, e a voz e os avisos se calam
  for (const [k, v] of [['--jx', m.x], ['--jy', m.y], ['--ml', m.largura], ['--ma', m.altura]]) if (nome === 'barra') raiz.style.setProperty(k, v + 'px');
  ult.mini = nome === 'barra';
  corpo.classList.toggle('mini', ult.mini);
  corpo.classList.toggle('cheia-tela', !ult.mini);
  trocarForma();
  setTimeout(oferecerEscuta, 1500);
  if (ult.mini) document.activeElement.blur(); else { relogio(); mostrarPC(); mostrarFora(); mostrarAgenda(); if (!apresentado && LATERAIS.every((id) => $('#' + id).hidden)) abrirInicio(); }
});

// ---- Botões, campos e teclas ----
document.querySelectorAll('.pedido').forEach((f) => { f.onsubmit = (e) => { e.preventDefault(); const c = f.querySelector('input'), t = c.value, lapis = voz.corrigindo; if (ocupado) return; c.value = ''; voz.corrigindo = null; if (lapis && lapis.campo === c && t.trim() && !corrigir.entenderCorrecao(t)) consertar(lapis.texto, t.trim()); else pedir(t); }; });
// Clicar no campo é o único jeito de a barra receber o teclado
$('#cmd-barra').addEventListener('pointerdown', () => { ficar(); desceuSozinha = false; if (ult.mini) window.ultron.teclado(); });
document.querySelectorAll('.ouvir').forEach((b) => { b.onclick = cliqueNoMicrofone; });
$('.sempre').onclick = () => { if (!ocupado) cuidarDaEscuta({ ligar: !voz.sempre }); };
document.querySelectorAll('.corrigir').forEach((b) => { b.onclick = cliqueNoLapis; });
$('#trocar').onclick = () => window.ultron.estado('cheia');
$('#tela').onclick = () => window.ultron.estado('barra');
document.querySelectorAll('.esconder').forEach((b) => { b.onclick = () => window.ultron.estado('escondido'); });
$('#bruto').onclick = () => { if (!ocupado) trocarModo(!ult.bruto); };
document.querySelectorAll('.bt.nao').forEach((b) => { b.onclick = () => responder(false); });
document.querySelectorAll('.bt.sim').forEach((b) => { b.onclick = () => responder(true); });
$('#inst').oninput = (e) => instabilidade(+e.target.value);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && voz.ativa && !pendente) { ir('dormindo'); return; }
  if (janela !== 'cheia') return;
  if (e.key === 'Escape') { if (pendente) responder(false); else if (area) fecharArea(); else window.ultron.estado('barra'); return; }
  if ((e.target.tagName === 'INPUT' && e.target.type === 'text') || e.ctrlKey || e.altKey || e.metaKey) return;
  const tecla = e.key.toLowerCase(), k = { c: 'cerebro', e: 'escritorio', d: 'dashboard' }[tecla];
  if (tecla === 'f') window.ultron.estado('barra'); else if (k) alternarArea(k);
});

// ---- Relógio e medidas do PC ----
// Nome na tela e nome da medida no saude.js. A temperatura é a única sem barrinha.
const PC = [['Processador', 'processador'], ['Memória', 'memoria'], ['Placa de vídeo', 'placa'], ['Memória de vídeo', 'memoriaPlaca'], ['Disco', 'disco'], ['Temperatura da placa', 'temperatura']];
$('#pc').innerHTML = PC.map(([nome, k]) => `<div class="med">${nome}<b>—</b>${k === 'temperatura' ? '' : '<i></i>'}</div>`).join('');
async function mostrarPC() {
  if (janela !== 'cheia' || area) return; // com uma área por cima, o painel não aparece
  const m = await lerPC();
  document.querySelectorAll('#pc .med').forEach((linha, i) => {
    const k = PC[i][1], v = m ? m[k] : null;
    linha.querySelector('b').textContent = v === null ? '—' : v + (k === 'temperatura' ? ' °C' : '%');
    linha.querySelector('i')?.style.setProperty('--v', (v ?? 0) + '%');
  });
}

// ---- Painéis de clima e notícias. Tudo entra com textContent: manchete nunca vira HTML ----
function escreverFora(d) {
  const c = d && d.clima;
  if (c) $('#cidade').textContent = c.cidade;
  $('#clima-hora').textContent = c && c.velho ? quandoFoi(c.quando) : '';
  $('#graus').textContent = c ? c.temperatura + '°' : '—';
  $('#ceu').textContent = c ? c.descricao : 'Sem dados ainda';
  $('#faixa').textContent = c && c.maxima !== null && c.minima !== null ? `Máx. ${c.maxima}°, mín. ${c.minima}°` : '';
  escreverNoticias(d);
}
const NO_PAINEL_NOTICIAS = 4; // o que cabe na coluna; embaixo da barra vão todas
function escreverNoticias(d) {
  d = perguntada || d; // a renovação do painel não apaga o que você perguntou
  const noticias = d ? d.noticias.slice(0, NO_PAINEL_NOTICIAS) : [];
  $('#noticias-titulo').textContent = perguntada ? perguntada.titulo : 'Notícias';
  $('#noticias-hora').textContent = d && d.noticiasDe ? quandoFoi(d.noticiasDe) : '';
  const lista = $('#noticias');
  if (lista.dataset.links === noticias.map((n) => n.link).join(' ')) return; // nada novo: não tira o foco de quem está nela
  lista.dataset.links = noticias.map((n) => n.link).join(' ');
  lista.replaceChildren(...noticias.map((n) => {
    const b = document.createElement('button'), titulo = document.createElement('span'), pe = document.createElement('small');
    b.type = 'button'; b.className = 'item noticia'; b.title = n.titulo;
    titulo.textContent = n.titulo;
    pe.textContent = peDaNoticia(n);
    b.append(titulo, pe);
    b.onclick = () => window.ultron.abrirNoticia(n.link);
    return b;
  }));
  if (!noticias.length) lista.textContent = '—';
}
async function mostrarFora() { if (janela === 'cheia' && !area) escreverFora(await lerFora()); }

// ---- Painel "Hoje": compromissos e lembretes, três por vez. O resto só é contado, para a coluna caber na tela ----
const NO_PAINEL = 3;
function escreverAgenda(a, l) {
  const agora = Date.now(), eventos = a && a.eventos ? aindaVale(a.eventos, agora) : [];
  const doDia = l && l.itens ? lembrar.abertosHoje(l.itens, agora).map((i) => ({ titulo: i.texto, inicio: i.quando, lembrete: true })) : [];
  const restam = [...eventos, ...doDia].sort((x, y) => !!y.diaTodo - !!x.diaTodo || x.inicio - y.inicio), sobra = restam.length - NO_PAINEL;
  $('#agenda-hora').textContent = l && l.conflito ? 'nota com conflito' : a && a.velho ? quandoFoi(a.quando) : sobra > 0 ? `mais ${sobra}` : '';
  // Com hora marcada tem preferência: avisos de dia todo e lembretes atrasados não podem esconder uma reunião
  const peso = (e) => (e.diaTodo ? 2 : e.lembrete && e.inicio <= agora ? 1 : 0);
  const cabem = new Set([...restam].sort((x, y) => peso(x) - peso(y)).slice(0, NO_PAINEL));
  const linhas = restam.filter((e) => cabem.has(e)).map((e) => {
    const linha = document.createElement('div'), hora = document.createElement('time'), titulo = document.createElement('span');
    linha.className = e.lembrete ? 'item lembrete' : 'item'; linha.title = e.lembrete ? `Lembrete: ${e.titulo}` : e.titulo;
    hora.textContent = e.diaTodo ? 'dia todo' : new Date(e.inicio).toDateString() === new Date(agora).toDateString() ? quandoFoi(e.inicio) : 'segue'; // segue: começou ontem
    titulo.textContent = e.titulo; // nunca vira HTML
    linha.append(hora, titulo);
    return linha;
  });
  if (linhas.length) $('#agenda').replaceChildren(...linhas);
  else $('#agenda').textContent = !a || (a.configurada && !a.eventos) ? 'Sem dados ainda' : !a.configurada ? 'Falta ligar no config.json' : a.eventos.length ? 'Nada mais por hoje' : 'Nada marcado';
}
async function mostrarAgenda() { if (janela === 'cheia' && !area) escreverAgenda(...await Promise.all([lerAgenda(), lerLembretes()])); }

function relogio() {
  if (janela !== 'cheia') return;
  const d = new Date(), t = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#hora').textContent = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  $('#data').textContent = t[0].toUpperCase() + t.slice(1);
}
setInterval(relogio, 2000);
setInterval(mostrarPC, 3000);
setInterval(mostrarFora, 60000); // só pergunta; o processo principal decide se já é hora de buscar
setInterval(mostrarAgenda, 60000);

// ---- Começo ----
ult.bruto = guardado('ultron-modo') === 'bruto';
const inicial = guardado('ultron-instabilidade');
instabilidade(inicial !== null && Number.isFinite(+inicial) ? +inicial : 57);
vestir(); envidracar(); ir('dormindo'); trocarForma();
requestAnimationFrame(quadro);
