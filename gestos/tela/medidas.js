/*
  Contas do diagnóstico: quadros por segundo, luz e distância. Sem tela e sem câmera, para testar por script.

  Perguntas rápidas:
  - A distância é exata? Não. Supõe uma palma média e uma lente comum de webcam (60 graus). Serve para perto, bom ou longe.
  - A luz guarda imagem? Não. Recebe uma miniatura que fica só na memória e devolve dois números.
  - Onde ajusto os limites? Em LIMITES. São um primeiro palpite; a calibração da parte 2 vai conferir.
*/
export const LIMITES = {
  escuro: 25, claro: 85, estourado: 25, // luz em %, e % da imagem estourada em branco
  perto: 30, longe: 90,                 // cm
  quadros: 27, resposta: 200,           // a meta é 30 por segundo (com folga para a oscilação da câmera) e 200 ms
};

// Conta acontecimentos no último segundo e meio. Usado para os quadros por segundo.
export function criarRitmo(janela = 1500) {
  let vezes = [];
  return {
    marcar(agora) { vezes.push(agora); vezes = vezes.filter((v) => agora - v <= janela); },
    porSegundo(agora) {
      const v = vezes.filter((x) => agora - x <= janela);
      const durou = v.at(-1) - v[0]; // zero quando todos chegaram juntos: ainda não dá para saber o ritmo
      return durou > 0 ? ((v.length - 1) * 1000) / durou : 0;
    },
    limpar() { vezes = []; },
  };
}

// pixels: RGBA de uma miniatura do quadro
export function medirLuz(pixels) {
  let soma = 0, brancos = 0;
  const total = pixels.length / 4;
  for (let i = 0; i < pixels.length; i += 4) {
    const brilho = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
    soma += brilho;
    if (brilho > 245) brancos++;
  }
  const media = (soma / total / 255) * 100, brancosPct = (brancos / total) * 100;
  if (media < LIMITES.escuro) return { media, bom: false, texto: 'Escuro: acenda uma luz à sua frente' };
  if (media > LIMITES.claro || brancosPct > LIMITES.estourado) return { media, bom: false, texto: 'Claro demais: evite janela ou lâmpada atrás de você' };
  return { media, bom: true, texto: 'Boa' };
}

// Distância da mão até a câmera, em cm. Compara o tamanho da palma na imagem com o tamanho real médio.
const FOCO = 0.5 / Math.tan((60 / 2) * (Math.PI / 180)); // em larguras de imagem
const COMPRIMENTO = 9.5, LARGURA = 7.5;                  // cm: pulso até a base do médio; base do indicador até a do mínimo
export function medirDistancia(pontos, largura, altura) {
  const tamanho = (a, b) => Math.hypot((pontos[a].x - pontos[b].x) * largura, (pontos[a].y - pontos[b].y) * altura);
  // Mão inclinada encurta uma das medidas; a que indica mais perto é a menos encurtada
  const cm = FOCO * largura * Math.min(COMPRIMENTO / tamanho(0, 9), LARGURA / tamanho(5, 17));
  if (!Number.isFinite(cm)) return null;
  if (cm < LIMITES.perto) return { cm, bom: false, texto: 'Perto demais: afaste a mão' };
  if (cm > LIMITES.longe) return { cm, bom: false, texto: 'Longe: aproxime a mão' };
  return { cm, bom: true, texto: 'Boa' };
}

// Diz o que está segurando o ritmo, para não culpar a parte errada
export function avaliarRitmo({ camera, processados, resposta, luzBoa }) {
  if (!processados) return { bom: false, texto: 'Esperando a câmera' };
  if (camera < LIMITES.quadros) return { bom: false, texto: luzBoa ? 'A câmera entrega menos de 30' : 'A câmera entrega menos de 30, talvez pela luz' };
  if (processados < LIMITES.quadros) return { bom: false, texto: 'O PC não acompanha a câmera' };
  if (resposta > LIMITES.resposta) return { bom: false, texto: 'Resposta acima de 0,2 segundo' };
  return { bom: true, texto: 'Na meta' };
}
