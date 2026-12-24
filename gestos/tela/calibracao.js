/*
  Calibração guiada de cerca de 1 minuto: pede cinco coisas, mede a sua mão e calcula os limites dos gestos.

  Como usar:
    const c = criarCalibracao();
    c.quadro(maos, agora, largura / altura);   // { passo, texto } e, no fim, { pronto, ajuste } ou { erro }
    guardarAjuste(ajuste); abrirAjuste();       // { ajuste, calibrado }

  Perguntas rápidas:
  - O que fica guardado? Oito números, no navegador deste PC (localStorage). Nenhuma imagem e nenhum ponto da mão.
  - Sumiu a calibração? Ela vale por endereço: 127.0.0.1:8130 e localhost:8130 guardam separado.
  - Deu erro no meio? Nada é trocado; continua valendo o ajuste anterior.
*/
import { lerMao, PADRAO } from './mao.js';

const PREPARO = 3000, COLETA = 6000, LIMITE_PASSADAS = 15000, PASSADAS = 3; // ms, ms, ms e quantas passadas
const PASSOS = {
  aberta: 'Mão aberta e parada, dedos para cima',
  punho: 'Punho fechado, com o polegar por cima dos dedos',
  joia: 'Joia: punho fechado e polegar para cima',
  pinca: 'Pinça: polegar e indicador encostados, os outros dedos abertos',
  passar: 'Mão aberta: passe de um lado para o outro',
};
const NOMES = Object.keys(PASSOS);
const mediana = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const entre = (v, min, max) => Math.min(max, Math.max(min, v));

export function criarCalibracao() {
  const coletado = Object.fromEntries(NOMES.map((n) => [n, []]));
  let indice = 0, inicio = null, valido = 0, anterior = null, passadas = [], fim = null;

  function avancar() { indice++; inicio = null; valido = 0; }

  // Maior distância para o lado nos últimos 600 ms, em palmas. Cada passada conta uma vez.
  function medirPassada(agora) {
    const lista = coletado.passar, ultima = lista.at(-1);
    const andou = Math.max(...lista.filter((l) => agora - l.t <= 600).map((l) => Math.abs(l.centro.x - ultima.centro.x) / ultima.tam));
    const atual = passadas.at(-1);
    if (atual && agora - atual.t < 700) atual.maior = Math.max(atual.maior, andou);
    else if (andou > 1) passadas.push({ t: agora, maior: andou });
    return passadas.length > PASSADAS || (passadas.length === PASSADAS && agora - passadas.at(-1).t >= 700);
  }

  function quadro(maos, agora, proporcao) {
    if (fim) return fim;
    const passo = NOMES[indice], texto = PASSOS[passo], prefixo = `${indice + 1} de ${NOMES.length}. `;
    inicio ??= agora;
    const falta = inicio + PREPARO - agora, salto = Math.min(agora - (anterior ?? agora), 100);
    anterior = agora;
    if (falta > 0) return { passo, texto: `${prefixo}${texto}. Começa em ${Math.ceil(falta / 1000)}` };

    const leitura = maos.length === 1 ? lerMao(maos[0].pontos, proporcao) : null;
    const boa = leitura?.inteira;
    if (boa) { coletado[passo].push({ ...leitura, t: agora }); valido += salto; }

    if (passo === 'passar') {
      if (boa && medirPassada(agora)) return (fim = calcular());
      if (agora - inicio - PREPARO > LIMITE_PASSADAS) return (fim = { erro: 'Não vi a mão passar para o lado. Tente de novo, com um movimento maior.' });
      return { passo, texto: `${prefixo}${texto}. ${Math.min(passadas.length, PASSADAS)} de ${PASSADAS}` };
    }
    if (valido >= COLETA) avancar();
    // O tempo só corre com a mão na imagem
    return { passo: NOMES[indice], texto: prefixo + (boa ? `${texto}. Segure mais ${Math.max(1, Math.ceil((COLETA - valido) / 1000))}` : `${texto}. Mostre só uma mão, inteira na imagem`) };
  }

  // Cada limite fica entre as duas poses que ele separa, com uma folga no meio para a dúvida
  function calcular() {
    const meio = (passo, conta) => mediana(coletado[passo].map(conta));
    const aberto = meio('aberta', (l) => Math.min(...l.dedos));
    const fechado = Math.max(meio('punho', (l) => Math.max(...l.dedos)), meio('joia', (l) => Math.max(...l.dedos)));
    if (aberto - fechado < 0.2) return { erro: 'A mão aberta e o punho ficaram parecidos. Tente de novo, de frente para a câmera e com mais luz.' };
    const dentro = meio('punho', (l) => l.polegar), fora = meio('joia', (l) => l.polegar);
    if (fora - dentro < 0.15) return { erro: 'O punho e a joia ficaram parecidos. Na joia, estique bem o polegar para cima.' };
    const junto = meio('pinca', (l) => l.juntos), solto = meio('aberta', (l) => l.juntos);
    if (solto - junto < 0.3) return { erro: 'Não vi a pinça fechar. Encoste a ponta do polegar na do indicador.' };

    const centro = { x: meio('aberta', (l) => l.centro.x), y: meio('aberta', (l) => l.centro.y) };
    const tremor = meio('aberta', (l) => Math.hypot(l.centro.x - centro.x, l.centro.y - centro.y) / l.tam);
    const ajuste = {
      dobrado: fechado + 0.4 * (aberto - fechado), esticado: fechado + 0.65 * (aberto - fechado),
      pincaFecha: junto + 0.2 * (solto - junto), pincaAbre: junto + 0.4 * (solto - junto),
      polegarDentro: dentro + 0.4 * (fora - dentro), polegarFora: dentro + 0.6 * (fora - dentro),
      tremor: entre(4 * tremor, 0.2, 0.4),
      passada: entre(0.6 * mediana(passadas.map((p) => p.maior)), 1, 2.2),
    };
    return valido8(ajuste) ? { pronto: true, ajuste } : { erro: 'As medidas saíram fora do esperado. Tente de novo, com a mão inteira na imagem.' };
  }

  return { quadro };
}

// Confere os oito números antes de confiar neles: faixa possível e ordem certa entre os pares
const FAIXAS = { dobrado: [0.4, 1.4], esticado: [0.5, 1.8], pincaFecha: [0.05, 0.7], pincaAbre: [0.1, 1], polegarDentro: [0.1, 1.2], polegarFora: [0.2, 1.5], tremor: [0.1, 0.5], passada: [0.8, 3] };
const valido8 = (a) => Object.entries(FAIXAS).every(([n, [min, max]]) => Number.isFinite(a?.[n]) && a[n] >= min && a[n] <= max)
  && a.dobrado < a.esticado && a.pincaFecha < a.pincaAbre && a.polegarDentro < a.polegarFora;

const CHAVE = 'ultron-gestos-ajuste';
export function abrirAjuste(deposito) {
  try {
    // Dentro do try: com o armazenamento bloqueado, só citar localStorage já dá erro
    const salvo = JSON.parse((deposito ?? globalThis.localStorage).getItem(CHAVE));
    if (valido8(salvo)) return { ajuste: Object.fromEntries(Object.keys(PADRAO).map((n) => [n, salvo[n]])), calibrado: true };
  } catch { /* nada salvo, estragado ou bloqueado: vale o padrão */ }
  return { ajuste: PADRAO, calibrado: false };
}
// Devolve false se o navegador não deixou guardar
export function guardarAjuste(ajuste, deposito) {
  try { (deposito ?? globalThis.localStorage).setItem(CHAVE, JSON.stringify(ajuste)); return true; } catch { return false; }
}
