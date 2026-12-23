/*
  Escritório do Ultron: configuração (window.ES.config) e sorteio.

  O que faz: junta tamanhos, cores, personagens e tempos num lugar só.
  Como usar: carregar antes dos outros scripts de js/. Mude um valor e recarregue a página (F5).

  Perguntas rápidas:
  - Como crio um funcionário novo? Copie uma linha de "equipe" e troque nome, cores e gostos.
  - O que são os gostos? Pesos de 0 a 2: quanto cada um puxa pra social, diversão, café, sossego e curiosidade.
    Eles só inclinam a escolha. Quem decide o que fazer é a simulação (js/vida.js), a cada momento.
  - Unidades: 1 = um quadrado do piso. x vai da esquerda para a direita, z do fundo para a frente.
*/
window.ES = window.ES || {};

ES.config = {
  sala: { x0: -13, x1: 13, z0: -8, z1: 8, parede: 3.7, mureta: 0.75 },
  camera: { fov: 27, pos: [25, 25, 35], alvo: [0, 0.4, 0.2], min: 14, max: 95 },
  cameraPredio: { pos: [46, 33, 58], alvo: [0, 9.5, 0] },
  larguraCelular: 768,
  andares: 5, alturaAndar: 4.3,

  neon: { normal: '#7f86ff', bruto: '#ff4a38' },     // acompanha o modo do Ultron
  neonAlto: { normal: '#6fd0ff', bruto: '#ff9a5a' },

  // O chefe faz o papel do Claude; a equipe faz o papel dos agentes
  chefe: { nome: 'Chefe', corpo: '#f1efe6', detalhe: '#6a63ff', rosto: '#1a1c38', calca: '#33365f', escala: 0.82, chefe: true,
    gostos: { social: 1.1, diversao: 0.7, cafe: 1.6, sossego: 0.8, curioso: 1.3 } },
  equipe: [
    { nome: 'Nico', corpo: '#ff8a4c', detalhe: '#ffd29b', rosto: '#2a1a14', calca: '#3b3550', acessorio: 'fone', gostos: { social: 0.8, diversao: 1.8, cafe: 0.8, sossego: 0.6, curioso: 0.7 } },
    { nome: 'Bia', corpo: '#ff5f8f', detalhe: '#ffc2d4', rosto: '#2c1220', calca: '#40385f', acessorio: 'antena', gostos: { social: 1.8, diversao: 1.1, cafe: 1, sossego: 0.4, curioso: 0.9 } },
    { nome: 'Tito', corpo: '#46c98b', detalhe: '#b6f2d2', rosto: '#0f2a20', calca: '#2c3b52', acessorio: 'bone', gostos: { social: 0.7, diversao: 0.9, cafe: 0.6, sossego: 1.8, curioso: 0.9 } },
    { nome: 'Luma', corpo: '#58b7ff', detalhe: '#d2ecff', rosto: '#0f2136', calca: '#38305c', acessorio: 'coque', gostos: { social: 1, diversao: 0.7, cafe: 0.9, sossego: 1, curioso: 1.9 } },
    { nome: 'Zeca', corpo: '#f3c640', detalhe: '#fff0b8', rosto: '#2c240c', calca: '#4a3a34', acessorio: 'fone', gostos: { social: 1.4, diversao: 1.6, cafe: 1.4, sossego: 0.5, curioso: 0.5 } },
    { nome: 'Maia', corpo: '#b283ff', detalhe: '#e6d6ff', rosto: '#1d1232', calca: '#2e3a5c', acessorio: 'antena', gostos: { social: 0.6, diversao: 0.6, cafe: 1.2, sossego: 1.6, curioso: 1.5 } },
    { nome: 'Gil', corpo: '#e8e9f2', detalhe: '#8fa0c8', rosto: '#1b2030', calca: '#5a3340', acessorio: 'bone', gostos: { social: 1.2, diversao: 1.2, cafe: 0.7, sossego: 0.9, curioso: 0.8 } },
    { nome: 'Duda', corpo: '#3fd0d0', detalhe: '#c4fafa', rosto: '#0c2a2e', calca: '#483058', acessorio: 'coque', gostos: { social: 1.5, diversao: 1.3, cafe: 0.6, sossego: 0.7, curioso: 1.2 } }
  ],

  passo: 1.9,                 // velocidade de andar (quadrados por segundo)
  // Expediente simulado, em segundos: [mínimo, máximo]
  expediente: { folga: [100, 220], pedidos: [4, 9], entre: [3, 11], dura: [18, 50] }
};

// Sorteio com semente opcional: os testes usam semente fixa, a página usa o relógio (cada dia é um dia)
ES.sorteio = function (semente) {
  var s = (semente || (Date.now() % 2147483646) + 1) >>> 0;
  function R() { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  R.entre = function (a, b) { return a + (b - a) * R(); };
  R.um = function (l) { return l[Math.floor(R() * l.length)]; };
  return R;
};
