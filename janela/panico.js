/*
  Pânico: para tudo o que o Ultron está fazendo e trava as ações.

  O que faz: criarPanico() devolve a função que o atalho, a bandeja e o gesto das duas mãos chamam. Ela trava as ações e depois:
    calarTela          cala a voz, fecha o microfone, tira a pergunta da tela e desliga a câmera dos gestos
    desligarEscuta     desliga o "Ouvindo sempre"
    esquecerPergunta   apaga a confirmação aberta: destravar logo depois não faz o ok valer
    pararEmails        larga a leitura de e-mails no meio
    aoTravar           atualiza a bandeja e avisa; só quando ainda não estava travado
  Como testar:  npm test

  Perguntas rápidas:
  - Por que travar vem primeiro? Porque é o que não pode falhar. O resto roda com as ações já travadas.
  - E se uma parte der erro? As outras rodam do mesmo jeito, e o motivo fica no terminal.
  - Apertar de novo destrava? Não. Só para tudo outra vez, sem repetir o aviso. Destravar é no menu da bandeja.
  - A câmera volta sozinha depois? Não. Ligar é sempre no clique, na página dos gestos.
*/
'use strict';

function criarPanico({ trava, calarTela, desligarEscuta, esquecerPergunta, pararEmails, aoTravar, anotar = console.warn }) {
  return () => {
    const jaEstava = trava.travada();
    if (!jaEstava) trava.travar();
    for (const parte of [calarTela, desligarEscuta, esquecerPergunta, pararEmails, ...(jaEstava ? [] : [aoTravar])]) {
      try { parte(); } catch (e) { anotar('Uma parte do pânico falhou:', e.message); }
    }
  };
}

module.exports = { criarPanico };
