/*
  Acha as mãos com o MediaPipe, usando só os arquivos de vendor/.

  Como usar:
    const detector = await criarDetector();   // tenta a placa de vídeo; se não der, usa o processador
    detector.achar(video, momento);           // [{ lado, pontos }], com 21 pontos por mão, de 0 a 1
    detector.fechar();                        // devolve a memória da placa

  Perguntas rápidas:
  - Usa a internet? Não: os três endereços abaixo são deste PC.
  - "lado" é a mão de verdade ou a do espelho? A de verdade. O MediaPipe 0.10.35 já responde assim
    quando recebe a imagem sem espelhar, como a câmera entrega. Só o desenho na tela é espelhado.
*/
const LADOS = { Left: 'esquerda', Right: 'direita' };
const ARQUIVOS = { wasmLoaderPath: '/vendor/vision_wasm_internal.js', wasmBinaryPath: '/vendor/vision_wasm_internal.wasm' };
const MODELO = '/vendor/hand_landmarker.task';

// Junta os pontos de cada mão com o lado dela
export const lerMaos = (r) => r.landmarks.map((pontos, i) => ({ pontos, lado: LADOS[r.handedness[i][0].categoryName] }));

export async function criarDetector() {
  let HandLandmarker;
  try { ({ HandLandmarker } = await import('/vendor/vision_bundle.mjs')); } catch {
    throw Object.assign(new Error('sem MediaPipe'), { aviso: 'Falta o MediaPipe. Na pasta gestos, rode: npm run baixar' });
  }
  const abrir = (delegate) => HandLandmarker.createFromOptions(ARQUIVOS, {
    baseOptions: { modelAssetPath: MODELO, delegate }, runningMode: 'VIDEO', numHands: 2,
  });
  let modelo, onde = 'Placa de vídeo';
  try { modelo = await abrir('GPU'); } catch {
    onde = 'Processador';
    try { modelo = await abrir('CPU'); } catch {
      throw Object.assign(new Error('MediaPipe não abriu'), { aviso: 'O MediaPipe não abriu. Rode npm run baixar e recarregue a página.' });
    }
  }
  return {
    onde,
    achar: (video, momento) => lerMaos(modelo.detectForVideo(video, momento)),
    fechar: () => modelo.close(),
  };
}
