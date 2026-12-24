/*
  Spotify do Ultron: toca, pausa, pula, volta, diz o que toca e curte a música atual. Precisa do Spotify Premium.

  O que faz: criarSpotify() devolve conectar, testar, desconectar, tocar, pausar, proxima, anterior, oque e curtir.
  Cada uma devolve a frase que o Ultron mostra. Falha com frase própria vem no campo "aviso" do erro.
  Como usar, na pasta integracoes:
    node spotify.js conectar SEU_CLIENT_ID     (só na primeira vez; depois, "conectar" basta)
    node spotify.js testar
    node spotify.js tocar bohemian rhapsody
    node spotify.js tocar artista daft punk    (vale também: album NOME, playlist NOME)
    node spotify.js tocar                      (continua de onde parou)
    node spotify.js pausar                     (e também: proxima, anterior, oque, curtir)
    node spotify.js desconectar
  Como testar o código:  npm test

  Como conseguir o Client ID (uma vez só; o mesmo vale nos dois notebooks):
    1. Em https://developer.spotify.com/dashboard, clique em "Create app". Nome e descrição são livres.
    2. Em "Redirect URI", coloque exatamente  http://127.0.0.1:8000/callback  e adicione.
    3. Aceite os termos, salve e copie o "Client ID" da página do app.

  Perguntas rápidas:
  - Preciso do Client Secret? Não. Nunca cole ele aqui.
  - O que o Ultron pode fazer na conta? Ver o que toca, controlar o player e mexer na sua biblioteca. A permissão do
    Spotify para curtir também permite descurtir, mas aqui não existe código para isso.
  - O login dura quanto? 6 meses, regra do Spotify. O "testar" mostra a data.
  - Onde o acesso fica? O que dura fica cifrado no cofre (cofre.js). O de 1 hora fica só na memória.
  - Em qual aparelho toca? No que já está ativo. Se não há nenhum, neste PC, com o Spotify aberto.
  - Pediu uma música: e quando ela acaba? Segue o álbum dela.
*/
'use strict';
const os = require('node:os');
const { criarCofre } = require('./cofre');
const { criarRede, falhaClara } = require('./rede');
const { entrar } = require('./login');

const CONTA = 'spotify'; // nome no cofre
const CONTAS = 'https://accounts.spotify.com', API = 'https://api.spotify.com/v1';
const PERMISSOES = 'user-read-playback-state user-modify-playback-state user-library-modify';
const DURA = 180 * 86400000; // ms que o login vale, contados da autorização
const FOLGA = 60000; // ms antes do fim em que o acesso já é renovado

const DESLIGADO = 'O Spotify não está conectado. Rode: node spotify.js conectar';
const VENCIDO = 'O login do Spotify venceu. Rode: node spotify.js conectar';
const TIPOS = { album: 'album', 'álbum': 'album', artista: 'artist', playlist: 'playlist' };

// Nome vindo da internet vira texto simples: sem caracteres de controle, que poderiam mexer no terminal
const limpar = (t) => String(t ?? '').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim().slice(0, 120);
const uriCerta = (uri, tipo) => typeof uri === 'string' && new RegExp(`^spotify:${tipo}:[A-Za-z0-9]{22}$`).test(uri);
function lerJson(texto) { try { return JSON.parse(texto); } catch { return null; } }

// "Música, de Artista e Artista"
function nomeDe(item) {
  const nome = limpar(item.name) || 'Sem nome';
  const artistas = (item.artists || []).map((a) => limpar(a?.name)).filter(Boolean);
  const dono = artistas.join(', ') || limpar(item.show?.name);
  return dono ? `${nome}, de ${dono}` : nome;
}

// "artista daft punk" vira { tipo: 'artist', busca: 'daft punk' }. Sem o tipo na frente, é música.
function entenderPedido(texto) {
  const limpo = limpar(texto), [primeira, ...resto] = limpo.split(' ');
  const chave = primeira.toLowerCase();
  return resto.length && Object.hasOwn(TIPOS, chave) ? { tipo: TIPOS[chave], busca: resto.join(' ') } : { tipo: 'track', busca: limpo };
}

// Tudo vem de fora só para o teste não usar a conta, a internet nem o relógio de verdade
function criarSpotify({
  cofre = criarCofre(), pedir = criarRede(['accounts.spotify.com', 'api.spotify.com']), login = entrar, agora = Date.now, computador = os.hostname(),
} = {}) {
  let acesso = null; // { token, ate }, só na memória
  let renovando = null; // dois pedidos juntos dividem a mesma renovação

  async function pedirToken(campos) {
    const r = await pedir(`${CONTAS}/api/token`, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(campos).toString(),
    });
    const d = lerJson(r.texto);
    if (r.status === 200 && d?.access_token) return d;
    throw Object.assign(falhaClara(`O Spotify recusou o login (resposta ${r.status}).`), { motivo: d?.error });
  }
  const lembrar = (d) => { acesso = { token: d.access_token, ate: agora() + (d.expires_in || 3600) * 1000 }; };

  async function renovar() {
    const guardado = await cofre.ler(CONTA);
    if (!guardado) throw falhaClara(DESLIGADO);
    if (!guardado.renovar) throw falhaClara(VENCIDO);
    let d;
    try {
      d = await pedirToken({ grant_type: 'refresh_token', refresh_token: guardado.renovar, client_id: guardado.cliente });
    } catch (e) {
      if (e.motivo !== 'invalid_grant') throw e;
      // Outro processo (a janela e o terminal, por exemplo) pode ter trocado o login entre a leitura e o pedido
      const atual = await cofre.ler(CONTA);
      if (atual?.renovar && atual.renovar !== guardado.renovar) return renovar();
      if (atual) await cofre.guardar(CONTA, { cliente: guardado.cliente }); // o que venceu não serve mais; o Client ID, sim
      throw falhaClara(VENCIDO);
    }
    // Quando vem um novo, o anterior para de valer: guardar antes de usar
    if (d.refresh_token && d.refresh_token !== guardado.renovar) await cofre.guardar(CONTA, { ...guardado, renovar: d.refresh_token });
    lembrar(d);
  }
  async function token() {
    if (!acesso || agora() >= acesso.ate - FOLGA) await (renovando ??= renovar().finally(() => { renovando = null; }));
    return acesso.token;
  }

  // Um pedido à API. Devolve { status, dados }; recusas viram um erro com status, motivo e, quando dá, a frase.
  async function api(metodo, caminho, corpo) {
    const mandar = async () => pedir(API + caminho, {
      method: metodo, headers: { authorization: `Bearer ${await token()}`, ...(corpo && { 'content-type': 'application/json' }) }, ...(corpo && { body: JSON.stringify(corpo) }),
    });
    let r = await mandar();
    if (r.status === 401) { acesso = null; r = await mandar(); } // recusado antes de executar, então repetir é seguro
    if (r.status >= 200 && r.status < 300) return { status: r.status, dados: lerJson(r.texto) };
    const erro = lerJson(r.texto)?.error, motivo = erro?.reason;
    let frase = `O Spotify recusou o pedido (resposta ${r.status}).`;
    if (r.status === 401) frase = VENCIDO;
    else if (motivo === 'PREMIUM_REQUIRED') frase = 'O Spotify diz que esta conta não é Premium.';
    else if (r.status === 403 && /not registered/i.test(r.texto)) frase = 'Sua conta não está liberada no app. No painel do Spotify, adicione o seu e-mail em User Management.';
    else if (r.status === 429) frase = motivo === 'QUOTA_EXCEEDED' ? 'A cota do app no Spotify acabou. Tente mais tarde.' : `Pedidos demais ao Spotify. Espere ${r.espera ?? 30} segundos.`;
    else if (r.status >= 500) frase = 'O Spotify está com problemas. Tente daqui a pouco.';
    throw Object.assign(falhaClara(frase), { status: r.status, motivo });
  }

  const estado = async () => (await api('GET', '/me/player/currently-playing?additional_types=track,episode')).dados;
  const aparelhos = async () => ((await api('GET', '/me/player/devices')).dados?.devices || []).filter((a) => a?.id && !a.is_restricted);

  // Sem aparelho ativo, escolhe este PC. Nunca começa a tocar sozinho no celular ou numa caixa de som.
  async function aparelhoDaqui() {
    const pcs = (await aparelhos()).filter((a) => String(a.type).toLowerCase() === 'computer');
    const este = pcs.find((a) => String(a.name).toLowerCase() === computador.toLowerCase()) || (pcs.length === 1 ? pcs[0] : null);
    if (!este) throw falhaClara('Abra o Spotify neste PC e peça de novo.');
    return este.id;
  }
  async function play(corpo) {
    try { await api('PUT', '/me/player/play', corpo); } catch (e) {
      if (e.status !== 404) throw e;
      await api('PUT', `/me/player/play?${new URLSearchParams({ device_id: await aparelhoDaqui() })}`, corpo);
    }
  }
  // Pausar o que já está pausado, por exemplo, é recusado com 403 sem motivo claro. Aí vale olhar o estado antes de reclamar.
  async function comando(fazer, jaEsta) {
    try { await fazer(); return null; } catch (e) {
      if (e.status === 404) throw falhaClara('Nada está tocando no Spotify.');
      if (e.status === 403 && e.motivo !== 'PREMIUM_REQUIRED' && jaEsta) {
        const frase = jaEsta(await estado().catch(() => null));
        if (frase) return frase;
      }
      throw e;
    }
  }

  return {
    async conectar(novo, { avisar } = {}) {
      const cliente = novo || (await cofre.ler(CONTA).catch(() => null))?.cliente; // cofre estragado não impede conectar de novo
      if (!cliente) throw falhaClara('Falta o Client ID. Rode: node spotify.js conectar SEU_CLIENT_ID');
      if (!/^[0-9a-f]{32}$/i.test(cliente)) throw falhaClara('Esse Client ID não parece certo: são 32 letras e números.');
      const { codigo, segredo, retorno } = await login({
        avisar,
        montar: (m) => `${CONTAS}/authorize?${new URLSearchParams({
          client_id: cliente, response_type: 'code', redirect_uri: m.retorno, state: m.estado, scope: PERMISSOES, code_challenge_method: 'S256', code_challenge: m.desafio,
        })}`,
      });
      const d = await pedirToken({ grant_type: 'authorization_code', code: codigo, redirect_uri: retorno, client_id: cliente, code_verifier: segredo });
      if (!d.refresh_token) throw falhaClara('O Spotify não devolveu o login completo. Tente de novo.');
      await cofre.guardar(CONTA, { cliente, renovar: d.refresh_token, desde: agora() });
      lembrar(d);
      return 'Spotify conectado.';
    },

    // Só lê: não toca, não pausa e não curte nada
    async testar() {
      const lista = await aparelhos(), { desde } = await cofre.ler(CONTA) || {};
      const nomes = lista.map((a) => limpar(a.name) + (a.is_active ? ' (ativo)' : '')).join(', ');
      return [
        'Login funcionando.', `Vale até ${new Date(desde + DURA).toLocaleDateString('pt-BR')}.`,
        nomes ? `Aparelhos: ${nomes}.` : 'Nenhum aparelho aberto. Abra o Spotify neste PC.',
      ].join('\n');
    },

    async desconectar() {
      acesso = null;
      await cofre.apagar(CONTA);
      return 'Login apagado deste PC. Para retirar a permissão na conta: https://www.spotify.com/account/apps';
    },

    async tocar(texto = '') {
      const { tipo, busca } = entenderPedido(texto);
      if (!busca) {
        // Sem música carregada, o Spotify recusa. "Continuar" também recusa se já está tocando.
        return await comando(() => play(), (e) => (e?.is_playing ? 'Já está tocando.' : null)) || 'Tocando.';
      }
      const { dados } = await api('GET', `/search?${new URLSearchParams({ q: busca, type: tipo, limit: 5 })}`);
      // A busca de playlists pode trazer itens vazios no meio
      const achado = (dados?.[`${tipo}s`]?.items || []).find((i) => uriCerta(i?.uri, tipo));
      if (!achado) throw falhaClara(`Não achei "${busca}" no Spotify.`);
      if (tipo !== 'track') await play({ context_uri: achado.uri });
      else if (uriCerta(achado.album?.uri, 'album')) await play({ context_uri: achado.album.uri, offset: { uri: achado.uri } });
      else await play({ uris: [achado.uri] });
      return `Tocando: ${nomeDe(achado)}.`;
    },

    pausar: async () => await comando(() => api('PUT', '/me/player/pause'), (e) => (e?.is_playing ? null : 'Já está pausado.')) || 'Pausado.',
    proxima: async () => await comando(() => api('POST', '/me/player/next')) || 'Próxima.',
    anterior: async () => await comando(() => api('POST', '/me/player/previous')) || 'Voltei uma.',

    async oque() {
      const e = await estado();
      if (e?.currently_playing_type === 'ad') return 'Um anúncio.';
      if (!e?.item) return 'Nada está tocando no Spotify.';
      return `${e.is_playing ? 'Tocando' : 'Pausado'}: ${nomeDe(e.item)}.`;
    },

    async curtir() {
      const item = (await estado())?.item;
      if (!item) throw falhaClara('Nada está tocando no Spotify.');
      if (!uriCerta(item.uri, 'track')) throw falhaClara('Só dá para curtir músicas do catálogo do Spotify.');
      await api('PUT', `/me/library?${new URLSearchParams({ uris: item.uri })}`);
      return `Curtida: ${nomeDe(item)}.`;
    },
  };
}

// Uso pelo terminal. Só entra aqui quando o arquivo é chamado direto, não quando outro o importa.
async function terminal([acao, ...resto]) {
  const ACOES = ['conectar', 'testar', 'desconectar', 'tocar', 'pausar', 'proxima', 'anterior', 'oque', 'curtir'];
  if (!ACOES.includes(acao)) throw falhaClara(`Use: node spotify.js ${ACOES.join(' | ')}`);
  const spotify = criarSpotify();
  if (acao !== 'conectar') return spotify[acao](resto.join(' '));
  return spotify.conectar(resto[0], { avisar: (url) => console.log(`Abrindo o navegador. Se não abrir, copie este endereço:\n${url}\n`) });
}
if (require.main === module) {
  terminal(process.argv.slice(2)).then(console.log, (e) => { console.error(e.aviso || `Falhou: ${e.message}`); process.exitCode = 1; });
}

module.exports = { criarSpotify, entenderPedido };
