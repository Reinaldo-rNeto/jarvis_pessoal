/*
  Lembretes: lê e grava uma nota só do vault, pessoal/Lembretes.md. O Syncthing leva a nota para o outro notebook.

  O que faz: criarLembretes({ vault }) devolve
    ler()                      { configurada, itens, conflito }. itens: só os abertos, na ordem, { texto, quando }; null se não deu para ler
    guardar({ texto, quando }) acrescenta um lembrete e devolve a frase para a tela. Se não der, falha com o motivo em "aviso"

  Como ligar:  no config.json, "vault": "C:/caminho/do/vault". A pasta "pessoal" precisa existir dentro dele.
  Como a nota fica:
    - [ ] 2026-12-24 15:00 Ligar pro banco
    - [x] 2026-12-23 18:20 Tirar o bolo do forno
  Como testar:  npm test

  Perguntas rápidas:
  - Ele já avisa na hora? Ainda não. Por enquanto só anota e mostra; o aviso é a próxima parte.
  - Como concluo um lembrete? Marque a caixa no Obsidian. Para mudar ou apagar, edite a linha.
  - Ele pode estragar a nota? Só acrescenta uma linha no fim; nunca reescreve o que já está lá.
  - Posso escrever à mão? Sim, no mesmo formato. Sem a hora, vale 9h. Linha que ele não entende é ignorada.
  - O que é "conflito"? Os dois notebooks mudaram a nota antes de sincronizar, e o Syncthing guardou uma cópia ao lado, com
    "sync-conflict" no nome. Junte as duas no Obsidian e apague a cópia.
  - Grava no modo simulado? Sim, porque só mexe nesta nota. Com as ações travadas, não; quem segura é o acoes.js.
*/
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { quandoSera, comAssunto } = require('./tela/lembrar');

const LINHA = /^\s*[-*] \[ \] (\d{4})-(\d\d)-(\d\d)(?: (\d{1,2}):(\d\d))? (.+)$/; // só caixa vazia: qualquer marca conta como concluído
const CONFLITO = /^Lembretes\.sync-conflict-.*\.md$/i;
const CABECALHO = `---
title: "Lembretes"
area: ["[[pessoal]]"]
assunto: ["[[jarvis-holograma]]"]
tags:
  - lembretes
  - ultron
---

# Lembretes

O Ultron acrescenta no fim. Para concluir, marque a caixa. Formato: ano-mês-dia, hora e assunto.

`;
const falhaClara = (aviso) => Object.assign(new Error(aviso), { aviso });

// Uma linha da nota -> { texto, quando }, ou null se não é um lembrete aberto
function lerLinha(linha) {
  const m = LINHA.exec(linha);
  if (!m) return null;
  const [ano, mes, dia] = m.slice(1, 4).map(Number), hora = +(m[4] ?? 9), minuto = +(m[5] ?? 0), d = new Date(ano, mes - 1, dia, hora, minuto);
  if (d.getMonth() !== mes - 1 || d.getDate() !== dia || hora > 23 || minuto > 59) return null; // 31 de fevereiro, 25:00
  const texto = m[6].replace(/\p{C}/gu, '').trim().slice(0, 120);
  return texto ? { texto, quando: d.getTime() } : null;
}
function escreverLinha({ texto, quando }) {
  const d = new Date(quando), n = (v) => String(v).padStart(2, '0');
  return `- [ ] ${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}:${n(d.getMinutes())} ${texto}`;
}

// agora: relógio, trocado só nos testes
function criarLembretes({ vault, agora = Date.now }) {
  const pasta = vault && path.join(vault, 'pessoal'), nota = vault && path.join(pasta, 'Lembretes.md');

  // Lê do disco a cada chamada, porque o Obsidian e o Syncthing também mexem na nota. conteudo null: a nota ainda não existe.
  function abrir() {
    const conflito = fs.readdirSync(pasta).some((n) => CONFLITO.test(n)); // falha se a pasta não existe
    let conteudo = null;
    try { conteudo = fs.readFileSync(nota, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    const itens = (conteudo ?? '').replace(/^\uFEFF/, '').split(/\r?\n/).map(lerLinha).filter(Boolean).sort((a, b) => a.quando - b.quando);
    return { conteudo, itens, conflito };
  }

  return {
    ler() {
      if (!vault) return { configurada: false, itens: null, conflito: false };
      try { const { itens, conflito } = abrir(); return { configurada: true, itens, conflito }; } catch (e) {
        console.warn('Não consegui ler os lembretes:', e.code || e.message);
        return { configurada: true, itens: null, conflito: false };
      }
    },
    guardar({ texto, quando }) {
      if (!vault) throw falhaClara('Falta o campo vault no config.json.');
      if (quando <= agora()) throw falhaClara('Esse horário já passou. Não anotei.');
      let lida;
      try { lida = abrir(); } catch (e) { throw falhaClara(e.code === 'ENOENT' ? 'Não achei a pasta pessoal do vault.' : 'Não consegui ler a nota dos lembretes.'); }
      const { conteudo, itens, conflito } = lida, dia = quandoSera(quando, agora());
      if (itens.some((i) => i.quando === quando && i.texto === texto)) return comAssunto(`Já estava anotado: ${dia}.`, texto);
      const quebra = conteudo?.includes('\r\n') ? '\r\n' : '\n', linha = escreverLinha({ texto, quando }) + quebra;
      // wx: se a nota apareceu neste instante (o Syncthing acabou de trazer), falha em vez de substituir
      if (conteudo === null) fs.writeFileSync(nota, CABECALHO + linha, { flag: 'wx' });
      else fs.appendFileSync(nota, (conteudo && !conteudo.endsWith('\n') ? quebra : '') + linha);
      return conflito ? `Anotado: ${dia}. A nota tem conflito.` : comAssunto(`Anotado: ${dia}.`, texto);
    },
  };
}

module.exports = { criarLembretes };
