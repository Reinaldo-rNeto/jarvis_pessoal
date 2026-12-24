/*
  Liga e desliga a câmera. É o único lugar que pede a câmera ao navegador.

  Como usar:
    const camera = criarCamera({ midia: navigator.mediaDevices, aoMudar: ({ estado, erro }) => ... });
    const fluxo = await camera.ligar(preparar);   // null se desligou no meio ou deu erro
    camera.desligar();

  Estados: desligada -> preparando (carrega o modelo) -> pedindo (espera a permissão) -> ligada

  Perguntas rápidas:
  - Desligar fecha mesmo? Sim: encerra todas as faixas do fluxo, e a luz da webcam apaga.
  - E se eu desligar enquanto o navegador pergunta? O fluxo que chegar depois é fechado na hora.
  - Pede microfone? Não, audio é sempre false.
*/
export const PEDIDO = { audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } };

const ERROS = {
  NotAllowedError: 'Câmera bloqueada. Libere a câmera para esta página no navegador e em Configurações do Windows > Privacidade > Câmera.',
  NotFoundError: 'Nenhuma câmera encontrada. Conecte a webcam e tente de novo.',
  NotReadableError: 'A câmera não abriu. Provavelmente outro programa está usando. Feche-o e tente de novo.',
  AbortError: 'A câmera parou ao abrir. Tente de novo.',
};
export const SEM_ACESSO = 'Este navegador não oferece câmera nesta página. Abra por http://127.0.0.1:8130.';
export const CAIU = 'A câmera foi desconectada ou bloqueada. Confira e ligue de novo.';
// Erro nosso já vem com a frase pronta em "aviso"
export const mensagemDoErro = (e) => e?.aviso ?? ERROS[e?.name] ?? 'Não consegui abrir a câmera. Tente de novo.';

export function criarCamera({ midia, aoMudar }) {
  let estado = 'desligada', fluxo = null, vez = 0; // "vez" muda a cada ligar/desligar: resposta de uma vez antiga é descartada
  const mudar = (novo, erro = null) => { estado = novo; aoMudar({ estado, erro }); };
  const fechar = (f) => { for (const faixa of f.getTracks()) faixa.stop(); };

  function desligar(erro = null) {
    if (estado === 'desligada') return;
    vez++;
    if (fluxo) fechar(fluxo);
    fluxo = null;
    mudar('desligada', erro);
  }

  async function ligar(preparar = async () => {}) {
    if (estado !== 'desligada') return null;
    if (!midia?.getUserMedia) { mudar('desligada', SEM_ACESSO); return null; }
    const minha = ++vez;
    try {
      mudar('preparando');
      await preparar();
      if (minha !== vez) return null;
      mudar('pedindo');
      const novo = await midia.getUserMedia(PEDIDO);
      if (minha !== vez) { fechar(novo); return null; }
      fluxo = novo;
      // "ended" só vem quando a câmera cai por fora (cabo, permissão); stop() não dispara
      for (const faixa of novo.getTracks()) faixa.addEventListener('ended', () => { if (minha === vez) desligar(CAIU); });
      mudar('ligada');
      return novo;
    } catch (e) {
      if (minha === vez) desligar(mensagemDoErro(e));
      return null;
    }
  }

  return { ligar, desligar, get estado() { return estado; } };
}
