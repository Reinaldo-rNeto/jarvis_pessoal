/*
  Entende quando você ensina um atalho: uma frase sua que leva a um pedido. Não lê nem grava; isso é com o correcoes.js.

  O que entenderAtalho devolve:
    { frase, pedido }          "quando eu disser hora do jogo, faz abre o Spotify"
    { frase: null, pedido }    "quando eu disser isso, faz abre o Spotify": a frase é o último pedido falado
    { falta: true }            a frase ficou pela metade
    { desfazer: true }         "desfaz o último atalho"
    { esquecer: frase }        "apaga o atalho hora do jogo"
    { lista: true }            "quais são os meus atalhos?"
    null                       não era com os atalhos
  achar(texto, itens) devolve o atalho daquela frase, ou null.

  Como testar:  npm test

  Perguntas rápidas:
  - O atalho executa direto? Não. Ele só troca a sua frase pelo pedido, que segue o caminho normal: confirmação, modo simulado e pânico.
  - "Que hora do jogo é essa?" chama o atalho "hora do jogo"? Não. Só a frase inteira, sem ligar para acento e maiúscula.
  - Um atalho pode chamar outro? Não. A troca acontece uma vez só, então não há como ficar rodando em círculo.
  - Quem confere se o pedido existe? O tela.js, com a mesma lista que usa para os pedidos comuns.
*/
'use strict';
const atalhar = (() => {
  const { igual, limpar, temPeso, semAcento } = typeof module !== 'undefined' ? require('./corrigir') : corrigir;
  const FRASE = 60, PEDIDO = 120; // letras que cabem em cada parte

  // ---- Ensinar. "Falar com a Ana" e "disser que vou" são conversa, não atalho ----
  const INICIO = /^(?:ultron[\s,]+)?(?:n[ãa]o (?:era|é|e|foi) iss?o[\s,.;:]+)?(?:quando|(?:toda vez|sempre) que) eu (?:disser|falar|pedir|digo|falo)[\s,:]+(?!(?:que|com|de|do|da|sobre|para|pra)\s)(?<resto>.+)$/iu;
  const FAZ = '(?:ent[ãa]o\\s+)?(?:voc[êe]\\s+)?(?:faz|fa[çc]a)[\\s,:]+';
  // Do sinal mais claro para o mais fraco: vírgula com "faz", só a vírgula, só o "faz" ou o "você"
  const DIVISOES = [`[,.;:]\\s*${FAZ}`, '[,.;:]\\s+(?:ent[ãa]o\\s+)?(?:voc[êe]\\s+)?', `\\s${FAZ}`, '\\svoc[êe]\\s+'].map((meio) => new RegExp(`^(?<frase>.+?)\\s*${meio}(?<pedido>.+)$`, 'iu'));
  const ISSO = /^(?:isso|isso ai)$/;
  // ---- Cuidar dos que já existem ----
  const DESFAZ = /^(?:desfaz|desfaca|apaga|esquece|remove) (?:o |esse |meu |o meu )?(?:ultimo )?atalho$/;
  const ESQUECE = /^(?:apaga|esquece|remove) (?:o )?(?:meu )?atalho (?:d[eoa] )?(?<frase>.+)$/;
  const LISTA = /^(?:(?:quais(?: sao)?|mostra|me mostra|lista|ve) )?(?:os )?(?:meus |seus )?atalhos$/;

  // Tira o "Ultron" do começo e as gentilezas do fim
  const enxugar = (s) => limpar(limpar(s).replace(/^ultron(?![\p{L}\p{N}])/iu, '').replace(/[\s,.]+(?:por favor|pra mim|para mim)$/iu, ''));

  function entenderAtalho(texto) {
    const original = limpar(texto.normalize('NFC')), m = INICIO.exec(original);
    if (m) {
      const partes = DIVISOES.map((d) => d.exec(m.groups.resto)).find(Boolean);
      const frase = partes && enxugar(partes.groups.frase), pedido = partes && enxugar(partes.groups.pedido);
      return frase && pedido ? { frase: ISSO.test(semAcento(frase)) ? null : frase, pedido } : { falta: true };
    }
    const t = semAcento(enxugar(original));
    if (DESFAZ.test(t)) return { desfazer: true };
    if (LISTA.test(t)) return { lista: true };
    const esquece = ESQUECE.exec(t);
    return esquece ? { esquecer: esquece.groups.frase } : null;
  }

  const achar = (texto, itens) => { const dito = enxugar(texto); return (dito && itens.find((i) => igual(i.frase, dito))) || null; };
  // Frase só com "sim", "o" ou "para" apareceria em qualquer conversa, então não vira atalho
  const cabe = (frase, pedido) => frase.length <= FRASE && pedido.length <= PEDIDO && temPeso(frase) && /[\p{L}\p{N}]/u.test(pedido) && !igual(frase, pedido);
  return { FRASE, PEDIDO, entenderAtalho, enxugar, achar, cabe };
})();

if (typeof module !== 'undefined') module.exports = atalhar; // para o correcoes.js e o teste no Node
