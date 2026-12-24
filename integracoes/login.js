/*
  Login pelo navegador (OAuth com PKCE), sem o Ultron ver a sua senha.

  O que faz: entrar({ montar }) abre a página oficial do serviço, espera a volta em 127.0.0.1 e devolve
  { codigo, segredo, retorno }, que o serviço troca pelo acesso. "montar" recebe { retorno, estado, desafio }
  e devolve o endereço da página de login.
  Como testar, na pasta integracoes:  npm test

  Perguntas rápidas:
  - Abre uma porta na rede? Só em 127.0.0.1, que outro aparelho não alcança, e só durante o login.
  - Por que a porta muda? O sistema escolhe uma livre. No PKCE, o Spotify aceita qualquer porta em 127.0.0.1.
  - Um site aberto pode fingir ser a volta do login? Sem o "estado", sorteado a cada vez, a volta é ignorada.
  - E se o código da volta vazar? Sem o "segredo", que não sai deste processo antes da troca, ele não serve.
  - Quanto tempo espera? 5 minutos.
*/
'use strict';
const http = require('node:http');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const { execFile } = require('node:child_process');
const { falhaClara } = require('./rede');

const PRAZO = 5 * 60000; // ms para terminar o login
const CAMINHO = '/callback'; // o mesmo cadastrado no painel do serviço
const sortear = () => randomBytes(32).toString('base64url'); // 43 caracteres, o mínimo do PKCE

// Abre no navegador padrão sem passar por um shell, que interpretaria os & do endereço
function abrirNavegador(url) {
  const rundll = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe');
  execFile(rundll, ['url.dll,FileProtocolHandler', url], () => { /* se não abrir, o endereço também foi mostrado */ });
}

// Página que aparece no fim. Texto fixo: nada do que veio no endereço é repetido aqui.
function responder(res, status, frase) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", connection: 'close',
  });
  res.end(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Ultron</title><body style="font:18px system-ui;padding:2rem">${frase}</body></html>`);
}

// abrir, avisar e prazo vêm de fora para o teste
function entrar({ montar, abrir = abrirNavegador, avisar = () => {}, prazo = PRAZO }) {
  return new Promise((certo, errado) => {
    const segredo = sortear(), estado = sortear();
    const desafio = createHash('sha256').update(segredo).digest('base64url');
    let retorno, relogio;
    const servidor = http.createServer((req, res) => {
      const u = URL.canParse(req.url, retorno) ? new URL(req.url, retorno) : null;
      // Conferir o Host impede que um site aponte o próprio domínio para 127.0.0.1
      if (!u || req.method !== 'GET' || `http://${req.headers.host}` !== new URL(retorno).origin || u.pathname !== CAMINHO) return responder(res, 404, 'Nada aqui.');
      // Volta com o estado errado não é a nossa: ignora e continua esperando a certa
      if (u.searchParams.get('state') !== estado) return responder(res, 400, 'Este login não foi pedido pelo Ultron.');
      const codigo = u.searchParams.get('code');
      responder(res, 200, codigo ? 'Autorizado. Pode fechar esta aba e voltar ao terminal.' : 'O login foi cancelado. Pode fechar esta aba.');
      if (codigo) terminar(certo, { codigo, segredo, retorno });
      else terminar(errado, falhaClara('O login foi cancelado.'));
    });
    function terminar(como, valor) {
      clearTimeout(relogio); servidor.close(); como(valor);
      // O navegador pode deixar conexões abertas sem usar; sem isto, o terminal ficaria preso esperando por elas
      setTimeout(() => servidor.closeAllConnections(), 1000).unref();
    }
    servidor.once('error', (e) => terminar(errado, e));
    servidor.listen(0, '127.0.0.1', () => {
      retorno = `http://127.0.0.1:${servidor.address().port}${CAMINHO}`;
      relogio = setTimeout(() => terminar(errado, falhaClara('O login demorou demais. Tente de novo.')), prazo);
      const url = montar({ retorno, estado, desafio });
      avisar(url);
      abrir(url);
    });
  });
}

module.exports = { entrar, CAMINHO };
