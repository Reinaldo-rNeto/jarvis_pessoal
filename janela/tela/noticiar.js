/*
  Noticiar: entende as perguntas sobre notícias e monta a resposta. Não busca nada; quem busca é o noticias_clima.js.

  O que dá para pedir:
    "quais as notícias?"                       as principais: Brasil, mundo, tecnologia e jogos
    "notícias de economia", "o que aconteceu no mundo hoje?"       um dos temas da lista TEMAS
    "tem notícia sobre eclipse?", "notícias do Sport"              qualquer outro assunto, no Google Notícias

  O que entenderNoticia devolve:
    { geral: true }       as principais
    { tema }              um tema com sites próprios; o nome é o mesmo da lista TEMAS do noticias_clima.js
    { assunto }           o que procurar no Google Notícias, com os acentos do jeito que você escreveu
    { outroDia: true }    pediu as de ontem ou de outra data
    null                  não era sobre notícias

  fraseDasNoticias é a frase da tela, que precisa caber na barra; falaDasNoticias, a que a voz lê, com as primeiras manchetes.
  Como testar:  npm test

  Perguntas rápidas:
  - O assunto sai do PC? Sim, vai para o Google Notícias, como numa pesquisa. Um tema da lista não manda nada do que você disse.
  - "Notícias do meu pai" vai para o Google? Não. Com "meu" ou "minha", o pedido não é tratado como notícia.
  - "Pesquisa notícias de X" faz o quê? Abre a pesquisa no Chrome (ver navegar.js). "Procura" e "busca" respondem aqui.
  - A IA resume as notícias? Não. Ele lê as manchetes como os sites escreveram, sem inventar nada em cima.
*/
'use strict';
const noticiar = (() => {
  const { quandoFoi: hora } = typeof module !== 'undefined' ? require('./entender') : { quandoFoi };
  const LIDAS = 3; // manchetes que a voz lê; a lista mostra todas
  const MAXIMO = 80; // letras de um assunto

  // Nome na tela e os jeitos de falar, sem acento
  const TEMAS = {
    brasil: ['Brasil', 'brasil|pais|nacional|nacionais|brasileiras?'],
    mundo: ['Mundo', 'mundo|mundial|mundiais|internacional|internacionais|exterior'],
    economia: ['Economia', 'economia|economicas?|financas|mercado financeiro'],
    tecnologia: ['Tecnologia', 'tecnologia|tecnologicas?|tech'],
    ciencia: ['Ciência', 'ciencias?|cientificas?'],
    esportes: ['Esportes', 'esportes?|esportivas?|futebol'],
    jogos: ['Jogos', 'jogos?|games?|video ?games?'],
    pernambuco: ['Pernambuco', 'pernambuco|pernambucanas?|pe'],
  };
  const temaDe = (s) => Object.keys(TEMAS).find((k) => new RegExp(`^(?:${TEMAS[k][1]})$`).test(s)) || null;

  const VERBO = '(?:quais(?: (?:sao|foram))?|qual(?: e| foi)?|(?:me )?(?:mostr[ae]|conta|conte|da|de|diz|diga|fala|fale|le|leia|ler|ve|veja|traz)|abre|tem|teve|ha|(?:eu )?quero(?: (?:ver|saber|ouvir))?|procur\\w*|busc\\w*)';
  const PEDE = new RegExp(`^(?:${VERBO} )?(?:(?:as|os|a|alguma|algumas|umas|uma) )?(?:(?:ultimas?|principais|novas?) )?(?:noticias?|manchetes?)(?: (?:mais )?(?:recentes?|novas?|importantes?|principais))?(?: (.+))?$`);
  const ACONTECEU = /^o que (?:aconteceu|(?:esta|ta) acontecendo|rolou|houve)(?: de (?:novo|importante))?(?: hoje)? (?:n[oa]|em|com [oa]) (.+)$/;
  const LIGA = /^(?:d[aeo]s?|sobre|n[ao]s?|em|com|a respeito d[aeo]s?) (?:(?:o|a|os|as) )?/;
  const HOJE = /(?:^| )(?:(?:de |do )?(?:hoje|dia)|agora|d[ae]st?a semana|da semana)$/;
  const OUTRO_DIA = /(?:^| )(?:de |d[ao] )?(?:ontem|anteontem|amanha|(?:semana|mes|ano) passad[ao]|segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:-feira)?$/;
  // Pedidos de outras partes, e o que é pessoal: nada disso pode virar uma pesquisa
  const NAO_E = /\b(?:segundo cerebro|(?:second|meu) brain|dashboard|meus?|minhas?)\b|\bn[ao]s? (?:notas?|vault|google|chrome|navegador|youtube|gmail|e-?mails?|agenda)$/;

  // texto: como você escreveu. t: o mesmo, sem acento e em minúsculas. noCerebro: o segundo cérebro está aberto, e lá "procura X" é uma nota
  function entenderNoticia(texto, t, noCerebro = false) {
    t = t.replace(/^ultron[ ,]*/, '').replace(/[\s,.!?]*(?:\b(?:por favor|pra mim|para mim)\b[\s,.!?]*)*$/, '');
    if (NAO_E.test(t) || (noCerebro && /^(?:procur|busc)/.test(t))) return null;
    const aconteceu = ACONTECEU.exec(t);
    if (aconteceu) { const tema = temaDe(aconteceu[1].replace(HOJE, '')); return tema && { tema }; } // sem um tema, é conversa: vai para o cérebro
    const m = PEDE.exec(t);
    if (!m) return null;
    let resto = m[1] || '';
    if (OUTRO_DIA.test(resto)) return { outroDia: true };
    resto = resto.replace(HOJE, '').replace(/^(?:de |do )?hoje /, '').trim();
    if (!resto) return { geral: true };
    const assunto = resto.replace(LIGA, '').trim(), tema = temaDe(assunto);
    if (tema) return { tema };
    if (assunto === resto || assunto.length < 2) return null; // "notícias falsas" não diz sobre o quê
    return { assunto: comAcento(texto, assunto).slice(0, MAXIMO).trim() };
  }
  // O mesmo trecho no texto original. Se uma letra rara mudou o tamanho, fica sem os acentos.
  function comAcento(texto, trecho) {
    const o = texto.normalize('NFC'), t = o.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), i = t.lastIndexOf(trecho);
    return i < 0 || o.length !== t.length ? trecho : o.slice(i, i + trecho.length);
  }

  const encurtado = (s) => (s.length > 24 ? s.slice(0, 23).trimEnd() + '…' : s);
  const titulo = (p) => (p.tema ? TEMAS[p.tema][0] : p.assunto ? encurtado(p.assunto[0].toUpperCase() + p.assunto.slice(1)) : 'Notícias');
  // r: { noticias, noticiasDe }, como o noticias_clima.js entrega, ou null se a busca falhou
  function fraseDasNoticias(r, p, agora) {
    if (!r) return 'Não consegui buscar as notícias agora.';
    const n = r.noticias.length;
    if (!n) return p.assunto ? `Nada sobre ${encurtado(p.assunto)} nesta semana.` : 'Não consegui buscar as notícias agora.';
    if (r.noticiasDe) { const q = hora(r.noticiasDe, agora); return `Sem internet. As últimas são ${q.includes(':') ? 'das' : 'de'} ${q}.`; }
    if (p.geral) return 'As notícias estão na tela.';
    return `${titulo(p)}: ${n} ${n > 1 ? 'notícias' : 'notícia'} na tela.`;
  }
  function falaDasNoticias(r, p, agora) {
    if (!r || !r.noticias.length) return fraseDasNoticias(r, p, agora);
    const comeco = r.noticiasDe ? fraseDasNoticias(r, p, agora) : p.geral ? 'As principais.' : p.tema ? `${titulo(p)}.` : `Sobre ${p.assunto}.`;
    return [comeco, ...r.noticias.slice(0, LIDAS).map((x) => (/[.!?…]["”']?$/.test(x.titulo) ? x.titulo : x.titulo + '.'))].join('\n');
  }
  return { TEMAS, entenderNoticia, titulo, fraseDasNoticias, falaDasNoticias };
})();
if (typeof module !== 'undefined') module.exports = noticiar; // só para o teste no Node
