/*
  Agenda: lê os compromissos de hoje no Google Agenda. Só leitura: não cria, não muda e não apaga nada lá.

  O que faz: criarAgenda({ endereco }) devolve ler(buscar), que responde { configurada, eventos, quando, velho }.
    configurada   false quando o config.json não tem o endereço
    eventos       os de hoje, na ordem: { titulo, inicio, fim, diaTodo }. Fica null se nunca conseguiu ler
    quando, velho hora da última leitura, e se ela já passou do prazo
  Com buscar = false, devolve só o que já tem, sem usar a internet.

  Como ligar:
    1. No computador, abra calendar.google.com, engrenagem, Configurações.
    2. À esquerda, clique na sua agenda. Desça até "Integrar agenda".
    3. Copie o "Endereço secreto no formato iCal" e cole no campo "agenda" do config.json.
  Como testar:  npm test

  Perguntas rápidas:
  - Por que o endereço é secreto? Quem tem ele lê a sua agenda inteira. Fica só no config.json, fora do git, e não vai para
    a tela nem para mensagem de erro. Se vazar, a mesma página do Google tem o botão "Redefinir".
  - O que chega à tela? Título e horário dos eventos de hoje. Descrição, local e convidados são descartados na leitura.
  - De quanto em quanto tempo busca? A cada 10 minutos, mesmo com o Ultron escondido, para avisar antes do compromisso. Se falhar, tenta de novo depois de 1 minuto.
  - Mudei no Google e não apareceu. O Google pode demorar para atualizar esse endereço; não depende do Ultron.
  - Entende evento que se repete? Diário, semanal, mensal e anual, com dia apagado, remarcado ou cancelado. Uma regra que ele
    não conhece mostra só o primeiro dia.
  - Um convite malfeito pode travar o Ultron? Não deveria: listas enormes na repetição contam como regra desconhecida, e a lista
    do dia só é refeita quando chega uma leitura nova ou o dia vira.
  - Por que "dia" é um número? É a contagem de dias desde 1970. Somar e comparar fica simples, sem fuso no meio.
*/
'use strict';
const { baixar, guardar } = require('./noticias_clima');

const VALE = 10 * 60000; // ms em que a leitura é considerada nova
const LIMITE = 20e6; // bytes; o arquivo traz a agenda inteira, com os anos passados
const DIA = 864e5; // ms
const PASSOS = 40000; // teto de dias olhados numa repetição, para uma regra malfeita não travar (dá mais de 100 anos em qualquer tipo)
const ITENS = 70; // teto de itens numa lista da regra (BYDAY, BYMONTHDAY...). Um convite de fora com listas enormes travaria o Ultron
const VOLTA = 366; // dias para trás em que um evento repetido ainda pode estar acontecendo
const SEMANA = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

// ---- Dias e fusos ----
const numeroDoDia = (ano, mes, dia) => Math.round(new Date(0).setUTCFullYear(ano, mes, dia) / DIA); // mes começa em 0
const partes = (n) => { const d = new Date(n * DIA); return { ano: d.getUTCFullYear(), mes: d.getUTCMonth(), dia: d.getUTCDate() }; };
const diaDaSemana = (n) => (((n + 4) % 7) + 7) % 7; // 0 é domingo; 1970 começou numa quinta

const relogios = new Map(); // fuso -> formatador, que é caro de criar. null: fuso desconhecido
function relogioDe(fuso) {
  if (!relogios.has(fuso)) {
    let r = null;
    try { r = new Intl.DateTimeFormat('en-US', { timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); } catch { /* vale o fuso deste PC */ }
    relogios.set(fuso, r);
  }
  return relogios.get(fuso);
}
// Quanto o relógio de parede do fuso está à frente do UTC naquele instante, em ms
function diferenca(relogio, ms) {
  const p = Object.fromEntries(relogio.formatToParts(ms).map((x) => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms;
}
// Dia e segundos de um relógio de parede -> instante em ms. fuso vazio: o deste PC.
function instante(dia, segundos, fuso) {
  const parede = dia * DIA + segundos * 1000;
  if (fuso === 'UTC') return parede;
  const relogio = fuso && relogioDe(fuso);
  if (!relogio) { const { ano, mes, dia: d } = partes(dia); return new Date(ano, mes, d, 0, 0, segundos).getTime(); }
  return parede - diferenca(relogio, parede - diferenca(relogio, parede)); // a segunda volta acerta perto do horário de verão
}

// ---- Leitura do arquivo iCal ----
// "20261223", "20261223T140000" ou "20261223T170000Z" -> { dia, segundos, fuso }. segundos null: dia todo.
function lerData(valor, fuso = '') {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?$/.exec(valor);
  if (!m) return null;
  const [ano, mes, d, h, min, s] = m.slice(1, 7).map(Number), dia = numeroDoDia(ano, mes - 1, d), certo = partes(dia);
  if (certo.mes !== mes - 1 || certo.dia !== d) return null; // 31 de fevereiro, mês 13
  if (m[4] === undefined) return { dia, segundos: null, fuso: '' };
  if (h > 23 || min > 59 || s > 60) return null;
  return { dia, segundos: h * 3600 + min * 60 + s, fuso: m[7] ? 'UTC' : fuso };
}
const emMs = (d) => instante(d.dia, d.segundos ?? 0, d.fuso);

// "PT1H30M", "P1D", "P2W" -> ms
function lerDuracao(valor) {
  const m = /^\+?P(?:(\d{1,4})W)?(?:(\d{1,4})D)?(?:T(?:(\d{1,5})H)?(?:(\d{1,6})M)?(?:(\d{1,7})S)?)?$/.exec(valor);
  if (!m) return null;
  const [sem, d, h, min, s] = m.slice(1).map((v) => +(v || 0));
  return (sem * 7 + d) * DIA + (h * 3600 + min * 60 + s) * 1000;
}

// "FREQ=WEEKLY;BYDAY=MO,WE" -> regra pronta para o diasDaRegra. null: regra que ele não conhece.
function lerRegra(valor) {
  const r = Object.fromEntries(valor.toUpperCase().split(';').map((p) => p.split('=')));
  const numeros = (k) => (r[k] ? [...new Set(r[k].split(',').map(Number))] : null); // sem repetidos: mês repetido multiplicaria a conta
  const dias = r.BYDAY?.split(',').map((d) => { const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/.exec(d); return m && { ordem: +(m[1] || 0), dia: SEMANA.indexOf(m[2]) }; }) ?? null;
  const regra = {
    tipo: r.FREQ, intervalo: +(r.INTERVAL ?? 1), vezes: r.COUNT ? +r.COUNT : Infinity, ate: r.UNTIL ? lerData(r.UNTIL) : null,
    dias, diasDoMes: numeros('BYMONTHDAY'), meses: numeros('BYMONTH'), posicoes: numeros('BYSETPOS'), comeco: Math.max(0, SEMANA.indexOf(r.WKST ?? 'MO')),
  };
  const inteiros = [regra.intervalo, ...(regra.diasDoMes || []), ...(regra.meses || []), ...(regra.posicoes || [])].every(Number.isInteger);
  const curtas = ['BYDAY', 'BYMONTHDAY', 'BYMONTH', 'BYSETPOS'].every((k) => !r[k] || r[k].split(',').length <= ITENS); // como veio, com os repetidos
  const conhecida = curtas && ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(regra.tipo) && inteiros && regra.intervalo > 0 && !(regra.vezes < 1) && !(r.UNTIL && !regra.ate)
    && !dias?.includes(null) && !['BYWEEKNO', 'BYYEARDAY', 'BYHOUR', 'BYMINUTE', 'BYSECOND'].some((k) => k in r) && !(regra.tipo === 'YEARLY' && dias && !regra.meses);
  return conhecida ? regra : null;
}

// O dia "d", num mês de "total" dias, está na lista? -1 é o último dia do mês
const naLista = (lista, d, total) => lista.includes(d) || lista.includes(d - total - 1);
// Dias de um mês que servem. Sem BYDAY nem BYMONTHDAY, vale o mesmo dia do começo; mês que não tem esse dia fica de fora.
function diasDoMes(regra, ano, mes, diaInicial) {
  const primeiro = numeroDoDia(ano, mes, 1), total = numeroDoDia(ano, mes + 1, 1) - primeiro, certos = [];
  const aceitos = regra.diasDoMes || (regra.dias ? null : [diaInicial]);
  for (let d = 1; d <= total; d++) {
    const n = primeiro + d - 1, semana = diaDaSemana(n);
    if (aceitos && !naLista(aceitos, d, total)) continue;
    // ordem 2 é a segunda quarta do mês; -1, a última; 0, todas
    if (regra.dias && !regra.dias.some((x) => x.dia === semana && (!x.ordem || x.ordem === Math.ceil(d / 7) || x.ordem === -Math.ceil((total - d + 1) / 7)))) continue;
    certos.push(n);
  }
  return certos;
}

// Dias em que a série acontece, entre "de" e "ate". Anda período por período (dia, semana, mês ou ano) desde o começo,
// porque a contagem (COUNT) só fecha contando desde o primeiro.
function diasDaRegra(regra, inicio, de, ate) {
  const { ano, mes, dia } = partes(inicio), achados = [];
  // Confere só o dia pedido, sem montar o mês inteiro a cada volta
  const noDiaDoMes = (n) => { const p = partes(n); return naLista(regra.diasDoMes, p.dia, numeroDoDia(p.ano, p.mes + 1, 1) - numeroDoDia(p.ano, p.mes, 1)); };
  const noMes = (n) => !regra.meses || regra.meses.includes(partes(n).mes + 1);
  const periodo = {
    DAILY: (k) => { const n = inicio + k; return [n, [n].filter((x) => (!regra.dias || regra.dias.some((d) => d.dia === diaDaSemana(x))) && (!regra.diasDoMes || noDiaDoMes(x)))]; },
    WEEKLY: (k) => { const n = inicio - ((diaDaSemana(inicio) - regra.comeco + 7) % 7) + 7 * k; return [n, [0, 1, 2, 3, 4, 5, 6].map((i) => n + i).filter((x) => (regra.dias ? regra.dias.some((d) => d.dia === diaDaSemana(x)) : diaDaSemana(x) === diaDaSemana(inicio)))]; },
    MONTHLY: (k) => [numeroDoDia(ano, mes + k, 1), diasDoMes(regra, ano, mes + k, dia)],
    YEARLY: (k) => [numeroDoDia(ano + k, 0, 1), (regra.meses || [mes + 1]).slice().sort((a, b) => a - b).flatMap((m) => diasDoMes(regra, ano + k, m - 1, dia))],
  }[regra.tipo];
  // Sem contagem dá para pular direto para perto do dia pedido
  const tamanho = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[regra.tipo] * regra.intervalo;
  const pulo = regra.vezes === Infinity ? Math.max(0, Math.floor((de - inicio) / tamanho) - 1) : 0;
  const olhados = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 31 * (regra.meses?.length || 1) }[regra.tipo]; // dias conferidos por volta
  for (let i = pulo, vezes = 0; (i - pulo) * olhados < PASSOS; i++) {
    const [comeco, lista] = periodo(i * regra.intervalo);
    if (!(comeco <= ate)) break; // passou do dia pedido, ou a data nem existe
    let dias = lista.filter(noMes);
    if (regra.posicoes) dias = dias.filter((_, j) => regra.posicoes.includes(j + 1) || regra.posicoes.includes(j - dias.length));
    for (const n of dias) {
      if (n < inicio) continue;
      if (++vezes > regra.vezes || n > ate) return achados;
      if (n >= de) achados.push(n);
    }
  }
  return achados;
}

// Título em texto simples: sem os códigos do iCal, sem caracteres de controle e com tamanho máximo
const limpar = (t) => t.slice(0, 2000).replace(/\\([\\;,nN])/g, (_, c) => (/n/i.test(c) ? ' ' : c)).replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim().slice(0, 120);

// Transforma os campos de um VEVENT no evento guardado. null: sem data que dê para entender.
function montarEvento(campos) {
  const data = (nome) => { const c = campos[nome]?.[0]; return c ? lerData(c.valor, c.fuso) : null; };
  const inicio = data('DTSTART'), fim = data('DTEND'), diaTodo = inicio?.segundos === null;
  if (!inicio) return null;
  // Dia todo dura um número de dias; com hora, dura um tempo em ms
  let duracao = fim ? (diaTodo ? (fim.dia - inicio.dia) * DIA : emMs(fim) - emMs(inicio)) : campos.DURATION ? lerDuracao(campos.DURATION[0].valor) : null;
  if (!(duracao > 0)) duracao = diaTodo ? DIA : 0;
  const pulados = (campos.EXDATE || []).flatMap((c) => c.valor.split(',').map((v) => lerData(v, c.fuso))).filter(Boolean).map(emMs);
  return {
    id: campos.UID?.[0].valor ?? '', titulo: limpar(campos.SUMMARY?.[0].valor ?? '') || 'Sem título', inicio, diaTodo, duracao,
    regra: campos.RRULE ? lerRegra(campos.RRULE[0].valor) : null, pulados: new Set(pulados),
    trocado: data('RECURRENCE-ID'), cancelado: campos.STATUS?.[0].valor === 'CANCELLED',
  };
}

const USADOS = new Set(['UID', 'SUMMARY', 'DTSTART', 'DTEND', 'DURATION', 'RRULE', 'EXDATE', 'RECURRENCE-ID', 'STATUS']); // o resto nem é guardado
// Lê o arquivo iCal inteiro e devolve os eventos. Dá erro se não for uma agenda.
function entenderAgenda(texto) {
  if (!/^\uFEFF?BEGIN:VCALENDAR/.test(texto)) throw new Error('não é uma agenda');
  const eventos = [];
  let campos = null, dentro = 0; // dentro: blocos abertos no meio do evento, como o alarme, que tem campos com o mesmo nome
  for (const linha of texto.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) { // linha que começa com espaço continua a anterior
    if (linha === 'BEGIN:VEVENT') { campos = {}; dentro = 0; continue; }
    if (!campos) continue;
    if (linha === 'END:VEVENT') { const e = montarEvento(campos); if (e) eventos.push(e); campos = null; continue; }
    if (linha.startsWith('BEGIN:')) { dentro++; continue; }
    if (linha.startsWith('END:')) { dentro--; continue; }
    const nome = /^[A-Z-]+/.exec(linha)?.[0];
    if (dentro || !USADOS.has(nome)) continue;
    const m = /^((?:;[^=;:]+=(?:"[^"]*"|[^;:"]*))*):(.*)$/.exec(linha.slice(nome.length));
    if (m) (campos[nome] ||= []).push({ valor: m[2].trim(), fuso: /;TZID="?([^";:]+)/.exec(m[1])?.[1] ?? '' });
  }
  // Um dia remarcado ou cancelado vem como evento à parte: o dia original sai da série
  const series = new Map(eventos.filter((e) => e.regra).map((e) => [e.id, e]));
  for (const e of eventos) if (e.trocado) series.get(e.id)?.pulados.add(emMs(e.trocado));
  return eventos.filter((e) => !e.cancelado);
}

// Eventos do dia em que "agora" está, no fuso deste PC. Primeiro os de dia todo, depois por horário.
function doDia(eventos, agora) {
  const d = new Date(agora), hoje = numeroDoDia(d.getFullYear(), d.getMonth(), d.getDate()), comeco = instante(hoje, 0, ''), final = instante(hoje + 1, 0, '');
  const certos = [];
  for (const { titulo, inicio, diaTodo, duracao, regra, pulados } of eventos) {
    // Um dia de folga para cada lado, por causa dos fusos, mais o que o evento dura
    const dias = regra ? diasDaRegra(regra, inicio.dia, hoje - 1 - Math.min(VOLTA, Math.ceil(duracao / DIA)), hoje + 1) : [inicio.dia];
    for (const dia of dias) {
      const de = instante(dia, inicio.segundos ?? 0, inicio.fuso), ate = diaTodo ? instante(dia + Math.round(duracao / DIA), 0, '') : de + duracao;
      if (pulados.has(de) || de >= final || (ate <= comeco && de < comeco)) continue;
      if (regra?.ate && (regra.ate.segundos === null ? dia > regra.ate.dia : de > emMs(regra.ate))) continue;
      certos.push({ titulo, inicio: de, fim: ate, diaTodo: diaTodo || (de <= comeco && ate >= final) });
    }
  }
  return certos.sort((a, b) => b.diaTodo - a.diaTodo || a.inicio - b.inicio);
}

// buscar e agora vêm de fora só para o teste poder usar uma internet e um relógio de mentira
function criarAgenda({ endereco, buscar = (url) => baixar(url, fetch, LIMITE), agora = Date.now }) {
  const g = endereco ? guardar(endereco, entenderAgenda, { buscar, agora, vale: VALE }) : null;
  let pronto = { valor: null, dia: '', eventos: null };
  // Refaz a lista só quando chega uma leitura nova ou o dia vira (mesmo sem internet). Os avisos perguntam a cada 10 segundos.
  function deHoje() {
    const d = new Date(agora()), dia = `${d.toDateString()} ${d.getTimezoneOffset()}`; // o fuso do PC também pode mudar
    if (pronto.valor !== g.valor || pronto.dia !== dia) pronto = { valor: g.valor, dia, eventos: doDia(g.valor, d.getTime()) };
    return pronto.eventos;
  }
  async function ler(podeBuscar = true) {
    if (g && podeBuscar) await g.atualizar();
    const lida = !!g && g.valor !== null;
    return { configurada: !!g, eventos: lida ? deHoje() : null, quando: lida ? g.quando : null, velho: lida && g.velho() };
  }
  return { ler };
}

module.exports = { criarAgenda, entenderAgenda, doDia };
