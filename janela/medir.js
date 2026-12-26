/*
  Mede quanto o Ultron pesa no PC: memória e processador de cada parte, e a memória da placa de vídeo.

  Como usar, na pasta janela, com o Ultron já aberto e em outro terminal:
    npm run medir
  Leva cerca de 30 segundos. Deixe o Ultron na situação que quer medir (barra, tela cheia, escondido ou com um
  jogo aberto) e rode uma vez para cada uma.

  Perguntas rápidas:
  - O que é cada linha? Janela é o Electron. Voz é o Python que ouve, pensa e fala. Coletores são os do segundo
    cérebro e do dashboard. Ollama é o modelo local, que outros programas também podem usar.
  - Qual memória é essa? A que só aquele programa usa, igual à do Gerenciador de Tarefas.
  - E o processador? A média dos 30 segundos, em parte do PC inteiro.
  - E a placa de vídeo? É a do PC todo: o driver não separa por programa. Para saber o peso do Ultron, compare com ele fechado.
  - Guarda ou envia algo? Não. Só escreve na tela, e não mostra caminhos nem comandos.
*/
'use strict';
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const SEGUNDOS = 30, OLHAR_A_PLACA = 3000;
const ELECTRON = path.join(__dirname, 'node_modules') + path.sep;
const SISTEMA = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32'); // caminho completo, para nunca pegar outro programa do PATH
const POWERSHELL = path.join(SISTEMA, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), NVIDIA = path.join(SISTEMA, 'nvidia-smi.exe');
const PARTES = ['Janela', 'Voz', 'Coletores', 'Outros', 'Ollama'];

// A memória particular vem de outra lista do Windows, ligada pelo número do processo. O tempo de uso vem em 100 ns.
const CONSULTA = `[Console]::OutputEncoding=[Text.Encoding]::UTF8
$m=@{}; Get-CimInstance Win32_PerfRawData_PerfProc_Process | ForEach-Object { $m[[int]$_.IDProcess]=$_.WorkingSetPrivate }
ConvertTo-Json -Compress @(Get-CimInstance Win32_Process | ForEach-Object { @{ id=[int]$_.ProcessId; pai=[int]$_.ParentProcessId; nome=$_.Name; onde=$_.ExecutablePath; comando=$_.CommandLine; memoria=$m[[int]$_.ProcessId]; tempo=$_.KernelModeTime+$_.UserModeTime } })`;

const rodar = (programa, args) => new Promise((certo, errado) => execFile(programa, args, { windowsHide: true, timeout: 30000, maxBuffer: 32 * 1024 * 1024 }, (e, saida) => (e ? errado(e) : certo(saida))));
const lerProcessos = async () => JSON.parse(await rodar(POWERSHELL, ['-NoProfile', '-NonInteractive', '-Command', CONSULTA]));
const lerPlaca = () => rodar(NVIDIA, ['--query-gpu=utilization.gpu,memory.used,memory.total', '--format=csv,noheader,nounits'])
  .then((s) => s.trim().split('\n')[0].split(',').map(Number)).then((v) => (v.length === 3 && v.every(Number.isFinite) ? v : null)).catch(() => null);

// Diz de que parte do Ultron é cada processo: Map de id para parte. Quem não é do Ultron fica de fora.
function separar(processos, pasta = ELECTRON) {
  const filhos = new Map(), partes = new Map();
  for (const p of processos) filhos.set(p.pai, [...(filhos.get(p.pai) || []), p]);
  const daJanela = (p) => /^electron\.exe$/i.test(p.nome) && (p.onde || '').toLowerCase().startsWith(pasta.toLowerCase());
  const parteDe = (p, doPai) => {
    if (daJanela(p)) return 'Janela';
    if (doPai !== 'Janela') return doPai; // o Python da voz abre outro Python: continua sendo voz
    return /servico\.py/.test(p.comando) ? 'Voz' : /acompanhar\.py/.test(p.comando) ? 'Coletores' : 'Outros';
  };
  const descer = (p, parte) => {
    if (partes.has(p.id)) return; // número de processo reaproveitado pelo Windows pode fechar um círculo
    partes.set(p.id, parte);
    for (const f of filhos.get(p.id) || []) descer(f, parteDe(f, parte));
  };
  for (const p of processos) if (daJanela(p)) descer(p, 'Janela');
  for (const p of processos) if (/^ollama/i.test(p.nome)) descer(p, 'Ollama');
  return partes;
}

// Junta as duas leituras: memória no fim (MB) e média do processador no período (%). ms: tempo entre elas.
function somar(antes, depois, ms, nucleos = os.cpus().length, pasta = ELECTRON) {
  const tempoAntes = new Map(antes.map((p) => [p.id, p.tempo])), partes = separar(depois, pasta), total = {};
  for (const p of depois) {
    const parte = partes.get(p.id);
    if (!parte) continue;
    const t = total[parte] ||= { processos: 0, memoria: 0, processador: 0 };
    t.processos++;
    t.memoria += (p.memoria || 0) / 1048576;
    t.processador += Math.max(0, p.tempo - (tempoAntes.get(p.id) ?? 0)) / 10000 / ms / nucleos * 100;
  }
  return total;
}

async function principal() {
  const antes = await lerProcessos(), inicio = Date.now(), placas = [];
  if (![...separar(antes).values()].includes('Janela')) { console.log('O Ultron não está aberto. Abra com npm start e rode de novo.'); process.exitCode = 1; return; }
  console.log(`Medindo por ${SEGUNDOS} segundos...`);
  while (Date.now() - inicio < SEGUNDOS * 1000) {
    const p = await lerPlaca();
    if (p) placas.push(p);
    await new Promise((r) => setTimeout(r, OLHAR_A_PLACA));
  }
  const ms = Date.now() - inicio, total = somar(antes, await lerProcessos(), ms);
  for (const nome of PARTES) {
    const t = total[nome];
    if (t) console.log(`${nome.padEnd(11)}${String(Math.round(t.memoria)).padStart(6)} MB   ${t.processador.toFixed(1).padStart(5)}% do processador   ${t.processos} processo(s)`);
  }
  const soma = Object.entries(total).filter(([n]) => n !== 'Ollama').reduce((s, [, t]) => s + t.memoria, 0);
  console.log(`${'Ultron'.padEnd(11)}${String(Math.round(soma)).padStart(6)} MB, sem contar o Ollama`);
  if (!placas.length) { console.log('Placa de vídeo: sem leitura do nvidia-smi'); return; }
  const media = (i) => Math.round(placas.reduce((s, p) => s + p[i], 0) / placas.length);
  console.log(`Placa de vídeo, PC inteiro: ${media(0)}% de uso, ${media(1)} de ${placas[0][2]} MB`);
}

module.exports = { separar, somar };
if (require.main === module) principal().catch((e) => { console.error('Não consegui medir:', e.message); process.exitCode = 1; });
