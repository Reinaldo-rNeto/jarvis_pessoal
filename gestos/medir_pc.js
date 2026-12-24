/*
  Mede quanto a página de gestos pesa no processador e na placa de vídeo: compara o PC com a câmera desligada e ligada.

  Como usar, na pasta gestos, com a página já aberta (npm start em outro terminal):
    npm run medir-pc
  Ele diz quando ligar a câmera. Leva cerca de 1 minuto.

  Perguntas rápidas:
  - Por que não medir pela página? O navegador não deixa uma página ver o processador nem a memória da placa.
  - Por que comparar? Os números são do PC inteiro. A diferença entre as duas medidas é o peso dos gestos,
    então não abra nem feche programas no meio.
  - De onde vêm? O processador, do próprio Node. A placa, do nvidia-smi, que vem com o driver da NVIDIA.
  - A placa não mudou nada? O navegador pode estar usando a placa Intel. A linha "Placa em uso", na página, diz qual é.
  - Guarda ou envia algo? Não. Só escreve na tela.
*/
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const SEGUNDOS = 25, ACOMODAR = 8000; // tempo de cada medida, e a espera depois de ligar a câmera
// Caminho completo, para nunca pegar outro "nvidia-smi" que esteja no PATH
const NVIDIA = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'nvidia-smi.exe');
const PEDIDO = ['--query-gpu=utilization.gpu,memory.used,memory.total', '--format=csv,noheader,nounits'];

// "24, 1536, 6144" vira números. Devolve null se algum não veio.
export function lerPlaca(saida) {
  const [placa, memoria, total] = saida.trim().split('\n')[0].split(',').map((v) => (v.trim() ? Number(v) : NaN));
  return [placa, memoria, total].every(Number.isFinite) ? { placa, memoria, total } : null;
}
const consultarPlaca = () => new Promise((ok) => {
  execFile(NVIDIA, PEDIDO, { windowsHide: true, timeout: 4000 }, (erro, saida) => ok(erro ? null : lerPlaca(saida)));
});

// Cada chamada devolve o uso do processador, em %, desde a chamada anterior
export function criarMedidor(cpus = os.cpus) {
  const ler = () => cpus().reduce((s, { times }) => {
    const soma = Object.values(times).reduce((a, b) => a + b, 0);
    return { total: s.total + soma, livre: s.livre + times.idle };
  }, { total: 0, livre: 0 });
  let antes = ler();
  return () => {
    const agora = ler(), total = agora.total - antes.total, livre = agora.livre - antes.livre;
    antes = agora;
    return total > 0 ? (1 - livre / total) * 100 : 0;
  };
}

const media = (lista, campo) => {
  const v = lista.map((x) => x[campo]).filter(Number.isFinite);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
// Médias de cada fase e a diferença. Campo que não deu para ler vem null.
export function diferenca(desligada, ligada) {
  return Object.fromEntries(['cpu', 'placa', 'memoria'].map((c) => {
    const antes = media(desligada, c), depois = media(ligada, c);
    return [c, antes === null || depois === null ? null : { antes, depois, a_mais: depois - antes }];
  }));
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function medir(nome) {
  const processador = criarMedidor(), lista = [];
  for (let i = 1; i <= SEGUNDOS; i++) {
    await espera(1000);
    const p = await consultarPlaca();
    lista.push({ cpu: processador(), placa: p?.placa ?? null, memoria: p?.memoria ?? null, total: p?.total });
    process.stdout.write(`\r${nome}: ${i} de ${SEGUNDOS} s `);
  }
  process.stdout.write('\n');
  return lista;
}

async function principal() {
  const teclado = readline.createInterface({ input: process.stdin, output: process.stdout });
  await teclado.question('Deixe a página de gestos aberta, com a câmera DESLIGADA, e aperte Enter. ');
  const desligada = await medir('Câmera desligada');
  await teclado.question('Agora LIGUE a câmera, mostre uma mão e aperte Enter. Fique mexendo a mão até acabar. ');
  await espera(ACOMODAR); // carregar o modelo pesa mais do que usar
  const ligada = await medir('Câmera ligada');
  teclado.close();

  const d = diferenca(desligada, ligada), n = (v) => Math.round(v), total = ligada.find((x) => x.total)?.total;
  console.log(`\nProcessador:       ${n(d.cpu.antes)}% -> ${n(d.cpu.depois)}%   (${n(d.cpu.a_mais)} a mais)`);
  if (!d.placa) { console.log('Placa de vídeo:    sem leitura do nvidia-smi'); return; }
  console.log(`Placa NVIDIA:      ${n(d.placa.antes)}% -> ${n(d.placa.depois)}%   (${n(d.placa.a_mais)} a mais)`);
  console.log(`Memória da placa:  ${n(d.memoria.antes)} -> ${n(d.memoria.depois)} MB de ${total}   (${n(d.memoria.a_mais)} a mais)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) principal();
