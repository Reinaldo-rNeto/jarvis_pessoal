/*
  Chamados: conta quantas vezes o Ultron foi chamado pelo nome e quantas vezes errou.

  O que faz: soma, por dia, os chamados, os falsos ("não te chamei") e os perdidos ("te chamei e você não ouviu").
  Serve para decidir, com o uso de verdade, quando vale trocar o detector do nome.
  Como testar:  npm test

  Perguntas rápidas:
  - Guarda o que eu falei? Não. Só três números por dia, neste PC, por 90 dias. Nenhum áudio e nenhum texto.
  - Onde fica? Em chamados.json, na pasta de dados do Ultron (%APPDATA%/Ultron).
  - E se o arquivo estragar? A conta recomeça do zero. Nada mais depende dela.
*/
'use strict';
const fs = require('node:fs');

const TIPOS = ['chamados', 'falsos', 'perdidos'], PRAZO = 90 * 864e5;
const doDia = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function criarChamados({ arquivo, agora = Date.now }) {
  function ler() {
    try {
      const lido = JSON.parse(fs.readFileSync(arquivo, 'utf8')), desde = doDia(agora() - PRAZO);
      return Object.fromEntries(Object.entries(lido).filter(([dia, n]) => /^\d{4}-\d{2}-\d{2}$/.test(dia) && dia >= desde && TIPOS.every((t) => Number.isSafeInteger(n?.[t]) && n[t] >= 0)));
    } catch { return {}; } // ainda não existe, ou estragou
  }
  return {
    // Devolve os números de hoje, ou null se o tipo não existe
    contar(tipo) {
      if (!TIPOS.includes(tipo)) return null;
      const dias = ler(), hoje = doDia(agora());
      dias[hoje] = { chamados: 0, falsos: 0, perdidos: 0, ...dias[hoje] };
      dias[hoje][tipo]++;
      try { // grava ao lado e troca, para não perder tudo se faltar luz
        fs.writeFileSync(arquivo + '.novo', JSON.stringify(dias));
        fs.renameSync(arquivo + '.novo', arquivo);
      } catch (e) { console.warn('Não consegui contar o chamado:', e.message); }
      return dias[hoje];
    },
    ler,
  };
}

module.exports = { criarChamados };
