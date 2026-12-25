/*
  Gmail do Ultron, só leitura: mostra até 5 e-mails, com remetente, assunto e uma frase de resumo.

  O que faz: criarGmail() devolve conectar, testar, desconectar, importantes, de e hoje.
  Cada uma devolve a frase que o Ultron mostra. Falha com frase própria vem no campo "aviso" do erro.
  A janela usa buscar(tipo, pessoa, vale), que devolve os mesmos e-mails em campos separados (ver janela/emails.js), e
  situacao(), que diz pelo cofre, sem internet, se há login e quando ele vence (ver janela/conexoes.js).
  Como usar, na pasta integracoes:
    node gmail.js conectar "C:\caminho\do\arquivo.json"   (só na primeira vez; depois, "conectar" basta)
    node gmail.js testar
    node gmail.js importantes          (não lidos que o próprio Gmail marcou como importantes)
    node gmail.js de maria silva       (os últimos dessa pessoa, lidos ou não)
    node gmail.js hoje                 (não lidos que chegaram hoje)
    node gmail.js desconectar
  Como testar o código:  npm test

  Como conseguir o arquivo JSON (uma vez só; guarde fora da pasta do projeto):
    1. Em https://console.cloud.google.com, crie um projeto e ative a "Gmail API".
    2. Na configuração do app, escolha o modo Personal, se aparecer. No modo Testing, o login vence em 7 dias.
    3. Em "Clients", crie um do tipo "Desktop app" (app para computador) e baixe o JSON.
    4. Rode o conectar com o caminho do arquivo. Depois disso, pode apagar o arquivo.

  Perguntas rápidas:
  - Ele pode enviar, apagar ou marcar como lido? Não. A permissão pedida ao Google é só de leitura.
  - Para onde vai o texto do e-mail? Só para o Ollama deste PC (resumo.js). Nada vai para a nuvem nem para o disco.
  - E sem o Ollama? Aparece o começo do e-mail no lugar do resumo.
  - E se o e-mail tiver uma ordem para o Ultron? É só texto: nada aqui executa ação, e os links viram "[link]".
  - Onde o acesso fica? O que dura fica cifrado no cofre (cofre.js). O de 1 hora fica só na memória.
*/
'use strict';
const fs = require('node:fs/promises');
const { criarCofre } = require('./cofre');
const { criarRede, falhaClara } = require('./rede');
const { entrar } = require('./login');
const { criarResumo } = require('./resumo');

const CONTA = 'gmail'; // nome no cofre
const LOGIN = 'https://accounts.google.com/o/oauth2/v2/auth', TOKENS = 'https://oauth2.googleapis.com';
const API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const PERMISSAO = 'https://www.googleapis.com/auth/gmail.readonly';
const MAXIMO = 5; // e-mails por resposta
const TEXTO = 4000; // letras de cada e-mail que vão para o resumo
const FOLGA = 60000; // ms antes do fim em que o acesso já é renovado

const DESLIGADO = 'O Gmail não está conectado. Rode: node gmail.js conectar "C:\\caminho\\do\\arquivo.json"';
const VENCIDO = 'O login do Gmail venceu ou foi retirado. Rode: node gmail.js conectar';

const faltaConectar = (frase) => Object.assign(falhaClara(frase), { conectar: true }); // a janela mostra outra frase, mais curta

function lerJson(texto) { try { return JSON.parse(texto); } catch { return null; } }
// Texto vindo de fora vira uma linha simples, sem caracteres de controle nem invisíveis, que poderiam enganar no terminal
const limpar = (t, limite = 120) => String(t ?? '').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim().slice(0, limite);
const semLinks = (t, limite) => limpar(t, 5000).replace(/(?:https?:\/\/|www\.)\S+/gi, '[link]').slice(0, limite);

// "Maria <maria@x.com>" vira "Maria (maria@x.com)". O endereço aparece sempre, porque o nome qualquer um inventa.
function remetenteDe(valor) {
  const limpo = limpar(valor, 1000), achado = /^([^<]*)<([^<>]+)>$/.exec(limpo);
  if (!achado) return semLinks(limpo, 120) || 'Remetente desconhecido';
  const nome = semLinks(achado[1].replace(/"/g, ''), 60).trim(), endereco = semLinks(achado[2], 120);
  return nome ? `${nome} (${endereco})` : endereco;
}
// Só o nome, para a voz; sem nome, o que vem antes do @
const nomeDe = (remetente) => remetente.replace(/ \([^()]*\)$/, '').replace(/@.*$/, '');

const ENTIDADES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function trocarEntidade(tudo, nome) {
  if (nome[0] !== '#') return ENTIDADES[nome.toLowerCase()] ?? tudo;
  const n = /^#x/i.test(nome) ? Number.parseInt(nome.slice(2), 16) : Number.parseInt(nome.slice(1), 10);
  return n <= 0x10ffff ? String.fromCodePoint(n) : '';
}
// Só para dar texto ao resumo; o resultado nunca é usado como HTML. Anda uma vez pelo texto, sem travar em HTML quebrado.
function semHtml(html) {
  let pulando = null, saida = '';
  for (const parte of html.split(/(<[^<>]*>)/)) {
    const tag = /^<(\/?)(style|script|title)\b/i.exec(parte);
    if (tag && !pulando && !tag[1]) pulando = tag[2].toLowerCase();
    else if (tag && tag[1] && tag[2].toLowerCase() === pulando) pulando = null;
    else if (!pulando) saida += /^<[^<>]*>$/.test(parte) ? ' ' : parte;
  }
  return saida.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,6});/gi, trocarEntidade);
}
// O texto do e-mail, sem abrir anexo. Prefere a versão simples; sem ela, limpa a versão em HTML.
function textoDe(conteudo) {
  const achados = {};
  (function andar(p) {
    if (!p || p.filename) return;
    if (p.body?.data && !achados[p.mimeType]) achados[p.mimeType] = Buffer.from(p.body.data, 'base64url').toString('utf8');
    for (const filho of p.parts || []) andar(filho);
  })(conteudo);
  return limpar(achados['text/plain'], TEXTO) || limpar(semHtml(achados['text/html'] || ''), TEXTO);
}

// Lê do JSON do Google só o que o login usa
function lerApp(texto) {
  const app = lerJson(texto)?.installed;
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(app?.client_id)) throw falhaClara('Esse arquivo não é de um app para computador ("Desktop app") do Google.');
  return { cliente: app.client_id, chave: app.client_secret };
}

// Tudo vem de fora só para o teste não usar a conta, a internet, o modelo nem o relógio de verdade
function criarGmail({
  cofre = criarCofre(), pedir = criarRede(['oauth2.googleapis.com', 'gmail.googleapis.com']), login = entrar, resumo = criarResumo(),
  lerArquivo = (nome) => fs.readFile(nome, 'utf8'), agora = Date.now,
} = {}) {
  let acesso = null; // { token, ate }, só na memória
  let renovando = null; // pedidos juntos dividem a mesma renovação

  const formulario = (caminho, campos) => pedir(TOKENS + caminho, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(campos).toString(),
  });
  // O Google chama a chave do app de "secret", mas num app de computador ela não protege nada sozinha; quem protege é o PKCE
  async function pedirToken({ cliente, chave }, campos) {
    const r = await formulario('/token', { client_id: cliente, ...(chave && { client_secret: chave }), ...campos });
    const d = lerJson(r.texto);
    if (r.status === 200 && d?.access_token) return d;
    throw Object.assign(falhaClara(`O Google recusou o login (resposta ${r.status}).`), { motivo: d?.error });
  }
  // Só vem quando o login tem prazo, como no modo Testing. Sem isso, não há data para mostrar.
  const prazo = (d) => (d.refresh_token_expires_in > 0 ? { vence: agora() + d.refresh_token_expires_in * 1000 } : {});
  const lembrar = (d) => { acesso = { token: d.access_token, ate: agora() + (d.expires_in || 3600) * 1000 }; };

  async function renovar() {
    const guardado = await cofre.ler(CONTA);
    if (!guardado) throw faltaConectar(DESLIGADO);
    if (!guardado.renovar) throw faltaConectar(VENCIDO);
    try {
      const d = await pedirToken(guardado, { grant_type: 'refresh_token', refresh_token: guardado.renovar });
      lembrar(d);
      // Login feito antes de existir o aviso de vencimento: anota a data agora. Falhar aqui não atrapalha a leitura.
      // Lê de novo antes: o terminal pode ter refeito o login no meio, e o novo não pode ser apagado pelo antigo.
      if (!guardado.vence && prazo(d).vence) {
        const atual = await cofre.ler(CONTA).catch(() => null);
        if (atual?.renovar === guardado.renovar) await cofre.guardar(CONTA, { ...atual, ...prazo(d) }).catch(() => {});
      }
    } catch (e) {
      if (e.motivo !== 'invalid_grant') throw e;
      // Outro processo (a janela e o terminal, por exemplo) pode ter refeito o login no meio
      const atual = await cofre.ler(CONTA);
      if (atual?.renovar && atual.renovar !== guardado.renovar) return renovar();
      if (atual) await cofre.guardar(CONTA, { cliente: guardado.cliente, chave: guardado.chave }); // o app continua valendo
      throw faltaConectar(VENCIDO);
    }
  }
  async function token() {
    if (!acesso || agora() >= acesso.ate - FOLGA) await (renovando ??= renovar().finally(() => { renovando = null; }));
    return acesso.token;
  }

  // Um pedido à API, sempre GET: aqui não existe código que mude algo na caixa de e-mail
  async function ler(caminho, busca = {}) {
    const mandar = async () => {
      const usado = await token();
      const r = await pedir(`${API}${caminho}?${new URLSearchParams(busca)}`, { method: 'GET', headers: { authorization: `Bearer ${usado}` } });
      if (r.status === 401 && acesso?.token === usado) acesso = null;
      return r;
    };
    let r = await mandar();
    if (r.status === 401) r = await mandar();
    if (r.status === 200) return lerJson(r.texto) || {};
    const motivo = lerJson(r.texto)?.error?.errors?.[0]?.reason;
    let frase = `O Gmail recusou o pedido (resposta ${r.status}).`;
    if (r.status === 401) frase = VENCIDO;
    else if (motivo === 'accessNotConfigured') frase = 'Falta ativar a "Gmail API" no seu projeto, em console.cloud.google.com.';
    else if (motivo === 'dailyLimitExceeded') frase = 'O limite diário do Gmail acabou. Tente amanhã.';
    else if (r.status === 429 || /rateLimitExceeded/i.test(motivo)) frase = `Pedidos demais ao Gmail. Espere ${r.espera ?? 30} segundos.`;
    else if (r.status >= 500) frase = 'O Gmail está com problemas. Tente daqui a pouco.';
    throw Object.assign(falhaClara(frase), { status: r.status, conectar: r.status === 401 });
  }

  async function abrir(id) {
    let m;
    try { m = await ler(`/messages/${id}`, { format: 'full' }); } catch (e) {
      if (e.status) throw e;
      m = await ler(`/messages/${id}`, { format: 'metadata' }); // e-mail grande demais para baixar: fica só o começo dele
    }
    const campo = (nome) => (m.payload?.headers || []).find((h) => h?.name?.toLowerCase() === nome)?.value;
    const trecho = semLinks(limpar(m.snippet, 1000).replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,6});/gi, trocarEntidade), 160);
    return { remetente: remetenteDe(campo('from')), assunto: semLinks(campo('subject'), 120) || 'Sem assunto', texto: textoDe(m.payload) || trecho, trecho };
  }

  // Devolve { emails, mais, aviso }, ou null se o pedido deixou de valer no meio. aviso: por que faltou resumo, ou null.
  async function juntar(q, vale = () => true) {
    const lista = await ler('/messages', { q, maxResults: MAXIMO });
    // O id entra num endereço, então só passa no formato do Gmail
    const ids = (lista.messages || []).map((m) => m?.id).filter((id) => typeof id === 'string' && /^[0-9a-z]{1,32}$/i.test(id)).slice(0, MAXIMO);
    const abertos = await Promise.all(ids.map(abrir)), emails = [];
    let problema = null; // se o modelo falhar uma vez, não insiste nos outros
    for (const { trecho, ...email } of abertos) {
      if (!vale()) return null;
      let frase = '';
      if (!problema) try { frase = semLinks(await resumo.resumir(email), 220); } catch (e) { problema = e.aviso || 'O resumo falhou.'; }
      emails.push({ nome: nomeDe(email.remetente), remetente: email.remetente, assunto: email.assunto, frase: frase || trecho || 'Sem texto.', resumido: !!frase });
    }
    return { emails, mais: !!lista.nextPageToken, aviso: problema };
  }
  // Os mesmos e-mails como texto, para o terminal
  async function listar(q, vazio) {
    const { emails, mais, aviso } = await juntar(q);
    if (!emails.length) return vazio;
    const linhas = emails.map((e, i) => `${i + 1}. ${e.remetente}\n   ${e.assunto}\n   ${e.frase}`);
    if (mais) linhas.push(`Há mais além destes ${emails.length}.`);
    if (aviso) linhas.push(`${aviso} Mostrei o começo de cada e-mail.`);
    return linhas.join('\n');
  }

  // O que cada pedido procura no Gmail
  function nomeLimpo(pessoa) {
    // Só letras, números e o que existe em endereços: assim o nome não vira outro comando da busca
    const nome = limpar(limpar(pessoa).replace(/[^\p{L}\p{M}\p{N}@._+-]/gu, ' ').replace(/(^|\s)-+/g, ' '));
    if (!nome) throw falhaClara('De quem? Rode: node gmail.js de NOME');
    return nome;
  }
  const BUSCAS = {
    importantes: () => 'in:inbox is:unread is:important',
    hoje: () => `in:inbox is:unread after:${new Date(agora()).setHours(0, 0, 0, 0) / 1000}`,
    de: (pessoa) => `from:(${nomeLimpo(pessoa)})`,
  };

  return {
    async conectar(arquivo, { avisar } = {}) {
      let app;
      if (arquivo) {
        let texto;
        try { texto = await lerArquivo(arquivo); } catch { throw falhaClara('Não consegui ler esse arquivo. Confira o caminho.'); }
        app = lerApp(texto);
      } else {
        app = await cofre.ler(CONTA).catch(() => null); // cofre estragado não impede conectar de novo
        if (!app?.cliente) throw falhaClara('Falta o arquivo do Google. Rode: node gmail.js conectar "C:\\caminho\\do\\arquivo.json"');
      }
      const { codigo, segredo, retorno } = await login({
        avisar,
        montar: (m) => `${LOGIN}?${new URLSearchParams({
          client_id: app.cliente, response_type: 'code', redirect_uri: m.retorno, state: m.estado, scope: PERMISSAO,
          code_challenge_method: 'S256', code_challenge: m.desafio, access_type: 'offline', prompt: 'consent',
        })}`,
      });
      const d = await pedirToken(app, { grant_type: 'authorization_code', code: codigo, redirect_uri: retorno, code_verifier: segredo });
      if (!String(d.scope).split(' ').includes(PERMISSAO)) throw falhaClara('A permissão de leitura não foi marcada. Conecte de novo e marque a caixa do Gmail.');
      if (!d.refresh_token) throw falhaClara('O Google não devolveu o login completo. Tente de novo.');
      await cofre.guardar(CONTA, { cliente: app.cliente, chave: app.chave, renovar: d.refresh_token, ...prazo(d) });
      lembrar(d);
      return `Gmail conectado, só leitura.${arquivo ? ' Pode apagar o arquivo JSON.' : ''}`;
    },

    // { ligado, vencido, vence }: vence em ms, ou null se o Google não deu prazo. Só olha o cofre.
    async situacao() {
      const g = await cofre.ler(CONTA);
      return { ligado: !!g?.renovar, vencido: !!g && !g.renovar, vence: g?.renovar && Number.isFinite(g.vence) ? g.vence : null };
    },

    // Só lê: mostra a conta e se o modelo local está pronto
    async testar() {
      const { emailAddress } = await ler('/profile');
      return ['Login funcionando.', `Conta: ${limpar(emailAddress)}.`, await resumo.situacao()].join('\n');
    },

    // Retira a permissão no Google e apaga o que está neste PC. Sem internet, apaga mesmo assim.
    async desconectar() {
      acesso = null;
      const guardado = await cofre.ler(CONTA).catch(() => null);
      const retirada = guardado?.renovar && await formulario('/revoke', { token: guardado.renovar }).then((r) => r.status === 200, () => false);
      await cofre.apagar(CONTA);
      return retirada ? 'Login apagado deste PC e permissão retirada no Google.'
        : 'Login apagado deste PC. Confira se a permissão saiu da conta: https://myaccount.google.com/connections';
    },

    importantes: () => listar(BUSCAS.importantes(), 'Nenhum e-mail importante por ler.'),
    hoje: () => listar(BUSCAS.hoje(), 'Nenhum e-mail por ler de hoje.'),
    de: async (pessoa) => listar(BUSCAS.de(pessoa), `Nenhum e-mail de ${nomeLimpo(pessoa)}.`),
    // Para a janela. vale(): responde false quando ninguém mais espera a resposta, e aí ele para de resumir.
    buscar: async (tipo, pessoa, vale) => juntar(BUSCAS[tipo](pessoa), vale),
  };
}

// Uso pelo terminal. Só entra aqui quando o arquivo é chamado direto, não quando outro o importa.
async function terminal([acao, ...resto]) {
  const ACOES = ['conectar', 'testar', 'desconectar', 'importantes', 'de', 'hoje'];
  if (!ACOES.includes(acao)) throw falhaClara(`Use: node gmail.js ${ACOES.join(' | ')}`);
  const gmail = criarGmail();
  if (acao !== 'conectar') return gmail[acao](resto.join(' '));
  return gmail.conectar(resto.join(' '), { avisar: (url) => console.log(`Abrindo o navegador. Se não abrir, copie este endereço:\n${url}\n`) });
}
if (require.main === module) {
  terminal(process.argv.slice(2)).then(console.log, (e) => { console.error(e.aviso || `Falhou: ${e.message}`); process.exitCode = 1; });
}

module.exports = { criarGmail, textoDe };
