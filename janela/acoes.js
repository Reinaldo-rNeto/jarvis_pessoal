/*
  Ações do Ultron no PC: a lista fechada, a conferência de cada pedido, a confirmação e a trava do pânico.

  O que faz: recebe o nome de uma ação e os parâmetros, confere tudo e decide: barrar, simular, perguntar ou executar.
  Não abre janela nem programa. Quem executa de verdade são os "executores" que o main.js entrega.
  Como testar:  npm test

  O que devolve em "resultado":
    barrada       fora da lista, ou parâmetro inválido
    travada       o pânico está ligado
    simulada      modo simulado: só diz o que faria
    indisponivel  ainda não há como executar
    confirmar     perguntou e espera a resposta; vem com "codigo" e "prazo"
    cancelada     a resposta foi não
    expirada      a resposta demorou, ou a pergunta já não valia
    feita         executou
    falhou        tentou e não conseguiu

  Perguntas rápidas:
  - Como entra uma ação nova? Uma linha em ACOES, com risco, parâmetros e a frase. O que não está ali não roda.
  - Dá para passar um comando pelo texto do pedido? Não. O parâmetro é só a chave de algo já cadastrado no
    config.json, ou um número. O caminho e os argumentos saem do cadastro, nunca do pedido.
  - O que ele já executa? No modo real, abre programas, pastas e sites do cadastro, controla volume e mídia e tira
    print (executores.js). Fechar programa, bloquear e suspender só depois do meu ok.
  - Como funciona a confirmação? Vale 15 segundos e uma vez só, para o que foi perguntado. Outro pedido, esconder o
    Ultron ou o pânico cancelam. O prazo é conferido aqui, não na tela. No modo simulado ele nem pergunta.
  - Alguma ação vale no modo simulado? Só as de lembrete (anotar, concluir e adiar), que mexem na nota do vault e não no PC. O
    pânico segura essas também.
  - O modo bruto muda alguma coisa aqui? Não. Este arquivo nem sabe que ele existe.
*/
'use strict';
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');

const PRAZO = 15000; // ms para responder a uma confirmação

// Cada parâmetro tem uma conferência. As chaves valem só se estiverem no cadastro (hasOwn ignora "constructor" e afins).
const chaveDe = (grupo) => (v, cadastro) => typeof v === 'string' && Object.hasOwn(cadastro[grupo], v);
const programa = chaveDe('programas'), pasta = chaveDe('pastas'), site = chaveDe('sites');
const nivel = (v) => Number.isInteger(v) && v >= 0 && v <= 100;
// Uma linha só, sem caractere de controle: o assunto não consegue criar outra linha na nota
const assunto = (v) => typeof v === 'string' && v.trim() === v && v !== '' && v.length <= 120 && !/[\p{C}\u2028\u2029]/u.test(v);
const instante = (v) => Number.isInteger(v) && v > 0 && v < Date.now() + 10 * 366 * 864e5; // até 10 anos; se já passou, o lembretes.js recusa
const aviso = (v) => Number.isInteger(v) && v > 0; // número de um aviso que está na tela; o lembrete sai do avisos.js, não do pedido

// risco 'livre': pode executar direto. risco 'confirmar': só depois do meu ok, com a pergunta escrita em "pergunta".
// noSimulado: executa também no modo simulado.
const ACOES = {
  abrir_programa: { risco: 'livre', parametros: { programa }, faria: (p, c) => `abriria ${c.programas[p.programa].nome}` },
  abrir_pasta: { risco: 'livre', parametros: { pasta }, faria: (p, c) => `abriria a pasta ${c.pastas[p.pasta].nome}` },
  abrir_site: { risco: 'livre', parametros: { site }, faria: (p, c) => `abriria o site ${c.sites[p.site].nome}` },
  volume_aumentar: { risco: 'livre', parametros: {}, faria: () => 'aumentaria o volume' },
  volume_baixar: { risco: 'livre', parametros: {}, faria: () => 'baixaria o volume' },
  volume_definir: { risco: 'livre', parametros: { nivel }, faria: (p) => `deixaria o volume em ${p.nivel}%` },
  volume_silenciar: { risco: 'livre', parametros: {}, faria: () => 'silenciaria o som' },
  midia_tocar: { risco: 'livre', parametros: {}, faria: () => 'daria play' },
  midia_pausar: { risco: 'livre', parametros: {}, faria: () => 'pausaria' },
  midia_proxima: { risco: 'livre', parametros: {}, faria: () => 'passaria para a próxima' },
  midia_anterior: { risco: 'livre', parametros: {}, faria: () => 'voltaria para a anterior' },
  tirar_print: { risco: 'livre', parametros: {}, faria: () => 'tiraria um print' },
  anotar_lembrete: { risco: 'livre', noSimulado: true, parametros: { texto: assunto, quando: instante } },
  concluir_lembrete: { risco: 'livre', noSimulado: true, parametros: { aviso } },
  adiar_lembrete: { risco: 'livre', noSimulado: true, parametros: { aviso } },
  fechar_programa: { risco: 'confirmar', parametros: { programa }, faria: (p, c) => `pediria ok para fechar ${c.programas[p.programa].nome}`, pergunta: (p, c) => `Fechar ${c.programas[p.programa].nome}?` },
  bloquear_tela: { risco: 'confirmar', parametros: {}, faria: () => 'pediria ok para bloquear a tela', pergunta: () => 'Bloquear a tela?' },
  suspender: { risco: 'confirmar', parametros: {}, faria: () => 'pediria ok para suspender o PC', pergunta: () => 'Suspender o PC?' },
};

// Exige exatamente os parâmetros da ação: faltando, sobrando ou inválido, não passa.
function parametrosCertos(acao, p, cadastro) {
  if (p === null || typeof p !== 'object' || Array.isArray(p)) return false;
  const esperados = Object.keys(acao.parametros);
  return Object.keys(p).length === esperados.length && esperados.every((k) => Object.hasOwn(p, k) && acao.parametros[k](p[k], cadastro));
}

/*
  cadastro:   { programas, pastas, sites }, como o lerConfig devolve
  trava:      o que o criarTrava devolve
  executores: { nome_da_acao: async (parametros, cadastro) => frase para a tela, ou nada }
  modoReal:   função que responde true só quando o modo real está valendo
  registrar:  função (acao, resultado)
  agora:      relógio, trocado só nos testes
*/
function criarAcoes({ cadastro, trava, executores = {}, modoReal, registrar, agora = Date.now }) {
  let pendente = null; // a pergunta aberta: { codigo, nome, p, desde }. Só existe uma por vez.

  // O que impede agora, ou null se está liberado. Conferido no pedido e de novo na hora do ok.
  function impedimento(nome, p) {
    if (trava.travada()) return ['travada', 'Ações travadas. Destrave na bandeja.'];
    if (!modoReal() && !ACOES[nome].noSimulado) return ['simulada', `Simulado: eu ${ACOES[nome].faria(p, cadastro)}.`];
    return Object.hasOwn(executores, nome) ? null : ['indisponivel', 'Ainda não faço isso de verdade.'];
  }
  async function executar(nome, p) {
    try {
      const frase = await executores[nome](p, cadastro);
      return ['feita', frase || 'Pronto.'];
    } catch (e) {
      console.warn(`Falha em ${nome}:`, e.message); // o detalhe técnico fica no terminal
      return ['falhou', e.aviso || 'Não consegui fazer isso.']; // aviso: motivo escrito para a tela
    }
  }
  async function decidir(nome, p) {
    if (typeof nome !== 'string' || !Object.hasOwn(ACOES, nome)) return ['barrada', 'Isso não está na minha lista de ações.'];
    const acao = ACOES[nome];
    if (!parametrosCertos(acao, p, cadastro)) return ['barrada', nome === 'volume_definir' ? 'O volume vai de 0 a 100.' : 'Pedido inválido. Não fiz nada.'];
    const nao = impedimento(nome, p);
    if (nao) return nao;
    if (acao.risco === 'livre') return executar(nome, p);
    pendente = { codigo: randomUUID(), nome, p: { ...p }, desde: agora() };
    return ['confirmar', acao.pergunta(p, cadastro), { codigo: pendente.codigo, prazo: PRAZO }];
  }
  async function resolver({ nome, p, desde }, sim) {
    const passou = agora() - desde;
    if (passou < 0 || passou >= PRAZO) return ['expirada', 'O tempo acabou. Não fiz nada.']; // negativo: mexeram no relógio
    if (sim !== true) return ['cancelada', 'Certo, não fiz nada.'];
    return impedimento(nome, p) || executar(nome, p);
  }
  return {
    async pedir(nome, p) {
      pendente = null; // um pedido novo cancela a pergunta aberta
      const [resultado, texto, extra] = await decidir(nome, p);
      // Nome fora da lista pode ser qualquer texto, então não vai para o registro
      registrar(typeof nome === 'string' && Object.hasOwn(ACOES, nome) ? nome : 'desconhecida', resultado);
      return { resultado, texto, ...extra };
    },
    // Resposta a uma pergunta. Só vale o código da que está aberta, e uma vez só.
    async responder(codigo, sim) {
      if (!pendente || codigo !== pendente.codigo) return { resultado: 'expirada', texto: 'Essa pergunta não vale mais.' };
      const pergunta = pendente;
      pendente = null; // antes de executar, para um clique repetido não executar de novo
      const [resultado, texto] = await resolver(pergunta, sim);
      registrar(pergunta.nome, resultado);
      return { resultado, texto };
    },
    esquecer() { pendente = null; }, // o Ultron foi escondido
    // O que a tela pode saber: nomes e apelidos. Caminhos e endereços ficam aqui.
    catalogo: () => [['programa', 'programas'], ['pasta', 'pastas'], ['site', 'sites']].flatMap(([tipo, grupo]) =>
      Object.entries(cadastro[grupo]).map(([id, { nome, apelidos }]) => ({ tipo, id, nome, apelidos }))),
  };
}

// Trava do pânico. Existe enquanto o arquivo existir, por isso continua valendo depois de reiniciar.
function criarTrava(arquivo) {
  let ligada;
  try { fs.statSync(arquivo); ligada = true; } catch (e) { ligada = e.code !== 'ENOENT'; } // na dúvida, começa travado
  return {
    travada: () => ligada,
    travar() {
      ligada = true; // vale na hora, mesmo que a gravação falhe
      try { fs.writeFileSync(arquivo, ''); } catch (e) { console.warn('A trava vale só até fechar o Ultron:', e.message); }
    },
    // Devolve false se não conseguiu; nesse caso, continua travado
    destravar() {
      try { fs.rmSync(arquivo, { force: true }); ligada = false; } catch (e) { console.warn('Não consegui destravar:', e.message); }
      return !ligada;
    },
  };
}

module.exports = { ACOES, PRAZO, criarAcoes, criarTrava };
