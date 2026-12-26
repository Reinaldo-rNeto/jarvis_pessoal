/*
  Observadores: mantêm os dados do segundo cérebro e do dashboard atualizados enquanto o Ultron está aberto.

  O que faz: liga o gerar.py e o coletar.py no modo --observar, só se não houver um rodando, e religa se caírem.
  As páginas já releem os dados sozinhas; aqui só se garante que alguém está gravando.
  Como testar:  npm test

  Perguntas rápidas:
  - Como ele sabe que já tem um rodando? Cada coletor toca num arquivo de sinal a cada volta (vivo.js no segundo
    cérebro, .vivo no dashboard). Sinal com menos de 1 minuto quer dizer que há um ligado.
  - Fechei o Ultron. Eles continuam? Não. Os que ele ligou saem junto, mesmo se o Ultron cair (ver acompanhar.py).
    Um que você ligou por fora continua.
  - E se um deles falhar sempre? A espera para tentar de novo cresce de 1 até 10 minutos.
  - Fico sabendo? Sim, um aviso na bandeja a partir da segunda falha seguida. A primeira costuma se resolver sozinha.
  - A tela pode ligar ou trocar um coletor? Não. Os caminhos saem do main.js, e a tela não tem pedido para isso.
  - Como desligo? "observadores": false no config.json.
*/
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const MINUTO = 60000;
const VALIDADE = MINUTO;        // sinal mais velho que isto: não há coletor ligado
const CONFERIR = MINUTO / 2;    // de quanto em quanto tempo confere
const ESPERA_MAX = 10 * MINUTO; // maior espera entre duas tentativas
const ACOMPANHAR = path.join(__dirname, 'acompanhar.py');

// Procura o Python nas pastas do PATH. O da pasta WindowsApps costuma ser só um atalho que abre a Microsoft Store.
function acharPython(caminhos = process.env.PATH || '') {
  for (const bruto of caminhos.split(path.delimiter)) {
    const pasta = bruto.trim().replace(/^"|"$/g, '');
    if (!path.isAbsolute(pasta) || /[\\/]WindowsApps[\\/]?$/i.test(pasta)) continue;
    const exe = path.join(pasta, 'python.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}

// coletores: [{ nome, titulo, script, sinal }]; titulo é como ele aparece no aviso. iniciar e agora só são trocados nos testes.
function criarObservadores({ coletores, python = acharPython(), iniciar = spawn, agora = Date.now, avisar = console.warn }) {
  const lista = coletores.map((c) => ({ ...c, filho: null, tentarEm: 0, espera: MINUTO, avisado: false }));
  let timer = null, parado = false, avisou = false;

  // Há um coletor vivo, ligado por outra pessoa ou programa?
  function rodando(c) {
    try {
      const idade = agora() - fs.statSync(c.sinal).mtimeMs;
      return idade < VALIDADE && idade > -VALIDADE; // muito no futuro é relógio trocado, não sinal
    } catch { return false; }
  }

  function ligar(c) {
    const inicio = agora();
    const filho = c.filho = iniciar(python, [ACOMPANHAR, c.script, '--observar'], {
      cwd: path.dirname(c.script), windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'],
    });
    const caiu = (motivo) => {
      if (c.filho !== filho) return; // "error" e "exit" podem vir os dois
      c.filho = null;
      if (parado) return;
      if (agora() - inicio > ESPERA_MAX) { c.espera = MINUTO; c.avisado = false; } // rodou bem por um tempo: não é falha repetida
      if (c.espera > MINUTO && !c.avisado) { c.avisado = true; avisar(`${c.titulo || c.nome} parou de se atualizar. Continuo tentando.`); }
      c.tentarEm = agora() + c.espera;
      c.espera = Math.min(c.espera * 2, ESPERA_MAX);
      console.warn(`Observador ${c.nome} parou (${motivo}). Tento de novo depois.`);
    };
    filho.on('error', (e) => caiu(e.message));
    filho.on('exit', (codigo) => caiu(`código ${codigo}`));
    filho.stdin.on('error', () => {}); // o cano fecha junto com o coletor; não é problema
  }

  function conferir() {
    if (parado) return;
    for (const c of lista) {
      if (c.filho || agora() < c.tentarEm || !fs.existsSync(c.script) || rodando(c)) continue;
      if (python) { ligar(c); continue; }
      if (!avisou) avisar('Não achei o Python. O segundo cérebro e o dashboard ficam com os últimos dados gerados.');
      avisou = true;
    }
  }

  return {
    conferir,
    comecar() { conferir(); timer = setInterval(conferir, CONFERIR); },
    parar() {
      parado = true;
      clearInterval(timer);
      for (const c of lista) if (c.filho) c.filho.kill();
    },
  };
}

module.exports = { criarObservadores, acharPython };
