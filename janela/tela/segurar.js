/*
  Segurar: guarda o texto da resposta até a voz começar, para os dois saírem juntos.

  O que faz: recebe o texto, espera o primeiro som e então o mostra. Se a voz passar de LIMITE, mostra sem ela.
  Quem avisa do primeiro som é o conversa.js, no primeiro "volume" que chega do voz/servico.py.

  O que criar({ mostrar }) devolve:
    guardar(texto)   começa a segurar, ou troca o texto que já espera (a resposta da IA chega aos poucos). O prazo não recomeça
    soltar()         mostra já: a voz começou, falhou ou acabou
    desistir()       joga fora sem mostrar: você pediu outra coisa ou mandou calar
    ativo()          há texto esperando?

  Como testar:  npm test

  Perguntas rápidas:
  - O que não passa por aqui? Pergunta de confirmação e aviso de erro: aparecem na hora (ver falarJa, no tela.js).
  - E sem a voz instalada, ou com o Ultron escondido? Nada é segurado.
  - Onde mudo o prazo? Em LIMITE, em milésimos de segundo.
*/
'use strict';
const segurar = (() => {
  const LIMITE = 1500;

  // agendar e cancelar só são trocados nos testes
  function criar({ mostrar, agendar = (fn, ms) => setTimeout(fn, ms), cancelar = (r) => clearTimeout(r) }) {
    let texto = null, relogio = null;
    const ativo = () => texto !== null;
    function desistir() { cancelar(relogio); relogio = null; texto = null; }
    function soltar() {
      if (!ativo()) return;
      const pronto = texto;
      desistir();
      mostrar(pronto);
    }
    function guardar(novo) {
      if (!ativo()) relogio = agendar(soltar, LIMITE);
      texto = novo;
    }
    return { guardar, soltar, desistir, ativo };
  }
  return { LIMITE, criar };
})();

if (typeof module !== 'undefined') module.exports = segurar; // para o teste no Node
