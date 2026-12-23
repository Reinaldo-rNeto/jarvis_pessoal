/*
  Escritório do Ultron: a vida da equipe (window.ES.criarVida). Só lógica, sem desenho.

  O que faz: cada um tem necessidades que sobem com o tempo (social, diversão, café, sossego, curiosidade),
  um humor e uma opinião sobre cada colega. Quando fica livre, olha tudo o que dá pra fazer AGORA e escolhe o que
  mais resolve o que está sentindo. Não existe roteiro nem sequência pronta: a história aparece sozinha.

  Exemplos do que surge disso:
  - Quem está entediado vai ao pingue-pongue e chama o amigo de quem mais gosta. O outro pode recusar, se estiver
    cansado ou não for com a cara dele, e isso muda a amizade.
  - Dois que se cruzam podem parar e conversar. Conversa boa aproxima, discussão afasta.
  - Um terceiro pode se juntar à roda. Quem está muito cansado larga tudo e vai cochilar.

  Como usar: var v = ES.criarVida({ sorte: ES.sorteio() }); v.passo(dt) a cada quadro; v.trabalhos(lista) quando
  muda a lista de pedidos. Testar: node tests/test_vida.js

  Perguntas rápidas:
  - É IA conversando? Não. É simulação local: não usa internet nem gasta token do Claude.
  - As amizades ficam? Sim: memoria() e lembrar() guardam e devolvem; a página salva no navegador.
  - Chegou trabalho no meio do jogo? Quem foi chamado larga o que fazia e vai para a mesa.
*/
window.ES = window.ES || {};

ES.criarVida = function (op) {
  'use strict';
  var R = op.sorte, cfg = ES.config, M = ES.mapa, avisar = op.aoContar || function () {};
  var NEC = ['social', 'diversao', 'cafe', 'sossego', 'curioso'];
  // Quanto cada necessidade sobe por segundo: em dois ou três minutos parado, todo mundo quer alguma coisa
  var SOBE = { social: 0.0085, diversao: 0.0075, cafe: 0.0055, sossego: 0.005, curioso: 0.0065 };
  var hora = 0, ocupados = {}, gente = [];

  [cfg.chefe].concat(cfg.equipe).forEach(function (c, i) {
    var p = { i: i, nome: c.nome, conf: c, chefe: !!c.chefe, nec: {}, humor: R.entre(0.1, 0.5), gosta: {}, olha: 0,
      x: 0, z: 0, rota: null, estado: 'livre', lugar: null, ate: 0, fala: null, falaAte: 0, pose: 'parado', com: null, trabalho: null, espera: 0, recentes: [] };
    NEC.forEach(function (n) { p.nec[n] = R.entre(0.1, 0.7); });
    gente.push(p);
  });
  gente.forEach(function (p) {
    gente.forEach(function (o) { if (o !== p) p.gosta[o.nome] = R.entre(-0.15, 0.35); });
    // Começa em algum canto livre
    do { p.x = R.entre(-11, 11); p.z = R.entre(-5.5, 7); } while (!M.livre(p.x, p.z));
    p.olha = R.entre(-3, 3);
    p.ate = R.entre(0, 5);
  });

  function lim(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
  function falar(p, texto, dura) { p.fala = texto; p.falaAte = hora + (dura || 2.6); }
  function contar(texto, tipo) { avisar({ texto: texto, tipo: tipo || 'vida', hora: hora }); }

  // Muda a opinião dos dois. Avisa só quando a relação troca de fase
  function fase(v) { return v > 0.6 ? 2 : v > 0.3 ? 1 : v < -0.45 ? -1 : 0; }
  function aproximar(a, b, v) {
    var antes = fase(a.gosta[b.nome]);
    a.gosta[b.nome] = lim(a.gosta[b.nome] + v * R.entre(0.8, 1.2), -1, 1);
    b.gosta[a.nome] = lim(b.gosta[a.nome] + v * R.entre(0.6, 1.2), -1, 1);
    var agora = fase(a.gosta[b.nome]);
    if (agora !== antes) {
      if (agora === 2) contar(a.nome + ' e ' + b.nome + ' viraram melhores amigos', 'amizade');
      else if (agora === 1 && antes < 1) contar(a.nome + ' fez amizade com ' + b.nome, 'amizade');
      else if (agora === -1) contar(a.nome + ' anda de mal com ' + b.nome, 'briga');
      else if (antes === -1) contar(a.nome + ' fez as pazes com ' + b.nome, 'amizade');
    }
  }

  function soltar(p) { if (p.lugar && ocupados[p.lugar.id] === p) delete ocupados[p.lugar.id]; p.lugar = null; }
  function parar(p) {
    var c = p.com;
    p.com = null;
    if (c && c.com === p) { c.com = null; if (!c.trabalho) { soltar(c); livre(c, R.entre(0.5, 2)); } }
  }
  function livre(p, pausa) { p.estado = 'livre'; p.rota = null; p.pose = 'parado'; p.ate = hora + (pausa == null ? R.entre(0.6, 3) : pausa); }

  function ir(p, alvo, depois) {
    p.rota = ES.caminho(p, alvo);
    if (!p.rota) { soltar(p); livre(p); return false; }
    p.estado = 'andando'; p.pose = 'andar'; p.depois = depois;
    return true;
  }
  function reservar(p, l) { soltar(p); p.lugar = l; ocupados[l.id] = p; }

  // ---- Escolha: dá nota para tudo o que é possível agora -----------------------
  function escolher(p) {
    var ops = [], g = p.conf.gostos;
    M.lugares.forEach(function (l) {
      if (ocupados[l.id]) return;
      var nota = 0;
      NEC.forEach(function (n) { if (l.da[n]) nota += l.da[n] * p.nec[n] * p.nec[n] * g[n]; });
      if (l.par && ocupados[l.par] && ocupados[l.par].estado === 'esperando') nota = nota * 1.2 + 0.08 + p.gosta[ocupados[l.par].nome] * 0.3;
      // Dançar puxa mais gente para dançar
      if (l.id.indexOf('danca') === 0) nota *= 0.75 + 0.45 * M.lugares.filter(function (o) { return o.id.indexOf('danca') === 0 && ocupados[o.id]; }).length;
      if (p.recentes.indexOf(l.nome) >= 0) nota *= 0.35;  // enjoa de repetir
      ops.push({ nota: nota - dist(p, l) * 0.006, faz: function () { usar(p, l); } });
    });
    gente.forEach(function (o) {
      if (o === p || o.trabalho || o.com || o.estado === 'andando' || o.estado === 'conversando') return;
      var dormindo = o.pose === 'sentar' && o.nec.sossego > 0.5;
      var nota = p.nec.social * p.nec.social * g.social * (1.15 + p.gosta[o.nome]) - dist(p, o) * 0.01 - (dormindo ? 0.3 : 0);
      ops.push({ nota: nota, faz: function () { procurar(p, o); } });
    });
    ops.push({ nota: 0.1 + g.curioso * 0.06 + R() * 0.08, faz: function () { passear(p); } });
    // Sorteio entre as melhores: quanto maior a nota, maior a chance. É o que evita robô previsível
    ops.sort(function (a, b) { return b.nota - a.nota; });
    ops = ops.slice(0, 5);
    var soma = 0;
    ops.forEach(function (o) { o.peso = Math.exp(o.nota * 6); soma += o.peso; });
    var s = R() * soma;
    for (var i = 0; i < ops.length; i++) { s -= ops[i].peso; if (s <= 0) return ops[i].faz(); }
    ops[0].faz();
  }

  function passear(p) {
    for (var t = 0; t < 20; t++) {
      var a = { x: R.entre(-11.5, 11.5), z: R.entre(-6.5, 7) };
      if (M.livre(a.x, a.z) && dist(p, a) > 3) { p.fazendo = 'dando uma volta'; return ir(p, a, function () { livre(p, R.entre(1, 4)); }); }
    }
    livre(p);
  }

  function usar(p, l) {
    reservar(p, l);
    p.fazendo = 'indo ' + l.nome;
    p.recentes.unshift(l.nome); p.recentes.length = Math.min(p.recentes.length, 3);
    ir(p, l, function () {
      p.olha = l.olha;
      if (!l.par) return comecar(p, l);
      var o = ocupados[l.par];
      if (o && o.estado === 'esperando') { // já tinha alguém esperando: começa
        o.com = p; p.com = o;
        var d = R.entre(l.dura[0], l.dura[1]);
        comecar(p, l, d); comecar(o, o.lugar, d);
        contar(p.nome + ' e ' + o.nome + ' foram ' + l.nome);
      } else { p.estado = 'esperando'; p.pose = 'parado'; p.espera = hora + R.entre(14, 22); p.chamou = {}; p.fazendo = 'procurando companhia para ' + l.nome; }
    });
  }
  function comecar(p, l, dura) {
    p.estado = 'usando'; p.pose = l.pose; p.olha = l.olha; p.fazendo = l.nome;
    p.ate = hora + (dura || R.entre(l.dura[0], l.dura[1]));
  }

  // Esperando parceiro: chama quem está livre, dos que mais gosta para os que menos gosta
  function chamar(p) {
    if (hora > p.espera) { falar(p, R.um(['Ninguém quer...', 'Fica pra depois.', 'Tá, vou sozinho.'])); p.humor -= 0.12; soltar(p); return livre(p, 1.5); }
    if (p.proxima && hora < p.proxima) return;
    p.proxima = hora + R.entre(2.5, 4.5);
    var o = gente.filter(function (q) { return q !== p && !q.trabalho && !q.com && !p.chamou[q.nome] && (q.estado === 'livre' || q.estado === 'usando' && !q.lugar.par); })
      .sort(function (a, b) { return p.gosta[b.nome] + R() * 0.3 - p.gosta[a.nome] - R() * 0.3; })[0];
    if (!o || ocupados[p.lugar.par]) return; // alguém já está vindo
    p.chamou[o.nome] = 1;
    falar(p, o.nome + R.um([', bora?', ', joga comigo?', ', vem cá!', ', duvido me ganhar.']));
    var quer = o.nec.diversao * o.conf.gostos.diversao * 0.6 + o.gosta[p.nome] * 0.8 + o.humor * 0.2 - o.nec.sossego * 0.4 + R.entre(-0.2, 0.3);
    if (quer > 0.28) {
      falar(o, R.um(['Bora!', 'Já era!', 'Só se for agora.', 'Prepara pra perder.']));
      usar(o, M.porId[p.lugar.par]);
      p.espera = hora + 20;
    } else {
      falar(o, R.um(['Agora não.', 'Tô cansado.', 'Depois, prometo.', 'Passo.']));
      aproximar(p, o, -0.035);
    }
  }

  // ---- Conversa ----------------------------------------------------------------
  var ASSUNTOS = {
    cafe: ['Esse café tá forte.', 'Quem acabou com o café?', 'Terceira xícara hoje.'],
    jogo: ['Te ganho na sinuca.', 'Bati meu recorde!', 'Revanche mais tarde?'],
    gato: ['O gato dormiu no meu teclado.', 'Viu o gato por aí?', 'O gato manda aqui.'],
    tempo: ['Que noite boa.', 'Olha essa vista.', 'O tempo voa aqui.'],
    trabalho: ['Aquele teste passou!', 'Funcionou de primeira.', 'Era só um ponto e vírgula.', 'Na minha máquina roda.'],
    chefe: ['O chefe tá de bom humor.', 'Será que vem tarefa?', 'Finge que tá ocupado.'],
    vida: ['Sonhei com código.', 'Bora dançar depois?', 'Preciso de um cochilo.', 'Aprendi um truque novo.']
  };
  var SIM = ['Demais!', 'Sério?', 'Boa!', 'Hahaha', 'Concordo.', 'Conta mais.', 'Também acho.'];
  var NAO = ['Discordo.', 'Nada a ver.', 'Ah, para.', 'De novo isso?', 'Hmm.'];

  function procurar(p, o) {
    p.fazendo = 'indo falar com ' + o.nome;
    var a = Math.atan2(p.x - o.x, p.z - o.z), alvo = null;
    for (var k = 0; k < 8 && !alvo; k++) { // um ponto livre ao redor da pessoa
      var t = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.7, c = { x: o.x + Math.sin(t) * 1.05, z: o.z + Math.cos(t) * 1.05 };
      if (M.livre(c.x, c.z)) alvo = c;
    }
    if (!alvo) return livre(p);
    ir(p, alvo, function () {
      if (o.trabalho || o.estado === 'andando' || dist(p, o) > 2.2 || o.com) { p.nec.social *= 0.9; return livre(p, 0.5); } // a pessoa saiu dali
      conversar(p, o);
    });
  }
  function conversar(p, o) {
    var d = R.entre(9, 20);
    [p, o].forEach(function (q) { if (q.lugar && q.lugar.pose !== 'sentar') soltar(q); q.antes = q.pose === 'sentar' ? 'sentar' : 'parado'; q.estado = 'conversando'; q.pose = q.antes; q.ate = hora + d; q.rota = null; });
    p.com = o; o.com = p; p.vez = hora + 0.4; o.vez = Infinity;
    p.fazendo = 'conversando com ' + o.nome; o.fazendo = 'conversando com ' + p.nome;
    p.olha = Math.atan2(o.x - p.x, o.z - p.z); if (o.pose !== 'sentar') o.olha = Math.atan2(p.x - o.x, p.z - o.z);
    if (R() < 0.3) contar(p.nome + ' foi puxar assunto com ' + o.nome);
  }
  function papo(p) {
    if (hora < p.vez || !p.com) return;
    var o = p.com;
    if (p.resposta) { // responde: gostar ajuda, humor ajuda, e sempre há sorte
      var bem = p.gosta[o.nome] * 0.5 + p.humor * 0.3 + R.entre(-0.45, 0.75) > 0;
      falar(p, R.um(bem ? SIM : NAO), 2.1);
      aproximar(o, p, bem ? 0.05 : -0.06);
      p.humor = lim(p.humor + (bem ? 0.04 : -0.06), -1, 1); o.humor = lim(o.humor + (bem ? 0.05 : -0.05), -1, 1);
      p.resposta = false; p.vez = hora + 2.3; o.vez = Infinity;
      return;
    }
    var t = R.um(Object.keys(ASSUNTOS));
    if (p.nec.cafe > 0.6) t = 'cafe'; else if (p.nec.diversao > 0.7) t = 'jogo';
    if ((p.chefe || o.chefe) && t === 'chefe') t = 'trabalho';
    falar(p, R.um(ASSUNTOS[t]), 2.6);
    p.vez = Infinity; o.resposta = true; o.vez = hora + 2.4;
  }

  // ---- Trabalho: a lista vem do expediente simulado (js/expediente.js) ---------------
  var FEITO = ['Pronto!', 'Feito.', 'Tá na mão.', 'Resolvido.'];
  function trabalhos(lista) {
    lista = lista || [];
    var ids = {};
    lista.forEach(function (t) { ids[t.id] = t; });
    // Quem terminou volta para a vida
    gente.forEach(function (p) {
      if (!p.trabalho || p.chefe) return;
      var t = ids[p.trabalho.id];
      if (t) { p.trabalho = t; delete ids[t.id]; } else {
        contar(p.nome + ' terminou: ' + p.trabalho.nome, 'trabalho');
        falar(p, R.um(FEITO), 2.4); p.trabalho = null; p.mesa = null; soltar(p); livre(p, 2.2); p.nec.sossego = lim(p.nec.sossego + 0.15, 0, 1); p.humor = lim(p.humor + 0.15, -1, 1);
      }
    });
    // Trabalho novo: o chefe entrega para quem está mais perto da mesa e menos cansado
    Object.keys(ids).forEach(function (id) {
      var usadas = gente.map(function (p) { return p.mesa; });
      var mesa = M.mesas.filter(function (m) { return usadas.indexOf(m) < 0; })[0];
      var p = gente.filter(function (q) { return !q.chefe && !q.trabalho; }).sort(function (a, b) { return a.nec.sossego - b.nec.sossego + (dist(a, mesa || a) - dist(b, mesa || b)) * 0.04; })[0];
      if (!p || !mesa) return; // equipe toda ocupada
      parar(p); soltar(p); p.trabalho = ids[id]; p.mesa = mesa; p.resposta = false;
      falar(p, R.um(['Deixa comigo.', 'Já vou!', 'Na hora.']), 2);
      contar('Chefe pediu a ' + p.nome + ': ' + ids[id].nome, 'trabalho');
      if (op.aoPedir) op.aoPedir(p);
      p.fazendo = 'indo para a mesa'; reservar(p, mesa.lugar);
      ir(p, mesa.lugar, function () { p.estado = 'trabalhando'; p.pose = 'digitar'; p.olha = mesa.lugar.olha; p.fazendo = p.trabalho ? p.trabalho.nome : ''; });
    });
    // O chefe comanda enquanto houver trabalho
    var c = gente[0], ha = gente.some(function (p) { return !p.chefe && p.trabalho; });
    if (ha && !c.trabalho) { parar(c); soltar(c); c.trabalho = { id: 'chefe', nome: 'comandando a equipe' }; livre(c, 0); }
    if (!ha && c.trabalho) { c.trabalho = null; soltar(c); livre(c, 1.5); falar(c, R.um(['Bom trabalho, time.', 'Por hoje é isso.', 'Descansem.']), 2.8); }
  }
  // Chefe em serviço: vai de mesa em mesa dar ordem, ou volta para a mesa dele
  function comandar(c) {
    var time = gente.filter(function (p) { return p.estado === 'trabalhando'; });
    if (time.length && R() < 0.72) {
      var p = R.um(time), a = p.mesa.lugar.lado;
      c.fazendo = 'cobrando ' + p.nome;
      return ir(c, a, function () {
        c.estado = 'mandando'; c.pose = 'mandar'; c.olha = Math.atan2(p.x - c.x, p.z - c.z); c.ate = hora + R.entre(3.5, 6);
        falar(c, R.um(['Capricha nisso.', 'Como tá indo?', 'Confere duas vezes.', 'Esse é urgente.', 'Muito bom!', 'Falta pouco.']), 2.6);
        if (p.trabalho) { p.resposta = false; p.eco = hora + 1.8; }
      });
    }
    c.fazendo = 'organizando os pedidos'; reservar(c, M.chefe);
    ir(c, M.chefe, function () { c.estado = 'mandando'; c.pose = 'digitar'; c.olha = M.chefe.olha; c.ate = hora + R.entre(4, 9); });
  }

  // ---- Um passo do tempo -----------------------------------------------------------
  function andar(p, dt) {
    var resta = cfg.passo * (p.trabalho ? 1.5 : 1) * (p.nec.sossego > 0.85 ? 0.7 : 1) * dt;
    while (resta > 0 && p.rota && p.rota.length) {
      var a = p.rota[0], d = Math.hypot(a.x - p.x, a.z - p.z);
      if (d > 0.01) p.olha = Math.atan2(a.x - p.x, a.z - p.z);
      if (d <= resta) { p.x = a.x; p.z = a.z; resta -= d; p.rota.shift(); }
      else { p.x += (a.x - p.x) / d * resta; p.z += (a.z - p.z) / d * resta; resta = 0; }
    }
    if (p.rota && !p.rota.length) { p.rota = null; var f = p.depois; p.depois = null; if (f) f(); }
  }

  function passo(dt) {
    hora += dt;
    gente.forEach(function (p) {
      if (p.fala && hora > p.falaAte) p.fala = null;
      if (p.eco && hora > p.eco) { p.eco = 0; falar(p, R.um(['Quase lá.', 'Sim, chefe.', 'Tá saindo.', 'Só mais um teste.']), 2); }
      var trab = !!p.trabalho;
      NEC.forEach(function (n) { p.nec[n] = lim(p.nec[n] + SOBE[n] * (trab ? 0.4 : 1) * (0.5 + 0.5 * p.conf.gostos[n]) * dt, 0, 1); });
      p.humor += (0.15 - p.humor) * dt * 0.004;

      if (p.estado === 'andando') return andar(p, dt);
      if (p.estado === 'esperando') return chamar(p);
      if (p.estado === 'conversando') {
        p.nec.social = lim(p.nec.social - 0.06 * dt, 0, 1);
        if (hora > p.ate || !p.com) { var o = p.com; p.com = null; p.resposta = false; if (o) { o.com = null; o.resposta = false; o.lugar && o.pose === 'sentar' ? comecar(o, o.lugar) : livre(o); } p.lugar && p.pose === 'sentar' ? comecar(p, p.lugar) : livre(p); return; }
        return papo(p);
      }
      if (p.estado === 'usando') {
        var l = p.lugar;
        NEC.forEach(function (n) { if (l.da[n]) p.nec[n] = lim(p.nec[n] - l.da[n] * 0.055 * dt, 0, 1); });
        p.humor = lim(p.humor + 0.004 * dt, -1, 1);
        // Muito cansado ou resolvido antes da hora: sai
        if (hora > p.ate) {
          if (p.com && p.i < p.com.i) { // fim de jogo: um ganha, e perder pode azedar ou divertir
            var g = R() < 0.5 ? p : p.com, q = g === p ? p.com : p;
            contar(g.nome + ' ganhou de ' + q.nome + (l.id.indexOf('pong') === 0 ? ' no pingue-pongue' : ' na sinuca'), 'jogo');
            falar(g, R.um(['Ganhei!', 'Sou o melhor.', 'Fácil.'])); falar(q, R.um(['Quero revanche.', 'Foi sorte.', 'Boa partida!']));
            aproximar(p, p.com, R() < 0.75 ? 0.09 : -0.08); q.humor = lim(q.humor - 0.05, -1, 1);
          }
          parar(p); soltar(p); livre(p);
        }
        return;
      }
      if (p.estado === 'trabalhando') return;
      if (p.estado === 'mandando') { if (hora > p.ate) { soltar(p); p.trabalho ? comandar(p) : livre(p); } return; }
      if (hora > p.ate) { if (p.chefe && p.trabalho) comandar(p); else if (!p.trabalho) escolher(p); }
    });
  }

  return {
    gente: gente, passo: passo, trabalhos: trabalhos, ocupados: ocupados,
    hora: function () { return hora; },
    // O que vale guardar entre um dia e outro: amizades e humor
    memoria: function () { return gente.map(function (p) { return { nome: p.nome, gosta: p.gosta, humor: +p.humor.toFixed(2) }; }); },
    lembrar: function (m) {
      (Array.isArray(m) ? m : []).forEach(function (g) {
        var p = gente.filter(function (q) { return q.nome === g.nome; })[0];
        if (!p || !g.gosta) return;
        Object.keys(p.gosta).forEach(function (n) { if (typeof g.gosta[n] === 'number' && isFinite(g.gosta[n])) p.gosta[n] = lim(g.gosta[n], -1, 1); });
        if (typeof g.humor === 'number' && isFinite(g.humor)) p.humor = lim(g.humor, -1, 1);
      });
    },
    // Melhor amigo e desafeto de alguém, para a ficha
    relacao: function (p) {
      var n = Object.keys(p.gosta).sort(function (a, b) { return p.gosta[b] - p.gosta[a]; });
      return { amigo: p.gosta[n[0]] > 0.2 ? n[0] : null, rival: p.gosta[n[n.length - 1]] < -0.2 ? n[n.length - 1] : null };
    }
  };
};
