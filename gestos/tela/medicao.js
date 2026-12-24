/*
  Medição guiada: 10 tentativas de cada gesto e 5 minutos de uso normal, com a causa provável de cada erro.

  Como usar:
    const m = criarMedicao(ajuste);
    m.quadro(maos, agora, largura / altura, ambiente);   // { texto } e, no fim, { pronto, resultado }
    m.resultado();                                       // o que já foi medido, mesmo parando no meio
    escreverResultado(resultado, motivo);                // linhas prontas: [{ texto, bom }]; motivo: por que parou no meio

  ambiente: { luzBoa, camera, processados, resposta, distanciaBoa }. Vem do diagnóstico da página.

  Perguntas rápidas:
  - Quais são as metas? 9 acertos em 10, no máximo 1 pedido falso em 5 minutos, 30 quadros por segundo (com folga até 27,
    como no diagnóstico) e resposta em até 0,2 segundo em 95% dos quadros.
  - O que conta como acerto? O primeiro pedido da tentativa ser o gesto certo, em até 8 segundos. A atenção não é pedido.
  - Por que tirar as mãos entre as tentativas? Para uma não ajudar nem atrapalhar a outra.
  - De onde sai a causa? Do que estava ruim em mais da metade da tentativa. Se nada estava, a causa é a regra do gesto.
  - Qual a diferença entre "Causa" e "Faltou"? Causa é o ambiente (luz, câmera, PC), e pode só coincidir com o erro.
    Faltou é o que se viu: até que etapa do gesto a tentativa chegou antes de o tempo acabar.
  - Os objetos do holograma entram na medição? Não. Aqui só o gesto é medido, então um punho em cima do cubo conta como punho.
  - O pânico trava durante a medição? Não, ele só é contado. A página não executa nada, então não há o que travar.
  - Guarda algo? Não. O resultado fica na página até fechar; o botão Copiar é o jeito de levar os números.
*/
import { criarGestos } from './gestos.js';
import { LIMITES } from './medidas.js';

export const METAS = { tentativas: 10, acertos: 9, falsos: 1, uso: 300000 };
const PRAZO = 8000, FORA = 800, PREPARO = 5000; // ms: por tentativa, sem mãos antes de começar, e aviso antes do uso normal
const JUNTO = 1000;                              // ms: pedidos iguais mais próximos que isso são o mesmo gesto
const PARADA = 400;                              // ms: câmera parada por mais que isso não conta como tempo medido

const ANTES = 'Abra uma mão parada até aparecer "Agora" e ';
export const GESTOS = [
  { tipo: 'atencao', nome: 'Chamar a atenção', maos: 1, texto: 'Abra uma mão e segure parada' },
  { tipo: 'trocar', nome: 'Trocar de área', maos: 1, texto: ANTES + 'passe a mão aberta para o lado' },
  { tipo: 'fechar', nome: 'Punho', maos: 1, texto: ANTES + 'feche o punho' },
  { tipo: 'print', nome: 'Joia', maos: 1, texto: ANTES + 'faça uma joia parada' },
  { tipo: 'volume', nome: 'Volume', maos: 1, texto: ANTES + 'faça uma pinça e suba ou desça' },
  { tipo: 'girar', nome: 'Girar', maos: 1, texto: ANTES + 'faça uma pinça e leve para o lado' },
  { tipo: 'zoom', nome: 'Aproximar e afastar', maos: 2, texto: ANTES + 'faça uma pinça com cada mão e afaste as duas' },
  { tipo: 'panico', nome: 'Pânico', maos: 2, texto: 'Abra as duas mãos e segure paradas' },
];
// A pose que cada gesto precisa, e como dizer que ela não apareceu
const POSES = {
  atencao: ['aberta', 'a mão aberta'], trocar: ['aberta', 'a mão aberta'], fechar: ['punho', 'o punho'], print: ['joia', 'a joia'],
  volume: ['pinca', 'a pinça'], girar: ['pinca', 'a pinça'], zoom: ['pinca', 'a pinça das duas mãos'], panico: ['aberta', 'a mão aberta das duas mãos'],
};
const PARADOS = ['atencao', 'fechar', 'print', 'panico']; // terminam segurando a pose; os outros, com um movimento
const NOMES = Object.fromEntries(GESTOS.map((g) => [g.tipo, g.nome.toLowerCase()]));
const USOS = [
  { fazendo: 'digitando', texto: 'Digite normalmente' },
  { fazendo: 'bebendo água', texto: 'Beba água, coce o rosto, mexa na mesa' },
  { fazendo: 'falando com as mãos', texto: 'Converse mexendo as mãos' },
];

// Em ordem de quem provoca quem: pouca luz derruba a câmera, e câmera lenta parece PC lento.
// A mão fora vem antes da câmera: sem mão não há gesto, por mais rápida que a câmera seja.
const SUSPEITOS = [
  ['luz', (a) => !a.luzBoa],
  ['mão fora da imagem', (a, maos, pedidas) => maos < pedidas],
  ['câmera', (a) => a.camera < LIMITES.quadros],
  ['PC', (a) => a.processados < LIMITES.quadros],
  ['distância', (a) => !a.distanciaBoa],
];

export function criarMedicao(ajuste) {
  const novo = () => criarGestos(ajuste);
  const feito = GESTOS.map(() => ({ acertos: 0, erros: [] }));
  const falsos = [], respostas = [];
  let gestos = novo(), indice = 0, tentativa = null, semMaos = 0, ultimaFrase = '';
  let anterior = null, tempo = 0, quadros = 0, somaCamera = 0, somaProcessados = 0, semLuz = 0;
  let preparo = 0, uso = 0, chamadas = 0, ultimoFalso = { tipo: null, quando: -Infinity }, fim = null;

  const feitas = (f) => f.acertos + f.erros.length;

  // O que estava ruim em mais da metade dos quadros da tentativa
  function causa() {
    const i = tentativa.ruins.findIndex((n) => n > tentativa.quadros / 2);
    return i < 0 ? 'regra' : SUSPEITOS[i][0];
  }
  // Marca as etapas do gesto que já apareceram nesta tentativa
  function acompanhar(maos, agora, g) {
    const { atento, pose } = gestos.estado(agora), livre = g.tipo === 'atencao' || g.tipo === 'panico'; // estes não pedem atenção antes
    if (maos.length) tentativa.mao = true;
    if (atento) tentativa.atencao = true;
    if (pose.filter((p) => p === POSES[g.tipo][0]).length < g.maos) return;
    tentativa.pose = true;
    if (atento || livre) tentativa.aTempo = true;
  }
  // A primeira etapa que faltou quando o tempo acabou
  function faltou(g) {
    const t = tentativa, nome = POSES[g.tipo][1];
    if (!t.mao) return 'nenhuma mão apareceu';
    if (!t.atencao && g.tipo !== 'atencao' && g.tipo !== 'panico') return 'a atenção não foi chamada';
    if (!t.pose) return `${nome} não foi reconhecid${nome.startsWith('o ') ? 'o' : 'a'}`;
    if (!t.aTempo) return `${nome} veio depois de a atenção acabar`;
    return PARADOS.includes(g.tipo) ? 'a pose não ficou parada o bastante' : 'o movimento não foi reconhecido';
  }
  function encerrar(veio) {
    const f = feito[indice], certo = veio === GESTOS[indice].tipo;
    if (certo) f.acertos++; else f.erros.push({ veio, causa: causa(), faltou: veio ? '' : faltou(GESTOS[indice]) });
    ultimaFrase = certo ? 'Contou. ' : veio ? `Veio ${NOMES[veio]}. ` : 'O tempo acabou. ';
    tentativa = null;
    semMaos = 0;
    if (feitas(f) >= METAS.tentativas) indice++;
  }

  function medirGesto(maos, agora, proporcao, ambiente, passou) {
    const g = GESTOS[indice], prefixo = `${g.nome}, ${feitas(feito[indice]) + 1} de ${METAS.tentativas}. `;
    if (!tentativa) {
      semMaos = maos.length ? 0 : semMaos + passou;
      if (semMaos < FORA) return { texto: `${ultimaFrase}Tire as mãos da imagem. A seguir: ${prefixo}${g.texto}` };
      gestos = novo();
      tentativa = { tempo: 0, quadros: 0, ruins: SUSPEITOS.map(() => 0), mao: false, atencao: false, pose: false, aTempo: false };
    }
    tentativa.tempo += passou;
    tentativa.quadros++;
    SUSPEITOS.forEach(([, ruim], i) => { if (ruim(ambiente, maos.length, g.maos)) tentativa.ruins[i]++; });
    const pedido = gestos.quadro(maos, agora, proporcao).find((e) => e.tipo !== 'atencao' || g.tipo === 'atencao');
    acompanhar(maos, agora, g);
    if (pedido) encerrar(pedido.tipo);
    else if (tentativa.tempo >= PRAZO) encerrar(null);
    else return { texto: prefixo + (gestos.estado(agora).atento ? 'Agora: ' : '') + g.texto };
    return { texto: ultimaFrase + 'Tire as mãos da imagem' };
  }

  function medirUso(maos, agora, proporcao, passou) {
    if (preparo < PREPARO) {
      preparo += passou;
      gestos = novo();
      return { texto: `Agora o uso normal, por 5 minutos. Não faça gestos de propósito. Começa em ${Math.max(1, Math.ceil((PREPARO - preparo) / 1000))}` };
    }
    uso += passou;
    const atual = USOS[Math.min(USOS.length - 1, Math.floor((uso / METAS.uso) * USOS.length))];
    for (const { tipo } of gestos.quadro(maos, agora, proporcao)) {
      if (tipo === 'atencao') { chamadas++; continue; }
      if (tipo !== ultimoFalso.tipo || agora - ultimoFalso.quando > JUNTO) falsos.push({ tipo, fazendo: atual.fazendo });
      ultimoFalso = { tipo, quando: agora };
      if (tipo === 'panico') gestos = novo(); // conta e continua medindo
    }
    if (uso >= METAS.uso) return (fim = { pronto: true, texto: 'Medição pronta', resultado: resultado() });
    const falta = Math.ceil((METAS.uso - uso) / 1000);
    return { texto: `${atual.texto}. Faltam ${Math.floor(falta / 60)}:${String(falta % 60).padStart(2, '0')}` };
  }

  function quadro(maos, agora, proporcao, ambiente) {
    if (fim) return fim;
    const passou = Math.min(agora - (anterior ?? agora), PARADA);
    anterior = agora;
    tempo += passou;
    quadros++;
    somaCamera += ambiente.camera;
    somaProcessados += ambiente.processados;
    if (!ambiente.luzBoa) semLuz++;
    respostas.push(ambiente.resposta);
    return indice < GESTOS.length ? medirGesto(maos, agora, proporcao, ambiente, passou) : medirUso(maos, agora, proporcao, passou);
  }

  // bom: true ou false quando dá para julgar, null quando faltou medir
  function resultado() {
    const completo = uso >= METAS.uso;
    const camera = quadros ? somaCamera / quadros : 0, processados = quadros ? somaProcessados / quadros : 0;
    const ordem = [...respostas].sort((a, b) => a - b), em = (p) => ordem[Math.min(ordem.length - 1, Math.floor(ordem.length * p))] ?? 0;
    const lento = camera < LIMITES.quadros ? (semLuz > quadros / 2 ? 'A câmera entrega menos, provavelmente pela luz' : 'A câmera entrega menos') : 'O PC não acompanha a câmera';
    const ritmoBom = processados >= LIMITES.quadros;
    return {
      completo,
      segundos: tempo / 1000,
      gestos: GESTOS.map(({ tipo, nome }, i) => {
        const f = feito[i], total = feitas(f);
        return { tipo, nome, feitas: total, acertos: f.acertos, erros: [...f.erros], bom: total < METAS.tentativas ? null : f.acertos >= METAS.acertos };
      }),
      // Passou do limite de pedidos falsos: já reprovou, mesmo sem terminar
      uso: { segundos: uso / 1000, falsos: [...falsos], chamadas, bom: falsos.length > METAS.falsos ? false : completo ? true : null },
      ritmo: { processados, camera, bom: quadros ? ritmoBom : null, causa: ritmoBom ? '' : lento },
      resposta: { comum: em(0.5), quase: em(0.95), bom: quadros ? em(0.95) <= LIMITES.resposta : null },
    };
  }

  return { quadro, resultado };
}

// Junta repetidos: [regra, luz, regra] vira "2 regra, 1 luz"
function contar(lista) {
  const n = new Map();
  for (const x of lista) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].map(([x, vezes]) => `${vezes} ${x}`).join(', ');
}

// Linhas para a página e para o botão Copiar. motivo: por que parou antes do fim, quando a página sabe
export function escreverResultado({ completo, gestos, uso, ritmo, resposta }, motivo = 'parou antes do fim') {
  const partes = [...gestos, uso, ritmo, resposta];
  const linhas = [{
    texto: !completo ? `Medição incompleta: ${motivo}` : partes.every((p) => p.bom) ? 'Tudo na meta' : 'Faltou bater alguma meta',
    bom: completo ? partes.every((p) => p.bom) : null,
  }];
  for (const g of gestos) {
    if (!g.feitas) { linhas.push({ texto: `${g.nome}: não medido`, bom: null }); continue; }
    const faltas = g.erros.filter((e) => e.faltou).map((e) => e.faltou);
    const trocados = g.erros.filter((e) => e.veio).map((e) => NOMES[e.veio]);
    linhas.push({
      texto: `${g.nome}: ${g.acertos} de ${g.feitas}` + (g.erros.length ? `. Causa: ${contar(g.erros.map((e) => e.causa))}` : '') + (faltas.length ? `. Faltou: ${contar(faltas)}` : '') + (trocados.length ? `. No lugar veio: ${contar(trocados)}` : ''),
      bom: g.bom,
    });
  }
  const minutos = (uso.segundos / 60).toFixed(1).replace('.', ',');
  linhas.push(uso.segundos
    ? { texto: `Uso normal, ${minutos} minutos: ${uso.falsos.length} pedido(s) falso(s)` + (uso.falsos.length ? ` (${contar(uso.falsos.map((f) => `${NOMES[f.tipo]} ${f.fazendo}`))})` : '') + `. Atenção chamada sem querer: ${uso.chamadas}`, bom: uso.bom }
    : { texto: 'Uso normal: não medido', bom: null });
  linhas.push({ texto: `Quadros por segundo: ${Math.round(ritmo.processados)} (a câmera entrega ${Math.round(ritmo.camera)})` + (ritmo.causa ? `. ${ritmo.causa}` : ''), bom: ritmo.bom });
  linhas.push({ texto: `Resposta: ${Math.round(resposta.comum)} ms no comum, até ${Math.round(resposta.quase)} ms em 95% dos quadros`, bom: resposta.bom });
  return linhas;
}
