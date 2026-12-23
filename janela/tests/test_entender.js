// Testes de como o Ultron entende pedidos sobre as áreas e as ações no PC. Como rodar, na pasta janela: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { entenderArea, entenderAcao, entenderSaude, fraseDaSaude, entenderFora, fraseDoClima, fraseDaChuva, quandoFoi } = require('../tela/entender');

test('abre cada área pelo nome', () => {
  for (const t of ['mostra o second brain', 'segundo cerebro', 'abre meu cerebro', 'galaxia']) assert.deepEqual(entenderArea(t, null), { area: 'cerebro' }, t);
  for (const t of ['mostra o escritorio', 'meus agentes']) assert.deepEqual(entenderArea(t, null), { area: 'escritorio', vista: 'sala' }, t);
  for (const t of ['dashboard do missoes', 'relatorio do second brain', 'dashboard da semana', 'dashboard sobre seguranca']) assert.deepEqual(entenderArea(t, null), { area: 'dashboard' }, t);
});
test('procura uma nota no segundo cérebro', () => {
  assert.deepEqual(entenderArea('procura docker no segundo cerebro', null), { area: 'cerebro', procurar: 'docker' });
  assert.deepEqual(entenderArea('procura a nota sobre syncthing', 'cerebro'), { area: 'cerebro', procurar: 'syncthing' });
  assert.equal(entenderArea('procura docker', null), null); // sem área aberta, não é com elas
});
test('comanda o escritório', () => {
  assert.equal(entenderArea('manda eles trabalharem', 'escritorio').expediente, 'sim');
  assert.equal(entenderArea('da folga pra equipe', null).expediente, 'nao');
  assert.equal(entenderArea('mostra o predio', null).vista, 'predio');
});
test('com o dashboard aberto, basta o assunto', () => {
  assert.deepEqual(entenderArea('e o missoes', 'dashboard'), { area: 'dashboard', continua: true });
  assert.deepEqual(entenderArea('da semana', 'dashboard'), { area: 'dashboard', continua: true });
  assert.equal(entenderArea('da semana', null), null);
});
test('fecha a área certa', () => {
  assert.deepEqual(entenderArea('fecha', 'cerebro'), { fechar: true });
  assert.deepEqual(entenderArea('volta', 'escritorio'), { fechar: true });
  assert.deepEqual(entenderArea('fecha o dashboard', 'dashboard'), { fechar: true });
  assert.deepEqual(entenderArea('fecha o dashboard', null), { fechada: true });
  assert.equal(entenderArea('fecha', null), null);
});
test('não rouba os outros pedidos', () => {
  for (const t of ['abre o spotify', 'desliga o pc', 'some', 'tela cheia', '']) for (const a of [null, 'cerebro', 'escritorio', 'dashboard']) assert.equal(entenderArea(t, a), null, `${t} / ${a}`);
});

const LISTA = [
  { tipo: 'programa', id: 'spotify', nome: 'Spotify', apelidos: ['música'] },
  { tipo: 'programa', id: 'chrome', nome: 'Google Chrome', apelidos: ['navegador'] },
  { tipo: 'programa', id: 'edge', nome: 'Edge', apelidos: ['navegador'] },
  { tipo: 'pasta', id: 'downloads', nome: 'Downloads', apelidos: [] },
  { tipo: 'programa', id: 'github', nome: 'GitHub', apelidos: [] },
  { tipo: 'site', id: 'github', nome: 'GitHub', apelidos: [] },
];
test('abre o que está cadastrado, pelo nome ou apelido', () => {
  const ve = (t) => entenderAcao(t, LISTA);
  for (const t of ['abre o spotify', 'ultron, abre o spotify', 'abra spotify por favor', 'abrir a musica', 'spotify']) assert.deepEqual(ve(t), { acao: 'abrir_programa', parametros: { programa: 'spotify' } }, t);
  assert.deepEqual(ve('abre a pasta downloads'), { acao: 'abrir_pasta', parametros: { pasta: 'downloads' } });
  assert.deepEqual(ve('abre o site do github'), { acao: 'abrir_site', parametros: { site: 'github' } });
  assert.deepEqual(ve('fecha o spotify'), { acao: 'fechar_programa', parametros: { programa: 'spotify' } });
});
test('pedido com mais de um sentido vira pergunta', () => {
  assert.deepEqual(entenderAcao('abre o navegador', LISTA), { duvida: ['Google Chrome', 'Edge'] });
  assert.deepEqual(entenderAcao('abre o github', LISTA), { duvida: ['o programa GitHub', 'o site GitHub'] });
});
test('o que não está cadastrado é dito pelo nome', () => {
  assert.deepEqual(entenderAcao('abre o photoshop', LISTA), { semCadastro: 'photoshop' });
  assert.deepEqual(entenderAcao('abre o spotify & calc.exe', LISTA), { semCadastro: 'spotify & calc.exe' });
});
test('entende volume, mídia, print, bloquear e suspender', () => {
  const casos = {
    volume_aumentar: ['aumenta o volume', 'sobe o som'], volume_baixar: ['abaixa o volume', 'baixa o som', 'diminui o volume'],
    volume_silenciar: ['silencia o som', 'tira o som', 'desliga o som', 'muta'],
    midia_tocar: ['toca a musica', 'continua a musica', 'play'], midia_pausar: ['pausa', 'pausa a musica', 'para a musica'],
    midia_proxima: ['proxima musica', 'pula essa musica'], midia_anterior: ['musica anterior', 'volta a musica'],
    tirar_print: ['tira um print', 'print', 'tira print da tela'], bloquear_tela: ['bloqueia a tela', 'bloqueia o pc'], suspender: ['suspende o pc', 'suspender'],
  };
  for (const [acao, frases] of Object.entries(casos)) for (const t of frases) assert.deepEqual(entenderAcao(t, []), { acao, parametros: {} }, t);
  assert.deepEqual(entenderAcao('volume em 40', []), { acao: 'volume_definir', parametros: { nivel: 40 } });
  assert.deepEqual(entenderAcao('aumenta o volume para 150', []), { acao: 'volume_definir', parametros: { nivel: 150 } }); // quem barra é o processo principal
});
test('desligar e reiniciar são recusados', () => {
  for (const t of ['desliga o pc', 'reinicia o computador', 'ultron, desligar a maquina']) assert.deepEqual(entenderAcao(t, LISTA), { recusa: true }, t);
});
test('as ações não roubam os outros pedidos', () => {
  for (const t of ['', 'fecha', 'volta', 'fecha o dashboard', 'mostra o escritorio', 'dashboard da semana', 'procura print no segundo cerebro', 'procura docker', 'tela cheia', 'some', 'manda eles trabalharem', 'volta pra barra', 'tira do mudo', 'que horas sao']) assert.equal(entenderAcao(t, LISTA), null, t);
});

test('entende quando perguntam como está o PC', () => {
  for (const t of ['como esta meu pc?', 'ultron, como ta o pc', 'como anda o meu computador', 'como vai a maquina?', 'saude do pc', 'como esta a saude do meu notebook?']) assert.equal(entenderSaude(t), true, t);
  for (const t of ['', 'como esta o projeto', 'saude do missoes', 'suspende o pc', 'desliga o pc', 'procura saude do pc no segundo cerebro']) assert.equal(entenderSaude(t), false, t);
});
const BEM = { processador: 18, memoria: 61, placa: 24, memoriaPlaca: 38, disco: 47, temperatura: 58 };
test('responde como está o PC, com o problema primeiro', () => {
  assert.equal(fraseDaSaude(BEM), 'Tudo bem. Processador 18%, memória 61%.');
  assert.equal(fraseDaSaude({ ...BEM, memoria: 92 }), 'Atenção: memória 92%.');
  assert.equal(fraseDaSaude({ ...BEM, disco: 95, temperatura: 88 }), 'Atenção: placa a 88 °C, disco 95%.');
  assert.equal(fraseDaSaude({ ...BEM, processador: 97, memoria: 92, disco: 95 }), 'Atenção: memória 92%, disco 95% e mais 1.');
  assert.equal(fraseDaSaude({ ...BEM, placa: 99 }), 'Tudo bem. Processador 18%, memória 61%.'); // placa cheia é normal em jogo
});
test('sem leitura, não diz que está tudo bem', () => {
  for (const m of [null, { ...BEM, processador: null, memoria: null }, { ...BEM, memoria: null }]) assert.equal(fraseDaSaude(m), 'Não consegui medir o PC agora.');
  assert.equal(fraseDaSaude({ ...BEM, placa: null, memoriaPlaca: null, temperatura: null }), 'Tudo bem. Processador 18%, memória 61%.');
});

test('entende perguntas sobre tempo, chuva e notícias', () => {
  const casos = {
    clima: ['como esta o tempo?', 'ultron, como ta o clima hoje', 'qual a temperatura', 'previsao do tempo', 'quantos graus esta fazendo?'],
    chuva: ['vai chover?', 'vai chover hoje', 'esta chovendo?', 'ta chovendo la fora'],
    noticias: ['quais as noticias?', 'quais sao as noticias de hoje', 'noticias', 'mostra as noticias', 'ultimas noticias'],
  };
  for (const [tipo, frases] of Object.entries(casos)) for (const t of frases) assert.equal(entenderFora(t), tipo, t);
  for (const t of ['', 'como esta meu pc', 'procura noticias no segundo cerebro', 'vai chover amanha', 'temperatura da placa', 'como esta o projeto', 'ha quanto tempo', 'abre o clima']) assert.equal(entenderFora(t), null, t);
});
const AGORA = new Date(2026, 11, 23, 20, 0).getTime(), CEU = { temperatura: 28, descricao: 'Parcialmente nublado', maxima: 31, minima: 24, chuva: 5, chovendo: false, quando: new Date(2026, 11, 23, 14, 5).getTime(), velho: false };
test('responde o tempo e a chuva', () => {
  assert.equal(fraseDoClima(CEU, AGORA), '28 °C, parcialmente nublado. Máx. 31 °C.');
  assert.equal(fraseDoClima({ ...CEU, descricao: '', maxima: null }, AGORA), 'Faz 28 °C.');
  assert.equal(fraseDaChuva(CEU, AGORA), 'Acho que não: 5% nas próximas 12 horas.');
  assert.equal(fraseDaChuva({ ...CEU, chuva: 45 }, AGORA), 'Talvez: 45% nas próximas 12 horas.');
  assert.equal(fraseDaChuva({ ...CEU, chuva: 80 }, AGORA), 'É provável: 80% nas próximas 12 horas.');
  assert.equal(fraseDaChuva({ ...CEU, chovendo: true }, AGORA), 'Está chovendo agora.');
});
test('dado velho leva a hora, e sem dado ele admite', () => {
  assert.equal(fraseDoClima({ ...CEU, velho: true }, AGORA), 'Sem internet. Às 14:05 fazia 28 °C.');
  assert.equal(fraseDaChuva({ ...CEU, velho: true, chovendo: true }, AGORA), 'Sem internet, não sei dizer se vai chover.');
  assert.equal(fraseDaChuva({ ...CEU, chuva: null }, AGORA), 'Não consegui ver a previsão agora.');
  for (const f of [fraseDoClima, fraseDaChuva]) assert.equal(f(null, AGORA), 'Não consegui ver a previsão agora.');
});
test('hora de hoje, data nos outros dias', () => {
  assert.equal(quandoFoi(CEU.quando, AGORA), '14:05');
  assert.equal(quandoFoi(new Date(2026, 11, 22, 23, 50).getTime(), AGORA), '22/12');
  assert.equal(fraseDoClima({ ...CEU, velho: true, quando: new Date(2026, 11, 22, 23, 50).getTime() }, AGORA), 'Sem internet. Em 22/12 fazia 28 °C.');
});

test('agenda: entende a pergunta sobre hoje e não pega o resto', () => {
  const { entenderAgenda } = require('../tela/entender');
  for (const t of ['o que tenho hoje?', 'o que eu tenho pra hoje', 'ultron, o que tem na agenda hoje?', 'agenda', 'minha agenda', 'qual e a minha agenda', 'como esta minha agenda hoje?', 'agenda de hoje', 'agenda do dia', 'quais meus compromissos?', 'tenho reuniao hoje?', 'qual o meu proximo compromisso?', 'qual a proxima reuniao']) assert.ok(entenderAgenda(t), t);
  for (const t of ['o que tenho amanha', 'agenda de amanha', 'procura agenda no segundo cerebro', 'abre a agenda', 'marca uma reuniao hoje', 'dashboard de hoje', 'o que tenho', 'hoje', '']) assert.ok(!entenderAgenda(t), t);
});
test('agenda: a resposta traz o próximo e cabe na barra', () => {
  const { fraseDaAgenda } = require('../tela/entender');
  const as = (h, m = 0) => new Date(2026, 11, 23, h, m).getTime(), agora = as(12);
  const e = (titulo, inicio, fim = inicio, diaTodo = false) => ({ titulo, inicio, fim, diaTodo }), frase = (eventos, mais) => fraseDaAgenda({ configurada: true, eventos, quando: agora, velho: false, ...mais }, agora);
  const cedo = e('Cedo', as(8), as(9)), almoco = e('Almoço', as(11, 30), as(13)), tarde = e('Dentista', as(15), as(16)), folga = e('Folga', as(0), as(24), true);
  assert.equal(fraseDaAgenda({ configurada: false, eventos: null }), 'Falta ligar a agenda no config.json.');
  for (const nada of [null, { configurada: true, eventos: null }]) assert.equal(fraseDaAgenda(nada), 'Não consegui ler a agenda agora.');
  assert.equal(frase([]), 'Nada na agenda hoje.');
  assert.equal(frase([cedo]), 'Nada mais na agenda hoje.');
  assert.equal(frase([cedo, tarde]), '15:00: Dentista.');
  assert.equal(frase([folga, almoco, tarde]), '3 hoje. 15:00: Dentista.');
  assert.equal(frase([folga, almoco]), '2 hoje. Agora: Almoço.');
  assert.equal(frase([folga]), 'Dia todo: Folga.');
  assert.equal(frase([tarde], { velho: true }), 'Sem internet. 15:00: Dentista.');
  const longa = e('Reunião de alinhamento com a equipe inteira', as(15));
  assert.equal(frase([longa]), '15:00: Reunião de alinhamento com a equipe…');
  assert.ok(frase([longa, tarde], { velho: true }).length <= 47);
});
