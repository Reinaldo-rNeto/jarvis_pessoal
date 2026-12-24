/*
  Servidor local da página de gestos. Só este PC acessa, e só entrega os arquivos da lista abaixo.

  Como usar, na pasta gestos:
    npm run baixar     (só na primeira vez)
    npm start          abre em http://127.0.0.1:8130
    Ctrl+C             encerra

  Perguntas rápidas:
  - Por que um servidor? O navegador só libera a câmera e o MediaPipe em endereço local ou https, não em arquivo solto.
  - Recebe a imagem da câmera? Não. Só aceita leitura (GET), e a imagem nunca sai da página.
  - A página pode mandar algo para a internet? Não por fetch, script, imagem nem formulário: a CSP só libera este endereço.
  - Porta ocupada? Defina outra antes de abrir. No PowerShell: $env:PORTA=8131; npm start
*/
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const RAIZ = import.meta.dirname;
const JS = 'text/javascript; charset=utf-8';
// Endereço pedido -> arquivo e tipo. Fora da lista, 404: não há caminho montado com o que veio no pedido.
const ARQUIVOS = {
  '/': ['tela/index.html', 'text/html; charset=utf-8'],
  '/tela.css': ['tela/tela.css', 'text/css; charset=utf-8'],
  '/tela.js': ['tela/tela.js', JS],
  '/camera.js': ['tela/camera.js', JS],
  '/detector.js': ['tela/detector.js', JS],
  '/desenho.js': ['tela/desenho.js', JS],
  '/medidas.js': ['tela/medidas.js', JS],
  '/controle.js': ['tela/controle.js', JS],
  '/gestos.js': ['tela/gestos.js', JS],
  '/mao.js': ['tela/mao.js', JS],
  '/pedidos.js': ['tela/pedidos.js', JS],
  '/calibracao.js': ['tela/calibracao.js', JS],
  '/medicao.js': ['tela/medicao.js', JS],
  '/ponte.js': ['tela/ponte.js', JS],
  '/objetos.js': ['tela/objetos.js', JS],
  '/holograma.js': ['tela/holograma.js', JS],
  '/vendor/three.min.js': ['vendor/three.min.js', JS],
  '/vendor/vision_bundle.mjs': ['vendor/vision_bundle.mjs', JS],
  '/vendor/vision_wasm_internal.js': ['vendor/vision_wasm_internal.js', JS],
  '/vendor/vision_wasm_internal.wasm': ['vendor/vision_wasm_internal.wasm', 'application/wasm'],
  '/vendor/hand_landmarker.task': ['vendor/hand_landmarker.task', 'application/octet-stream'],
};
const CABECALHOS = {
  // 'wasm-unsafe-eval' libera só WebAssembly, que é como o MediaPipe roda; eval de texto continua proibido
  'Content-Security-Policy': "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), display-capture=()',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-cache',
};

export function criarServidor(raiz = RAIZ) {
  return http.createServer((pedido, resposta) => {
    const responder = (codigo, texto) => resposta.writeHead(codigo, { ...CABECALHOS, 'Content-Type': 'text/plain; charset=utf-8' }).end(texto);
    // Confere o nome usado no pedido: um site de fora não consegue se passar por este endereço
    if (!/^(127\.0\.0\.1|localhost):\d+$/.test(pedido.headers.host ?? '')) return responder(403, 'Só neste PC');
    if (pedido.method !== 'GET') return responder(405, 'Só leitura');
    const caminho = pedido.url.split('?')[0];
    if (!Object.hasOwn(ARQUIVOS, caminho)) return responder(404, 'Não encontrado');
    const [arquivo, tipo] = ARQUIVOS[caminho];
    fs.readFile(path.join(raiz, arquivo), (erro, dados) => {
      if (erro) return responder(404, 'Não encontrado');
      resposta.writeHead(200, { ...CABECALHOS, 'Content-Type': tipo }).end(dados);
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const porta = Number(process.env.PORTA) || 8130;
  criarServidor()
    .on('error', (e) => {
      console.error(e.code === 'EADDRINUSE' ? `A porta ${porta} já está em uso. Talvez a página já esteja aberta em http://127.0.0.1:${porta}` : e.message);
      process.exitCode = 1;
    })
    .listen(porta, '127.0.0.1', () => {
      console.log(`Gestos do Ultron em http://127.0.0.1:${porta}`);
      if (!['hand_landmarker.task', 'three.min.js'].every((n) => fs.existsSync(path.join(RAIZ, 'vendor', n)))) console.log('Faltam arquivos da pasta vendor: npm run baixar');
    });
}
