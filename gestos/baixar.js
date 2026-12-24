/*
  Baixa uma vez o MediaPipe e o modelo de mãos para a pasta vendor/, e copia o Three.js que o escritório já usa. Depois disso, nada mais usa a internet.

  Como usar, na pasta gestos:
    npm run baixar

  Perguntas rápidas:
  - Por que a versão 0.10.35 e não a mais nova? Da 1.0.0 em diante o MediaPipe envia métricas de uso ao Google.
    A 0.10.35 não tem esse código. Não atualizar sem conferir isso de novo.
  - Como sei que o arquivo é o certo? O hash esperado está escrito aqui. Se vier diferente, nada é gravado.
  - Licenças? Apache 2.0 no MediaPipe e no modelo; MIT no Three.js.
  - Rodar de novo faz mal? Não: arquivo já baixado e correto é mantido.
*/
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const VENDOR = path.join(import.meta.dirname, 'vendor');
const PACOTE = {
  nome: 'MediaPipe 0.10.35',
  url: 'https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.35.tgz',
  algoritmo: 'sha512',
  hash: 'HOvadwVRE6JC+45nyYhmnywnr5h/J8KZvOeUNVOG9q/0875pZgItznFB9bRTvLc264YSJqiZ1NsIpCStJw/egg==',
};
const MODELO = {
  nome: 'Modelo de mãos',
  url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  algoritmo: 'sha256',
  hash: Buffer.from('fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1', 'hex').toString('base64'),
};
// Cópia da pasta escritorio, que já vem no git. A quebra de linha do Windows sai antes de conferir o hash.
const THREE = {
  nome: 'Three.js r147',
  origem: path.join(import.meta.dirname, '..', 'escritorio', 'vendor', 'three', 'three.min.js'),
  algoritmo: 'sha256',
  hash: Buffer.from('f34446bf875b5fb0dcd93819ffe1d9e182d46634ee855f5d904c6c4ac7cdbc95', 'hex').toString('base64'),
};
// Do pacote, só o que a página usa. O hash de cada um serve para conferir o que já está no disco, sem baixar de novo.
const sha256 = (hex) => ({ algoritmo: 'sha256', hash: Buffer.from(hex, 'hex').toString('base64') });
const DO_PACOTE = {
  'package/vision_bundle.mjs': { nome: 'vision_bundle.mjs', ...sha256('55d7ab624fbb70dcc5adc4ae6d7ea9cfcb569139d3dbfbf2b1deafcb966bc0fe') },
  'package/wasm/vision_wasm_internal.js': { nome: 'vision_wasm_internal.js', ...sha256('e7fd9858e8e8f221d9b96eddc11f8e077f263e0b7bbd79d3cbe882b134274f8c') },
  'package/wasm/vision_wasm_internal.wasm': { nome: 'vision_wasm_internal.wasm', ...sha256('6a5c64584c2ab61c763b6e204afbdbc7ce1caf7f5216187322bca8df94f646bc') },
};

export const confere = (dados, { algoritmo, hash }) => createHash(algoritmo).update(dados).digest('base64') === hash;
// O arquivo existe e é o certo? Faltando ou trocado, a resposta é não, e ele é baixado de novo.
export function noDisco(arquivo, item) { try { return confere(fs.readFileSync(arquivo), item); } catch { return false; } }

async function baixar(item) {
  console.log(`Baixando: ${item.nome}`);
  const r = await fetch(item.url);
  if (!r.ok) throw new Error(`${item.nome}: o servidor respondeu ${r.status}`);
  const dados = Buffer.from(await r.arrayBuffer());
  if (!confere(dados, item)) throw new Error(`${item.nome}: o hash não bate. Nada foi gravado.`);
  return dados;
}

// Lê o .tar na memória. Cada arquivo é um cabeçalho de 512 bytes (nome no 0, tamanho em octal no 124) e o conteúdo.
export function* arquivosDoTar(tar) {
  for (let i = 0; i + 512 <= tar.length && tar[i]; ) {
    const nome = tar.toString('utf8', i, i + 100).split('\0')[0];
    const tamanho = parseInt(tar.toString('utf8', i + 124, i + 136), 8);
    yield [nome, tar.subarray(i + 512, i + 512 + tamanho)];
    i += 512 + Math.ceil(tamanho / 512) * 512;
  }
}

// Grava com nome provisório e troca no fim: queda no meio não deixa arquivo pela metade
function gravar(nome, dados) {
  const destino = path.join(VENDOR, nome);
  fs.writeFileSync(destino + '.tmp', dados);
  fs.renameSync(destino + '.tmp', destino);
  console.log(`  ${nome} (${(dados.length / 1e6).toFixed(1)} MB)`);
}

async function principal() {
  fs.mkdirSync(VENDOR, { recursive: true });
  if (noDisco(path.join(VENDOR, 'hand_landmarker.task'), MODELO)) console.log('Modelo de mãos já baixado.');
  else gravar('hand_landmarker.task', await baixar(MODELO));

  if (Object.values(DO_PACOTE).every((a) => noDisco(path.join(VENDOR, a.nome), a))) console.log('MediaPipe já baixado.');
  else {
    const tar = zlib.gunzipSync(await baixar(PACOTE));
    for (const [nome, dados] of arquivosDoTar(tar)) {
      if (!Object.hasOwn(DO_PACOTE, nome)) continue;
      const arquivo = DO_PACOTE[nome];
      if (!confere(dados, arquivo)) throw new Error(`${arquivo.nome}: o hash não bate. Ele não foi gravado.`);
      gravar(arquivo.nome, dados);
    }
  }

  const three = Buffer.from(fs.readFileSync(THREE.origem, 'latin1').replaceAll('\r\n', '\n'), 'latin1');
  if (!confere(three, THREE)) throw new Error(`${THREE.nome}: o hash não bate. Nada foi gravado.`);
  gravar('three.min.js', three);
  console.log('Pronto. Agora: npm start');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  principal().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
