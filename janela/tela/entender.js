/*
  Entende pedidos sobre as áreas: segundo cérebro, escritório e dashboard.

  O que faz: recebe a frase sem acento e em minúsculas, mais a área aberta agora, e diz o que fazer.
  Não mexe na tela; por isso dá para testar sem abrir a janela (npm test).

  O que devolve:
    { area, procurar, vista, expediente, diz, continua }   abrir ou comandar essa área
    { fechar: true }                                       fechar a que está aberta
    { fechada: true }                                      pediram para fechar algo que já está fechado
    null                                                   não era com as áreas

  Perguntas rápidas:
  - "dashboard do second brain" abre qual? O dashboard, falando do Second Brain. Por isso ele é testado primeiro.
  - Quem entende o assunto do dashboard? A própria página dele, que recebe a frase inteira.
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

if (typeof module !== 'undefined') module.exports = { entenderArea }; // só para o teste no Node
