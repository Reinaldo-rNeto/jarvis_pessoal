/*
  Cofre das contas ligadas ao Ultron: guarda o login de cada uma cifrado, fora da pasta do projeto.

  O que faz: criarCofre() devolve três funções:
    ler(nome)             o objeto guardado, ou null se não há nada
    guardar(nome, dados)  cifra e grava, trocando o que havia
    apagar(nome)          remove o arquivo
  Como testar, na pasta integracoes:  npm test

  Perguntas rápidas:
  - Onde fica? Em %LOCALAPPDATA%\Ultron\cofre, um arquivo por conta. Nunca no git nem no Syncthing.
  - Vale nos dois notebooks? Não. A cifra é do usuário do Windows em cada PC, então cada um faz o próprio login.
  - E se o arquivo estragar? Ler dá um erro claro, e basta conectar de novo.
*/
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { falhaClara } = require('./rede');

// Caminho completo, para nunca pegar outro "powershell" que esteja no PATH
const POWERSHELL = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

// Chama o cofre.ps1. O conteúdo entra e sai em base64, pela entrada e saída padrão.
function dpapi(acao, conteudo) {
  return new Promise((certo, errado) => {
    const argumentos = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'cofre.ps1'), acao];
    const filho = execFile(POWERSHELL, argumentos, { windowsHide: true, timeout: 15000 }, (erro, saida, detalhe) => {
      if (erro) errado(new Error(detalhe.trim() || `o cofre não conseguiu ${acao}`));
      else certo(Buffer.from(saida, 'base64'));
    });
    filho.stdin.on('error', () => { /* o PowerShell nem abriu; o erro de verdade chega acima */ });
    filho.stdin.end(conteudo.toString('base64'));
  });
}

function pastaPadrao() {
  if (!process.env.LOCALAPPDATA) throw new Error('LOCALAPPDATA não existe: o cofre só funciona no Windows');
  return path.join(process.env.LOCALAPPDATA, 'Ultron', 'cofre');
}

// pasta e proteger vêm de fora só para o teste não tocar no cofre de verdade
function criarCofre({ pasta = pastaPadrao(), proteger = dpapi } = {}) {
  const arquivo = (nome) => {
    if (!/^[a-z]{1,30}$/.test(nome)) throw new Error('nome de conta inválido');
    return path.join(pasta, `${nome}.bin`);
  };
  return {
    async ler(nome) {
      let cifrado;
      try { cifrado = await fs.readFile(arquivo(nome)); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
      try { return JSON.parse((await proteger('decifrar', cifrado)).toString('utf8')); } catch {
        throw falhaClara('Não consegui abrir o login guardado. Conecte de novo.');
      }
    },
    async guardar(nome, dados) {
      const destino = arquivo(nome), novo = `${destino}.${process.pid}.tmp`;
      const cifrado = await proteger('cifrar', Buffer.from(JSON.stringify(dados), 'utf8'));
      await fs.mkdir(pasta, { recursive: true });
      // Grava ao lado e troca no fim: se o PC desligar no meio, o login antigo continua inteiro
      try { await fs.writeFile(novo, cifrado); await fs.rename(novo, destino); } catch (e) { await fs.rm(novo, { force: true }); throw e; }
    },
    async apagar(nome) { await fs.rm(arquivo(nome), { force: true }); },
  };
}

module.exports = { criarCofre };
