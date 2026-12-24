/*
  Desenha o holograma por cima do palco: a esfera de partículas, que reage às mãos, e os três objetos de objetos.js.
  Usa o Three.js da pasta vendor/. As cores são as do núcleo aprovado: azul e roxo no normal, vermelho no bruto.

  Como usar:
    const holo = await criarHolograma(canvas, objetos);   // falha se faltar o Three.js ou a placa de vídeo
    holo.ligar(); holo.desligar();                        // junto com a câmera
    holo.maos(trilhas);                                   // a cada quadro da câmera: [{ centro, tam, pose }]
    holo.evento({ tipo: 'girar', graus: 12 });            // o que gestos.js devolve
    holo.bruto(true);

  Onde mexer:
    ESFERA   lugar, tamanho e quantidade de partículas
    CORES    azul e roxo (normal) e vermelho (bruto)
    FORCAS   quanto cada pose empurra (positivo) ou puxa (negativo) as partículas

  Perguntas rápidas:
  - Desligado gasta placa de vídeo? Não. Sem câmera, nenhum quadro é pedido e a tela fica limpa.
  - O objeto aparece bem embaixo da mão? Sim. Na profundidade zero, a cena mede uma altura de imagem, igual aos gestos.
  - Por que no máximo 60 quadros por segundo? Em tela de 144 Hz gastaria mais que o dobro sem ganho visível.
*/
import { CHAO } from './objetos.js';

const ESFERA = { y: 0.39, raio: 0.2, particulas: 7000 };
const CORES = { normal: [[0.36, 0.6, 1], [0.4, 0.22, 1]], bruto: [[1, 0.3, 0.16], [0.92, 0.015, 0.05]] };
const FORCAS = { aberta: 0.09, punho: -0.1, pinca: -0.04, joia: 0.05 };
const DISTANCIA = 2.2;       // da câmera da cena até o palco, em alturas de imagem
const ZOOM = [0.55, 1.7];    // menor e maior tamanho da esfera
const LUGARES = 5;           // forças ao mesmo tempo: duas mãos e três objetos
const FAGULHAS = 160;        // partículas de cada objeto desfeito
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches; // Windows com animações desligadas

const RUIDO = 'float onda(vec3 k,float t){return sin(k.x*1.9+t*.83)*sin(k.y*2.3-t*.61+1.)+.6*sin(k.z*3.1+t*1.27+k.x*2.)*sin(k.y*1.7+t*.47);}';
// Cada partícula respira com a onda e depois é empurrada ou puxada pelas mãos e pelos objetos por perto
const ESFERA_V = `attribute float sorte;uniform float t,agito,estouro,px;uniform vec4 f[${LUGARES}];varying float b,mx;${RUIDO}
void main(){vec3 k=position;float o=onda(k,t);k*=1.+o*(.05+agito*.12)+estouro*(.35+sorte*.9);
 vec4 w=modelMatrix*vec4(k,1.);float luz=0.;
 for(int i=0;i<${LUGARES};i++){vec2 d=w.xy-f[i].xy;float r=length(d)+.0001,q=exp(-r*r/(f[i].z*f[i].z));w.xy+=d/r*q*f[i].w*(.6+.8*sorte);w.z+=q*abs(f[i].w)*.5*(sorte-.5);luz+=q*min(1.,abs(f[i].w)*14.);}
 vec4 m=viewMatrix*w;gl_Position=projectionMatrix*m;
 float frente=smoothstep(-.22,.22,w.z);b=(.22+.6*frente+.25*o)*(1.+agito*.5)+luz*.7;b*=1.-estouro*.5;mx=clamp(.5+position.y*.6+position.x*.3,0.,1.);
 gl_PointSize=px*(.6+sorte*.9)*(1.+luz*.5)/-m.z;}`;
const PONTO_F = `precision mediump float;uniform vec3 A,B;uniform float brilho;varying float b,mx;
void main(){float h=smoothstep(.5,0.,length(gl_PointCoord-.5));vec3 c=mix(mix(B,A,mx),vec3(1.),h*h*.35*min(b,1.5));c*=h*h*b*brilho;gl_FragColor=vec4(c,min(1.,max(c.r,max(c.g,c.b)))*.6);}`;
// Brilho do centro e o reflexo no chão: um círculo macio
const PLANO_V = 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const BRILHO_F = `precision mediump float;uniform vec3 A,B;uniform float brilho,aro;varying vec2 u;
void main(){float d=length(u),g=pow(max(0.,1.-d),2.2);g+=aro*(exp(-abs(d-.8)*60.)*.8+exp(-abs(d-.8)*12.)*.15)*step(d,1.);vec3 c=mix(B,A,.5+u.y*.4)*g*brilho;gl_FragColor=vec4(c,min(1.,max(c.r,max(c.g,c.b)))*.6);}`;
// Objetos: vidro escuro que acende na borda, com as arestas por cima
const VIDRO_V = 'varying vec3 n,v;varying float al;void main(){vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-m.xyz);al=position.y;gl_Position=projectionMatrix*m;}';
const VIDRO_F = `precision mediump float;uniform vec3 A,B;uniform float brilho,opaco;varying vec3 n,v;varying float al;
void main(){float r=pow(1.-abs(dot(normalize(n),normalize(v))),2.);vec3 c=mix(B,A,clamp(.5+al*7.,0.,1.));gl_FragColor=vec4(c*(.16+r*1.1)*brilho+vec3(.02,.02,.06),(.5+r*.4)*opaco);}`;
const FAGULHA_V = `attribute float sorte;uniform float p,px;varying float b,mx;
void main(){vec3 k=position*(1.+p*(1.5+sorte*4.));k.y-=p*p*.12;vec4 m=modelViewMatrix*vec4(k,1.);gl_Position=projectionMatrix*m;b=(1.-p)*(1.-p)*1.6;mx=sorte;gl_PointSize=px*(.8+sorte)/-m.z;}`;

export async function criarHolograma(canvas, objetos) {
  await import('./vendor/three.min.js'); // o arquivo se registra como THREE na página
  const { THREE } = globalThis;
  const tela = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  tela.setClearColor(0, 0);
  const cena = new THREE.Scene();
  const olho = new THREE.PerspectiveCamera(2 * Math.atan(0.5 / DISTANCIA) * 180 / Math.PI, 4 / 3, 0.1, 10);
  olho.position.z = DISTANCIA;

  const cores = { A: { value: new THREE.Vector3(...CORES.normal[0]) }, B: { value: new THREE.Vector3(...CORES.normal[1]) } };
  const tamanhoPonto = { value: 1 };
  // premultipliedAlpha: a luz soma sem apagar o fundo da página. Sem isso, cada plano vira um quadrado preto.
  const luzes = { blending: THREE.AdditiveBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, depthTest: false };
  const material = (vertexShader, fragmentShader, uniforms, resto = luzes) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...cores, ...uniforms }, ...resto });

  // Pontos espalhados por igual em uma casca de esfera, com uma parte solta por dentro
  function pontos(quantos, raio, dentro) {
    const lugar = new Float32Array(quantos * 3), sorte = new Float32Array(quantos);
    for (let i = 0; i < quantos; i++) {
      const y = 1 - 2 * (i + 0.5) / quantos, k = Math.sqrt(1 - y * y), a = i * 2.39996; // ângulo de ouro
      const r = raio * (Math.random() < dentro ? 0.35 + 0.6 * Math.random() : 0.97 + 0.06 * Math.random());
      lugar.set([Math.cos(a) * k * r, y * r, Math.sin(a) * k * r], i * 3);
      sorte[i] = Math.random();
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(lugar, 3)).setAttribute('sorte', new THREE.BufferAttribute(sorte, 1));
  }

  const forcas = Array.from({ length: LUGARES }, () => new THREE.Vector4(0, 0, 0.1, 0));
  const uE = { t: { value: 0 }, agito: { value: 0 }, estouro: { value: 0 }, f: { value: forcas }, px: tamanhoPonto, brilho: { value: 1 } };
  // O ruído do desenho foi pensado para raio 1; a escala do grupo dá o tamanho real
  const esfera = new THREE.Points(pontos(ESFERA.particulas, 1, 0.22), material(ESFERA_V, PONTO_F, uE));
  const plano = new THREE.PlaneGeometry(1, 1);
  const uB = { brilho: { value: 0.5 }, aro: { value: 0 } };
  const brilho = new THREE.Mesh(plano, material(PLANO_V, BRILHO_F, uB));
  esfera.frustumCulled = false;
  cena.add(brilho, esfera);

  const FORMAS = {
    cristal: (r) => new THREE.OctahedronGeometry(r * 1.15),
    cubo: (r) => new THREE.BoxGeometry(r * 1.4, r * 1.4, r * 1.4),
    anel: (r) => new THREE.TorusGeometry(r * 0.72, r * 0.28, 8, 18),
  };
  const pecas = objetos.lista.map((o, i) => {
    const forma = FORMAS[o.nome](o.raio), corpo = new THREE.Group(), giro = new THREE.Group();
    const uV = { brilho: { value: 1 }, opaco: { value: 1 } }, uF = { p: { value: 1 }, px: tamanhoPonto, brilho: { value: 1 } }, uC = { brilho: { value: 0 }, aro: { value: 1 } };
    const vidro = new THREE.Mesh(forma, material(VIDRO_V, VIDRO_F, uV, { transparent: true, depthWrite: true }));
    const arestas = new THREE.LineSegments(new THREE.EdgesGeometry(forma, 12), new THREE.LineBasicMaterial({ ...luzes, opacity: 0.6 }));
    const fagulhas = new THREE.Points(pontos(FAGULHAS, o.raio, 0.3), material(FAGULHA_V, PONTO_F, uF));
    const chao = new THREE.Mesh(plano, material(PLANO_V, BRILHO_F, uC));
    giro.add(vidro, arestas); corpo.add(giro);
    giro.rotation.set(0.35, i, 0);
    fagulhas.frustumCulled = fagulhas.visible = false;
    chao.renderOrder = -1;
    cena.add(chao, corpo, fagulhas);
    return { o, corpo, giro, arestas, fagulhas, chao, uV, uF, uC, sumido: false, luz: 1, escala: 1 };
  });

  // De alturas de imagem (canto de cima à esquerda) para a cena (meio do palco, y para cima)
  let largura = 4 / 3;
  const X = (x) => x - largura / 2, Y = (y) => 0.5 - y;

  let vistas = [], ligado = false, pedido = 0, antes = 0, vez = 0, alvoCores = CORES.normal;
  let giroAlvo = 0, giro = 0, zoomAlvo = 1, zoom = 1, estouro = 0, atencao = 0, agito = 0, travado = false;
  let quadros = 0;

  function medir() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    tela.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    tela.setSize(width, height, false); // false: o tamanho na página é do CSS
    largura = olho.aspect = width / height;
    olho.updateProjectionMatrix();
    tamanhoPonto.value = canvas.height * 0.017;
  }
  new ResizeObserver(medir).observe(canvas);

  function forcar(s) {
    const alvos = travado ? [] : vistas.map(({ centro, tam, pose, garra }) => [X(centro.x), Y(centro.y), tam * 0.95, garra ? -0.12 * (0.3 + objetos.carga) : FORCAS[pose] ?? 0.03]);
    for (const o of objetos.lista) if (!o.sumido) alvos.push([X(o.x), Y(o.y), o.raio * 1.3, 0.05]);
    forcas.forEach((f, i) => {
      const a = alvos[i];
      if (!a) { f.w *= Math.exp(-8 * s); return; }
      f.x = a[0]; f.y = a[1]; f.z = a[2];
      f.w += (a[3] - f.w) * Math.min(1, s * 10); // força suave, para a pose que pisca não dar tranco
    });
  }

  function desenharObjeto(p, s) {
    const { o } = p, x = X(o.x), y = Y(o.y);
    if (o.sumido && !p.sumido) { p.uF.p.value = 0; p.fagulhas.position.set(x, y, 0); p.fagulhas.visible = true; }
    if (!o.sumido && p.sumido) p.escala = 0; // volta crescendo
    p.sumido = o.sumido;
    if (p.fagulhas.visible) { p.uF.p.value += s / 0.8; p.fagulhas.visible = p.uF.p.value < 1; }
    p.corpo.visible = p.chao.visible = !o.sumido;
    if (o.sumido) return;
    p.escala += (1 - p.escala) * Math.min(1, s * 7);
    p.luz += ((o.preso ? 2.1 : o.perto ? 1.6 : 1) - p.luz) * Math.min(1, s * 12);
    p.corpo.position.set(x, y, 0);
    p.corpo.scale.set(1 + o.amasso * 0.5, 1 - o.amasso * 0.75, 1 + o.amasso * 0.5).multiplyScalar(p.escala);
    p.giro.rotation.y += s * (calmo ? 0.1 : 0.45) + o.vx * s * 3;
    p.giro.rotation.z -= o.vx * s * 2 / o.massa;
    p.uV.brilho.value = p.luz * (travado ? 0.35 : 1);
    p.arestas.material.color.setRGB(cores.A.value.x, cores.A.value.y, cores.A.value.z).multiplyScalar(p.uV.brilho.value * 0.8);
    // O aro no chão encolhe e apaga quando o objeto sobe: mostra a altura
    const alto = Math.max(0, CHAO - o.raio - o.y);
    p.chao.position.set(x, Y(CHAO), -0.02);
    p.chao.scale.set(o.raio * (3.4 - alto * 2), o.raio * (0.9 - alto * 0.5), 1);
    p.uC.brilho.value = 0.75 * Math.max(0.12, 1 - alto * 1.8) * p.escala * (travado ? 0.35 : 1);
  }

  function quadro(ms) {
    pedido = requestAnimationFrame(quadro);
    if (ms < vez - 1) return; // limite de 60 por segundo
    vez = Math.max(vez + 1000 / 60, ms);
    const s = Math.min(0.1, Math.max(0, (ms - antes) / 1000));
    antes = ms;
    objetos.passo(s);
    forcar(s);
    const suave = (v) => Math.min(1, s * v);
    ['A', 'B'].forEach((n, i) => cores[n].value.lerp(new THREE.Vector3(...alvoCores[i]), suave(4)));
    atencao = Math.max(0, atencao - s / 5);
    estouro = Math.max(0, estouro - s * 1.6);
    agito += ((travado ? 0 : 0.15 + atencao * 0.5 + objetos.carga) - agito) * suave(6);
    giroAlvo += travado ? 0 : s * (calmo ? 0.04 : 0.18);
    giro += (giroAlvo - giro) * suave(10);
    zoom += ((travado ? 0.5 : zoomAlvo * (1 + objetos.carga * 0.35)) - zoom) * suave(7);
    uE.t.value += s * (travado ? 0.1 : calmo ? 0.3 : 0.9 + agito);
    uE.agito.value = agito;
    uE.estouro.value = estouro * estouro * (calmo ? 0.3 : 1);
    uE.brilho.value = travado ? 0.45 : 1.1 + atencao * 0.4;
    esfera.position.y = brilho.position.y = Y(ESFERA.y);
    esfera.scale.setScalar(ESFERA.raio * zoom);
    esfera.rotation.set(0.35, giro, 0);
    brilho.scale.setScalar(ESFERA.raio * zoom * 3.4);
    uB.brilho.value = travado ? 0.15 : 0.5 + atencao * 0.25 + objetos.carga * 0.3;
    for (const p of pecas) desenharObjeto(p, s);
    tela.render(cena, olho);
    canvas.dataset.quadros = ++quadros; // lido na conferência: desligado, precisa ficar parado
  }

  medir();
  return {
    ligar() { if (ligado) return; ligado = true; medir(); antes = vez = performance.now(); pedido = requestAnimationFrame(quadro); },
    desligar() { ligado = false; cancelAnimationFrame(pedido); vistas = []; atencao = estouro = 0; tela.clear(); },
    maos(novas) { vistas = novas; },
    travar(sim) { travado = sim; },
    bruto(sim) { alvoCores = CORES[sim ? 'bruto' : 'normal']; },
    estourar() { estouro = 1; },
    evento({ tipo, graus, passo }) {
      if (tipo === 'atencao') atencao = 1;
      if (tipo === 'girar') giroAlvo += graus * Math.PI / 180;
      if (tipo === 'zoom') zoomAlvo = Math.min(ZOOM[1], Math.max(ZOOM[0], zoomAlvo * passo));
    },
  };
}
