// Testes da agenda, sem usar a internet e com compromissos inventados. Como rodar, na pasta janela: npm test
'use strict';
process.env.TZ = 'America/Recife'; // o resultado não depende do fuso deste PC. Precisa vir antes de qualquer data
const test = require('node:test');
const assert = require('node:assert/strict');
const { criarAgenda, entenderAgenda, doDia } = require('../agenda');

const ENDERECO = 'https://calendar.google.com/calendar/ical/teste/private-0/basic.ics';
const MINUTO = 60000;
const em = (dia, hora = '12:00') => new Date(`${dia}T${hora}:00-03:00`).getTime();
const evento = (...linhas) => ['BEGIN:VEVENT', ...linhas, 'END:VEVENT'].join('\r\n');
const ics = (...eventos) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...eventos, 'END:VCALENDAR', ''].join('\r\n');
const RECIFE = ';TZID=America/Recife:';
// Títulos do dia, na ordem. O dia vem como "2026-12-23".
const titulos = (texto, dia) => doDia(entenderAgenda(texto), em(dia)).map((e) => e.titulo);
// Quais dias de uma lista têm o evento
const quais = (texto, dias) => dias.filter((d) => titulos(texto, d).length > 0);
const repete = (inicio, regra, ...mais) => ics(evento('UID:a', `DTSTART${RECIFE}${inicio}T090000`, `DTEND${RECIFE}${inicio}T100000`, `RRULE:${regra}`, 'SUMMARY:X', ...mais));

test('lê hora em UTC, com fuso, sem fuso e dia todo', () => {
  const texto = ics(
    evento('UID:1', 'DTSTART:20261223T170000Z', 'DTEND:20261223T180000Z', 'SUMMARY:Em UTC'),
    evento('UID:2', `DTSTART${RECIFE}20261223T090000`, `DTEND${RECIFE}20261223T093000`, 'SUMMARY:Com fuso'),
    evento('UID:3', 'DTSTART;TZID=America/New_York:20261223T100000', 'DURATION:PT1H30M', 'SUMMARY:Outro fuso'),
    evento('UID:4', 'DTSTART:20261223T200000', 'SUMMARY:Sem fuso'),
    evento('UID:5', 'DTSTART;VALUE=DATE:20261223', 'DTEND;VALUE=DATE:20261224', 'SUMMARY:Dia todo'),
  );
  assert.deepEqual(doDia(entenderAgenda(texto), em('2026-12-23')), [
    { titulo: 'Dia todo', inicio: em('2026-12-23', '00:00'), fim: em('2026-12-24', '00:00'), diaTodo: true },
    { titulo: 'Com fuso', inicio: em('2026-12-23', '09:00'), fim: em('2026-12-23', '09:30'), diaTodo: false },
    { titulo: 'Outro fuso', inicio: em('2026-12-23', '12:00'), fim: em('2026-12-23', '13:30'), diaTodo: false },
    { titulo: 'Em UTC', inicio: em('2026-12-23', '14:00'), fim: em('2026-12-23', '15:00'), diaTodo: false },
    { titulo: 'Sem fuso', inicio: em('2026-12-23', '20:00'), fim: em('2026-12-23', '20:00'), diaTodo: false },
  ]);
  assert.deepEqual([titulos(texto, '2026-12-22'), titulos(texto, '2026-12-24')], [[], []]);
});
test('horário de verão de outro fuso é respeitado', () => {
  const texto = ics(evento('UID:1', 'DTSTART;TZID=America/New_York:20260105T100000', 'RRULE:FREQ=WEEKLY', 'SUMMARY:X'));
  const hora = (dia) => new Date(doDia(entenderAgenda(texto), em(dia))[0].inicio).getHours();
  assert.deepEqual([hora('2026-01-05'), hora('2026-07-06')], [12, 11]);
});
test('evento que atravessa a meia-noite aparece nos dois dias', () => {
  const texto = ics(evento('UID:1', `DTSTART${RECIFE}20261223T220000`, `DTEND${RECIFE}20261224T020000`, 'SUMMARY:Virada'), evento('UID:2', `DTSTART${RECIFE}20261222T080000`, `DTEND${RECIFE}20261225T080000`, 'SUMMARY:Viagem'));
  assert.deepEqual(titulos(texto, '2026-12-24'), ['Viagem', 'Virada']);
  assert.equal(doDia(entenderAgenda(texto), em('2026-12-24'))[0].diaTodo, true); // começou antes e só acaba depois
  assert.deepEqual(titulos(texto, '2026-12-25'), ['Viagem']);
});

test('repetição diária e semanal', () => {
  assert.deepEqual(quais(repete('20261201', 'FREQ=DAILY;INTERVAL=2'), ['2026-11-29', '2026-12-01', '2026-12-02', '2026-12-23', '2026-12-24']), ['2026-12-01', '2026-12-23']);
  assert.deepEqual(quais(repete('20261221', 'FREQ=WEEKLY;BYDAY=MO,WE'), ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2027-06-07']), ['2026-12-21', '2026-12-23', '2027-06-07']);
  assert.deepEqual(quais(repete('20261221', 'FREQ=WEEKLY;INTERVAL=2'), ['2026-12-21', '2026-12-28', '2027-01-04']), ['2026-12-21', '2027-01-04']);
  assert.deepEqual(quais(repete('20101221', 'FREQ=DAILY'), ['2026-12-23']), ['2026-12-23']); // série antiga
});
test('a semana quinzenal começa no dia do WKST', () => { // exemplo da própria norma (RFC 5545)
  const dias = ['1997-08-05', '1997-08-10', '1997-08-17', '1997-08-19', '1997-08-24', '1997-08-31'];
  assert.deepEqual(quais(repete('19970805', 'FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO'), dias), ['1997-08-05', '1997-08-10', '1997-08-19', '1997-08-24']);
  assert.deepEqual(quais(repete('19970805', 'FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU'), dias), ['1997-08-05', '1997-08-17', '1997-08-19', '1997-08-31']);
});
test('repetição mensal e anual', () => {
  assert.deepEqual(quais(repete('20260131', 'FREQ=MONTHLY'), ['2026-01-31', '2026-02-28', '2026-03-03', '2026-03-31']), ['2026-01-31', '2026-03-31']); // mês sem dia 31 fica de fora
  assert.deepEqual(quais(repete('20261014', 'FREQ=MONTHLY;BYDAY=2WE'), ['2026-12-02', '2026-12-09', '2026-12-16']), ['2026-12-09']);
  assert.deepEqual(quais(repete('20261030', 'FREQ=MONTHLY;BYDAY=-1FR'), ['2026-12-18', '2026-12-25']), ['2026-12-25']);
  assert.deepEqual(quais(repete('20261030', 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1'), ['2026-12-30', '2026-12-31', '2027-01-29']), ['2026-12-31', '2027-01-29']);
  assert.deepEqual(quais(repete('20261031', 'FREQ=MONTHLY;BYMONTHDAY=-1'), ['2026-11-30', '2026-12-30', '2026-12-31']), ['2026-11-30', '2026-12-31']);
  assert.deepEqual(quais(repete('20001223', 'FREQ=YEARLY'), ['2026-12-22', '2026-12-23', '2026-11-23']), ['2026-12-23']);
});
test('a repetição termina pela contagem ou pela data', () => {
  assert.deepEqual(quais(repete('20261221', 'FREQ=DAILY;COUNT=3'), ['2026-12-23', '2026-12-24']), ['2026-12-23']);
  assert.deepEqual(quais(repete('20261221', 'FREQ=DAILY;UNTIL=20261223T120000Z'), ['2026-12-23', '2026-12-24']), ['2026-12-23']); // 9h daqui são 12h em UTC
  assert.deepEqual(quais(repete('20261221', 'FREQ=DAILY;UNTIL=20261223T115959Z'), ['2026-12-22', '2026-12-23']), ['2026-12-22']);
  assert.deepEqual(quais(repete('20261221', 'FREQ=DAILY;UNTIL=20261223'), ['2026-12-23', '2026-12-24']), ['2026-12-23']);
});
test('dia apagado, dia remarcado e dia cancelado da série', () => {
  const serie = repete('20261221', 'FREQ=DAILY', `EXDATE${RECIFE}20261222T090000,20261224T090000`).replace('END:VCALENDAR', [
    evento('UID:a', `RECURRENCE-ID${RECIFE}20261223T090000`, `DTSTART${RECIFE}20261223T160000`, 'SUMMARY:Remarcado'),
    evento('UID:a', `RECURRENCE-ID${RECIFE}20261225T090000`, `DTSTART${RECIFE}20261225T090000`, 'STATUS:CANCELLED', 'SUMMARY:X'), 'END:VCALENDAR'].join('\r\n'));
  assert.deepEqual(['21', '22', '23', '24', '25', '26'].map((d) => titulos(serie, `2026-12-${d}`).join()), ['X', '', 'Remarcado', '', '', 'X']);
  assert.deepEqual(titulos(ics(evento('UID:1', 'DTSTART;VALUE=DATE:20261223', 'STATUS:CANCELLED', 'SUMMARY:X')), '2026-12-23'), []);
});

test('o título vira texto simples, e só ele sai daqui', () => {
  const texto = ics(evento('UID:1', 'DTSTART;VALUE=DATE:20261223', 'DESCRIPTION:Link secreto', 'LOCATION:Minha casa', 'ATTENDEE;CN="Fulano: de Tal":mailto:a@b.c',
    'SUMMARY:Almoço\\, mercado\\; e\\nfeira \u202Ecom um título compri', ' do', 'BEGIN:VALARM', 'SUMMARY:Alarme', 'END:VALARM'));
  const [e] = doDia(entenderAgenda(texto), em('2026-12-23'));
  assert.equal(e.titulo, 'Almoço, mercado; e feira com um título comprido');
  assert.deepEqual(Object.keys(e), ['titulo', 'inicio', 'fim', 'diaTodo']);
  assert.deepEqual(titulos(ics(evento('UID:1', 'DTSTART;VALUE=DATE:20261223')), '2026-12-23'), ['Sem título']);
  assert.equal(titulos(ics(evento('UID:1', 'DTSTART;VALUE=DATE:20261223', `SUMMARY:${'x'.repeat(5000)}`)), '2026-12-23')[0].length, 120);
});
test('arquivo estranho não trava nem quebra', () => {
  for (const ruim of ['', '<html></html>', 'null']) assert.throws(() => entenderAgenda(ruim), undefined, ruim);
  assert.deepEqual(entenderAgenda(ics()), []);
  // Um evento malfeito fica de fora sem derrubar o outro
  const bom = evento('UID:2', 'DTSTART;VALUE=DATE:20261223', 'SUMMARY:Bom');
  for (const ruim of ['DTSTART:ontem', 'DTSTART:20261399T990000', 'SUMMARY:sem data']) assert.deepEqual(titulos(ics(evento('UID:1', ruim), bom), '2026-12-23'), ['Bom'], ruim);
  // Fuso desconhecido vale como o deste PC; repetição desconhecida mostra só o primeiro dia
  assert.equal(doDia(entenderAgenda(ics(evento('UID:1', 'DTSTART;TZID=Marte:20261223T090000', 'SUMMARY:X'))), em('2026-12-23'))[0].inicio, em('2026-12-23', '09:00'));
  assert.deepEqual(quais(repete('20261221', 'FREQ=HOURLY'), ['2026-12-21', '2026-12-22']), ['2026-12-21']);
  const comeco = Date.now();
  for (const regra of ['FREQ=DAILY;INTERVAL=0', 'FREQ=MONTHLY;BYMONTHDAY=31;BYMONTH=2', 'FREQ=YEARLY;INTERVAL=99999999', 'FREQ=DAILY;COUNT=999999999']) titulos(repete('00010101', regra), '2026-12-23');
  assert.ok(Date.now() - comeco < 2000);
});

// Internet de mentira: conta os pedidos e pode cair
function montar(endereco = ENDERECO) {
  const m = { hora: em('2026-12-23'), pedidos: [], caiu: false, texto: ics(evento('UID:1', 'DTSTART;VALUE=DATE:20261224', 'SUMMARY:Amanhã'), evento('UID:2', 'DTSTART;VALUE=DATE:20261223', 'SUMMARY:Hoje')) };
  m.agenda = criarAgenda({ endereco, agora: () => m.hora, buscar: async (url) => { m.pedidos.push(url); if (m.caiu) throw new Error('sem internet'); return m.texto; } });
  m.ler = async (...a) => { const r = await m.agenda.ler(...a); return { ...r, eventos: r.eventos && r.eventos.map((e) => e.titulo).join() }; };
  return m;
}
test('busca uma vez e a repetida espera 10 minutos', async () => {
  const m = montar();
  assert.deepEqual(await m.ler(), { configurada: true, eventos: 'Hoje', quando: m.hora, velho: false });
  await Promise.all([m.ler(), m.ler()]); assert.deepEqual(m.pedidos, [ENDERECO]);
  m.hora += 10 * MINUTO; await m.ler(); assert.equal(m.pedidos.length, 2);
});
test('sem endereço ou escondido, não usa a internet', async () => {
  const sem = montar(''), escondido = montar();
  assert.deepEqual(await sem.ler(), { configurada: false, eventos: null, quando: null, velho: false });
  assert.deepEqual(await escondido.ler(false), { configurada: true, eventos: null, quando: null, velho: false });
  assert.equal(sem.pedidos.length + escondido.pedidos.length, 0);
});
test('sem internet fica o último dado, e o dia vira mesmo assim', async () => {
  const m = montar(), leitura = m.hora; await m.ler();
  m.caiu = true; m.hora += 24 * 60 * MINUTO;
  assert.deepEqual(await m.ler(), { configurada: true, eventos: 'Amanhã', quando: leitura, velho: true });
  m.caiu = false; m.texto = '<html>página de erro</html>'; m.hora += MINUTO;
  assert.equal((await m.ler()).eventos, 'Amanhã'); // resposta que não é agenda não apaga o que havia
});

// A conta roda no processo principal: enquanto ela não termina, nem o atalho de pânico responde
test('muitos convites malfeitos não travam o Ultron', () => {
  const lista = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join(','), meses = lista(70, (i) => (i % 12) + 1), dias = lista(70, (i) => (i ? 31 : 30));
  const regras = [`FREQ=YEARLY;COUNT=99999999;BYMONTH=${meses};BYMONTHDAY=${dias}`, `FREQ=YEARLY;COUNT=99999999;BYMONTH=${meses};BYDAY=${lista(70, () => '5MO')}`, `FREQ=DAILY;COUNT=99999999;BYMONTHDAY=${dias}`];
  const eventos = Array.from({ length: 60 }, () => regras.map((r) => repete('00010101', r))).flat();
  const comeco = Date.now();
  for (const e of eventos) titulos(e, '2026-12-23');
  assert.ok(Date.now() - comeco < 8000, `levou ${Date.now() - comeco} ms`);
});
test('repetição antiga com contagem continua valendo', () => {
  assert.deepEqual(quais(repete('19401223', 'FREQ=YEARLY;COUNT=200'), ['2026-12-22', '2026-12-23']), ['2026-12-23']);
  assert.deepEqual(quais(repete('19401223', 'FREQ=DAILY;COUNT=60000;BYMONTHDAY=23,-1'), ['2026-12-23', '2026-12-24', '2026-12-31']), ['2026-12-23', '2026-12-31']);
  assert.deepEqual(quais(repete('19401223', 'FREQ=MONTHLY;COUNT=2000'), ['2026-12-23', '2026-12-24']), ['2026-12-23']);
});

// Convite de outra pessoa também entra na agenda, então a repetição pode vir malfeita de propósito
test('repetição com lista enorme vale só no primeiro dia', () => {
  const muitos = (campo, valor) => `FREQ=DAILY;COUNT=999999;${campo}=${Array(1000).fill(valor).join(',')}`;
  for (const regra of [muitos('BYMONTHDAY', 23), muitos('BYDAY', 'WE'), muitos('BYSETPOS', 1)]) {
    assert.deepEqual(quais(repete('20260923', regra), ['2026-09-23', '2026-12-23']), ['2026-09-23'], regra.slice(0, 40));
  }
});
test('evento repetido que dura séculos não enche a lista do dia', () => {
  const texto = ics(evento('UID:1', 'DTSTART:19500101T090000Z', 'DTEND:99990101T090000Z', 'RRULE:FREQ=DAILY', 'SUMMARY:X'));
  assert.ok(titulos(texto, '2026-12-23').length <= 370);
});
test('a lista do dia só é refeita quando a leitura ou o dia muda', async () => {
  let hora = em('2026-12-23');
  const { ler } = criarAgenda({ endereco: ENDERECO, agora: () => hora, buscar: async () => repete('20261201', 'FREQ=DAILY') });
  const primeira = (await ler()).eventos;
  hora += MINUTO;
  assert.equal((await ler(false)).eventos, primeira);
  hora += 24 * 60 * MINUTO;
  const amanha = (await ler(false)).eventos;
  assert.notEqual(amanha, primeira);
  assert.equal(amanha[0].inicio, em('2026-12-24', '09:00'));
});
