/*
  Preferências: lê e grava uma nota só do vault, pessoal/Preferências do Ultron.md. O Syncthing leva a nota para o outro notebook.

  O que faz: criarPreferencias({ vault, copia }) devolve
    ler()        { configurada, itens, conflito }. itens: os textos, na ordem da nota; null se não deu para ler
    guardar(x)   acrescenta uma preferência no fim e devolve a frase para a tela
    esquecer(x)  apaga a linha dela e devolve a frase. O ok vem antes, pelo acoes.js
  Quando não dá, falha com o motivo em "aviso".

  Como ligar:  no config.json, "vault": "C:/caminho/do/vault". A pasta "pessoal" precisa existir dentro dele.
  Como a nota fica:
    - Prefiro café sem açúcar
    - Meu editor é o VS Code
  Como testar:  npm test

  Perguntas rápidas:
  - Posso editar à mão? Sim, no Obsidian. Cada linha que começa com "- " é uma preferência; o resto é ignorado e fica como está.
  - Apaguei sem querer. E agora? Antes de cada mudança, a versão anterior vai para %APPDATA%\Ultron, em "copia". É uma só, então
    a próxima mudança a substitui. Por isso o texto apagado continua nessa cópia até lá.
  - Ele guarda senha? O filtro do preferir.js recusa o que parece sensível, mas não pega todos os casos.
  - O que é "conflito"? Os dois notebooks mudaram a nota antes de sincronizar, e o Syncthing guardou uma cópia ao lado, com
    "sync-conflict" no nome. Junte as duas no Obsidian e apague a cópia.
  - As respostas do Ultron já mudam por causa delas? Ainda não. As frases dele são fixas até o cérebro de IA ser ligado.
*/
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { MAXIMO, ehSensivel, igual, comTexto } = require('./tela/preferir');

const NOTA = 'Preferências do Ultron.md';
const CONFLITO = /^Preferências do Ultron\.sync-conflict-.*\.md$/i;
const CABECALHO = `---
title: "Preferências do Ultron"
area: ["[[pessoal]]"]
assunto: ["[[jarvis-holograma]]"]
tags:
  - preferencias
  - ultron
---

# Preferências do Ultron

O que pedi para o Ultron guardar sobre mim. Cada linha que começa com "- " é uma preferência. Nada de senha, documento, dado bancário ou de saúde.

`;
const falhaClara = (aviso) => Object.assign(new Error(aviso), { aviso });

// Divide a nota em linhas, com a quebra no fim de cada uma, e diz qual preferência há nela (null se nenhuma).
// As propriedades do topo, entre "---", também têm linhas com "- ", então ficam de fora.
function separar(conteudo) {
  const linhas = conteudo.split(/(?<=\n)/), limpa = (l) => l.replace(/^\uFEFF/, '').trimEnd();
  const fim = limpa(linhas[0]) === '---' ? linhas.findIndex((l, i) => i > 0 && limpa(l) === '---') : -1;
  return linhas.map((linha, i) => {
    const m = i > fim && /^\s*[-*] (.+)$/.exec(limpa(linha));
    return { linha, texto: (m && m[1].replace(/[\p{C}\u2028\u2029]/gu, '').trim().slice(0, MAXIMO).trim()) || null };
  });
}

// copia: arquivo onde fica a versão anterior da nota
function criarPreferencias({ vault, copia }) {
  const pasta = vault && path.join(vault, 'pessoal'), nota = vault && path.join(pasta, NOTA);

  // Lê do disco a cada chamada, porque o Obsidian e o Syncthing também mexem na nota. bruto null: a nota ainda não existe.
  function abrir() {
    const conflito = fs.readdirSync(pasta).some((n) => CONFLITO.test(n.normalize('NFC'))); // falha se a pasta não existe
    let bruto = null;
    try { bruto = fs.readFileSync(nota); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    const conteudo = bruto ? bruto.toString('utf8') : '';
    if (bruto && !Buffer.from(conteudo).equals(bruto)) throw new Error('a nota não é texto UTF-8');
    const linhas = separar(conteudo);
    return { bruto, conteudo, linhas, itens: linhas.map((l) => l.texto).filter(Boolean), conflito };
  }
  function abrirParaMudar() {
    if (!vault) throw falhaClara('Falta o campo vault no config.json.');
    try { return abrir(); } catch (e) {
      console.warn('Não consegui ler as preferências:', e.code || e.message);
      throw falhaClara(e.code === 'ENOENT' ? 'Não achei a pasta pessoal do vault.' : 'Não consegui ler a nota das preferências.');
    }
  }
  // Sem a cópia da versão anterior, não muda nada
  function guardarCopia(bruto) {
    try { fs.writeFileSync(copia, bruto); } catch (e) {
      console.warn('Não consegui copiar as preferências:', e.code || e.message);
      throw falhaClara('Sem cópia de segurança, não mexi na nota.');
    }
  }

  return {
    ler() {
      if (!vault) return { configurada: false, itens: null, conflito: false };
      try { const { itens, conflito } = abrir(); return { configurada: true, itens, conflito }; } catch (e) {
        console.warn('Não consegui ler as preferências:', e.code || e.message);
        return { configurada: true, itens: null, conflito: false };
      }
    },
    guardar(texto) {
      if (ehSensivel(texto)) throw falhaClara('Isso parece dado sensível. Não guardei.');
      const { bruto, conteudo, itens, conflito } = abrirParaMudar();
      if (itens.some((i) => igual(i, texto))) return comTexto('Eu já sabia:', texto);
      const quebra = conteudo.includes('\r\n') ? '\r\n' : '\n', linha = `- ${texto}${quebra}`;
      // wx: se a nota apareceu neste instante (o Syncthing acabou de trazer), falha em vez de substituir
      if (bruto === null) fs.writeFileSync(nota, CABECALHO + linha, { flag: 'wx' });
      else {
        guardarCopia(bruto);
        fs.appendFileSync(nota, (conteudo && !conteudo.endsWith('\n') ? quebra : '') + linha);
      }
      return conflito ? 'Guardei. A nota tem conflito.' : comTexto('Guardei:', texto);
    },
    esquecer(texto) {
      const { bruto, linhas } = abrirParaMudar(), qual = linhas.findIndex((l) => l.texto === texto);
      if (qual < 0) throw falhaClara('Essa não está mais na nota.');
      guardarCopia(bruto);
      // Grava só da linha apagada em diante: o que vem antes nem é tocado
      const juntar = (l) => Buffer.from(l.map((x) => x.linha).join('')), antes = juntar(linhas.slice(0, qual)).length, resto = juntar(linhas.slice(qual + 1));
      const fd = fs.openSync(nota, 'r+');
      try {
        fs.writeSync(fd, resto, 0, resto.length, antes);
        fs.ftruncateSync(fd, antes + resto.length);
      } finally { fs.closeSync(fd); }
      return comTexto('Esqueci:', texto);
    },
  };
}

module.exports = { criarPreferencias };
