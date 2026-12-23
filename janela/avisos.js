/*
  Avisos: decide o que o Ultron precisa avisar agora. Lembrete, na hora marcada; compromisso, 10 minutos antes.

  O que faz: criarAvisos({ lembretes, agenda, mostrar }) devolve
    conferir()          olha a nota e a agenda. Se a lista de avisos mudou, chama mostrar(lista, novo)
    concluir(codigo)    "Feito": marca a caixa do lembrete na nota
    adiar(codigo)       "Adiar 10 min": muda o horário do lembrete na nota
    dispensar(codigo)   "Ok" do compromisso: tira o aviso, sem mexer em nada
    dispensarTodos()    o Ultron foi escondido com avisos na tela
  Cada aviso é { codigo, tipo: 'lembrete' | 'evento', titulo, quando }. novo: true quando entrou algum que ainda não estava.
  Como testar:  npm test

  Perguntas rápidas:
  - De quanto em quanto tempo confere? Quem chama é o main.js, a cada 10 segundos. O aviso pode atrasar isso.
  - E se o Ultron estava fechado ou o PC suspenso? O lembrete aberto que já venceu aparece assim que ele volta.
  - Escondi sem responder. Perdi o lembrete? Não. Ele continua aberto na nota e no painel, e volta quando o Ultron abrir de novo.
  - Compromisso de dia todo avisa? Não. E o que já começou também não.
  - Compromisso logo depois da meia-noite? Avisa a partir da meia-noite, porque a agenda só traz os de hoje.
  - Os dois notebooks avisam? Sim, se o Ultron estiver aberto nos dois. "Feito" em um tira do outro quando a nota sincronizar.
*/
'use strict';
const { quandoSera, comAssunto } = require('./tela/lembrar');

const ANTES = 10 * 60000; // ms de antecedência do compromisso
const ADIAR = 10 * 60000; // ms

// agora: relógio, trocado só nos testes
function criarAvisos({ lembretes, agenda, mostrar, agora = Date.now }) {
  const calados = new Set(); // chaves do que você já viu. Só na memória: ao abrir de novo, o que segue aberto volta
  let ativos = [], ultimo = 0;
  const chave = (a) => `${a.tipo} ${a.quando} ${a.titulo}`;

  function trocar(lista) {
    const novo = lista.some((a) => !ativos.includes(a));
    if (!novo && lista.length === ativos.length) return;
    ativos = lista;
    mostrar(ativos.map((a) => ({ ...a })), novo);
  }
  function achar(codigo) {
    const a = ativos.find((x) => x.codigo === codigo && x.tipo === 'lembrete');
    if (!a) throw Object.assign(new Error('aviso desconhecido'), { aviso: 'Esse aviso não vale mais.' });
    return a;
  }
  function dispensar(codigo) {
    const a = ativos.find((x) => x.codigo === codigo);
    if (!a) return;
    calados.add(chave(a));
    trocar(ativos.filter((x) => x !== a));
  }

  return {
    async conferir() {
      agenda.ler().catch(() => {}); // busca por conta própria: internet lenta não pode atrasar um lembrete
      const { eventos } = await agenda.ler(false); // o que já foi lido
      const itens = lembretes.ler().itens, hora = agora();
      const devidos = [
        ...(eventos || []).filter((e) => !e.diaTodo && e.inicio > hora && e.inicio - hora <= ANTES).map((e) => ({ tipo: 'evento', titulo: e.titulo, quando: e.inicio })),
        // itens null: a nota não pôde ser lida agora, então ficam os que já estavam
        ...(itens ? itens.filter((i) => i.quando <= hora).sort((a, b) => b.quando - a.quando).map((i) => ({ tipo: 'lembrete', titulo: i.texto, quando: i.quando })) : ativos.filter((a) => a.tipo === 'lembrete')),
      ];
      const lista = [], vistas = new Set();
      for (const a of devidos) {
        const k = chave(a);
        if (calados.has(k) || vistas.has(k)) continue; // a mesma linha duas vezes na nota vira um aviso só
        vistas.add(k);
        lista.push(ativos.find((x) => chave(x) === k) || { codigo: ++ultimo, ...a }); // o que já estava mantém o código
      }
      trocar(lista);
    },
    concluir(codigo) {
      const a = achar(codigo), mudou = lembretes.concluir({ texto: a.titulo, quando: a.quando });
      dispensar(codigo);
      return mudou ? 'Feito.' : 'Já não estava aberto na nota.';
    },
    adiar(codigo) {
      const a = achar(codigo), para = new Date(agora() + ADIAR).setSeconds(0, 0), mudou = lembretes.adiar({ texto: a.titulo, quando: a.quando }, para);
      dispensar(codigo);
      return mudou ? comAssunto(`Adiado: ${quandoSera(para, agora())}.`, a.titulo) : 'Já não estava aberto na nota.';
    },
    dispensar,
    dispensarTodos() { for (const a of ativos) calados.add(chave(a)); ativos = []; }, // a tela já saiu de cena: não precisa saber
  };
}

module.exports = { criarAvisos };
