/*
  Regras puras da janela do Ultron: tamanhos, configuração e quais arquivos a tela pode ler.

  O que faz: só contas e conferências, sem abrir janela. Por isso dá para testar em um segundo.
  Como testar:  npm test

  Perguntas rápidas:
  - Por que separado do main.js? O main.js depende do Electron; isto aqui roda no Node puro.
  - E se o config.json estiver quebrado? Vale o padrão, e o motivo volta em "aviso".
*/
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const PADRAO = { atalho: 'Control+Alt+U' };
const BARRA = { largura: 720, altura: 96 }; // espaço reservado no topo; o que sobra fica transparente

// Onde a janela fica em cada estado. "tela" é um monitor, no formato do Electron.
function medidas(estado, tela) {
  if (estado === 'cheia') return { ...tela.bounds };
  const a = tela.workArea; // desconta a barra de tarefas, mesmo quando ela está no topo
  const width = Math.min(BARRA.largura, a.width);
  return { x: Math.round(a.x + (a.width - width) / 2), y: a.y, width, height: Math.min(BARRA.altura, a.height) };
}

// Lê o config local. Campo que falta ou veio errado usa o padrão.
function lerConfig(arquivo) {
  let bruto;
  try {
    bruto = JSON.parse(fs.readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    return { ...PADRAO, aviso: e.code === 'ENOENT' ? '' : 'config.json tem um erro de escrita. Usei o padrão.' };
  }
  const atalho = bruto && typeof bruto.atalho === 'string' ? bruto.atalho.trim() : '';
  return { atalho: atalho || PADRAO.atalho, aviso: '' };
}

// Transforma ultron://app/arquivo no caminho real. Devolve null se tentar sair da pasta permitida.
function arquivoDaTela(url, pasta) {
  let u, nome;
  try {
    u = new URL(url);
    nome = decodeURIComponent(u.pathname);
  } catch {
    return null;
  }
  if (u.protocol !== 'ultron:' || u.hostname !== 'app' || nome.includes('\0')) return null;
  const alvo = path.resolve(pasta, '.' + (nome === '/' ? '/index.html' : nome));
  const rel = path.relative(pasta, alvo);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? alvo : null;
}

module.exports = { PADRAO, BARRA, medidas, lerConfig, arquivoDaTela };
