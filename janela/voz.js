/*
  Voz: liga o cérebro e a fala do Ultron (voz/servico.py) e conversa com eles por um canal direto.

  O que faz: abre o Python da pasta voz, manda os pedidos e entrega o que ele responde, uma linha de JSON por vez.
  O formato das mensagens está no topo do voz/servico.py.
  Como testar:  npm test

  Perguntas rápidas:
  - Abre alguma porta no PC? Não. O canal é a entrada e a saída do próprio processo: nenhum outro programa entra nele.
  - A resposta do cérebro executa alguma coisa? Não. Uma ação sugerida chega à tela e volta como um pedido comum,
    conferido pelo acoes.js, com a mesma trava, o mesmo modo simulado e a mesma confirmação.
  - E se a pasta voz não estiver instalada? O Ultron funciona sem voz, como antes. A instalação está no topo do voz/cerebro.py.
  - E se ele cair? Liga de novo sozinho. A espera cresce de 1 até 10 minutos.
  - Fechei o Ultron. Ele continua? Não. Sai junto, mesmo se o Ultron cair.
  - E o microfone? Quem abre é o Python, só com o "ouvir". A tela continua sem permissão de microfone (ver voz/ouvir.py).
  - E o "Ouvindo sempre"? É o "vigiar": o Python passa a esperar o nome (ver voz/nome.py). Quem liga e desliga é o main.js.
  - E o "conferir"? Pergunta ao filtro de voz/privacidade.py se um assunto pode ir ao Google Notícias. Sem resposta, não pode.
  - Como desligo? "voz": false no config.json.
*/
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { spawn } = require('node:child_process');
const estilos = require('./tela/estilos');

const PASTA = path.join(__dirname, '..', 'voz');
const MINUTO = 60000, ESPERA_MAX = 10 * MINUTO;
const TEXTO_MAXIMO = 2000;
const ESPERA_FILTRO = 2000; // ms; sem resposta do filtro de privacidade até aqui, o assunto não sai do PC
const DO_SERVICO = ['pronto', 'origem', 'texto', 'acao', 'aviso', 'volume', 'acabou', 'ouvindo', 'transcrevendo', 'ouvi', 'escuta', 'chamou', 'pediu', 'desistiu', 'parou', 'microfones', 'tela']; // o resto é ignorado

// Monta a mensagem a partir do que a tela mandou, ou devolve null se algo não bater
// No "ouvir", texto é a lista de palavras que você já corrigiu, ou nada
// O estilo de fala só vai no "pedir", e só se estiver na lista
// No "vigiar", texto também são as palavras corrigidas, modo é true para ligar e comum são os segundos de conversa sem o nome
// No "falar", estilo é true quando a frase é o "Oi?" a quem só disse o nome
// externo: só no "pedir", as matérias de uma pergunta sobre notícias. Quem as monta é o noticias_clima.js, nunca a tela
function montar(tipo, id, texto, modo, comum, estilo, externo) {
  if (!Number.isSafeInteger(id)) return null;
  if (tipo === 'vigiar') return { tipo, id, ligado: modo === true, ...(Array.isArray(texto) && texto.length && { dicas: texto.filter((d) => typeof d === 'string') }), ...(Number.isInteger(comum) && { conversa: comum }) };
  if (tipo === 'ouvir' && Array.isArray(texto) && texto.length) return { tipo, id, dicas: texto.filter((d) => typeof d === 'string') };
  if (tipo === 'microfone') return { tipo, id, nome: typeof texto === 'string' ? texto.slice(0, 200) : '' }; // vazio: o padrão do Windows
  if (['calar', 'ouvir', 'parar', 'microfones'].includes(tipo)) return { tipo, id };
  if (typeof texto !== 'string' || !texto.trim()) return null;
  return { tipo, id, texto: texto.slice(0, TEXTO_MAXIMO), modo: modo === 'bruto' ? 'bruto' : 'normal', ...(tipo === 'falar' && { comum: comum === true, ...(estilo === true && { chamado: true }) }), ...(tipo === 'pedir' && estilos.existe(estilo) && { estilo }), ...(tipo === 'pedir' && typeof externo === 'string' && externo && { externo }) };
}

// receber: função (mensagem) chamada a cada resposta, e com { tipo: 'caiu' } se o processo parar.
// python, script, iniciar e agendar só são trocados nos testes.
function criarVoz({ receber, python = path.join(PASTA, '.venv', 'Scripts', 'python.exe'), script = path.join(PASTA, 'servico.py'), iniciar = spawn, agendar = setTimeout, agora = Date.now, esperaFiltro = ESPERA_FILTRO }) {
  let filho = null, pronta = false, parado = false, espera = MINUTO, timer = null, conferencia = 0;
  const conferindo = new Map(); // número -> quem espera a resposta do filtro

  function ligar() {
    if (parado || filho || !fs.existsSync(python) || !fs.existsSync(script)) return;
    const inicio = agora();
    const este = filho = iniciar(python, [script], { cwd: path.dirname(script), windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const caiu = (motivo) => {
      if (filho !== este) return; // "error" e "exit" podem vir os dois
      filho = null; pronta = false;
      for (const resolver of [...conferindo.values()]) resolver(null);
      if (parado) return;
      if (agora() - inicio > ESPERA_MAX) espera = MINUTO; // rodou bem por um tempo: não é falha repetida
      console.warn(`A voz parou (${motivo}). Tento de novo depois.`);
      timer = agendar(ligar, espera);
      espera = Math.min(espera * 2, ESPERA_MAX);
      receber({ tipo: 'caiu' });
    };
    este.on('error', (e) => caiu(e.message));
    este.on('exit', (codigo) => caiu(`código ${codigo}`));
    este.stdin.on('error', () => {}); // o canal fecha junto com o processo; não é problema
    readline.createInterface({ input: este.stdout }).on('line', (linha) => {
      if (filho !== este || parado) return;
      let m;
      try { m = JSON.parse(linha); } catch { return; }
      if (m && m.tipo === 'conferido') return conferindo.get(m.id)?.({ motivo: m.motivo === null ? null : String(m.motivo) });
      if (!m || !DO_SERVICO.includes(m.tipo)) return;
      if (m.tipo === 'pronto') pronta = true;
      receber(m);
    });
  }

  return {
    ligar,
    pronta: () => pronta,
    // Devolve se havia para quem mandar. Enquanto o Python abre, a mensagem espera no canal.
    mandar(tipo, id, texto, modo, comum, estilo, externo) {
      const m = montar(tipo, id, texto, modo, comum, estilo, externo);
      if (!m || !filho || parado) return false;
      filho.stdin.write(JSON.stringify(m) + '\n');
      return true;
    },
    // Este assunto pode sair do PC? Promessa de { motivo }, com motivo nulo se pode, ou null se o filtro não respondeu
    conferir(texto) {
      if (typeof texto !== 'string' || !texto.trim() || !filho || parado) return Promise.resolve(null);
      const id = ++conferencia;
      return new Promise((resolver) => {
        const relogio = setTimeout(() => acabar(null), esperaFiltro);
        function acabar(r) { clearTimeout(relogio); conferindo.delete(id); resolver(r); }
        conferindo.set(id, acabar);
        filho.stdin.write(JSON.stringify({ tipo: 'conferir', id, texto: texto.slice(0, TEXTO_MAXIMO) }) + '\n');
      });
    },
    parar() { parado = true; clearTimeout(timer); filho?.kill(); },
  };
}

module.exports = { criarVoz };
