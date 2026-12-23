/*
  Escritório do Ultron: o expediente simulado (window.ES.criarExpediente).

  O que faz: alterna folga e trabalho. Na folga, todo mundo vive. No expediente, o chefe solta alguns pedidos,
  um de cada vez, e cada pedido termina no seu tempo. Tudo sorteado: nenhum expediente é igual ao outro.
  Como usar: var e = ES.criarExpediente(sorte, vida); e.passo(dt); e.comecar(); e.folga(); e.ativo().

  Perguntas rápidas:
  - Isso é o Claude trabalhando de verdade? Não. É só visual, como pedido: nada é lido, executado nem enviado.
  - Dá pra ligar no de verdade depois? Sim: basta chamar vida.trabalhos([{ id, nome }]) com a lista real.
*/
window.ES = window.ES || {};

ES.criarExpediente = function (R, vida) {
  'use strict';
  var c = ES.config.expediente, lista = [], faltam = 0, prox = 0, t = 0, n = 0, folgaAte = R.entre(25, 60);
  var PEDIDOS = ['ler os arquivos', 'rodar os testes', 'procurar um bug', 'revisar o código', 'escrever a documentação', 'pesquisar na web',
    'arrumar o layout', 'organizar as notas', 'limpar os dados', 'comparar versões', 'desenhar a tela', 'planejar a próxima etapa',
    'checar a segurança', 'medir a velocidade', 'renomear tudo', 'montar o relatório'];
  var v = function (p) { return R.entre(p[0], p[1]); };

  function comecar() { if (faltam || lista.length) return; faltam = Math.round(v(c.pedidos)); prox = t; }
  function folga() { faltam = 0; if (lista.length) { lista = []; vida.trabalhos(lista); } folgaAte = t + v(c.folga); }
  return {
    comecar: comecar, folga: folga, ativo: function () { return faltam > 0 || lista.length > 0; }, abertos: function () { return lista.length; },
    passo: function (dt) {
      t += dt;
      var mudou = false, antes = lista.length;
      lista = lista.filter(function (p) { return p.ate > t; });
      if (lista.length !== antes) { mudou = true; if (!lista.length && !faltam) folgaAte = t + v(c.folga); }
      if (faltam && t > prox && lista.length < 8) {
        var livres = PEDIDOS.filter(function (p) { return !lista.some(function (q) { return q.nome === p; }); });
        lista.push({ id: 'p' + (++n), nome: R.um(livres), ate: t + 8 + v(c.dura) });
        faltam--; prox = t + v(c.entre); mudou = true;
      }
      if (!faltam && !lista.length && t > folgaAte) comecar();
      if (mudou) vida.trabalhos(lista.slice());
    }
  };
};
