/*
  Lembretes: lê e grava uma nota só do vault, pessoal/Lembretes.md. O Syncthing leva a nota para o outro notebook.

  O que faz: criarLembretes({ vault }) devolve
    ler()                      { configurada, itens, conflito }. itens: só os abertos, na ordem, { texto, quando }; null se não deu para ler
    guardar({ texto, quando }) acrescenta um lembrete e devolve a frase para a tela. Se não der, falha com o motivo em "aviso"
    concluir(item)             marca a caixa do lembrete. item: { texto, quando }, como o ler() entrega. false se ele não está mais aberto
    adiar(item, para)          troca o dia e a hora do lembrete. false se ele não está mais aberto

  Como ligar:  no config.json, "vault": "C:/caminho/do/vault". A pasta "pessoal" precisa existir dentro dele.
  Como a nota fica:
    - [ ] 2026-12-24 15:00 Ligar pro banco
    - [x] 2026-12-23 18:20 Tirar o bolo do forno
  Como testar:  npm test

  Perguntas rápidas:
  - Ele já avisa na hora? Sim, com o Ultron aberto. Quem decide é o avisos.js.
  - Como concluo um lembrete? No "Feito" do aviso, ou marcando a caixa no Obsidian. Para mudar ou apagar, edite a linha.
  - Ele pode estragar a nota? Ele acrescenta linhas no fim. "Feito" troca só a caixa, e "Adiar", só o dia e a hora daquele
    lembrete. O resto fica como estava. Se a nota tiver algo que não é texto comum, ele não mexe e avisa.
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
  const texto = m[6].replace(/\p{C}/gu, '').slice(0, 120).trim();
  return texto ? { texto, quando: d.getTime() } : null;
}
function escreverQuando(quando) {
  const d = new Date(quando), n = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}:${n(d.getMinutes())}`;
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

  // Muda uma linha só: a primeira que é este lembrete, ainda aberto. Grava daquela linha em diante, então o que vem antes
  // nem é tocado, e a nota nunca fica vazia no meio do caminho.
  function mudarLinha(item, mudar) {
    let fd;
    try {
      fd = fs.openSync(nota, 'r+');
      const bruto = fs.readFileSync(fd), conteudo = bruto.toString('utf8');
      if (!Buffer.from(conteudo).equals(bruto)) throw new Error('a nota não é texto UTF-8');
      let antes = 0; // posição, em bytes
      for (const linha of conteudo.split(/(?<=\n)/)) {
        const lido = lerLinha(linha.replace(/^\uFEFF/, '').replace(/\r?\n$/, '')), tamanho = Buffer.byteLength(linha);
        if (lido && lido.texto === item.texto && lido.quando === item.quando) {
          const resto = Buffer.concat([Buffer.from(mudar(linha)), bruto.subarray(antes + tamanho)]);
          fs.writeSync(fd, resto, 0, resto.length, antes);
          fs.ftruncateSync(fd, antes + resto.length);
          return true;
        }
        antes += tamanho;
      }
      return false;
    } catch (e) {
      console.warn('Não consegui mudar o lembrete:', e.code || e.message);
      throw falhaClara('Não consegui mudar a nota dos lembretes.');
    } finally { if (fd !== undefined) fs.closeSync(fd); }
  }

  return {
    concluir: (item) => mudarLinha(item, (linha) => linha.replace('[ ]', '[x]')),
    adiar: (item, para) => mudarLinha(item, (linha) => linha.replace(/\d{4}-\d\d-\d\d(?: \d{1,2}:\d\d(?= ))?/, escreverQuando(para))),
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
      const quebra = conteudo?.includes('\r\n') ? '\r\n' : '\n', linha = `- [ ] ${escreverQuando(quando)} ${texto}` + quebra;
      // wx: se a nota apareceu neste instante (o Syncthing acabou de trazer), falha em vez de substituir
      if (conteudo === null) fs.writeFileSync(nota, CABECALHO + linha, { flag: 'wx' });
      else fs.appendFileSync(nota, (conteudo && !conteudo.endsWith('\n') ? quebra : '') + linha);
      return conflito ? `Anotado: ${dia}. A nota tem conflito.` : comAssunto(`Anotado: ${dia}.`, texto);
    },
  };
}

module.exports = { criarLembretes };
