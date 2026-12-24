/*
  Diz em português o que cada gesto pediria. Nada é executado aqui.

  Perguntas rápidas:
  - O que é "acao"? O nome que já existe em janela/acoes.js. Vem null no que ainda não existe lá (áreas e holograma).
  - A área muda de verdade? Não. Só a página lembra qual estaria aberta, para a próxima passada fazer sentido.
*/
const AREAS = ['o segundo cérebro', 'o escritório', 'o dashboard'];

export function criarPedidos() {
  let area = null; // nenhuma aberta
  const frases = {
    trocar({ sentido }) {
      area = area === null ? (sentido > 0 ? 0 : AREAS.length - 1) : (area + sentido + AREAS.length) % AREAS.length;
      return [null, `Pediria abrir ${AREAS[area]}`];
    },
    fechar() {
      const texto = area === null ? 'Pediria voltar' : `Pediria fechar ${AREAS[area]}`;
      area = null;
      return [null, texto];
    },
    volume: ({ sentido }) => (sentido > 0 ? ['volume_aumentar', 'Pediria aumentar o volume'] : ['volume_baixar', 'Pediria baixar o volume']),
    print: () => ['tirar_print', 'Pediria tirar um print'],
    girar: ({ total }) => [null, `Giraria o holograma ${Math.abs(Math.round(total))}° para a ${total < 0 ? 'esquerda' : 'direita'}`],
    zoom: ({ fator }) => [null, `Deixaria o holograma em ${Math.round(fator * 100)}%`],
    atencao: () => [null, 'Atenção: pode fazer o gesto'],
    panico: () => [null, 'Pânico: tudo travado'],
  };
  return {
    traduzir(evento) { const [acao, texto] = frases[evento.tipo](evento); return { acao, texto }; },
  };
}
