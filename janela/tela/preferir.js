/*
  Entende os pedidos sobre as preferências, reconhece dado sensível e monta as respostas. Não lê nem grava a nota; isso é com o
  preferencias.js.

  O que entenderPreferencia devolve:
    { guardar: texto }     pronto para guardar
    { longo: true }        passou de 120 letras
    { falta: true }        faltou dizer o quê
    { lista: true }        perguntaram o que ele sabe
    { esquecer: null }     "esquece isso": a última citada
    { esquecer: termo }    "esquece o café": a que combina com o termo
    null                   não era com as preferências
  procurar(termo, itens) devolve as preferências que combinam. Se uma é igual ao termo, só ela.
  ehSensivel(texto) diz se parece senha, chave, documento, dado bancário ou de saúde.

  Como testar:  npm test

  Perguntas rápidas:
  - "Me lembra que..." guarda preferência? Não, com "me" é sempre lembrete.
  - "Lembra que amanhã às 10h eu tenho reunião"? Lembrete, porque tem horário. "Lembra que eu prefiro acordar às 7h" é
    preferência, por causa do "prefiro".
  - Ele guarda o que eu digo por acaso? Não. Sem "lembra que", "guarda que" ou parecido, nada é guardado.
  - O filtro pega tudo? Não. Ele conhece palavras e formatos comuns, e um caso diferente pode passar. Também pode recusar algo
    inocente; nesse caso, escreva direto na nota.
  - Por que tudo dentro de uma função? As telas dividem os mesmos nomes; assim os daqui não batem com os dos outros arquivos.
*/
'use strict';
const preferir = (() => {
  const MAXIMO = 120, CABE = 43; // letras de uma preferência e letras que a barra mostra sem cortar
  const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ---- Pedidos. A frase chega sem acento e em minúsculas ----
  const CHAMOU = /^ultron[ ,]*/, GENTILEZA = /[\s,.!?]*(?:\b(?:por favor|pra mim|para mim)\b[\s,.!?]*)*$/;
  const GUARDA = /^(?:guard[ae]|anot[ae]|memoriz[ae]|aprend[ae]|grav[ae]|saiba|nao esque(?:ce|ca)|(?<lembra>lembr[ae](?:[- ]se)?))(?: (?:de )?que)(?![a-z0-9])[\s,:]*/;
  // Depois de "lembra que": com estes verbos é preferência, mesmo que a frase tenha hora
  const FORTE = /^(?:eu )?(?:nao |nunca |sempre |so )?(?:prefiro|gosto|adoro|amo|odeio|detesto|curto|costumo|sou|moro|uso|suporto)\b/;
  // Com estes começos, só se não tiver dia nem hora. "Eu tenho que pagar" é lembrete.
  const FRACO = /^(?!(?:eu )?(?:tenho|preciso|vou|devo|quero)\b)(?:(?:eu|nao|nunca|sempre)|(?:[oa]s? )?(?:meus?|minhas?))(?![a-z0-9])/;
  const LISTA = /^(?:o que (?:(?:voce|vc|ce|tu) )?(?:ja )?(?:sabes?|lembras?|guardou|aprendeu)(?: (?:sobre|de|a meu respeito))?(?: mim)?|(?:(?:quais(?: sao)?|mostra|me mostra|ve|lista|abre) )?(?:as )?(?:minhas )?preferencias)$/;
  const ESQUECE = /^(?:esque(?:ce|ca|cer)|(?:apag|remov|tir)(?:a|e|ar)(?= (?:a |essa |esta |minha |a minha )?(?:ultima )?preferencia\b))(?:[- ]se)?(?![a-z0-9])\s*(?<resto>.*)$/;
  const ISSO = /^(?:isso|iss[ao] ai|essa|esse|ess[ae] (?:ai|ultima|preferencia)|(?:a |minha |a minha )?(?:ultima|ultima preferencia))$/;

  // texto: como foi escrito. t: o mesmo, sem acento e em minúsculas. temHora: a frase tem dia ou hora (quem sabe é o lembrar.js).
  function entenderPreferencia(texto, t, temHora = false) {
    let original = texto.normalize('NFC').trim();
    if (original.length !== t.length) original = t; // letra rara que muda de tamanho: fica sem os acentos
    const inicio = CHAMOU.exec(t)?.[0].length ?? 0, final = Math.max(inicio, t.search(GENTILEZA)), frase = t.slice(inicio, final);
    if (LISTA.test(frase)) return { lista: true };

    const guarda = GUARDA.exec(frase);
    if (guarda) {
      const resto = frase.slice(guarda[0].length);
      if (guarda.groups.lembra && resto && !FORTE.test(resto) && (temHora || !FRACO.test(resto))) return null; // é um lembrete
      // "Eu prefiro" vira "Prefiro": a lista já é sobre você
      const limpo = original.slice(inicio + guarda[0].length, final).replace(/^eu\s+/i, '').replace(/[\s\p{C}\u2028\u2029]+/gu, ' ').trim();
      if (!limpo) return { falta: true };
      return limpo.length > MAXIMO ? { longo: true } : { guardar: maiuscula(limpo) };
    }

    const esquece = ESQUECE.exec(frase);
    if (!esquece || !esquece.groups.resto) return null; // só "esquece" pode ser "deixa pra lá"
    const resto = esquece.groups.resto;
    if (ISSO.test(resto)) return { esquecer: null };
    return { esquecer: resto.replace(/^(?:(?:a |minha |a minha )?preferencia )/, '').replace(/^(?:de |d[oa]s? |sobre )?(?:que )?(?:eu )?(?:[oa]s? )?/, '') };
  }

  // ---- Achar a preferência pelo que foi dito ----
  const LIGACAO = new Set(['a', 'o', 'as', 'os', 'um', 'uma', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'e', 'que', 'eu', 'meu', 'minha', 'meus', 'minhas', 'sobre', 'com', 'por', 'pra', 'para']);
  const palavras = (s) => semAcento(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const igual = (a, b) => palavras(a).join(' ') === palavras(b).join(' ');
  function procurar(termo, itens) {
    const iguais = itens.filter((i) => igual(i, termo));
    if (iguais.length) return iguais.slice(0, 1);
    const pedidas = palavras(termo).filter((p) => !LIGACAO.has(p));
    return pedidas.length ? itens.filter((i) => { const tem = palavras(i); return pedidas.every((p) => tem.includes(p)); }) : [];
  }

  // ---- Dado sensível: recusado antes de gravar ----
  const SENSIVEL = [
    /\b(?:senhas?|password|passwd|passphrase|pin|puk|token|cvv|cvc|credencia(?:l|is)|login|2fa)\b|\bapi ?key\b|\bsecret\b|\bchaves?\b|\bcodigo de (?:acesso|seguranca|verificacao)\b/,
    /\b(?:cpf|rg|cnh|cnpj|pis|pasep|nis|passaporte|identidade|titulo de eleitor|carteira de (?:trabalho|motorista))\b/,
    /\bpix\b|\bcartao (?:de credito|de debito|do banco|final)\b|\b(?:numero|validade|limite) d[oe] (?:meu )?cartao\b|\bconta (?:corrente|poupanca|bancaria|no banco|do banco)\b|\bagencia \d|\bnumero da (?:minha )?conta\b|\bsaldo\b|\bsalario\b|\biban\b/,
    /\b(?:doencas?|doente|diagnostic\w*|remedios?|medicamentos?|medicac\w*|alergi\w*|intoleran\w*|depress\w*|ansiedade|ansios[oa]|diabet\w*|cancer|hiv|aids|asma\w*|epilep\w*|hipertens\w*|pressao alta|tdah|autis\w*|bipolar|gravid\w*|terapia|terapeuta|psicolog\w*|psiquiatr\w*|cirurgia|tratamento|sintomas?|exames? (?:de|medico)\w*|tipo sanguineo|plano de saude|antidepressiv\w*)\b/,
  ];
  const FORMATOS = [
    /(?:\d[\s./-]?){9,}/, // CPF, cartão, telefone, conta: nove números ou mais, mesmo com pontos e espaços
    /\b(?:sk|pk|ghp|gho|xox[abp]|nvapi|glpat)[-_]\w{6,}|\bgithub_pat_\w+|\bAKIA[A-Z0-9]{8,}|\bAIza[\w-]{10,}|\beyJ[\w-]{10,}/, // chaves conhecidas
    /(?=[\w+/=-]*\d)(?=[\w+/=-]*[a-z])[\w+/=-]{20,}/i, // sequência comprida com letras e números
    /-----BEGIN/,
  ];
  const ehSensivel = (texto) => SENSIVEL.some((r) => r.test(semAcento(texto))) || FORMATOS.some((r) => r.test(texto));

  // ---- Respostas, do tamanho da barra ----
  function comTexto(comeco, texto, fim = '.') {
    const sobra = CABE - comeco.length - 1 - fim.length;
    return `${comeco} ${texto.length > sobra ? texto.slice(0, sobra - 1).trimEnd() + '…' : texto}${texto.length > sobra && fim === '.' ? '' : fim}`;
  }
  function fraseDasPreferencias(p) {
    if (p && !p.configurada) return 'Falta o campo vault no config.json.';
    if (!p || !p.itens) return 'Não consegui ler a nota das preferências.';
    const conflito = p.conflito ? 'Nota com conflito. ' : '';
    if (!p.itens.length) return conflito + (conflito ? 'Nada guardado.' : 'Ainda não guardei nada sobre você.');
    return conflito + (p.itens.length === 1 ? 'Sei uma coisa sobre você.' : `Sei ${p.itens.length} coisas sobre você.`);
  }
  return { MAXIMO, entenderPreferencia, procurar, igual, ehSensivel, comTexto, fraseDasPreferencias };
})();

if (typeof module !== 'undefined') module.exports = preferir; // para o preferencias.js, o acoes.js e o teste no Node
