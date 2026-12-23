/*
  Entende os pedidos de lembrete e monta as respostas sobre eles. Não lê nem grava a nota; isso é com o lembretes.js.

  O que entenderLembrete devolve:
    { texto, quando }              pronto para anotar; "quando" em ms
    { lista: 'todos' | 'hoje' }    perguntaram quais são os lembretes
    { falta: 'quando', texto }     faltou o dia ou a hora
    { falta: 'texto' }             faltou o assunto
    { passou: true, texto }        o horário já passou
    null                           não era com os lembretes
  entenderQuando serve para a resposta à pergunta "Quando?": só aceita um horário, sem mais nada na frase.

  Como testar:  npm test

  Perguntas rápidas:
  - "Às 3" é de tarde? Sim: de 1 a 6 vale a tarde, a menos que diga "da manhã" ou "da madrugada". De 7 em diante, vale o número dito.
  - Só com o dia, que horas fica? 9h. "De manhã" também é 9h, "à tarde" é 15h e "à noite" é 20h.
  - Só com a hora, que dia fica? Hoje; se já passou, amanhã.
  - "Ligar pro cliente das 15h" vira lembrete das 15h? Não. O horário só vale no começo ou no fim da frase, e não depois de
    "de", "das", "para" e parecidos, porque aí faz parte do assunto.
  - Por que tudo dentro de uma função? As telas dividem os mesmos nomes; assim os daqui não batem com os dos outros arquivos.
*/
'use strict';
const lembrar = (() => {
  const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, meia: 30 };
  const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const SEMANA = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'], SEMANA_ESCRITA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const PERIODOS = { manha: 9, tarde: 15, noite: 20 }; // hora de quem disse só o período
  const numero = (s) => NUMEROS[s] ?? +s;

  // ---- Pedaços de frase que dizem quando. A frase chega sem acento e em minúsculas ----
  const N = `(?:\\d{1,3}|${Object.keys(NUMEROS).filter((n) => n !== 'meia').join('|')})`, MIN = `(?:meia|${N})`;
  const NO = '(?:(?:n[oa]|nest[ae]|ness[ae]|em) )?', PARTE = '(?: (?:da|de|a) (?<parte>manha|tarde|noite|madrugada))?', MES = `(?:\\d{1,2}|${MESES.join('|')})`;
  // Cada tipo entra uma vez só. A ordem importa: "em 2 horas" precisa vir antes de "2 horas".
  const PEDACOS = [
    ['daqui', `(?:daqui(?: a)?|em|dentro de) (?:(?<meiaHora>meia hora)|(?<horas>${N}) ?(?:horas?|hs?)(?:(?: e |(?<=\\dh))(?<extra>${MIN})(?: ?min(?:utos?)?)?)?|(?<n>${N}) ?(?<unidade>min(?:utos?)?|dias?|semanas?))`],
    ['dia', `${NO}(?<dia>depois de amanha|amanha|hoje|semana que vem|proxima semana)`],
    ['dia', `${NO}(?:proxim[oa] )?(?<semana>${SEMANA.join('|')})(?:[- ]feira)?(?: que vem)?`],
    ['dia', `${NO}(?:dia (?<d>\\d{1,2})(?:(?:/| de )(?<m>${MES})(?:(?:/| de )(?<a>\\d{4}|\\d{2}))?)?|(?<d2>\\d{1,2})/(?<m2>\\d{1,2})(?:/(?<a2>\\d{4}|\\d{2}))?)`],
    ['hora', `(?:as?|(?:la )?pelas|umas)? ?(?<h>\\d{1,2})(?:h(?:(?<min>\\d\\d)(?:min)?)?|:(?<min2>\\d\\d)h?| horas?(?: e (?<min3>${MIN}))?)${PARTE}`],
    ['hora', `(?:(?:as|(?:la )?pelas) (?<h2>${N})|a (?<h3>uma))(?: e (?<min4>${MIN}))?${PARTE}`],
    ['hora', `(?:(?:ao|a|o) )?(?<meio>meio[- ]dia|meia[- ]noite)(?: e (?<min5>${MIN}))?`],
    ['periodo', '(?:de|a|pela|esta) (?<periodo>manha|tarde|noite)'],
  ].map(([tipo, fonte]) => ({
    tipo,
    comeco: new RegExp(`^(?:(?:de|do|da|que|pra|para) )?${fonte}(?![a-z0-9])`),
    // No fim: depois de "de", "das" ou "para" é assunto ("relatório de amanhã"), a não ser que venha logo após a hora ("às 15h de amanhã")
    fim: new RegExp(`(?:(?<=(?:\\dh?|horas?|meia|meio[- ]dia|noite|tarde|manha) )(?:de|do|da) |(?<![a-z0-9/:])(?<!(?:^| )(?:de|do|da|dos|das|a|as|o|os|ate|pra|para|pro|em|e) ))${fonte}$`),
  }));
  const SOBRA = /^[\s,.:;!?-]+|[\s,.:;!?-]+$/g;

  // Tira da frase tudo o que diz quando. Devolve o que achou e o pedaço que sobrou, como posições na frase.
  function separar(t) {
    const partes = {};
    let de = 0, ate = t.length;
    const aparar = () => { while (de < ate && /[\s,.:;!?-]/.test(t[de])) de++; while (ate > de && /[\s,.:;!?-]/.test(t[ate - 1])) ate--; };
    aparar();
    for (let achou = true; achou;) {
      achou = false;
      for (const { tipo, comeco, fim } of PEDACOS) {
        if (partes[tipo]) continue;
        const resto = t.slice(de, ate), noComeco = comeco.exec(resto), m = noComeco || fim.exec(resto);
        if (!m) continue;
        partes[tipo] = m.groups;
        if (noComeco) de += m[0].length; else ate = de + m.index;
        aparar(); achou = true;
        break; // recomeça pela ordem da lista
      }
    }
    return { partes, de, ate };
  }

  // ---- Do que foi dito para o instante ----
  // Data de verdade ou null: 31/02 não vira 3 de março
  const data = (ano, mes, dia) => { const d = new Date(ano, mes, dia); return d.getMonth() === mes && d.getDate() === dia ? d : null; };
  function acharDia({ dia, semana, d, m, a, d2, m2, a2 }, hoje) {
    const mais = (n) => new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n);
    if (dia) return mais({ hoje: 0, amanha: 1, 'depois de amanha': 2 }[dia] ?? 7);
    if (semana) return mais((SEMANA.indexOf(semana) - hoje.getDay() + 7) % 7 || 7);
    const n = +(d ?? d2), mesDito = m ?? m2, anoDito = a ?? a2;
    if (!mesDito) { // só "dia 5": o próximo mês que tem esse dia
      for (let k = 0; k < 12; k++) { const x = new Date(hoje.getFullYear(), hoje.getMonth() + k, 1), certo = data(x.getFullYear(), x.getMonth(), n); if (certo && certo >= mais(0)) return certo; }
      return null;
    }
    const mes = MESES.includes(mesDito) ? MESES.indexOf(mesDito) : mesDito - 1;
    if (anoDito) return data(+anoDito + (anoDito.length === 2 ? 2000 : 0), mes, n);
    const esteAno = data(hoje.getFullYear(), mes, n);
    return esteAno && esteAno >= mais(0) ? esteAno : data(hoje.getFullYear() + 1, mes, n);
  }
  // Devolve [hora, minuto], ou null se não existe
  function acharHora(p, periodo) {
    const minuto = numero(p.min ?? p.min2 ?? p.min3 ?? p.min4 ?? p.min5 ?? 0), parte = p.parte ?? periodo, dita = p.h ?? p.h2 ?? p.h3;
    let hora = p.meio ? (p.meio.startsWith('meio') ? 12 : 24) : numero(dita);
    if (!p.meio) {
      if (parte === 'tarde' || parte === 'noite') { if (hora < 12) hora += 12; else if (hora === 12 && parte === 'noite') hora = 24; }
      else if (parte === 'madrugada' && hora === 12) hora = 0;
      else if (!parte && hora >= 1 && hora <= 6 && !dita.startsWith('0')) hora += 12;
    }
    return hora <= 24 && minuto <= 59 ? [hora, minuto] : null;
  }
  // Devolve { quando }, { passou: true } ou null, quando não dá para saber
  function calcular({ daqui, dia, hora, periodo }, agora) {
    const hoje = new Date(agora), noMinuto = (ms) => { const d = new Date(ms); return d.setSeconds(0, 0); };
    const pronto = (ms) => (ms > agora ? { quando: ms } : { passou: true });
    let base = null;
    if (daqui) {
      const { meiaHora, horas, extra, n, unidade } = daqui;
      const minutos = meiaHora ? 30 : horas ? numero(horas) * 60 + numero(extra ?? 0) : unidade.startsWith('min') ? numero(n) : null;
      if (minutos !== null) return pronto(noMinuto(agora + minutos * 60000));
      base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + numero(n) * (unidade.startsWith('semana') ? 7 : 1));
    } else if (dia) {
      base = acharDia(dia, hoje);
      if (!base) return null; // data que não existe
    }
    if (!base && !hora && !periodo) return null;
    const certa = hora ? acharHora(hora, periodo?.periodo) : [periodo ? PERIODOS[periodo.periodo] : 9, 0];
    if (!certa) return null;
    const em = (d, mais = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + mais, ...certa).getTime();
    if (base) return pronto(em(base));
    return { quando: em(hoje) > agora ? em(hoje) : em(hoje, 1) }; // só a hora: hoje, ou amanhã se já passou
  }

  // ---- Pedidos ----
  const CHAMOU = /^ultron[ ,]*/, GENTILEZA = /[\s,.!?]*(?:\b(?:por favor|pra mim|para mim)\b[\s,.!?]*)*$/;
  const LISTA = /^(?:(?:(?:quais(?: sao)?|mostra|me mostra|ve|lista) )?(?:os )?(?:meus )?lembretes|(?:eu )?tenho (?:algum )?lembretes?)(?: (?:abertos|pendentes))?( (?:de |pra |para )?hoje)?$/;
  const PEDE = /^(?:(?:me )?lembr(?:a|e|ar)(?:[- ]me)?|(?:(?:cria|crie|criar|anota|anote|faz|novo|coloca|bota) )?(?:um |o )?lembrete)(?![a-z0-9])/;
  const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // texto: como foi escrito. t: o mesmo, sem acento e em minúsculas. Os dois têm o mesmo tamanho, então a posição vale nos dois.
  function entenderLembrete(texto, t, agora = Date.now()) {
    let original = texto.normalize('NFC').trim();
    if (original.length !== t.length) original = t; // letra rara que muda de tamanho: fica sem os acentos
    const inicio = CHAMOU.exec(t)?.[0].length ?? 0, final = Math.max(inicio, t.search(GENTILEZA));
    const lista = LISTA.exec(t.slice(inicio, final));
    if (lista) return { lista: lista[1] ? 'hoje' : 'todos' };
    const pede = PEDE.exec(t.slice(inicio, final));
    if (!pede) return null;
    const corte = inicio + pede[0].length, { partes, de, ate } = separar(t.slice(corte, final));
    // Um "de" ou "que" que ligava o pedido ao assunto: "me lembra de ligar"
    const assunto = original.slice(corte + de, corte + ate).replace(/^(?:de|que|pra|para|d[oa]s?)(?:\s+|$)/i, '').replace(SOBRA, '').replace(/[\s\p{C}]+/gu, ' ');
    if (!assunto) return { falta: 'texto' };
    const certo = calcular(partes, agora), escrito = maiuscula(assunto).slice(0, 120);
    return certo ? { ...certo, texto: escrito } : { falta: 'quando', texto: escrito };
  }
  function entenderQuando(t, agora = Date.now()) {
    const frase = t.replace(CHAMOU, '').replace(GENTILEZA, ''), { partes, de, ate } = separar(frase);
    return frase && de >= ate ? calcular(partes, agora) : null;
  }

  // ---- Respostas ----
  // "hoje, 15:00", "amanhã, 09:00", "sexta, 25/12, 09:00". O ano só aparece quando é outro.
  function quandoSera(ms, agora = Date.now()) {
    const d = new Date(ms), a = new Date(agora), dias = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
    const n = (v) => String(v).padStart(2, '0'), ano = d.getFullYear() === a.getFullYear() ? '' : `/${d.getFullYear()}`;
    const dia = { '-1': 'ontem', 0: 'hoje', 1: 'amanhã' }[dias] ?? `${SEMANA_ESCRITA[d.getDay()]}, ${n(d.getDate())}/${n(d.getMonth() + 1)}${ano}`;
    return `${dia}, ${n(d.getHours())}:${n(d.getMinutes())}`;
  }
  const CABE = 43; // letras que a barra mostra sem cortar
  // Junta o começo com o assunto, encurtado para caber
  function comAssunto(comeco, texto) {
    const sobra = CABE - comeco.length - 2; // o espaço e o ponto
    return `${comeco} ${texto.length > sobra ? texto.slice(0, Math.max(0, sobra)).trimEnd() + '…' : texto + '.'}`;
  }
  const abertosHoje = (itens, agora) => itens.filter((i) => new Date(i.quando).toDateString() === new Date(agora).toDateString());
  function fraseDosLembretes(l, qual, agora = Date.now()) {
    if (l && !l.configurada) return 'Falta o campo vault no config.json.';
    if (!l || !l.itens) return 'Não consegui ler a nota dos lembretes.';
    const itens = qual === 'hoje' ? abertosHoje(l.itens, agora) : l.itens, conflito = l.conflito ? 'Nota com conflito. ' : '';
    if (!itens.length) return conflito + (qual === 'hoje' ? 'Nenhum lembrete para hoje.' : 'Nenhum lembrete aberto.');
    const atrasados = itens.filter((i) => i.quando <= agora).length, proximo = itens.find((i) => i.quando > agora);
    const este = proximo || itens[itens.length - 1], quando = quandoSera(este.quando, agora);
    const dia = proximo ? `${maiuscula(quando)}.` : `Atrasado: ${quando}.`, total = `${itens.length} lembretes`;
    // A contagem só entra se ainda sobrar espaço para o assunto; o dia e a hora aparecem sempre
    const contas = conflito ? [conflito] : itens.length === 1 ? [] : [...(proximo && atrasados ? [`${total}, ${atrasados} atrasado${atrasados > 1 ? 's' : ''}. `] : []), `${total}. `];
    return comAssunto((contas.find((c) => c.length + dia.length + 6 <= CABE) ?? '') + dia, este.texto);
  }
  // O aviso que desce sozinho. aviso: { tipo, titulo, quando }, como o avisos.js entrega.
  function fraseDoAviso({ tipo, titulo, quando }, agora = Date.now()) {
    const dito = quandoSera(quando, agora), hora = dito.replace(/^hoje, /, '');
    if (tipo === 'evento') return comAssunto(`Agenda, ${hora}:`, titulo);
    return comAssunto(hora === dito ? `Atrasado: ${dito}.` : `Lembrete, ${hora}:`, titulo);
  }
  return { entenderLembrete, entenderQuando, quandoSera, comAssunto, abertosHoje, fraseDosLembretes, fraseDoAviso };
})();

if (typeof module !== 'undefined') module.exports = lembrar; // para o lembretes.js e para o teste no Node
