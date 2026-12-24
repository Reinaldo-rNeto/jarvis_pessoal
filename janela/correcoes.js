/*
  Correções: guarda as palavras que o Ultron ouviu errado e o que você tinha dito.

  O que faz: criarCorrecoes({ arquivo }) devolve
    ler()               [{ de, para, vezes }], da mais antiga para a mais nova; null se não deu para ler
    guardar(de, para)   anota uma correção, ou soma uma vez se ela já existe
    editar(de, para)    troca só o "para"
    esquecer(de)        apaga uma
    desfazer()          volta a última mudança, uma vez só
    aplicar(texto)      troca no texto ouvido o que já foi corrigido duas vezes
    dicas()             as vinte palavras certas mais recentes, para o Whisper
  Quando não dá, falha com o motivo em "aviso".

  Onde fica:    %APPDATA%\Ultron\correcoes.json, fora do git e do Syncthing. Cada notebook aprende o seu.
  Como testar:  npm test

  Perguntas rápidas:
  - Guarda o que eu falo? Não. Só a palavra errada, a certa e quantas vezes você corrigiu. Nenhum áudio.
  - Isso vai para a internet? A lista, não. A palavra certa aparece no pedido corrigido, que segue o caminho normal, com o
    filtro de privacidade antes da nuvem.
  - Ele trocou onde não devia. E agora? Corrija ao contrário ("não falei Docker, falei doquer") e a troca some. Também dá para
    apagar no painel "O que sei sobre você" ou dizer "desfaz a última correção".
  - Posso editar o arquivo à mão? Sim, com o Ultron aberto ou fechado. Se ele ficar inválido, nada é trocado nem gravado.
*/
'use strict';
const fs = require('node:fs');
const { ehSensivel } = require('./tela/preferir');
const corrigir = require('./tela/corrigir');

const CABEM = 200, DICAS = 20; // correções guardadas, e quantas viram dica: o Whisper aceita uma lista curta
const falhaClara = (aviso) => Object.assign(new Error(aviso), { aviso });
const certa = (i) => !!i && typeof i.de === 'string' && typeof i.para === 'string' && Number.isInteger(i.vezes) && i.vezes > 0 && corrigir.aprendivel(i.de, i.para);

function criarCorrecoes({ arquivo }) {
  // Lê do disco a cada chamada: o arquivo é pequeno e pode ter sido editado à mão
  function abrir() {
    let bruto;
    try { bruto = fs.readFileSync(arquivo, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return { itens: [], antes: null }; throw e; }
    const d = JSON.parse(bruto.replace(/^\uFEFF/, ''));
    if (!d || !Array.isArray(d.itens)) throw new Error('formato inesperado');
    return { itens: d.itens.filter(certa).map(({ de, para, vezes }) => ({ de, para, vezes })), antes: Array.isArray(d.antes) ? d.antes.filter(certa) : null };
  }
  function abrirParaMudar() {
    try { return abrir(); } catch (e) {
      console.warn('Não consegui ler as correções:', e.message);
      throw falhaClara('Não consegui ler as correções.');
    }
  }
  // Grava ao lado e troca de nome: se o PC desligar no meio, o arquivo antigo continua inteiro
  function gravar(itens, antes) {
    const novo = arquivo + '.novo';
    fs.writeFileSync(novo, JSON.stringify({ itens: itens.slice(-CABEM), antes }, null, 2));
    fs.renameSync(novo, arquivo);
  }
  function conferir(de, para) {
    if (ehSensivel(de) || ehSensivel(para)) throw falhaClara('Isso parece dado sensível. Não guardei.');
    if (!corrigir.aprendivel(de, para)) throw falhaClara('Essa troca eu não consigo aprender.');
  }
  function achar(itens, de) {
    const qual = itens.findIndex((i) => corrigir.igual(i.de, de));
    if (qual < 0) throw falhaClara('Essa correção não está mais na lista.');
    return qual;
  }
  function ler() {
    try { return abrir().itens; } catch (e) { console.warn('Não consegui ler as correções:', e.message); return null; }
  }

  return {
    ler,
    guardar(de, para) {
      conferir(de, para);
      const { itens } = abrirParaMudar();
      // Correção ao contrário: a troca antiga estava errada, então ela sai e nada novo entra
      const contraria = itens.find((i) => corrigir.igual(i.de, para) && corrigir.igual(i.para, de));
      if (contraria) { gravar(itens.filter((i) => i !== contraria), itens); return 'Desfiz essa troca.'; }
      const antiga = itens.find((i) => corrigir.igual(i.de, de)), vezes = antiga && corrigir.igual(antiga.para, para) ? antiga.vezes + 1 : 1;
      gravar([...itens.filter((i) => i !== antiga), { de, para, vezes }], itens); // vai para o fim: é a mais recente
      return 'Correção guardada.';
    },
    editar(de, para) {
      conferir(de, para);
      const { itens } = abrirParaMudar(), qual = achar(itens, de);
      gravar(itens.map((i, n) => (n === qual ? { ...i, para } : i)), itens);
      return 'Correção mudada.';
    },
    esquecer(de) {
      const { itens } = abrirParaMudar(), qual = achar(itens, de);
      gravar(itens.filter((_, n) => n !== qual), itens);
      return 'Correção apagada.';
    },
    desfazer() {
      const { antes } = abrirParaMudar();
      if (!antes) throw falhaClara('Não há correção para desfazer.');
      gravar(antes, null);
      return 'Desfiz a última mudança nas correções.';
    },
    aplicar: (texto) => corrigir.aplicar(texto, ler() || []),
    dicas: () => [...new Set((ler() || []).map((i) => i.para).reverse())].slice(0, DICAS),
  };
}

module.exports = { criarCorrecoes };
