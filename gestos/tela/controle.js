/*
  Liga os gestos à página: mostra a atenção, o que cada gesto pediria, o pânico e a calibração, e avisa o holograma.

  Como usar:
    const controle = criarControle({ objetos, holograma });   // holograma: função que devolve o desenho, ou undefined
    controle.mudar(true);                              // câmera ligou; false quando desligar
    controle.quadro(maos, agora, largura / altura);    // a cada quadro da câmera

  Perguntas rápidas:
  - Algum gesto executa algo no PC? Não. A página só escreve "Pediria ...".
  - Como destravar depois do pânico? Só no botão. Desligar a câmera não destrava.
  - Os gestos valem durante a calibração? Não. Ela só mede a mão.
*/
import { abrirAjuste, criarCalibracao, guardarAjuste } from './calibracao.js';
import { criarGestos } from './gestos.js';
import { criarPedidos } from './pedidos.js';

const DICA = 'Abra uma mão e segure parada para começar';
const FICA = 2500, FICA_CALIBRACAO = 8000; // ms que o último recado continua na tela
const ULTIMOS = 6;                         // pedidos na lista
const $ = (s) => document.querySelector(s);
// Só mexe na página quando o texto muda, para o leitor de tela não repetir a cada quadro
const escrever = (el, texto) => { if (el.textContent !== texto) el.textContent = texto; };

export function criarControle({ objetos, holograma }) {
  const pedido = $('#pedido'), barra = $('#atencao'), lista = $('#pedidos'), calibrar = $('#calibrar'), destravar = $('#destravar'), nota = $('#ajuste');
  const salvo = abrirAjuste(), gestos = criarGestos(salvo.ajuste, brincar), pedidos = criarPedidos();
  let ligada = false, calibracao = null, recado = { texto: '', ate: 0 }, anterior = null;
  escrever(nota, salvo.calibrado ? 'Calibrado para a sua mão' : 'Usando as medidas padrão. Calibre para acertar mais.');

  // Punho que fecha com a garra carregada solta o estouro da esfera
  function brincar(trilhas, agora) {
    const carregada = objetos.carga > 0.5, ocupadas = objetos.maos(trilhas, agora), holo = holograma();
    if (carregada && objetos.carga === 0) holo?.estourar();
    holo?.maos(trilhas);
    return ocupadas;
  }

  function mostrar(agora) {
    const { travado, atento } = gestos.estado(agora);
    document.body.classList.toggle('travado', travado);
    holograma()?.travar(travado);
    destravar.hidden = !travado;
    calibrar.disabled = !ligada || travado;
    escrever(calibrar, calibracao ? 'Cancelar calibração' : 'Calibrar para a minha mão');
    barra.value = calibracao ? 0 : atento;
    if (travado) escrever(pedido, 'Pânico: tudo travado. Para voltar, clique em Destravar.');
    else if (!ligada) escrever(pedido, '');
    else if (agora < recado.ate) escrever(pedido, recado.texto);
    else if (!calibracao) escrever(pedido, atento ? 'Atenção: pode fazer o gesto' : DICA);
  }

  // Girar e zoom mandam vários avisos por gesto: na lista, os seguidos ocupam uma linha só
  function registrar(evento, agora) {
    const { acao, texto } = pedidos.traduzir(evento);
    holograma()?.evento(evento);
    if (evento.tipo === 'panico') objetos.soltar();
    recado = { texto, ate: agora + FICA };
    const continua = evento.tipo === anterior && (evento.tipo === 'girar' || evento.tipo === 'zoom');
    anterior = evento.tipo;
    if (evento.tipo === 'atencao') return;
    const linha = continua ? lista.firstElementChild : document.createElement('li');
    linha.textContent = acao ? `${texto} (${acao})` : texto;
    if (!continua) lista.prepend(linha);
    while (lista.children.length > ULTIMOS) lista.lastElementChild.remove();
  }

  function medir(maos, agora, proporcao) {
    const r = calibracao.quadro(maos, agora, proporcao);
    if (!r.pronto && !r.erro) { recado = { texto: r.texto, ate: agora + FICA }; return; }
    calibracao = null;
    recado = { texto: r.erro ?? 'Calibração pronta', ate: agora + FICA_CALIBRACAO };
    if (r.erro) return;
    gestos.ajustar(r.ajuste);
    escrever(nota, guardarAjuste(r.ajuste) ? 'Calibrado para a sua mão' : 'Calibrado, mas o navegador não deixou guardar. Vale até fechar a página.');
  }

  function quadro(maos, agora, proporcao) {
    if (calibracao) medir(maos, agora, proporcao);
    else for (const evento of gestos.quadro(maos, agora, proporcao)) registrar(evento, agora);
    mostrar(agora);
  }

  // Começar, cancelar ou desligar a câmera sempre parte do zero; o pânico continua valendo
  function recomecar(nova = null) {
    calibracao = nova;
    recado = { texto: '', ate: 0 };
    anterior = null;
    gestos.limpar();
    objetos.soltar();
    holograma()?.maos([]);
    mostrar(performance.now());
  }

  calibrar.addEventListener('click', () => recomecar(calibracao ? null : criarCalibracao()));
  destravar.addEventListener('click', () => { gestos.destravar(); recomecar(); });
  mostrar(performance.now());
  return { quadro, mudar(nova) { ligada = nova; recomecar(); } };
}
