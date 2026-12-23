/*
  Saúde do PC: mede processador, memória, placa de vídeo e disco para o painel e para "como está meu PC?".

  O que faz: criarSaude() devolve uma função. Cada chamada dela devolve as medidas do momento:
    { processador, memoria, placa, memoriaPlaca, disco, temperatura }
  Tudo em porcentagem inteira; a temperatura é da placa de vídeo, em graus. O que não deu para medir vem null.
  Como testar:  npm test
  Como ver as medidas deste PC, na pasta janela:
    node -e "require('./saude').criarSaude()().then(console.log)"

  Perguntas rápidas:
  - Isso mexe no PC? Não, só lê. Por isso funciona também no modo simulado e com as ações travadas.
  - De onde vem cada número? Processador, memória e disco vêm do próprio Node. A placa vem do nvidia-smi, que a NVIDIA
    instala junto com o driver.
  - E sem placa NVIDIA? As três medidas da placa ficam sem leitura e o resto continua.
  - Por que a temperatura é a da placa? A do processador o Windows só entrega com programa de administrador.
  - Qual disco? O do Windows, em geral o C:.
  - Por que a primeira medida demora quase meio segundo? O uso do processador é a diferença entre duas leituras.
  - As medidas ficam guardadas ou saem do PC? Não.
*/
'use strict';
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const REPETE = 1000; // ms em que um novo pedido recebe a mesma medida, para não consultar a placa à toa
const VELHA = 10000; // ms: leitura do processador mais antiga que isso viraria a média de um tempo longo
const INTERVALO = 400; // ms entre as duas leituras quando não há uma recente

// Caminho completo, para nunca pegar outro "nvidia-smi" que esteja no PATH
const NVIDIA = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'nvidia-smi.exe');
const lerPlaca = () => new Promise((certo, errado) => {
  const pedido = ['--query-gpu=utilization.gpu,memory.used,memory.total,temperature.gpu', '--format=csv,noheader,nounits'];
  execFile(NVIDIA, pedido, { windowsHide: true, timeout: 4000 }, (erro, saida) => (erro ? errado(erro) : certo(saida)));
});

// Parte do todo, em porcentagem de 0 a 100. Conta impossível vira null, nunca zero.
function porcento(parte, todo) {
  const v = Math.round((parte / todo) * 100);
  return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : null;
}

// "24, 1536, 6144, 48" vira números. Com mais de uma placa, vale a primeira.
function entenderPlaca(saida) {
  const [uso, usada, total, graus] = saida.trim().split('\n')[0].split(',').map((v) => (v.trim() ? Number(v) : NaN));
  return { placa: porcento(uso, 100), memoriaPlaca: porcento(usada, total), temperatura: Number.isFinite(graus) ? Math.round(graus) : null };
}

// As fontes vêm de fora só para o teste poder usar um PC de mentira
function criarSaude({
  cpus = os.cpus,
  memoria = () => ({ total: os.totalmem(), livre: os.freemem() }),
  disco = () => fs.statfs((process.env.SystemDrive || 'C:') + '\\'),
  placa = lerPlaca,
  agora = Date.now,
  espera = (ms) => new Promise((r) => setTimeout(r, ms)),
} = {}) {
  let leitura = null; // a última do processador
  let ultima = null, medindo = null;

  // Soma o tempo ocupado e o total de todos os núcleos desde que o PC ligou
  function lerProcessador() {
    let ocupado = 0, total = 0;
    for (const { times } of cpus()) {
      const soma = Object.values(times).reduce((a, b) => a + b, 0);
      total += soma; ocupado += soma - times.idle;
    }
    return { ocupado, total, quando: agora() };
  }
  async function processador() {
    if (!leitura || agora() - leitura.quando > VELHA) { leitura = lerProcessador(); await espera(INTERVALO); }
    const antes = leitura;
    leitura = lerProcessador();
    return porcento(leitura.ocupado - antes.ocupado, leitura.total - antes.total);
  }

  async function medir() {
    const [cpu, daPlaca, d] = await Promise.all([
      processador(),
      placa().then(entenderPlaca).catch(() => ({ placa: null, memoriaPlaca: null, temperatura: null })),
      disco().catch(() => null),
    ]);
    const m = memoria();
    const valor = { processador: cpu, memoria: porcento(m.total - m.livre, m.total), ...daPlaca, disco: d && porcento(d.blocks - d.bavail, d.blocks) };
    ultima = { valor, quando: agora() };
    return valor;
  }

  return () => {
    if (medindo) return medindo; // já tem uma medida em andamento: espera a mesma
    if (ultima && agora() - ultima.quando < REPETE) return Promise.resolve(ultima.valor);
    medindo = medir().finally(() => { medindo = null; });
    return medindo;
  };
}

module.exports = { criarSaude };
