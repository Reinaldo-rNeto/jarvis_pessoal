/*
  Navegar: entende os pedidos para o Chrome. Abrir abas, pesquisar e digitar.

  O que dá para pedir:
    "abre uma aba do youtube", "abre o gmail no chrome", "nova aba"
    "abre as abas do youtube, gmail e github"       até 8 de uma vez
    "abre uma aba em globo.com", "abre globo ponto com"
    "pesquisa receita de bolo", "pesquisa lo-fi no youtube", "procura farmácia no maps"
    "digita bom dia, pessoal", "escreve meu nome no chrome"      escreve no campo em que o cursor está
    "digita bom dia e aperta enter"                 pede o seu ok antes, porque o Enter pode enviar

  O que faz: só entende a frase e devolve a lista de ações. Quem confere e executa é o processo principal (acoes.js).
  Como testar:  npm test

  Perguntas rápidas:
  - E um site que não está no config.json? Com o endereço ("globo.com"), abre. Só com o nome, pesquisa no Google.
  - "Escreve um poema" digita no Chrome? Não, isso é com o cérebro. "Escreve" só digita com "no chrome" ou "no campo" no fim.
  - Ele guarda o que digitou? Não. O registro só tem o nome da ação.
*/
'use strict';
const navegar = (() => {
  const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const CHAMOU = /^(?:ultron[ ,]*)?(?:(?:voce )?(?:pode|consegue) )?/;
  const GENTILEZA = /[\s,.!?]*(?:\b(?:por favor|pra mim|para mim|agora)\b[\s,.!?]*)*$/;
  const MAXIMO = 8, TEXTO = 500, BUSCA = 200;
  const CHROME = '(?:google )?(?:chrome|navegador)';
  const DOMINIO = /^(?:https?:\/\/)?(?:www\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}(?:\/\S*)?$/i;

  const ABA = new RegExp(`^(?:(?:abr[aei]\\w*|cri[ae]\\w*|quero) )?(?:(?:uma|outra|mais uma|as|umas|duas|tres|a) )?(?:novas? )?(?:abas?|guias?)(?: novas?)?(?: (?:no|do) ${CHROME})?(?: (?:com |para |pra |pro |em |n[oa] )?(?:o |a |os |as )?(?:sites? )?(?:d[oae]s? )?(.+))?$`);
  const NO_CHROME = new RegExp(`^abr[aei]\\w* (.+?) (?:n[oa]|em) (?:${CHROME}|(?:uma |outra )?(?:nova )?(?:aba|guia)(?: nova)?)$`);
  const ABRE = /^(?:abr[aei]\w*|entr[ae]\w* (?:no|na|em)) (?:o |a )?(?:site )?(?:d[oae] )?(\S+)$/;
  const ONDE = { youtube: 'youtube', maps: 'maps', 'google maps': 'maps', mapa: 'maps', google: 'google', chrome: 'google', 'google chrome': 'google', navegador: 'google', internet: 'google', web: 'google' };
  const LUGAR = Object.keys(ONDE).sort((a, b) => b.length - a.length).join('|');
  const PESQUISA = /^(?:pesquis\w*|busc[aoq]\w*|procur\w*) /;
  const NO_FIM = new RegExp(` (?:n[oa]|dentro do) (${LUGAR})$`), NO_COMECO = new RegExp(`^(?:n[oa]) (${LUGAR}) (?:por |sobre )?`);
  const TOCA = /^(?:toc|coloc|bot|poe|ponh|mostr)\w* (.+) no youtube$/;
  const DIGITA = /^(?:digit[aeo]\w*) (?:(?:isso|assim)[ :,]+)?/, ESCREVE = /^(?:escrev\w*) (?:(?:isso|assim)[ :,]+)?/;
  const NO_CAMPO = new RegExp(`[\\s,]+(?:(?:n[oa] ${CHROME})|(?:n[oa] (?:campo|aba|pagina|site|barra)(?: d[oa] ${CHROME})?)|aqui)$`);
  const ENTER = /[\s,.]+(?:e )?(?:(?:da|de|aperta|aperte|pressiona|tecla) (?:o |um )?enter|envia|envie|manda|mande)$/;

  // Endereço completo, ou null. "globo ponto com" também vale, porque é assim que se fala
  function endereco(s) {
    const t = s.trim().replace(/\s+(?:ponto|dot)\s+/gi, '.').replace(/\s+(?:barra)\s+/gi, '/').replace(/[.,]+$/, '');
    return DOMINIO.test(t) ? 'https://' + semAcento(t.match(/^(?:https?:\/\/)?([^/]*)/i)[1]) + t.replace(/^(?:https?:\/\/)?[^/]*/i, '') : null;
  }
  const buscar = (texto, onde) => ({ acao: 'pesquisar', parametros: { texto: texto.slice(0, BUSCA).trim(), onde } });

  // Um nome vira site cadastrado, endereço ou pesquisa no Google
  function abrir(nome, original, cadastro) {
    const site = cadastro.find((i) => i.tipo === 'site' && [i.id, i.nome, ...i.apelidos].some((n) => semAcento(n) === nome));
    if (site) return { acao: 'abrir_site', parametros: { site: site.id } };
    const url = endereco(original);
    return url ? { acao: 'abrir_aba', parametros: { endereco: url } } : buscar(original, 'google');
  }
  function abrirTodos(alvo, original, cadastro) {
    const inteiro = cadastro.some((i) => i.tipo === 'site' && [i.id, i.nome, ...i.apelidos].some((n) => semAcento(n) === alvo)); // um nome com "e" no meio
    const cortes = [];
    if (!inteiro) for (const m of alvo.matchAll(/\s*,\s*(?:e\s+)?|\s+e\s+/g)) cortes.push([m.index, m.index + m[0].length]);
    const partes = []; let de = 0;
    for (const [a, b] of [...cortes, [alvo.length, alvo.length]]) {
      const artigo = alvo.slice(de, a).match(/^(?:(?:outra |uma )?(?:aba )?(?:d[oae]s? |com )?(?:o |a |os |as )?)/)[0].length;
      const nome = alvo.slice(de + artigo, a).trim();
      if (nome) partes.push(abrir(nome, original.slice(de + artigo, a).trim(), cadastro));
      de = b;
    }
    return partes.slice(0, MAXIMO);
  }

  // Devolve { acoes: [{ acao, parametros }] }, { falta: 'texto' } ou { longo: true }; null quando não é com o Chrome.
  // noCerebro: o segundo cérebro está aberto, e lá "pesquisa X" é procurar uma nota
  function entenderChrome(texto, cadastro, noCerebro = false) {
    let o = texto.normalize('NFC').trim(), t = semAcento(o);
    if (o.length !== t.length) o = t; // letra rara que muda de tamanho: fica sem os acentos, para os cortes baterem
    const inicio = CHAMOU.exec(t)[0].length;
    o = o.slice(inicio); t = t.slice(inicio);
    const cortar = (a, b) => { o = o.slice(a, b); t = t.slice(a, b); };

    // Digitar vem antes de tirar as gentilezas: "agora" e a pontuação podem ser parte do texto
    const digita = DIGITA.exec(t) || (NO_CAMPO.test(t.replace(/[\s.!?]+$/, '').replace(ENTER, '')) && ESCREVE.exec(t));
    if (/^digit[aeo]\w*$/.test(t)) return { falta: 'texto' };
    if (digita) {
      cortar(digita[0].length);
      let enter = false;
      const limpo = t.replace(/[\s.!?]+$/, ''), manda = limpo.match(ENTER);
      if (manda) { enter = true; cortar(0, manda.index); }
      const campo = t.replace(/[\s.!?]+$/, '').match(NO_CAMPO);
      if (campo) cortar(0, campo.index);
      if (!enter && campo) { const m = t.match(ENTER); if (m) { enter = true; cortar(0, m.index); } }
      const final = o.replace(/^["“'](.*)["”']$/, '$1').replace(/[\s\p{C}\u2028\u2029]+/gu, ' ').trim();
      if (!final) return { falta: 'texto' };
      if (final.length > TEXTO) return { longo: true };
      return { acoes: [{ acao: enter ? 'digitar_enter' : 'digitar', parametros: { texto: final } }] };
    }

    cortar(0, t.search(GENTILEZA));
    if (/\b(?:segundo|second|meu) (?:cerebro|brain)\b/.test(t)) return null;

    const toca = TOCA.exec(t);
    if (toca) { const a = t.indexOf(toca[1]); return { acoes: [buscar(o.slice(a, a + toca[1].length), 'youtube')] }; }

    const pesquisa = PESQUISA.exec(t);
    if (pesquisa) {
      const verbo = pesquisa[0];
      cortar(verbo.length);
      let onde = null;
      const comeco = NO_COMECO.exec(t), fim = NO_FIM.exec(t);
      if (comeco) { onde = ONDE[comeco[1]]; cortar(comeco[0].length); } else if (fim) { onde = ONDE[fim[1]]; cortar(0, fim.index); }
      if (!onde && (noCerebro || !verbo.startsWith('pesquis'))) return null; // "procura docker" sem lugar é com o segundo cérebro
      const por = t.match(/^(?:por|sobre) /);
      if (por) cortar(por[0].length);
      return t.trim() ? { acoes: [buscar(o, onde || 'google')] } : null;
    }

    const aba = ABA.exec(t);
    if (aba) {
      if (!aba[1]) return { acoes: [{ acao: 'nova_aba', parametros: {} }] };
      return { acoes: abrirTodos(aba[1], o.slice(t.length - aba[1].length), cadastro) };
    }
    const noChrome = NO_CHROME.exec(t);
    if (noChrome) { const a = t.indexOf(noChrome[1], 4); return { acoes: abrirTodos(noChrome[1], o.slice(a, a + noChrome[1].length), cadastro) }; }
    const falado = t.replace(/\s+ponto\s+/g, '.'), soEndereco = ABRE.exec(falado);
    if (soEndereco && endereco(soEndereco[1])) return { acoes: [{ acao: 'abrir_aba', parametros: { endereco: endereco(soEndereco[1]) } }] };
    return null;
  }
  return { entenderChrome, endereco };
})();
if (typeof module !== 'undefined') module.exports = navegar; // só para o teste no Node
