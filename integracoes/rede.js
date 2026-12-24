/*
  Rede das integrações: faz um pedido e devolve { status, texto, espera }.

  O que faz: criarRede(dominios) devolve pedir(url, opcoes), que só fala com os domínios da lista, por https,
  sem seguir redirecionamento, com prazo e tamanho máximo. "espera" são os segundos que o site pediu, se pediu.
  Como testar, na pasta integracoes:  npm test

  Perguntas rápidas:
  - Por que a lista de domínios? O pedido leva o acesso à sua conta. Assim ele não vai parar em outro site.
  - Ele tenta de novo sozinho? Não. Repetir "próxima" sem saber se a primeira valeu pularia duas músicas.
  - O que é a falhaClara? Um erro com uma frase que pode ser mostrada, igual à do executores.js da janela.
*/
'use strict';
const PRAZO = 10000; // ms para o site responder tudo
const LIMITE = 2e6; // bytes

const falhaClara = (aviso) => Object.assign(new Error(aviso), { aviso });

// buscar vem de fora só para o teste poder usar uma internet de mentira
function criarRede(dominios, buscar = fetch) {
  return async function pedir(url, opcoes = {}) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.port || u.username || u.password || !dominios.includes(u.hostname)) throw new Error('endereço fora da lista');
    try {
      const r = await buscar(u.href, { ...opcoes, redirect: 'error', signal: AbortSignal.timeout(PRAZO) });
      const partes = [];
      let total = 0;
      for await (const parte of r.body || []) { // conta enquanto baixa, para parar antes de encher a memória
        total += parte.length;
        if (total > LIMITE) throw new Error('resposta grande demais');
        partes.push(parte);
      }
      const espera = Number.parseInt(r.headers.get('retry-after'), 10);
      return { status: r.status, texto: Buffer.concat(partes).toString('utf8'), espera: Number.isFinite(espera) ? espera : null };
    } catch (e) {
      throw Object.assign(falhaClara(`Não consegui falar com ${u.hostname}. Veja a internet.`), { cause: e });
    }
  };
}

module.exports = { criarRede, falhaClara };
