/*
  Noticiar: entende as perguntas sobre notícias e monta a resposta. Não busca nada; quem busca é o noticias_clima.js.

  O que dá para pedir:
    "quais as notícias?"                       as principais: Brasil, mundo, tecnologia e jogos
    "notícias de economia", "o que aconteceu no mundo hoje?"       um dos temas da lista TEMAS
    "tem notícia sobre eclipse?", "notícias do Sport"              qualquer outro assunto, no Google Notícias
    "o que houve com a Nvidia?", "tem novidade do GTA 6?", "por que a Nvidia caiu?", "quem ganhou o jogo do Sport?"
                                               uma pergunta: a IA responde em 2 ou 3 frases, só com as manchetes achadas
    "me explica essa notícia", "e a segunda?", "quem publicou?", "abre a terceira"       sobre a última lista, por 10 minutos

  O que entenderNoticia devolve:
    { geral: true }       as principais
    { tema }              um tema com sites próprios; o nome é o mesmo da lista TEMAS do noticias_clima.js
    { assunto }           o que procurar no Google Notícias, com os acentos do jeito que você escreveu
    { assunto, pergunta: true }           o mesmo, mas é uma pergunta: depois de achar as manchetes, a IA responde
    { continua, n }       sobre a última lista. continua: 'explicar', 'quem' ou 'abrir'. n: 1 é a primeira, -1 a última, null a última citada
    { outroDia: true }    pediu as de ontem ou de outra data
    null                  não era sobre notícias

  fraseDasNoticias é a frase da tela, que precisa caber na barra; falaDasNoticias, a que a voz lê, com as primeiras manchetes.
  Como testar:  npm test

  Perguntas rápidas:
  - O assunto sai do PC? Sim, vai para o Google Notícias, como numa pesquisa. Um tema da lista não manda nada do que você disse.
  - "Notícias do meu pai" vai para o Google? Não. Com "meu" ou "minha", o pedido não é tratado como notícia.
  - "Pesquisa notícias de X" faz o quê? Abre a pesquisa no Chrome (ver navegar.js). "Procura" e "busca" respondem aqui.
  - A IA resume as notícias? Só se você perguntar algo sobre elas. Num pedido de lista, ele lê as manchetes como os sites escreveram.
  - "O que houve com você?" vira busca? Não. Só vira se o assunto parecer público: um nome próprio ou um da lista CONHECIDOS, e
    que não seja nome de pessoa comum nem coisa do PC. Na dúvida, a pergunta vai para o cérebro, sem busca.
  - Escrevi "nubank" em minúsculas e ele não buscou. Por quê? Sem a maiúscula, só valem os da lista CONHECIDOS. "Notícias do nubank" sempre busca.
  - E quem confere se o assunto é pessoal? O filtro do voz/privacidade.py, no main.js, antes de qualquer busca de assunto.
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

  // ---- Perguntas livres. Na dúvida, não é notícia ----
  const ARTIGO = '(?:(?:o|a|os|as) )?';
  const NOVIDADE = new RegExp(`^(?:(?:tem|teve|ha|saiu|quais(?: sao)?|qual(?: e)?|(?:me )?(?:conta|fala|diz)) )?(?:(?:alguma|algumas|mais|as|a) )?(?:ultimas? )?(?:novidades?|algo novo|alguma coisa nova) (?:d[aeo]s?|sobre|com|n[ao]s?) ${ARTIGO}(.+)$`);
  const HOUVE = new RegExp(`^(?:o )?que (?:foi que )?(?:houve|aconteceu|rolou|(?:esta|ta) acontecendo)(?: de novo)?(?: hoje)? (?:com|em|n[ao]s?) ${ARTIGO}(.+)$`);
  // Só com um verbo de acontecimento: "por que a Nvidia caiu?" é notícia, "por que a Terra gira?" não
  const PORQUE = new RegExp(`^por ?que ${ARTIGO}(.+?) ((?:caiu|cairam|subiu|subiram|despencou|disparou|fechou|demitiu|cancelou|adiou|perdeu|ganhou|venceu|anunciou|comprou|vendeu|processou|parou|saiu|foi (?:cancelad|adiad|multad|proibid|bloquead|demitid|suspens|processad)[ao])(?: .+)?)$`);
  const PLACAR = /^(?:quem (?:ganhou|venceu|perdeu|marcou|levou)|quanto (?:foi|ficou|esta|ta)|qual (?:foi |e )?o (?:placar|resultado) d[ao]|como (?:foi|ficou)) (?:[oa] )?((?:jogo|partida|classico|final|luta|corrida|eleicao) (?:d[aeo]s?|entre|com) (?:(?:o|a|os|as) )?(.+))$/;
  const ONTEM = /(?: de)? (?:ontem|hoje|agora|(?:n?ess|n?est|d?ess|d?est)[ae] semana)$/;
  const HISTORIA = /\b(?:guerras?|seculos?|imperio|revolucao|antigamente)\b|\bde \d\d$/; // passado distante é com o cérebro
  // Públicos que valem mesmo escritos em minúsculas
  const CONHECIDOS = /\b(?:nvidia|gta|petrobras|google|apple|microsoft|amazon|tesla|openai|samsung|sony|nintendo|playstation|ps[56]|xbox|iphone|bitcoin|dolar|ibovespa|enem|stf|congresso|senado|copa do mundo|sport|nautico|santa cruz|flamengo|corinthians|palmeiras|vasco|gremio|botafogo|fluminense|cruzeiro|sao paulo|selecao)\b/;
  // Conversa, coisa da casa ou do PC: a maiúscula do Whisper não faz disto uma notícia
  const COMUM = /\b(?:voces?|vc|ele|ela|eles|elas|isso|isto|aquilo|gente|mim|ultron|jarvis|terra|lua|sol|ceu|mar|arquivos?|pastas?|computador|pc|notebook|celular|tela|som|audio|microfone|camera|mouse|teclado|internet|wi-?fi|luz|energia|sistema|servidor|site|programa|aplicativo|app|projeto|codigo|deploy|banco de dados|docker|python|node|git|windows|chrome|obsidian|reuniao|trabalho|casa(?! branca)|carro)\b/;
  // Os mesmos nomes do voz/privacidade.py: um teste compara. "O que houve com o João?" é conversa.
  const NOMES = new Set(`ana maria joao jose antonio francisco carlos paulo pedro lucas luiz luis marcos gabriel rafael daniel
    marcelo bruno eduardo felipe rodrigo gustavo andre fernando fabio leonardo guilherme mateus matheus
    thiago tiago vinicius diego ricardo sergio roberto jorge renato leandro anderson alexandre caio igor
    henrique samuel davi arthur artur miguel bernardo enzo juliana fernanda patricia aline camila amanda
    bruna jessica leticia julia luciana vanessa mariana gabriela rafaela larissa beatriz carolina isabela
    isabel natalia renata adriana sandra marcia claudia simone debora priscila tatiana helena alice sofia
    laura giovanna giulia lorena emanuel emerson wellington everton cristiano`.split(/\s+/));

  // O assunto parece público? nome: o trecho, sem acento, que diz de quem é a notícia
  function publico(texto, nome) {
    if (COMUM.test(nome) || HISTORIA.test(nome) || nome.split(' ').length > 6) return false;
    if ((nome.match(/\b(?:19|20)\d\d\b/g) || []).some((ano) => +ano < new Date().getFullYear())) return false;
    if (nome.replace(/\bsao paulo\b/g, '').split(/[^a-z]+/).some((p) => NOMES.has(p))) return false;
    if (CONHECIDOS.test(nome)) return true;
    return texto !== texto.toUpperCase() && /(?:^|\s)\p{Lu}/u.test(comAcento(texto, nome)); // tudo em maiúsculas não diz nada
  }
  function entenderPergunta(texto, t) {
    t = t.replace(ONTEM, '');
    const porque = PORQUE.exec(t), placar = PLACAR.exec(t), outra = NOVIDADE.exec(t) || HOUVE.exec(t);
    const [assunto, nome] = porque ? [`${porque[1]} ${porque[2]}`, porque[1]] : placar ? [placar[1], placar[2]] : outra ? [outra[1], outra[1]] : [];
    if (!nome || HISTORIA.test(assunto) || !publico(texto, nome)) return null;
    return { assunto: comAcento(texto, assunto).slice(0, MAXIMO).trim(), pergunta: true };
  }

  // ---- Continuação: sobre a última lista ----
  const ORDEM = { primeira: 1, segunda: 2, terceira: 3, quarta: 4, quinta: 5, ultima: -1 };
  const COISA = '(?:noticia|materia|manchete)', POSICAO = `(?:${COISA} )?(${Object.keys(ORDEM).join('|')})(?: ${COISA})?`;
  const ALVO = `(?:(?:(?:sobre )?(?:a|essa|esta) |d(?:a|essa|esta) )?${POSICAO}|(?:sobre )?(?:d?essa|d?esta) ${COISA})`;
  const CONTINUA = {
    explicar: new RegExp(`^(?:(?:(?:me )?(?:explica|explique|resume|resuma|detalha|detalhe|conta|conte|fala|fale)(?: (?:mais|melhor))*|o que diz) ${ALVO}|e a ${POSICAO})$`),
    quem: new RegExp(`^(?:quem (?:publicou|noticiou|escreveu)|(?:qual (?:e )?)?a fonte)(?: (?:isso|${ALVO}))?$`),
    abrir: new RegExp(`^(?:abr[ae]|abrir) ${ALVO}$`),
  };
  // Sem uma lista na conversa, só vale se você disse "notícia": aí a resposta explica o que falta
  function entenderContinuacao(t, temLista) {
    if (!temLista && !new RegExp(`\\b${COISA}\\b`).test(t)) return null;
    for (const [continua, jeito] of Object.entries(CONTINUA)) {
      const m = jeito.exec(t);
      if (m) return { continua, n: ORDEM[m.slice(1).find(Boolean)] ?? null };
    }
    return null;
  }

  // temLista: você pediu notícias há menos de 10 minutos
  // texto: como você escreveu. t: o mesmo, sem acento e em minúsculas. noCerebro: o segundo cérebro está aberto, e lá "procura X" é uma nota
  function entenderNoticia(texto, t, noCerebro = false, temLista = false) {
    t = t.replace(/^ultron[ ,]*/, '').replace(/[\s,.!?]*(?:\b(?:por favor|pra mim|para mim)\b[\s,.!?]*)*$/, '');
    if (NAO_E.test(t) || (noCerebro && /^(?:procur|busc)/.test(t))) return null;
    const aconteceu = ACONTECEU.exec(t);
    const doTema = aconteceu && temaDe(aconteceu[1].replace(HOJE, ''));
    if (doTema) return { tema: doTema };
    const m = PEDE.exec(t);
    if (!m) return entenderContinuacao(t, temLista) || entenderPergunta(texto, t);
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
    if (r.noticiasDe) { const q = hora(r.noticiasDe, agora); return `Não consegui atualizar. As últimas são ${q.includes(':') ? 'das' : 'de'} ${q}.`; }
    if (p.geral) return 'As notícias estão na tela.';
    return `${titulo(p)}: ${n} ${n > 1 ? 'notícias' : 'notícia'} na tela.`;
  }
  function falaDasNoticias(r, p, agora) {
    if (!r || !r.noticias.length) return fraseDasNoticias(r, p, agora);
    const comeco = r.noticiasDe ? fraseDasNoticias(r, p, agora) : p.geral ? 'As principais.' : p.tema ? `${titulo(p)}.` : `Sobre ${p.assunto}.`;
    return [comeco, ...r.noticias.slice(0, LIDAS).map((x) => (/[.!?…]["”']?$/.test(x.titulo) ? x.titulo : x.titulo + '.'))].join('\n');
  }
  // motivo: o que o filtro do voz/privacidade.py achou, ou "sem filtro" se ele não respondeu
  const fraseDoFiltro = (motivo) => (motivo === 'sem filtro' ? 'Meu filtro de privacidade não respondeu. Não busquei.' : `Parece pessoal (${motivo}). Não busquei.`);
  return { TEMAS, NOMES, entenderNoticia, titulo, fraseDasNoticias, falaDasNoticias, fraseDoFiltro };
})();
if (typeof module !== 'undefined') module.exports = noticiar; // só para o teste no Node
