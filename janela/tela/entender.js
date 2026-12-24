/*
  Entende pedidos sobre as áreas (segundo cérebro, escritório e dashboard), as ações no PC, a saúde do PC, o clima, as notícias, a agenda e os e-mails.

  O que faz: recebe a frase sem acento e em minúsculas, mais a área aberta agora, e diz o que fazer.
  Não mexe na tela; por isso dá para testar sem abrir a janela (npm test).

  O que entenderArea devolve:
    { area, procurar, vista, expediente, diz, continua }   abrir ou comandar essa área
    { fechar: true }                                       fechar a que está aberta
    { fechada: true }                                      pediram para fechar algo que já está fechado
    null                                                   não era com as áreas

  O que entenderAcao devolve (lista: o que está cadastrado no config.json, só nomes e apelidos):
    { acao, parametros }    o pedido, pronto para o processo principal conferir
    { duvida: [nomes] }     mais de um cadastro atende por esse nome
    { semCadastro: nome }   pediram para abrir algo que não está cadastrado
    { recusa: true }        desligar ou reiniciar, que ele não faz
    null                    não era uma ação

  entenderSaude diz se perguntaram como está o PC; fraseDaSaude monta a resposta com as medidas do saude.js.
  entenderFora diz se perguntaram do tempo ('clima'), da chuva ('chuva') ou das notícias ('noticias'); fraseDoClima e
  fraseDaChuva respondem com os dados do noticias_clima.js.
  entenderAgenda diz se perguntaram dos compromissos de hoje; fraseDaAgenda responde com os dados do agenda.js.
  entenderEmail diz quais e-mails ler: { tipo: 'importantes' | 'hoje' }, { tipo: 'de', nome }, { outro: true } (período que ele não
  lê), { recusa: true } (enviar ou apagar) ou null. fraseDosEmails é a frase da tela; falaDosEmails, a que a voz lê.
  entenderRotina devolve o id da rotina chamada pela frase cadastrada, ou null.

  Perguntas rápidas:
  - Que frase chama uma rotina? A cadastrada ou o nome dela, inteira. "Sai do modo estudo" não chama o "modo estudo".
  - "dashboard do second brain" abre qual? O dashboard, falando do Second Brain. Por isso ele é testado primeiro.
  - Quem entende o assunto do dashboard? A própria página dele, que recebe a frase inteira.
  - Entender errado é perigoso? Não. Aqui só sai um nome de ação; quem confere e decide é o acoes.js.
  - Quando a resposta vira "Atenção"? Nos limites da lista LIMITES, mais abaixo.
*/
'use strict';
const PEDE = {
  dashboard: /\b(dash|dashboards?|deshboard|desh ?board|indicadores|kpis?|relatorios?|metricas)\b|\bpaine(l|is) (do|da|de|dos|das|sobre|geral)\b|\b(como (esta|estao|anda|andam|vai|vao)|numeros (do|da|dos|das)) .*\b(projetos?|trabalho|semana|mes)\b/,
  // com o dashboard aberto, basta "e o missões?" ou "da semana"
  assunto: /^(?:ultron[ ,]*)?(?:e |agora )?(?:(?:saude|atividades?|historico)\b.*|(?:o|a|os|as|do|da|dos|das|no|na) .{2,40}|.*\b(?:semana|mes|trimestre|7 dias|30 dias|90 dias)\b.*)$/,
  outraCoisa: /\b(abre|abra|abrir|segundo|second|escritorio|predio)\b/,
  cerebro: /\b(second|secon|sekond|segundo|meu)[ -]?(brain|brein|brei|cerebro)\b|\bgalaxia\b/,
  escritorio: /\bescritorio\b|\b(meus?|os|teus?|seus?) (agentes|funcionarios)\b|\b(equipe|predio|claudinho)\b/,
  fechar: /\b(fech\w*|volt\w*|sai|sair|escond\w*|tir[ae]\w*)\b/,
  folga: /\bfolga\b|\bdescans/,
  trabalho: /\btrabalh/,
  mandar: /\b(manda\w*|bota\w*|bote|coloca\w*|coloque|poe|ponha|chama\w*|chame|faz|faca|volt\w*)\b/,
  procurar: /\b(?:procur\w*|busc\w*|ach[ae]\w*|encontr\w*|(?:mostr\w*|abr\w*) a nota)\s+(.+)/,
};

function entenderArea(t, aberta) {
  if (PEDE.dashboard.test(t)) {
    if (/\b(fech\w*|sai|sair|escond\w*)\b/.test(t)) return aberta === 'dashboard' ? { fechar: true } : { fechada: true };
    return { area: 'dashboard' };
  }
  if (aberta === 'dashboard' && PEDE.assunto.test(t) && !PEDE.outraCoisa.test(t)) return { area: 'dashboard', continua: true };

  const cerebro = PEDE.cerebro.test(t), escritorio = PEDE.escritorio.test(t);
  if (!cerebro && !escritorio && !aberta) return null;
  if (PEDE.fechar.test(t) && !PEDE.folga.test(t) && !PEDE.trabalho.test(t)) return aberta ? { fechar: true } : { fechada: true };

  if (escritorio || (aberta === 'escritorio' && !cerebro)) {
    if (PEDE.folga.test(t)) return { area: 'escritorio', expediente: 'nao', diz: 'Folga dada. Eles agradecem.' };
    if (PEDE.trabalho.test(t) && PEDE.mandar.test(t)) return { area: 'escritorio', expediente: 'sim', diz: 'Todo mundo pra mesa.' };
    if (/\bpredio\b/.test(t)) return { area: 'escritorio', vista: 'predio', diz: 'O prédio inteiro.' };
    return escritorio ? { area: 'escritorio', vista: 'sala' } : null;
  }

  const p = t.match(PEDE.procurar);
  if (p) { // tira o nome da área e as palavras de ligação; sobra o que é para procurar
    const q = p[1].replace(PEDE.cerebro, ' ').replace(/^(?:(?:a|uma|as|notas?|por|sobre|de|do|da)\s+)+/, '').replace(/[\s,.]*(?:\b(?:no|na|nas|do|ao|pra|mim|por favor|ultron)\b[\s,.]*)+$/, '').trim();
    if (q) return { area: 'cerebro', procurar: q };
  }
  return cerebro ? { area: 'cerebro' } : null;
}

// Frases inteiras, do começo ao fim, para não pegar pedido que só cita a palavra ("procura print no segundo cérebro")
const FRASES_DE_ACAO = [
  ['volume_aumentar', /^(aument|sob)\w* (o )?(volume|som)$/],
  ['volume_baixar', /^(abaix|baix|diminu|reduz)\w* (o )?(volume|som)$/],
  ['volume_silenciar', /^((silenci\w*|mut(a|e|ar))( o (som|volume|pc))?|(tir|deslig|cort)\w* o (som|volume))$/],
  ['midia_tocar', /^(play|(toc|continu|despaus)\w* (a |o )?(musica|som|video))$/],
  ['midia_pausar', /^(paus\w*( (a |o )?(musica|som|video))?|para (a |o )?(musica|som|video))$/],
  ['midia_proxima', /^((proxim[ao]|pul(a|e|ar)( (a|essa|esta))?)( (musica|faixa))?|passa\w* (a|de|essa) (musica|faixa))$/],
  ['midia_anterior', /^((musica|faixa) anterior|volt\w* (a |uma )?(musica|faixa)( anterior)?)$/],
  ['tirar_print', /^((tir|faz|bat)\w* )?(um |uma |o )?(print|captura|screenshot)( (da|de) tela)?$/],
  ['bloquear_tela', /^bloque\w* (a |o )?(tela|pc|computador|notebook)$/],
  ['suspender', /^suspend\w*( o (pc|computador|notebook))?$/],
];
const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
// Tira o "ultron" do começo e as gentilezas do fim
const limparPedido = (t) => t.replace(/^ultron[ ,]*/, '').replace(/[\s,.!?]*(?:\b(?:por favor|pra mim|para mim|agora)\b[\s,.!?]*)*$/, '');
const ARTIGO = { programa: 'o programa', pasta: 'a pasta', site: 'o site' };

function entenderAcao(t, lista) {
  if (/\b(deslig\w*|reinici\w*)\b.*\b(pc|computador|maquina|notebook)\b/.test(t)) return { recusa: true };
  t = limparPedido(t);
  if (!t) return null;
  const v = t.match(/^(?:(?:coloc|bot|poe|deix|defin|aument|sob|abaix|baix|diminu)\w* )?(?:o )?(?:volume|som)\D{0,12}?(\d{1,4}) ?%?$/);
  if (v) return { acao: 'volume_definir', parametros: { nivel: +v[1] } };
  const simples = FRASES_DE_ACAO.find(([, frase]) => frase.test(t));
  if (simples) return { acao: simples[0], parametros: {} };

  // Abrir e fechar: o que vem depois do verbo precisa ser exatamente um nome ou apelido cadastrado
  const m = t.match(/^(?:(abr[aei]\w*|inici[ae]\w*)|(?:fech|encerr)\w*)\s+(.+)$/), fechar = !!m && !m[1];
  let alvo = (m ? m[2] : t).replace(/^(?:o|a|os|as|um|uma)\s+/, ''), tipo = fechar ? 'programa' : null;
  const comTipo = alvo.match(/^(programa|aplicativo|app|pasta|site)\s+(?:(?:do|da|de|dos|das)\s+)?(.+)$/);
  if (comTipo) { tipo = fechar ? tipo : { aplicativo: 'programa', app: 'programa' }[comTipo[1]] || comTipo[1]; alvo = comTipo[2]; }
  const achados = lista.filter((i) => (!tipo || i.tipo === tipo) && [i.id, i.nome, ...i.apelidos].some((n) => semAcento(n) === alvo));
  if (achados.length > 1) {
    const nomes = achados.map((i) => i.nome), repetido = new Set(nomes).size < nomes.length;
    return { duvida: repetido ? achados.map((i) => `${ARTIGO[i.tipo]} ${i.nome}`) : nomes };
  }
  if (achados.length) return { acao: (fechar ? 'fechar_' : 'abrir_') + achados[0].tipo, parametros: { [achados[0].tipo]: achados[0].id } };
  return m && !fechar ? { semCadastro: alvo } : null; // "fecha" sem cadastro pode ser com uma área
}

// ---- Rotinas. lista: [{ id, nome, frases }], sem os passos ----
const fraseDeRotina = (s) => limparPedido(semAcento(s)); // a mesma limpeza no cadastro e no pedido
function entenderRotina(t, lista) {
  t = limparPedido(t);
  const semVerbo = t.replace(/^(?:rod|ativ|lig|inici|comec)\w* (?:[oa] )?(?:rotina )?(?:d[eoa] )?/, '');
  return (t && lista.find((r) => [r.nome, ...r.frases].map(fraseDeRotina).some((f) => f === t || f === semVerbo))?.id) || null;
}

// ---- Saúde do PC ----
const PERGUNTA_DO_PC = /^(?:como (?:esta|ta|anda|vai) )?(?:(?:o|a) )?(?:saude d[oa] )?(?:(?:meu|minha|este|esse) )?(?:pc|computador|notebook|maquina)$/;
function entenderSaude(t) {
  t = t.replace(/^ultron[ ,]*/, '').replace(/[\s,.!?]+$/, '');
  return /^(como|a saude|saude) /.test(t) && PERGUNTA_DO_PC.test(t);
}

// A partir daqui a resposta avisa, na ordem do que é mais urgente. Placa de vídeo cheia não entra: em jogo, é o normal.
const LIMITES = [
  ['temperatura', 85, (v) => `placa a ${v} °C`],
  ['memoria', 90, (v) => `memória ${v}%`],
  ['disco', 90, (v) => `disco ${v}%`],
  ['processador', 90, (v) => `processador ${v}%`],
];
// A frase precisa caber na barra: no máximo dois avisos, e o resto só contado. O painel mostra tudo.
function fraseDaSaude(m) {
  if (!m || m.processador === null || m.memoria === null) return 'Não consegui medir o PC agora.';
  const avisos = LIMITES.filter(([k, limite]) => m[k] !== null && m[k] >= limite).map(([k, , frase]) => frase(m[k]));
  if (!avisos.length) return `Tudo bem. Processador ${m.processador}%, memória ${m.memoria}%.`;
  return `Atenção: ${avisos.slice(0, 2).join(', ')}${avisos.length > 2 ? ` e mais ${avisos.length - 2}` : ''}.`;
}

// ---- Clima e notícias. Frases inteiras, para não pegar "procura notícias no segundo cérebro" ----
const PERGUNTA_DE_FORA = [
  ['clima', /^(?:(?:como (?:esta|ta|anda|vai) )?o (?:tempo|clima)|clima|(?:qual (?:e )?)?a (?:temperatura|previsao)(?: do tempo)?|temperatura|previsao(?: do tempo)?|quantos graus(?: (?:esta|ta))?(?: fazendo)?)(?: hoje| agora| la fora)*$/],
  ['chuva', /^(?:sera que )?(?:vai chover|(?:esta|ta) chovendo)(?: hoje| agora| la fora)*$/],
  ['noticias', /^(?:(?:quais(?: sao)?|mostra|me mostra|ve|abre) )?(?:as )?(?:ultimas )?(?:noticias|manchetes)(?: de hoje| do dia)?$/],
];
function entenderFora(t) {
  t = t.replace(/^ultron[ ,]*/, '').replace(/[\s,.!?]+$/, '');
  return PERGUNTA_DE_FORA.find(([, frase]) => frase.test(t))?.[0] ?? null;
}

// "14:05" se foi hoje; "22/12" se foi em outro dia
function quandoFoi(ms, agora = Date.now()) {
  const d = new Date(ms), hoje = d.toDateString() === new Date(agora).toDateString();
  return hoje ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}
const SEM_PREVISAO = 'Não consegui ver a previsão agora.';
function fraseDoClima(c, agora) {
  if (!c) return SEM_PREVISAO;
  if (c.velho) { const q = quandoFoi(c.quando, agora); return `Sem internet. ${q.includes(':') ? 'Às' : 'Em'} ${q} fazia ${c.temperatura} °C.`; }
  const agoraFaz = c.descricao ? `${c.temperatura} °C, ${c.descricao.toLowerCase()}.` : `Faz ${c.temperatura} °C.`;
  return agoraFaz + (c.maxima === null ? '' : ` Máx. ${c.maxima} °C.`);
}
function fraseDaChuva(c, agora) {
  if (!c) return SEM_PREVISAO;
  if (c.velho) return 'Sem internet, não sei dizer se vai chover.';
  if (c.chovendo) return 'Está chovendo agora.';
  if (c.chuva === null) return SEM_PREVISAO;
  return `${c.chuva >= 60 ? 'É provável' : c.chuva >= 30 ? 'Talvez' : 'Acho que não'}: ${c.chuva}% nas próximas 12 horas.`;
}

// ---- Agenda. Só hoje: "o que tenho amanhã" ainda não é com ele ----
const PERGUNTA_DA_AGENDA = /^(?:o que (?:eu )?(?:tenho|tem)(?: na agenda)?(?: (?:pra|para))?(?: hoje)|(?:(?:como (?:esta|ta)|qual(?: e)?|mostra|me mostra|ve) )?(?:a )?(?:minha )?agenda(?: (?:de|do|pra|para))?(?: hoje| dia)?|(?:quais(?: sao)? )?(?:os )?(?:meus )?compromissos(?: de)?(?: hoje)?|(?:eu )?tenho (?:algum compromisso|alguma reuniao|reuniao|compromisso)(?: hoje)?|qual(?: e)? (?:o |a )?(?:meu |minha )?(?:proximo compromisso|proximo evento|proxima reuniao))$/;
const entenderAgenda = (t) => PERGUNTA_DA_AGENDA.test(t.replace(/^ultron[ ,]*/, '').replace(/[\s,.!?]+$/, ''));
const aindaVale = (eventos, agora) => eventos.filter((e) => e.fim > agora || e.inicio > agora); // tira o que já acabou
const encurtar = (t, max) => (t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t);
// A frase precisa caber na barra: só o próximo, com o título encurtado. O painel mostra os outros.
function fraseDaAgenda(a, agora = Date.now()) {
  if (a && !a.configurada) return 'Falta ligar a agenda no config.json.';
  if (!a || !a.eventos) return 'Não consegui ler a agenda agora.';
  const restam = aindaVale(a.eventos, agora), semNet = a.velho ? 'Sem internet. ' : '';
  if (!restam.length) return `${semNet}Nada ${a.eventos.length ? 'mais ' : ''}na agenda hoje.`;
  // O próximo com hora vale mais que um aviso de dia todo; o que já começou só aparece se não houver outro
  const e = restam.find((x) => !x.diaTodo && x.inicio > agora) || restam.find((x) => !x.diaTodo) || restam[0];
  const hora = e.diaTodo ? 'Dia todo' : e.inicio > agora ? quandoFoi(e.inicio, agora) : 'Agora', inicio = semNet + (restam.length > 1 ? `${restam.length} hoje. ` : '');
  return `${inicio}${hora}: ${encurtar(e.titulo, 36 - inicio.length)}.`.replace('….', '…');
}

// ---- E-mails. Só leitura: os importantes por ler, os de hoje por ler, ou os últimos de alguém ----
const EMAIL = '(?:e-?mails?|gmail)', MEUS = '(?:(?:os|o|as|a|meus|meu|algum|alguns|novos|novo|ultimos|ultimo) )*';
const PEDE_EMAIL = new RegExp(`^(?:(?:me )?(?:le|leia|ler|ve|veja|ver|mostr[ae]|cont[ae]|confere|checa|olha|quais(?: sao)?|qual(?: e)?|(?:eu )?tenho|tem|chegou|chegaram) )?${MEUS}(?:mais )?${EMAIL}(?: (.+))?$`);
const NA_CAIXA = new RegExp(`^(?:o que (?:tem|chegou)|(?:tem|chegou) (?:algo|alguma coisa)(?: novo| nova)?) (?:de novo )?n[oa] (?:meu |minha )?${EMAIL}( (?:de )?hoje)?$`);
const MANDOU = new RegExp(`^(?:o |a )?(.+?) (?:me )?mandou ${MEUS}${EMAIL}( hoje)?$`);
const MUDA_EMAIL = new RegExp(`^(?:(?:apag|delet|exclu|respond|envi|encaminh|arquiv)\\w*|mand(?:a|e|ar)) .*\\b${EMAIL}\\b`);
const OUTRO_DIA = /^(?:d[aeo] )?(?:ontem|anteontem|amanha|semana|mes|ano|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/;
const pessoaDe = (s) => { const nome = s.replace(/^(?:o|a) /, ''); return nome.split(' ').length <= 4 && !/ (?:para|pra|pro|sobre|com) /.test(nome) ? { tipo: 'de', nome } : null; };
function entenderEmail(t) {
  t = limparPedido(t);
  if (MUDA_EMAIL.test(t)) return { recusa: true };
  const caixa = t.match(NA_CAIXA), mandou = t.match(MANDOU);
  if (caixa) return { tipo: caixa[1] ? 'hoje' : 'importantes' };
  if (mandou) return mandou[1] === 'alguem' ? { tipo: mandou[2] ? 'hoje' : 'importantes' } : pessoaDe(mandou[1]);
  const m = t.match(PEDE_EMAIL);
  if (!m) return null;
  const resto = m[1] || '';
  if (/^(?:(?:mais )?importantes?|novos?|por ler|nao lidos?)?$/.test(resto)) return { tipo: 'importantes' };
  if (/^(?:(?:novos?|que (?:chegou|chegaram)) )?(?:de )?hoje$/.test(resto)) return { tipo: 'hoje' };
  if (OUTRO_DIA.test(resto)) return { outro: true };
  const de = resto.match(/^d[aeo] (.+)$/), que = resto.match(/^que (.+) (?:me )?mandou$/);
  return de || que ? pessoaDe((de || que)[1]) : null;
}
const comMaiuscula = (nome) => nome.replace(/(^| )(\p{L})/gu, (_, antes, letra) => antes + letra.toUpperCase());
function quantosEmails({ emails }, { tipo, nome }) {
  const n = emails.length, s = n > 1 ? 's' : '';
  return `${n} e-mail${s} ${tipo === 'importantes' ? `importante${s}` : tipo === 'hoje' ? 'de hoje' : `de ${encurtar(comMaiuscula(nome), 18)}`}`;
}
// A frase precisa caber na barra. Remetente, assunto e resumo ficam no painel.
function fraseDosEmails(r, pedido) {
  if (!r) return 'Não consegui ler o Gmail agora.';
  if (r.erro) return r.erro;
  if (!r.emails.length) return pedido.tipo === 'de' ? `Não achei e-mail de ${encurtar(comMaiuscula(pedido.nome), 18)}.` : `Nenhum e-mail ${pedido.tipo === 'hoje' ? 'de hoje' : 'importante'} por ler.`;
  return r.mais ? `Mais de ${r.emails.length}. Os últimos estão na tela.` : `${quantosEmails(r, pedido)}, na tela.`;
}
// A voz lê quem mandou e o resumo. Sem o resumo, lê o assunto: o começo cru de um e-mail é ruim de ouvir.
function falaDosEmails(r, pedido) {
  if (!r || r.erro || !r.emails.length) return fraseDosEmails(r, pedido);
  const linhas = r.emails.map((e) => `De ${e.nome}: ${(e.resumido ? e.frase : e.assunto).replaceAll('[link]', 'um link').replace(/[.\s]+$/, '')}.`);
  return [`${r.mais ? `Os últimos ${r.emails.length} e-mails` : quantosEmails(r, pedido)}.`, ...linhas].join('\n');
}

// ---- "Ouvindo sempre" e os erros do nome. Recebe a frase sem acento e em minúsculas ----
function entenderEscuta(t) {
  t = t.replace(/^(?:nao[ ,]+)?ultron[ ,]*/, '').replace(/[\s,.!?]+$/, '');
  if (/^(?:mas )?(?:eu )?nao (?:te |lhe )?(?:chamei|estava falando com voce|falei com voce)(?: voce| nao)?$/.test(t)) return { errou: 'falsos' };
  if (/^(?:eu )?(?:te )?chamei(?: voce)? e (?:voce |tu )?nao (?:me )?(?:ouviu|escutou|respondeu|atendeu|veio)$|^(?:voce )?nao me (?:ouviu|escutou)$/.test(t)) return { errou: 'perdidos' };
  if (/^(?:(?:para|pare|deixa) de (?:me )?(?:ouvir|escutar)|(?:desliga|desligar|desative|desativa|tira) (?:o |a )?(?:ouvindo sempre|ouvir sempre|escuta))$/.test(t)) return { ligar: false };
  if (/^(?:(?:liga|ligar|ativa|ative) (?:o |a )?(?:ouvindo sempre|ouvir sempre|escuta)|(?:fica |fique )?(?:me )?(?:ouvindo|escutando) sempre)$/.test(t)) return { ligar: true };
  return null;
}

if (typeof module !== 'undefined') module.exports = { entenderEscuta, entenderArea, entenderAcao, entenderRotina, fraseDeRotina, entenderSaude, fraseDaSaude, entenderFora, fraseDoClima, fraseDaChuva, quandoFoi, entenderAgenda, aindaVale, fraseDaAgenda, entenderEmail, fraseDosEmails, falaDosEmails }; // só para o teste no Node
