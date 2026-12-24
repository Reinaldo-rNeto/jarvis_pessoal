/*
  Junta tudo na página: botão, indicador, laço da câmera e diagnóstico.

  O caminho de um quadro: câmera -> detector (pontos da mão) -> desenho, gestos e holograma. A imagem em si não é guardada,
  não vai para log e não é enviada. Só os números do diagnóstico ficam na tela.

  Perguntas rápidas:
  - Quando a câmera desliga sozinha? Quando a página fica escondida (minimizada ou outra aba) ou é fechada.
  - Ela volta sozinha? Não. Ligar é sempre no clique.
  - O que é "Resposta"? O tempo entre a câmera captar o quadro e os pontos estarem prontos para aparecer.
*/
import { criarCamera } from './camera.js';
import { criarControle } from './controle.js';
import { criarDetector } from './detector.js';
import { desenharMaos } from './desenho.js';
import { criarHolograma } from './holograma.js';
import { avaliarRitmo, criarRitmo, LIMITES, medirDistancia, medirLuz } from './medidas.js';
import { criarObjetos } from './objetos.js';

const $ = (s) => document.querySelector(s);
const video = $('#video'), tela = $('#maos'), ctx = tela.getContext('2d'), recado = $('#recado'), botao = $('#botao'), fundo = $('#fundo');
const mini = Object.assign(document.createElement('canvas'), { width: 32, height: 24 }).getContext('2d', { willReadFrequently: true });
const ritmoCamera = criarRitmo(), ritmoPronto = criarRitmo();
let detector = null, maos = [], resposta = 0, ultimoQuadro = 0, apresentados = 0, laco = 0, relogio = 0, preparo = 0;

const objetos = criarObjetos();
let holograma; // chega depois; sem ele, câmera e gestos continuam funcionando
const controle = criarControle({ objetos, holograma: () => holograma });
const camera = criarCamera({ midia: navigator.mediaDevices, aoMudar: mostrarEstado });

const TEXTOS = {
  desligada: ['Câmera desligada', 'Ligar câmera', 'A câmera só liga quando você clicar. A imagem não sai deste PC.'],
  preparando: ['Câmera desligada', 'Cancelar', 'Carregando o modelo de mãos...'],
  pedindo: ['Pedindo permissão', 'Cancelar', 'O navegador vai pedir permissão para a câmera.'],
  ligada: ['Câmera ligada', 'Desligar câmera', ''],
};
function mostrarEstado({ estado, erro }) {
  const [indicador, acao, texto] = TEXTOS[estado];
  document.body.classList.toggle('ligada', estado === 'ligada');
  document.title = estado === 'ligada' ? 'CÂMERA LIGADA - Gestos do Ultron' : 'Gestos do Ultron';
  $('#indicador span').textContent = indicador;
  botao.textContent = acao;
  recado.textContent = erro ?? texto;
  recado.classList.toggle('erro', Boolean(erro));
  fundo.disabled = estado !== 'ligada';
  if (estado === 'desligada') limpar();
  if (estado === 'ligada') holograma?.ligar(); else holograma?.desligar();
  controle.mudar(estado === 'ligada');
}

// Solta tudo que ainda guarda o último quadro: vídeo, miniatura, pontos e memória da placa
function limpar() {
  preparo++;
  video.cancelVideoFrameCallback(laco);
  clearInterval(relogio);
  video.srcObject = null;
  fundo.checked = false;
  document.body.classList.remove('com-fundo');
  detector?.fechar();
  detector = null;
  maos = [];
  ctx.clearRect(0, 0, tela.width, tela.height);
  mini.clearRect(0, 0, 32, 24);
  for (const linha of document.querySelectorAll('.painel div')) medir(linha.id, '-');
}

// Carrega o modelo. Se a pessoa cancelou no meio, o que chegou atrasado é fechado.
async function preparar() {
  const meu = ++preparo;
  const novo = await criarDetector();
  if (meu !== preparo) novo.fechar(); else detector = novo;
}

async function ligar() {
  const fluxo = await camera.ligar(preparar);
  if (!fluxo) return;
  ritmoCamera.limpar(); ritmoPronto.limpar();
  resposta = apresentados = 0;
  ultimoQuadro = performance.now();
  video.srcObject = fluxo;
  laco = video.requestVideoFrameCallback(aoQuadro);
  relogio = setInterval(diagnosticar, 500);
  video.play().catch(() => {}); // desligar durante o play rejeita; o estado já foi tratado
}

// Roda uma vez por quadro novo da câmera
function aoQuadro(agora, dados) {
  try {
    if (tela.width !== video.videoWidth || tela.height !== video.videoHeight) {
      tela.width = video.videoWidth; tela.height = video.videoHeight;
      $('#palco').style.setProperty('--proporcao', `${tela.width} / ${tela.height}`);
      $('#palco').style.setProperty('--razao', tela.width / tela.height);
      objetos.proporcao(tela.width / tela.height);
    }
    maos = detector.achar(video, agora);
    desenharMaos(ctx, maos);
    controle.quadro(maos, agora, tela.width / tela.height);
    ultimoQuadro = performance.now();
    // presentedFrames conta também os quadros que a página perdeu: separa câmera lenta de PC lento
    const novos = apresentados ? dados.presentedFrames - apresentados : 1;
    for (let i = 0; i < novos; i++) ritmoCamera.marcar(ultimoQuadro);
    apresentados = dados.presentedFrames;
    ritmoPronto.marcar(ultimoQuadro);
    const demora = ultimoQuadro - (dados.captureTime ?? agora);
    resposta = resposta ? resposta * 0.9 + demora * 0.1 : demora; // média suave, para o número não tremer
    laco = video.requestVideoFrameCallback(aoQuadro);
  } catch {
    camera.desligar('A leitura das mãos parou. Ligue a câmera de novo.');
  }
}

function medir(id, valor, nota = { texto: '' }) {
  const linha = document.getElementById(id);
  linha.className = nota.bom === undefined ? '' : nota.bom ? 'bom' : 'ruim';
  linha.querySelector('dd').textContent = valor;
  linha.querySelector('small').textContent = nota.texto;
}

// Atualiza os números duas vezes por segundo
function diagnosticar() {
  const agora = performance.now(), parada = agora - ultimoQuadro > 2000;
  recado.textContent = parada ? 'A câmera está ligada, mas não chega imagem. Outro programa pode estar usando.' : '';
  recado.classList.toggle('erro', parada);
  if (!video.videoWidth) return;

  mini.drawImage(video, 0, 0, 32, 24);
  const luz = medirLuz(mini.getImageData(0, 0, 32, 24).data);
  medir('m-luz', `${Math.round(luz.media)}%`, luz);

  const daCamera = ritmoCamera.porSegundo(agora), processados = ritmoPronto.porSegundo(agora);
  medir('m-ritmo', `${Math.round(processados)}`, avaliarRitmo({ camera: daCamera, processados, resposta: 0, luzBoa: luz.bom }));
  medir('m-resposta', `${Math.round(resposta)} ms`, { bom: resposta <= LIMITES.resposta, texto: `Meta: até ${LIMITES.resposta} ms` });

  const distancias = maos.map((m) => medirDistancia(m.pontos, video.videoWidth, video.videoHeight)).filter(Boolean);
  if (!distancias.length) medir('m-distancia', '-', { texto: 'Mostre a mão para medir' });
  else { const d = distancias.find((x) => !x.bom) ?? distancias[0]; medir('m-distancia', `~${Math.round(d.cm)} cm`, d); }
  medir('m-maos', `${maos.length}`, { texto: maos.map((m) => m.lado).join(' e ') });
  medir('m-camera', `${video.videoWidth} x ${video.videoHeight}`, { texto: `Entrega ${Math.round(daCamera)} por segundo. Cálculo: ${detector.onde.toLowerCase()}` });
}

botao.addEventListener('click', () => { if (camera.estado === 'desligada') ligar(); else camera.desligar(); });
fundo.addEventListener('change', () => document.body.classList.toggle('com-fundo', fundo.checked));
const bruto = $('#bruto');
bruto.addEventListener('change', () => holograma?.bruto(bruto.checked));
criarHolograma($('#holograma'), objetos).then((h) => {
  holograma = h;
  h.bruto(bruto.checked);
  if (camera.estado === 'ligada') h.ligar();
}).catch(() => { $('#sem-holograma').hidden = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) camera.desligar('Desliguei a câmera porque a página ficou escondida.'); });
window.addEventListener('pagehide', () => camera.desligar());
