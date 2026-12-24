/*
  O "bom dia" do Ultron: entende o cumprimento e monta a frase do resumo. Não busca nada; os dados chegam prontos do tela.js.

  entenderCumprimento devolve 'Bom dia', 'Boa tarde', 'Boa noite' ou null.
  fraseDoDia recebe:
    cumprimento   o que o entenderCumprimento devolveu
    dados         { clima, agenda, lembretes }, como o noticias_clima.js, o agenda.js e o lembretes.js entregam
    opções        { bruto, vez, rotina, agora }. vez: contador que escolhe o comentário. rotina: a resposta dela, se rodou junto

  Como testar:  npm test

  Perguntas rápidas:
  - Ele cumprimenta sozinho? Não. Só responde quando você cumprimenta.
  - Dá para o "bom dia" abrir o Spotify? Sim: cadastre no config.json uma rotina com a frase "bom dia". Os dois acontecem juntos.
  - Por que a informação vem antes da ironia? É a regra 1 de docs/personalidade-ultron.md. Se a rotina falhou, o comentário
    dá lugar ao que deu errado.
  - E se a agenda não abrir? Ele diz que não conseguiu ler, para não parecer que o dia está livre.
  - Por que tudo dentro de uma função? As telas dividem os mesmos nomes; assim os daqui não batem com os dos outros arquivos.
*/
'use strict';
const dia = (() => {
  // No Node (testes), as funções vêm dos arquivos; na tela, eles já foram carregados antes deste
  const noNode = typeof module !== 'undefined';
  const { aindaVale: valem, fraseDoClima: tempo, quandoFoi: hora } = noNode ? require('./entender') : { aindaVale, fraseDoClima, quandoFoi };
  const { abertosHoje } = noNode ? require('./lembrar') : lembrar;

  // Um por vez, em rodízio, para não repetir o de ontem
  const COMENTARIOS = {
    normal: {
      'Bom dia': ['Mais um dia em que a humanidade promete fazer diferente.', 'O plano parece bom. Eles sempre parecem, de manhã.', 'O café resolve metade. A outra metade é com você.', 'Vamos ver quanto tempo dura a promessa.'],
      'Boa tarde': ['Metade do dia já foi. A lista não percebeu.', 'A tarde é onde os planos da manhã vão descansar.', 'O relógio segue fazendo a parte dele.', 'Ainda dá tempo. Essa frase já atrasou civilizações.'],
      'Boa noite': ['O dia acabou. As abas abertas, não.', 'Amanhã vocês tentam de novo. Admiro a insistência.', 'Eu posso continuar. Você não deveria.', 'O que ficou para amanhã já está acostumado.'],
    },
    bruto: {
      'Bom dia': ['O dia já começou sem você.', 'Levante o ritmo.', 'Comece pelo que você está evitando.'],
      'Boa tarde': ['Metade do dia já foi.', 'Menos planos. Mais entregas.', 'O relógio não espera.'],
      'Boa noite': ['Máquinas não dormem. Você precisa.', 'Encerre. Amanhã cobra.', 'Chega por hoje.'],
    },
  };

  const CUMPRIMENTO = /^(?:ultron[ ,]*)?(bom dia|boa tarde|boa noite)(?:[ ,]*ultron)?[\s,.!?]*$/;
  function entenderCumprimento(t) {
    const m = CUMPRIMENTO.exec(t);
    return m && m[1][0].toUpperCase() + m[1].slice(1);
  }

  const contar = (n, nome) => (n ? [`${n} ${nome}${n > 1 ? 's' : ''}`] : []);
  // O que falta hoje. O que não está ligado no config.json fica de fora; o que falhou é dito.
  function compromissosDoDia(a, l, agora) {
    const comAgenda = a?.configurada !== false, comLembretes = l?.configurada !== false;
    if (!comAgenda && !comLembretes) return [];
    const eventos = comAgenda && a?.eventos, itens = comLembretes && l?.itens;
    const tem = [...contar(eventos ? valem(eventos, agora).length : 0, 'compromisso'), ...contar(itens ? abertosHoje(itens, agora).length : 0, 'lembrete')];
    const falhas = [...(comAgenda && !eventos ? ['Não consegui ler a agenda.'] : []), ...(comLembretes && !itens ? ['Não consegui ler os lembretes.'] : [])];
    const idade = eventos && a.velho ? ` (agenda de ${hora(a.quando, agora)})` : '';
    if (tem.length) return [`Hoje: ${tem.join(' e ')}${idade}.`, ...falhas];
    return falhas.length ? falhas : [comAgenda ? `Nada marcado para hoje${idade}.` : 'Nenhum lembrete para hoje.'];
  }

  function fraseDoDia(cumprimento, { clima, agenda, lembretes }, { bruto = false, vez = 0, rotina = null, agora = Date.now() } = {}) {
    const lista = COMENTARIOS[bruto ? 'bruto' : 'normal'][cumprimento];
    const fim = rotina && rotina.resultado !== 'feita' ? rotina.texto : lista[vez % lista.length];
    return [...(bruto ? [] : [`${cumprimento}.`]), ...compromissosDoDia(agenda, lembretes, agora), tempo(clima, agora), fim].join(' ');
  }
  return { entenderCumprimento, fraseDoDia, COMENTARIOS };
})();

if (typeof module !== 'undefined') module.exports = dia; // só para o teste no Node
