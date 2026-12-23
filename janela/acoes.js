/*
  Ações do Ultron no PC: a lista fechada, a conferência de cada pedido e a trava do pânico.

  O que faz: recebe o nome de uma ação e os parâmetros, confere tudo e decide: barrar, simular ou executar.
  Não abre janela nem programa. Quem executa de verdade são os "executores" que o main.js entrega.
  Como testar:  npm test

  O que devolve em "resultado":
    barrada       fora da lista, ou parâmetro inválido
    travada       o pânico está ligado
    simulada      modo simulado: só diz o que faria
    indisponivel  ainda não há como executar, ou falta a confirmação
    feita         executou
    falhou        tentou e não conseguiu

  Perguntas rápidas:
  - Como entra uma ação nova? Uma linha em ACOES, com risco, parâmetros e a frase. O que não está ali não roda.
  - Dá para passar um comando pelo texto do pedido? Não. O parâmetro é só a chave de algo já cadastrado no
    config.json, ou um número. O caminho e os argumentos saem do cadastro, nunca do pedido.
  - O que ele já executa? No modo real, abre programas, pastas e sites do cadastro, controla volume e mídia e tira
    print (executores.js). Fechar programa, bloquear e suspender respondem "indisponivel" até a confirmação ficar pronta.
  - O modo bruto muda alguma coisa aqui? Não. Este arquivo nem sabe que ele existe.
*/
'use strict';
const fs = require('node:fs');

// Cada parâmetro tem uma conferência. As chaves valem só se estiverem no cadastro (hasOwn ignora "constructor" e afins).
const chaveDe = (grupo) => (v, cadastro) => typeof v === 'string' && Object.hasOwn(cadastro[grupo], v);
const programa = chaveDe('programas'), pasta = chaveDe('pastas'), site = chaveDe('sites');
const nivel = (v) => Number.isInteger(v) && v >= 0 && v <= 100;

// risco 'livre': pode executar direto. risco 'confirmar': só depois do meu ok.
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
  fechar_programa: { risco: 'confirmar', parametros: { programa }, faria: (p, c) => `pediria ok para fechar ${c.programas[p.programa].nome}` },
  bloquear_tela: { risco: 'confirmar', parametros: {}, faria: () => 'pediria ok para bloquear a tela' },
  suspender: { risco: 'confirmar', parametros: {}, faria: () => 'pediria ok para suspender o PC' },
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
*/
function criarAcoes({ cadastro, trava, executores = {}, modoReal, registrar }) {
  async function decidir(nome, p) {
    if (typeof nome !== 'string' || !Object.hasOwn(ACOES, nome)) return ['barrada', 'Isso não está na minha lista de ações.'];
    const acao = ACOES[nome];
    if (!parametrosCertos(acao, p, cadastro)) return ['barrada', nome === 'volume_definir' ? 'O volume vai de 0 a 100.' : 'Pedido inválido. Não fiz nada.'];
    if (trava.travada()) return ['travada', 'Ações travadas. Destrave na bandeja.'];
    if (!modoReal()) return ['simulada', `Simulado: eu ${acao.faria(p, cadastro)}.`];
    if (acao.risco !== 'livre' || !Object.hasOwn(executores, nome)) return ['indisponivel', 'Ainda não faço isso de verdade.'];
    try {
      const frase = await executores[nome](p, cadastro);
      return ['feita', frase || 'Pronto.'];
    } catch (e) {
      console.warn(`Falha em ${nome}:`, e.message); // o detalhe técnico fica no terminal
      return ['falhou', e.aviso || 'Não consegui fazer isso.']; // aviso: motivo escrito para a tela
    }
  }
  return {
    async pedir(nome, p) {
      const [resultado, texto] = await decidir(nome, p);
      // Nome fora da lista pode ser qualquer texto, então não vai para o registro
      registrar(typeof nome === 'string' && Object.hasOwn(ACOES, nome) ? nome : 'desconhecida', resultado);
      return { resultado, texto };
    },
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

module.exports = { ACOES, criarAcoes, criarTrava };
