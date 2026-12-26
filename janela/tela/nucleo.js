/*
  Núcleo do Ultron: malha, rede neural, brilho, anel de voz, faíscas e arcos, desenhados na placa de vídeo (WebGL).

  O que faz: desenha a cada quadro a partir de "ult" (o que o Ultron está fazendo agora), que o tela.js muda.

  Onde mexer:
    ES     agitação, velocidade, brilho e cores de cada estado
    FORMA  tamanho e lugar do núcleo na tela cheia, na barra e na busca
    CORES  azul e roxo (normal) e vermelho (bruto)
    INST   quanto cada estado é instável; o painel Instabilidade multiplica isso

  Perguntas rápidas:
  - Escondido ele gasta placa de vídeo? Não. A janela oculta não pede quadros.
  - Por que no máximo 60 quadros por segundo? Em tela de 144 Hz ele gastaria mais que o dobro sem ganho visível.
  - E se o driver de vídeo reiniciar? O núcleo se refaz sozinho.
*/
'use strict';
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches; // Windows com animações desligadas
const ult = { estado: 'dormindo', mini: true, busca: false, canto: false, bruto: false, leve: false, dose: 1.7, voz: null }; // canto: encolhido, com uma área aberta. voz: volume da fala, de 0 a 1, ou null sem voz
// agitação, velocidade, brilho e cores próprias (só quando fogem do azul e roxo)
const ES = {
  dormindo: [.03, .16, .42], ouvindo: [.12, .5, .95], pensando: [.2, 1.8, 1.05], preparando: [.2, 1.8, 1.05], falando: [.16, .75, 1.15],
  confirmar: [.07, .35, 1.05, [1, .68, .22], [1, .5, .14]], mudo: [.02, .05, .42, [.5, .51, .56], [.42, .43, .48]],
};
const CORES = { normal: [[.36, .6, 1], [.4, .22, 1]], bruto: [[1, .3, .16], [.92, .015, .05]] };
// k tamanho, y posição do centro (0 topo, 1 base), an raio do anel, al força do anel, arc força dos arcos
const FORMA = { padrao: { k: .74, y: .39, an: .84, al: 1, arc: 0 }, busca: { k: .98, y: .9, an: 1.5, al: 0, arc: 1 }, mini: { k: .86, y: .5, an: .84, al: 1.2, arc: 0 }, miniBusca: { k: .8, y: 1, an: 1.5, al: 0, arc: 1 } };
const ARCO = [.86, 1.17, 1.5];
const forma = () => FORMA[ult.canto ? 'mini' : ult.mini ? (ult.busca ? 'miniBusca' : 'mini') : (ult.busca ? 'busca' : 'padrao')];
let F = { ...forma() }, cur = [.03, .16, .42], cA = [.26, .55, 1], cB = [.35, .25, 1], vol = 0, fase = 0, ant = 0, vez = 0, quadros = 0;
function trocarForma(extra) { F = { ...forma(), ...extra }; medir(); } // troca na hora, sem deslizar de uma forma para a outra

// Sorteio com semente fixa: o núcleo nasce sempre igual
let semente = 7;
const R = () => (semente = (semente * 16807) % 2147483647) / 2147483647;

const cv = document.querySelector('#c'), g = cv.getContext('webgl', { alpha: true, antialias: true });

// ---- Programas da placa de vídeo. VS move os pontos e as linhas; FT pinta o brilho, o anel de voz e a onda ----
const VS=`attribute vec4 p;uniform float t,a,v,esc,px,q,rk,tt,ins,fal;uniform vec2 asp,off;varying float b,mx;
mat3 ry(float x){float c=cos(x),s=sin(x);return mat3(c,0,-s,0,1,0,s,0,c);}mat3 rx(float x){float c=cos(x),s=sin(x);return mat3(1,0,0,0,c,s,0,-s,c);}
float eru(vec3 k){float s=0.;for(int i=0;i<4;i++){float j=float(i),c=tt*(.42+j*.07)+j*2.7,n=floor(c);vec3 d=normalize(vec3(sin(n*12.9+j*4.1),cos(n*7.7+j*9.2),sin(n*3.3+j*5.7)+.01));s+=pow(max(0.,dot(normalize(k),d)),26.)*pow(sin(fract(c)*3.14159),2.);}return s*max(0.,ins-.55);}
float tor(vec3 k){return sin(k.x*1.9+tt*.83)*sin(k.y*2.3-tt*.61+1.)+.6*sin(k.z*3.1+tt*1.27+k.x*2.)*sin(k.y*1.7+tt*.47)+.35*sin(k.x*7.3-tt*2.1)*sin(k.z*6.1+tt*1.7+k.y*5.);}
void main(){vec3 k=p.xyz;b=1.;float z=1.;
 if(q>4.5){float vi=fract(p.w+tt*(.05+.09*fract(p.w*7.3)));float ja=smoothstep(-.1,.75,tor(k*1.2));k*=.56+vi*(.26+.62*fract(p.w*3.7))*(.55+ja*.75);k+=vec3(sin(vi*5.+p.w*60.),cos(vi*4.+p.w*31.),sin(vi*6.))*.05*vi;k=ry(tt*.2+vi*1.1)*k;b=2.3*pow(sin(vi*3.14159),.7)*(1.-vi*.75)*min(1.,ins*1.6)*(.3+ja)*(.65+.35*sin(tt*9.+p.w*50.));mx=clamp(.5+k.y*.6,0.,1.);k*=esc;z=2.6/(3.-k.z);}
 else if(q>3.5){k*=esc;b=.42;mx=.6;}else{float o=sin(k.x*4.+t*1.4)*sin(k.y*3.6-t*1.1)*sin(k.z*4.2+t);
 if(q<.5){float w=tor(k);float er=eru(k);k*=1.+o*(a*.2+v*.22)+w*.115*min(ins,2.1)+er*.55;k+=sin(vec3(tt*31.+k.y*19.,tt*27.+k.z*23.,tt*35.+k.x*17.))*.012*max(0.,ins-.6);k=rx(.42+.12*ins*sin(tt*.37))*ry(t*.22)*k;b=(.1+.32*smoothstep(-.2,.9,k.z)+v*.16)*(1.+min(ins,1.5)*.75*w)+er*.55;}
 else{k+=vec3(sin(k.y*4.+t),sin(k.z*4.-t*.8),sin(k.x*4.+t*1.1))*(.02+a*.1);k*=1.+v*.14*sin(length(k)*7.-t*5.);float pu=smoothstep(.4,1.,sin(k.y*5.-t*3.5+k.x*4.));k*=1.+tor(k*1.3)*.1*min(ins,2.)+eru(k)*.5;float va=step(.7-.16*min(ins,2.),p.w)*pow(max(0.,sin(tt*(.35+p.w*.5)+p.w*97.)),2.5)*min(1.9,ins*1.25);k*=1.+va*(.45+.75*fract(p.w*13.))/max(.55,length(k));k*=min(1.,1.62/length(k)); // limite pra nao invadir os paineis. vazamento: o ponto atravessa a malha e estica o fio
 k=ry(-t*.26)*rx(.3)*k;b=q>1.5?.2+pu*.6+v*.2:.95+pu*1.3;b*=.4+.7*clamp((k.z+1.)*.6,0.,1.2);b*=1.+va*.7;}
 mx=clamp(.5+k.y*.6+k.x*.3,0.,1.);k*=esc*rk;z=2.6/(3.-k.z);}
 if(q<3.5)k.x+=fal*esc*.2*step(.35,sin(k.y/esc*17.+floor(tt*24.)*2.3))*sign(sin(floor(tt*24.)*5.1)); // falha: fatias que escorregam por um instante
 gl_Position=vec4(k.xy*z*asp+off,0.,1.);gl_PointSize=px*z;}`;
const FS=`precision mediump float;varying float b,mx;uniform vec3 A,B;uniform float l,li;void main(){float h=li>.5?.85:smoothstep(.5,0.,length(gl_PointCoord-.5));vec3 c=mix(mix(B,A,mx),vec3(1.),h*h*.14*b);float x=h*h*b*l;gl_FragColor=vec4(c*x,x*.6);}`;
const FT=`precision highp float;uniform float t,a,v,l,br,an,al,esc,tt,ins,fal,onda;uniform vec2 asp,off,tam;uniform vec3 A,B;
float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 u=(gl_FragCoord.xy/tam*2.-1.-off)/asp/esc;float d=length(u),q=atan(u.y,u.x);vec2 c=vec2(cos(q),sin(q));vec3 cor=mix(B,A,clamp(.5+u.y*.8+u.x*.3,0.,1.)),o=vec3(0.);
 float R=br*(1.+v*.32+.03*sin(t*2.)+ins*(n(c*1.3+tt*.8)-.5)*.75),f=smoothstep(R*1.35,R*.4,d);o+=cor*f*f*.62+mix(cor,vec3(1.),.4)*exp(-d*d/(R*R)*4.6)*.4+cor*exp(-d/R*1.8)*.17;
 if(al>.01)for(int i=0;i<6;i++){float k=float(i),w=(n(c*(2.2+k*.5)+vec2(t*1.1+k*2.3,-t*.8))-.5)*(.05+a*.36+v*.4)*(1.-k*.1)+sin(q*(9.+k*4.)+t*(3.+k))*v*.035+ins*((n(c*1.1+vec2(tt*.55+k*.35,-tt*.4))-.5)*(.2+.075*k*clamp(ins-.6,0.,.72))+(n(c*5.+vec2(-tt*1.9,k*4.+tt))-.5)*.085)+fal*(h(vec2(floor(q*7.),floor(tt*24.)+k))-.5)*.16,D=abs(d-an-w),pi=mix(1.,.25+1.35*n(c*2.6+vec2(tt*1.6+k*5.,-tt*1.1)),min(1.,ins))*mix(1.,smoothstep(.3,.55,n(c*1.7+vec2(k*8.-tt*.9,tt*.7))),clamp((ins-.7)*.8,0.,.9));o+=mix(A,B,k*.2)*(exp(-D*170.)*.85+exp(-D*22.)*.11)*al*pi;}
 if(onda<1.){float D=abs(d-onda*3.4-(n(c*3.+tt)-.5)*.14);o+=(mix(cor,vec3(1.),.35)*exp(-D*34.)+cor*exp(-D*6.)*.35)*(1.-onda)*1.5+cor*exp(-d*1.6)*pow(1.-onda,4.)*1.3;}
 o*=l;gl_FragColor=vec4(o,min(1.,max(o.r,max(o.g,o.b)))*.7);}`;

// ---- Formas: malha da esfera, rede neural (300 pontos ligados aos vizinhos), círculo dos arcos e faíscas ----
const malha=()=>{const o=[],N=30,M=18,p=(i,j)=>{const a=i/N*6.2832,b=j/M*3.14159;return[Math.cos(a)*Math.sin(b),Math.cos(b),Math.sin(a)*Math.sin(b),1]};for(let i=0;i<N;i++)for(let j=0;j<M;j++){o.push(...p(i,j),...p(i,j+1));if(j)o.push(...p(i,j),...p(i+1,j));o.push(...p(i,j),...p(i+1,j+1))}return o},circ=()=>{const o=[];for(let i=0;i<=260;i++){const f=i/260*6.2832;o.push(Math.cos(f),Math.sin(f),0,0)}return o};
const N = [], fios = [];
while (N.length < 300) { const a = [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], d = Math.hypot(...a); if (d < 1 && d > .38) N.push(a); }
const sem = N.map(() => R());
for (let i = 0; i < 300; i++) for (let j = i + 1; j < 300; j++) if (Math.hypot(N[i][0] - N[j][0], N[i][1] - N[j][1], N[i][2] - N[j][2]) < .3) fios.push(...N[i], sem[i], ...N[j], sem[j]);
const faiscas = [];
for (let i = 0; i < 1100; i++) { const y = R() * 2 - 1, k = Math.sqrt(1 - y * y), f = R() * 6.2832; faiscas.push(Math.cos(f) * k, y, Math.sin(f) * k, R()); }

function programa(vs, fs, nomes) {
  const P = g.createProgram(), U = { P };
  for (const [tipo, texto] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) {
    const o = g.createShader(tipo);
    g.shaderSource(o, texto); g.compileShader(o);
    if (!g.getShaderParameter(o, g.COMPILE_STATUS)) console.error('Núcleo: ' + g.getShaderInfoLog(o));
    g.attachShader(P, o);
  }
  g.bindAttribLocation(P, 0, 'p'); g.linkProgram(P);
  for (const n of nomes) U[n] = g.getUniformLocation(P, n);
  return U;
}
function guardar(d) {
  const b = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array(d), g.STATIC_DRAW);
  return { b, n: d.length / 4 };
}
let B, V, T, glOk = false;
// Manda tudo para a placa. Roda ao abrir e de novo se o driver de vídeo reiniciar.
function preparar() {
  B = { tela: guardar([-1, -1, 0, 0, 3, -1, 0, 0, -1, 3, 0, 0]), malha: guardar(malha()), fios: guardar(fios), nos: guardar(N.flatMap((p, i) => [...p, sem[i]])), circ: guardar(circ()), faiscas: guardar(faiscas) };
  V = programa(VS, FS, ['t', 'a', 'v', 'esc', 'px', 'q', 'rk', 'asp', 'off', 'A', 'B', 'l', 'li', 'tt', 'ins', 'fal']);
  T = programa('attribute vec4 p;void main(){gl_Position=vec4(p.xy,0.,1.);}', FT, ['t', 'a', 'v', 'l', 'br', 'an', 'al', 'esc', 'asp', 'off', 'tam', 'A', 'B', 'tt', 'ins', 'fal', 'onda']);
  g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.enableVertexAttribArray(0); g.clearColor(0, 0, 0, 0);
  glOk = true;
}
if (g) preparar(); else console.error('Núcleo: WebGL indisponível');
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); glOk = false; });
cv.addEventListener('webglcontextrestored', preparar);

let cr = { left: 0, top: 0, width: 0, height: 0 };
function medir() {
  cr = cv.getBoundingClientRect();
  const q = Math.min(devicePixelRatio || 1, ult.leve ? .75 : 1.5), // modo leve: um quarto dos pontos
     w = Math.round(cr.width * q), h = Math.round(cr.height * q);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
}
new ResizeObserver(medir).observe(cv);
addEventListener('resize', medir);

// ---- Instabilidade: pulso duplo com intervalo irregular e falhas curtas, sorteadas ----
const INST = { dormindo: .45, ouvindo: .8, pensando: 1.35, preparando: 1.35, falando: 1, confirmar: .55, mudo: .12 };
let ins = .3, bat = 0, prox = .6, choque = 0, falha = 0, proxF = 4, pulso = 0, onda = 1;
function viver(dt) {
  ins += (INST[ult.estado] * ult.dose / .6 * .62 * (ult.bruto ? 1.3 : 1) - ins) * Math.min(1, dt * 2.5);
  if (calmo) ins = Math.min(ins, .15);
  bat += dt;
  if (bat > prox) { bat = 0; prox = (['pensando', 'preparando'].includes(ult.estado) ? .62 : ult.estado === 'dormindo' ? 2 : 1.15) * (.8 + Math.random() * .5) / (1 + Math.max(0, ins - .6) * .35); }
  const go = (x, l) => Math.exp(-x * x / l), alvoP = go(bat - .09, .004) + .55 * go(bat - .31, .006);
  pulso += (alvoP - pulso) * Math.min(1, dt * 22);
  proxF -= dt;
  if (proxF < 0) { falha = 1; proxF = (2.2 + Math.random() * 4.5) / Math.max(.25, ins * 1.6); }
  falha = Math.max(0, falha - dt * 5.5);
  choque -= dt;
  if (choque > 0) falha = 1;
  onda = Math.min(1, onda + dt * 1.05);
}
// Onda de choque da troca de modo
function chocar(forte) { onda = 0; pulso = forte ? 2.2 : 1; choque = forte ? .75 : .25; }

// Volume da fala: o de verdade, quando há voz. Sem ela, um inventado, para o texto não aparecer com o núcleo parado.
function volume(ms) {
  if (ult.voz !== null) return ult.voz;
  if (ult.estado === 'falando') return Math.max(0, .42 + .4 * Math.sin(ms / 95) * Math.sin(ms / 310) + .22 * Math.sin(ms / 47));
  if (ult.estado === 'ouvindo') return .12 + .12 * Math.max(0, Math.sin(ms / 240) * Math.sin(ms / 900));
  return 0;
}

const mist = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
function quadro(ms) {
  requestAnimationFrame(quadro);
  if (ms < vez - 1) return;                       // limite de 60 por segundo, ou 30 no modo leve
  vez = Math.max(vez + 1000 / (ult.leve ? 30 : 60), ms);
  const dt = Math.min(.05, (ms - ant) / 1000);
  ant = ms;
  document.body.dataset.quadros = ++quadros;      // lido pelo teste: escondido, precisa ficar parado
  const { busca } = ult, mini = ult.mini || ult.canto, s = ES[ult.estado], cores = CORES[ult.bruto ? 'bruto' : 'normal'], alvoF = forma();
  const f = 1 - Math.pow(.02, dt), rap = mini ? 2.8 : 1, fl = 1 - Math.pow(.006, dt * rap);
  cur = mist(cur, s.slice(0, 3), f); cA = mist(cA, s[3] || cores[0], f); cB = mist(cB, s[4] || cores[1], f);
  for (const k in F) F[k] += (alvoF[k] - F[k]) * fl;
  vol += (volume(ms) - vol) * Math.min(1, dt * 13);
  fase += dt * cur[1] * (calmo ? .25 : 1.6);
  viver(dt);
  const cw = cr.width, ch = cr.height, W = cv.width, H = cv.height;
  if (!cw || !ch) return;
  const S = mini ? Math.min(cw, ch) / 2 : Math.min(ch / 2, busca ? 1e9 : Math.max(190, (cw - (cw > 820 ? 640 : 0)) / 1.7)); // raio do núcleo, em pixels
  desenharIcones(ms, dt, cr.left + cw / 2, cr.top + ch * F.y, S, rap, cr.top, ch);
  if (!glOk) return;

  const px = 2 * S / cw, py = 2 * S / ch;
  // tremor: desloca o centro um pouco, sem ritmo certo
  const ox = ins * .007 * Math.sin(ms / 410) * Math.sin(ms / 1130) + Math.max(0, ins - .7) * .0035 * Math.sin(ms / 23) * Math.sin(ms / 310);
  const oy = 1 - 2 * F.y + ins * .009 * Math.sin(ms / 530 + 1) * Math.sin(ms / 970);
  const luz = cur[2] * (1 + Math.min(ins, 1.8) * pulso * .4 + Math.min(ins, 1.6) * .12 * Math.sin(ms / 61) * Math.sin(ms / 233));
  const usa = (b) => { g.bindBuffer(g.ARRAY_BUFFER, b.b); g.vertexAttribPointer(0, 4, g.FLOAT, false, 0, 0); };
  const geral = (U) => {
    g.useProgram(U.P);
    g.uniform1f(U.t, fase); g.uniform1f(U.a, cur[0]); g.uniform1f(U.v, vol + pulso * .1 * ins);
    g.uniform1f(U.esc, F.k * (1 + pulso * .13 * Math.min(ins, 1.7) + .012 * ins * Math.sin(ms / 730)));
    g.uniform1f(U.tt, ms / 1000 % 5000); g.uniform1f(U.ins, ins); g.uniform1f(U.fal, calmo ? 0 : falha * Math.min(1, ins * 1.2));
    g.uniform2f(U.asp, px, py); g.uniform2f(U.off, ox, oy); g.uniform3f(U.A, ...cA); g.uniform3f(U.B, ...cB);
  };
  g.viewport(0, 0, W, H); g.clear(g.COLOR_BUFFER_BIT);

  // 1. brilho, anel de voz e onda de choque
  geral(T);
  g.uniform1f(T.l, luz); g.uniform1f(T.br, .3); g.uniform1f(T.onda, calmo ? 1 : onda);
  g.uniform1f(T.an, F.an); g.uniform1f(T.al, F.al); g.uniform2f(T.tam, W, H);
  usa(B.tela); g.drawArrays(g.TRIANGLES, 0, 3);

  // 2. malha, fios, pontos da rede e faíscas
  geral(V);
  g.uniform1f(V.px, Math.max(2.4, 2 * S / cw * W * F.k / 62));
  for (const [b, q, li, rk] of [[B.malha, 0, 1, .62], [B.fios, 2, 1, .57], [B.nos, 1, 0, .57], [B.faiscas, 5, 0, 1]]) {
    g.uniform1f(V.q, q); g.uniform1f(V.li, li); g.uniform1f(V.rk, rk); g.uniform1f(V.l, luz * (mini && !busca && q === 0 ? .5 : 1));
    usa(b); g.drawArrays(li ? g.LINES : g.POINTS, 0, b.n);
  }

  // 3. arcos dos aplicativos
  if (F.arc > .02) {
    g.uniform1f(V.q, 4); g.uniform1f(V.li, 1); usa(B.circ);
    ARCO.forEach((r, i) => { const e = Math.max(0, Math.min(1, F.arc * 1.7 - i * .3)); g.uniform1f(V.esc, r * (.7 + .3 * e)); g.uniform1f(V.l, e); g.drawArrays(g.LINE_STRIP, 0, 261); });
  }
}
