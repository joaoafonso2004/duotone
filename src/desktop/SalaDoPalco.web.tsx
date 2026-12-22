import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { lerCelulasDaCapa } from '../lib/celulasDaCapa';
import {
  alvoDaPancada, caixaDaSeda, FUNDO_DA_PANCADA, MEIA_FITA, TORCAO_DA_PANCADA, estudioDaLuz, FPS_DA_SALA, fpsDaSala, luzDaSala, medirFotograma,
  novaPancada, novoRitmo, PALETA_NEUTRA, PASSO_DA_COR, paletaDaSala, paraOShader, passoDaPancada, passoNoTempo, refrescosPorDesenho,
  tamanhoDaSala, type PaletaDaSala,
} from '../lib/salaDoPalco';
import { usePlayer } from '../state/player';
import { useSalaDoPalco } from '../state/salaDoPalco';
import { useTheme } from '../state/theme';
import { styles } from './estilos.web';
import { ouvirAVista, semNinguemAVer } from './aVista.web';
import { largarCaptura, pedirCaptura, type Captura } from './glitch/beat.web';
import { capaDaFaixa, marcar } from './ui.web';

/**
 * A sala do Palco (8/12, a Home do PC, `docs/home-pc-palco-maquete.html`): o fundo
 * vivo da Home, com as cores do que toca. Desde 19/12 é a Seda com o Cetim
 * (`docs/home-fundo-seda-maquete.html`, o João: "faz o cetim"): uma fita larga de
 * metal acetinado que ondula devagar, desenhada em 3D (raymarching). O brilho é largo e
 * macio, sem pontos de luz (os reflexos de estúdio de antes faziam "manchas brancas").
 * Passar o rato por uma capa pinta-a com essa (`useSalaDoPalco`). A seda não segue o rato
 * (19/12, o João: "reage ao rato (nao quero)"): a luz anda sempre sozinha. Ao rolar escurece.
 *
 * **A batida** (o João: "tenha a batida da música que está a tocar de momento, se não
 * houver música a tocar não tem a batida"): desde 20/12 com o algoritmo da capa do Now
 * Playing ("o mesmo algoritmo do currently playing... só que para efeitos diferentes").
 * A cada fotograma lê-se do detetor do PC (`glitch/beat.web.ts`, no som do motor) o que a
 * capa lê: a batida e os graves. A pancada funda as pregas e torce a fita; nunca muda o
 * brilho, e segue a batida por uma mola (`passoDaPancada`), sem saltar de um fotograma para
 * o outro. **Só o bombo** (21/12, o João: "eu so queria que reagisse ao bass, tem musicas
 * que ele só treme e parece que nem ta on beat"): o cetim dos pratos, a respiração do
 * volume, o passo do andamento e o balanço da voz, que tinham entrado nessa manhã
 * (`docs/seda-reacoes-maquete.html`), saíram, e o arrepio dos agudos também. Antes de 20/12
 * eram ondas que só chegavam ao meio do ecrã um segundo depois do bombo. Sem música a tocar, parada ou com
 * o Reduce Motion, não há pancada. Fora da casca do Tauri (sem o som do motor) também
 * não: pedir o som de outra forma abria a escolha de partilhar o ecrã.
 *
 * **O custo**: zero pedidos (a cor sai das células da capa que já está no ecrã,
 * `lerCelulasDaCapa`). Desde 19/12 (o João: "60 fps", "menos serrilhado" e "que nao esteja
 * a trabalhar quando fora do Home page") o shader desenha nos píxeis do ecrã, até ~1920×1080
 * (`tamanhoDaSala`), a 60 fps, e custa o mesmo que o de antes com música (3/4 da janela
 * esticada, 60 fps): os píxeis do fundo não procuram a fita e cada passo é maior. Numa placa
 * que não aguente, a tela desce aos degraus (`medirFotograma`). Sem foco na janela, 30 fps;
 * com a Home rolada, 60 na mesma (21/12). Com música a tocar, o detetor do PC (um
 * relógio de 5 ms). Só com a Home (ou o Discover) à frente: com a janela escondida não
 * desenha e larga o detetor; ao sair fica parada no último fotograma enquanto se apaga, e
 * depois a tela descansa sem fotogramas nem detetor. Ao voltar reutiliza o programa
 * WebGL e retoma a luz no mesmo ponto. Com "Background: Still" (`parada` da store) ou o Reduce Motion
 * do Windows é uma imagem parada que só se redesenha quando a cor ou o tamanho mudam.
 * O compositor escurece a imagem e o degradê, mesmo antes de haver WebGL.
 *
 * **Ao voltar** (10/12, o João: voltar do Now Playing para o Discover deixava o fundo
 * preto uns segundos): o degradê está sempre por baixo, e o desenho só aparece, a
 * esbater, depois do primeiro fotograma. Os shaders compilam sem prender a página
 * (`KHR_parallel_shader_compile`, quando há), e a cor começa na última que se desenhou,
 * em vez de vir do cinzento.
 *
 * `onde`: `janela` (com "Now Playing colour: Whole window", o de origem) enche a janela
 * por baixo da lateral e do leitor; `pagina` fica só atrás da Home (ou do Discover).
 *
 * **Na app toda** (21/12, a B de `docs/seda-app-toda-maquete.html`): na janela, a mesma
 * tela fica por trás de todas as páginas menos do Social (`sedaNaJanela`), e não recomeça
 * ao mudar de página. `veu` é o da página (`veuDaPagina`): mudar de página desliza-o, e onde
 * vem `null` (a Home, o Discover) manda o da loja, que o rolar escreve. `capa` pinta-a com
 * outra imagem que não a da música (a foto de um artista, na página dele).
 */
export const VS_DA_SEDA = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
// O Cetim da maquete aprovada (s1), em WebGL 1, desde 19/12 mais liso e sem o rato
// (`docs/seda-bordas-maquete.html`). Tudo no referencial da fita: a posição e a inclinação,
// que são rígidas, saem do raio uma vez só. A pancada chega já feita (uPancada); a rotação do
// estúdio com a luz (uEstudio) e a caixa que envolve a fita (uCaixa) também: contas de
// `lib/salaDoPalco.ts`.
export const FS_DA_SEDA = `precision highp float;
uniform vec2 uRes;uniform float uT;uniform vec3 uC1,uC2,uC3,uTint,uCaixa;uniform mat3 uEstudio;
uniform float uPancada;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float q2(float x){return x*x;}
float h11(float x){return fract(sin(x*127.1+.17)*43758.5453);}
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n11(float x){float i=floor(x),f=fract(x);return mix(h11(i),h11(i+1.),f*f*(3.-2.*f));}
vec3 fres(vec3 F0,float c){return F0+(1.-F0)*pow(1.-clamp(c,0.,1.),5.);}
vec3 metal(){return mix(vec3(.93),uTint,.55);}
vec3 luzAtras(vec2 uv){
  float asp=uRes.x/uRes.y;vec2 p=uv*vec2(asp,1.);float t=uT;
  vec2 a=vec2(asp*.74+.2*sin(t*.11),.8+.07*cos(t*.15)),b=vec2(asp*.44+.26*cos(t*.09),.6+.1*sin(t*.13));
  vec3 c=uC1*1.4*exp(-dot(p-a,p-a)*2.4)+uC3*.8*exp(-dot(p-b,p-b)*3.2)+uC2*.3;
  return c*smoothstep(-.15,.75,uv.y);
}
vec3 acabar(vec3 c,vec2 fc){
  c=max(c,0.);c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
  c=pow(c,vec3(.4545));
  return c+(h21(fc+fract(uT*7.))-.5)/255.;
}
float caixa3(vec3 q,vec3 b){vec3 d=abs(q)-b;return length(max(d,0.))+min(max(d.x,max(d.y,d.z)),0.);}
// O passo da marcha: a distância dobrada cresce no máximo 1,52 por unidade (medido em 400
// mil pontos; 1,33 perto da fita), por isso andar 0,6 da distância nunca atravessa a fita.
// Com a pancada no teto (PANCADA_MAXIMA), 1,47 perto da fita (20/12).
// Até 19/12 era 0,4 (o pior caso do Jacobiano), com mais 50 % de passos.
const float ESC=.6;const float LW=.62;
// A pancada (b) funda as pregas que a fita já tem e torce-a um pouco mais, em todo o lado
// ao mesmo tempo. Só a forma: a cor não a vê. É a única reação: só o bombo (21/12).
vec3 dobrar(vec3 p){
  float t=uT*.2,b=uPancada;
  p.y-=.22*sin(p.x*.7+t);
  p.z-=(.35+${FUNDO_DA_PANCADA.toFixed(4)}*b)*cos(p.x*.5-t*.8);
  p.yz*=rot(p.x*.5+t*1.1+.6+${TORCAO_DA_PANCADA.toFixed(4)}*b*sin(p.x*.6-t*.7));
  p.z-=.045*sin(p.y*5.+p.x*1.1-uT*.9);
  return p;
}
float mapa(vec3 p){return caixa3(dobrar(p),vec3(${MEIA_FITA.toFixed(1)},LW,.01))*ESC;}
// A borda na cor viva da capa, que só muda de brilho com o ângulo (19/12, o João escolheu
// a "B · Só a viva"; antes era um arco-íris). A faixa nunca mais fina do que um píxel (px):
// mais fina, aparecia e sumia aos bocados.
vec3 aresta(vec3 c,vec3 n,vec3 rd,vec3 q,float px){
  float brilho=.75+.45*(.5+.5*cos(6.2832*(dot(n,-rd)*1.3+q.x*.08)));
  float w=max(.016,1.5*px);
  return mix(c,mix(uC1*brilho,vec3(1.),.18),smoothstep(LW-.004-w,LW-.004,abs(q.y))*.3);
}
vec3 estudio(vec3 r){
  r=uEstudio*r;
  float az=atan(r.x,r.z),el=asin(clamp(r.y,-1.,1.));
  vec3 c=vec3(.006)+uC2*.25*smoothstep(.1,-.9,el);
  c+=mix(vec3(.8),uTint,.3)*.5*exp(-q2((az-.55)/.5)-q2((el-.25)/.65));
  c+=uC1*1.15*exp(-q2((az+.8)/.45)-q2((el-.05)/.75));
  c+=vec3(.18)*smoothstep(.5,1.3,el);
  c+=uC3*.3*exp(-q2((abs(az)-2.7)/.55));
  return c;
}
// pw: o tamanho de um píxel da tela, em unidades da cena, onde está o ponto.
vec3 cor(vec3 p,vec3 rd,vec3 n,float pw){
  vec3 q=dobrar(p),r=reflect(rd,n);
  vec3 B=normalize(cross(n,normalize(vec3(1.,0.,0.)-n*n.x)));
  vec3 s=vec3(0.);float W=0.;
  for(int i=-4;i<=4;i++){float f=float(i)/4.;float w=exp(-f*f*2.);s+=estudio(normalize(r+B*f*.6))*w;W+=w;}
  s/=W;
  bool frente=q.z>0.;
  float ndv=dot(-rd,n);
  vec3 F0=frente?metal():vec3(.07,.075,.085)+uTint*.03;
  vec3 c=s*fres(F0,ndv)*(frente?1.:1.4)+(frente?vec3(0.):uC2*.05);
  // O escovado: visto de lado, um píxel cobre mais da fita, e o risco esbate-se antes de cintilar.
  float px=pw/max(abs(ndv),.12);
  c*=.965+(n11(q.y*80.+floor(q.x*1.5)*11.)-.5)*.07*(1.-smoothstep(.3,.6,80.*px));
  return aresta(c,n,rd,q,px);
}
vec3 nrm(vec3 p){vec2 e=vec2(.001,-.001);return normalize(e.xyy*mapa(p+e.xyy)+e.yyx*mapa(p+e.yyx)+e.yxy*mapa(p+e.yxy)+e.xxx*mapa(p+e.xxx));}
void main(){
  vec2 fc=gl_FragCoord.xy,uv=fc/uRes;
  vec3 col=luzAtras(uv)*.035;
  vec3 ro=vec3(-1.95,-.6,7.7),rd=normalize(vec3((fc-.5*uRes)/uRes.y,-1.9));
  ro.xy*=rot(-.42);rd.xy*=rot(-.42);
  // Os píxeis do fundo não procuram a fita: só o raio que entra na caixa à volta dela.
  vec3 inv=1./(rd+vec3(1e-7));
  vec3 ta=(-uCaixa-ro)*inv,tb=(uCaixa-ro)*inv,t0=min(ta,tb),t1=max(ta,tb);
  float tE=max(max(t0.x,t0.y),t0.z),tS=min(min(t1.x,t1.y),t1.z);
  if(tE<tS){
    float px=ESC/(uRes.y*1.9);
    float t=tE,md=1e9,mt=0.,ml=1e9,tl=0.;bool bateu=false;
    for(int i=0;i<110;i++){
      float d=mapa(ro+rd*t);
      if(d<.3*px*t){bateu=true;break;}
      // O mais perto de cada passagem pela fita: o raio que roça uma aresta e segue.
      if(d<ml){ml=d;tl=t;}else{if(ml<md){md=ml;mt=tl;}ml=1e9;}
      t+=d;
      if(t>tS)break;
    }
    if(!bateu&&ml<md){md=ml;mt=tl;}
    if(bateu){vec3 p=ro+rd*t;col=cor(p,rd,nrm(p),px*t/ESC);}
    // A aresta que o raio roçou suaviza-se por cima do que está atrás: o fundo ou, onde a
    // fita torcida passa à frente de si própria, a própria fita (até 19/12 ficava aos degraus).
    float cob=bateu&&t-mt<.06?0.:1.-smoothstep(0.,px*mt,md);
    if(cob>0.){vec3 p=ro+rd*mt;col=mix(col,cor(p,rd,nrm(p),px*mt/ESC),cob);}
  }
  col*=smoothstep(-.05,.42,uv.y);
  gl_FragColor=vec4(acabar(col,fc),1.);
}`;

const UNIFORMES = ['uRes', 'uT', 'uC1', 'uC2', 'uC3', 'uTint', 'uCaixa', 'uEstudio', 'uPancada'] as const;
type Uniformes = Record<(typeof UNIFORMES)[number], WebGLUniformLocation | null>;

/**
 * Manda compilar e ligar, sem perguntar se correu bem: perguntar prende a página até a
 * placa acabar (no Windows, o ANGLE pode levar segundos com este shader).
 */
function comecar(gl: WebGLRenderingContext): WebGLProgram | null {
  const compilar = (tipo: number, src: string) => {
    const s = gl.createShader(tipo);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const v = compilar(gl.VERTEX_SHADER, VS_DA_SEDA);
  const f = compilar(gl.FRAGMENT_SHADER, FS_DA_SEDA);
  const prog = gl.createProgram();
  if (!v || !f || !prog) return null;
  gl.attachShader(prog, v);
  gl.attachShader(prog, f);
  gl.linkProgram(prog);
  return prog;
}

/** Com o programa pronto: um falhado (os shaders não compilaram) dá null. */
function montar(gl: WebGLRenderingContext, prog: WebGLProgram): Uniformes | null {
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  // Um triângulo que cobre o ecrã todo.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = {} as Uniformes;
  for (const k of UNIFORMES) u[k] = gl.getUniformLocation(prog, k);
  return u;
}

/** As paletas já lidas, por capa: ir de capa em capa e voltar não lê outra vez. */
const PALETAS = new Map<string, PaletaDaSala>();
export async function paletaDe(uri: string): Promise<PaletaDaSala | null> {
  const ja = PALETAS.get(uri);
  if (ja) return ja;
  const p = paletaDaSala(await lerCelulasDaCapa(uri));
  // Uma falha (a capa que não respondeu) não fica guardada: a próxima tenta outra vez.
  if (p) {
    PALETAS.set(uri, p);
    if (PALETAS.size > 80) PALETAS.delete(PALETAS.keys().next().value!);
  }
  return p;
}

const menosMovimento = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

const rgb = (c: { r: number; g: number; b: number }, a = 1) => `rgba(${c.r},${c.g},${c.b},${a})`;

/** O aço da app (`STEEL`, #E9EAEE): a tinta do metal com o acento "Steel". */
const ACO = [233 / 255, 234 / 255, 238 / 255];
/** A tinta do metal: a cor do acento ("Follow the cover" dá a da capa), ou o aço. */
function tintaDoAcento(): number[] {
  const m = /^#?([0-9a-f]{6})$/i.exec(useTheme.getState().theme.color ?? '');
  if (!m) return ACO;
  const n = parseInt(m[1]!, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** O som do motor do Tauri, de onde o detetor ouve os bombos sem pedir nada a ninguém. */
const comSomDoMotor = () => typeof (window as any).__duotoneMotor?.fluxoDoSom === 'function';

/** A cor do último fotograma (as nove componentes): a sala que volta começa nela. */
let ultimaCor: number[] | null = null;

type LugarDaSala = 'janela' | 'pagina';
type TelaDaSala = {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  programa: WebGLProgram;
  paralelo: { COMPLETION_STATUS_KHR: number } | null;
  uniformes: Uniformes | null;
  paleta: number[];
  tempo: number;
  ritmo: ReturnType<typeof novoRitmo>;
};

// Uma tela em repouso por local. Janela e página podem coexistir durante uma saída.
const telasEmRepouso = new Map<LugarDaSala, TelaDaSala>();

function criarTela(alvo: number[]): TelaDaSala | null {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('data-espera', '');
  const gl = canvas.getContext('webgl', {
    antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false,
  });
  if (!gl) return null;
  const programa = comecar(gl);
  if (!programa) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return null; }
  const paralelo = gl.getExtension('KHR_parallel_shader_compile') as TelaDaSala['paralelo'];
  return { canvas, gl, programa, paralelo, uniformes: null, paleta: [...(ultimaCor ?? alvo)], tempo: 20, ritmo: novoRitmo() };
}

function animarTela(tela: TelaDaSala, alvo: React.RefObject<number[]>): () => void {
  const { canvas, gl, programa, paralelo, paleta: pal, ritmo } = tela;
  let u = tela.uniformes;
  const retoma = u !== null;
  let desenhou = false;
  let visivel = !canvas.hasAttribute('data-espera');
  const reduzido = menosMovimento();
  const estaParada = () => reduzido || useSalaDoPalco.getState().parada;
  let parado = estaParada();
  const tinta = tintaDoAcento();
  let ultimo = 0;
  let precisa = true;
  let raf = 0;
  const pancada = novaPancada();
  let captura: Captura | null = null;
  const largar = () => { if (captura) { largarCaptura(captura); captura = null; } };
  let periodo = 1000 / 60;
  let ultimoRaf = 0;
  let dpr = 0;
  let mudouTamanho = true;
  const medir = () => {
    mudouTamanho = false;
    dpr = window.devicePixelRatio || 1;
    const { w, h } = tamanhoDaSala(canvas.clientWidth, canvas.clientHeight, dpr, ritmo.escala);
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
    precisa = true;
  };
  const vigia = new ResizeObserver(() => { mudouTamanho = true; });
  vigia.observe(canvas);
  const pararCiclo = () => {
    cancelAnimationFrame(raf);
    raf = ultimo = ultimoRaf = 0;
    largar();
  };
  const perdido = () => {
    pararCiclo();
    tela.uniformes = null;
    canvas.remove();
  };
  canvas.addEventListener('webglcontextlost', perdido);

  const mostrar = () => { canvas.removeAttribute('data-espera'); visivel = true; };
  const laco = (agora: number) => {
    raf = requestAnimationFrame(laco);
    if (ultimoRaf && agora - ultimoRaf > 2) periodo = Math.min(periodo + 0.01, agora - ultimoRaf);
    ultimoRaf = agora;
    if (desenhou && !visivel) mostrar();
    if (mudouTamanho || (window.devicePixelRatio || 1) !== dpr) medir();
    if (!u) {
      // Em frio, o degradê continua enquanto a placa compila.
      if (paralelo && !gl.getProgramParameter(programa, paralelo.COMPLETION_STATUS_KHR)) return;
      u = tela.uniformes = montar(gl, programa);
      if (!u) { perdido(); return; }
      // A resolução inicial pode coincidir com a do canvas criado pelo navegador.
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    const fps = fpsDaSala(document.hasFocus());
    if (ultimo && agora - ultimo < (refrescosPorDesenho(periodo, fps) - 0.5) * periodo) return;
    const dt = ultimo ? Math.min(0.1, (agora - ultimo) / 1000) : retoma ? 1 / fps : 0;
    // A placa a falhar o compasso (só a andar: parada não desenha a cada fotograma).
    if (ultimo && !parado && medirFotograma(ritmo, agora - ultimo, periodo, fps)) medir();
    ultimo = agora;
    const agoraParada = estaParada();
    // Ao parar, a pancada sai: uma imagem parada não fica com a seda presa a meio de uma.
    if (agoraParada !== parado) { parado = agoraParada; precisa = true; if (parado) { pancada.x = 0; pancada.v = 0; } }
    let mudou = false;
    const a = alvo.current;
    const passoCor = passoNoTempo(PASSO_DA_COR, dt || 1 / FPS_DA_SALA);
    for (let i = 0; i < 9; i++) {
      const d = a[i]! - pal[i]!;
      if (Math.abs(d) > 0.002) { pal[i] = pal[i]! + d * passoCor; mudou = true; } else pal[i] = a[i]!;
    }
    const ta = tintaDoAcento();
    for (let i = 0; i < 3; i++) {
      const d = ta[i]! - tinta[i]!;
      if (Math.abs(d) > 0.002) { tinta[i] = tinta[i]! + d * passoCor; mudou = true; } else tinta[i] = ta[i]!;
    }
    // A batida: a da música que toca, a andar e com o som do motor. Em pausa, a pancada
    // que ia acaba de assentar, e não vem outra.
    const querBatida = !parado && usePlayer.getState().isPlaying && comSomDoMotor();
    if (querBatida && !captura) captura = pedirCaptura();
    else if (!querBatida) largar();
    // Só o bombo (21/12): a batida do detetor (que só ouve abaixo dos 100 Hz) com a força
    // dos graves, como a capa do Now Playing, e com o peso dele ao pé dos outros (22/12).
    let batida = 0, graves = 0, peso = 1;
    if (captura) { batida = captura.batida(agora); graves = captura.nivel(); peso = captura.peso(); }
    const b = parado ? 0 : passoDaPancada(pancada, alvoDaPancada(batida, graves, peso), dt);

    // Parada: só se redesenha quando muda a cor ou o tamanho.
    if (parado && !mudou && !precisa) return;
    precisa = false;
    // Parada, a luz fica onde está (o tempo não anda).
    if (!parado) tela.tempo += dt;
    gl.uniform2f(u.uRes, canvas.width, canvas.height);
    gl.uniform1f(u.uT, tela.tempo);
    gl.uniformMatrix3fv(u.uEstudio, false, estudioDaLuz(luzDaSala(tela.tempo)));
    gl.uniform3fv(u.uCaixa, caixaDaSeda(b));
    gl.uniform3f(u.uC1, pal[0]!, pal[1]!, pal[2]!);
    gl.uniform3f(u.uC2, pal[3]!, pal[4]!, pal[5]!);
    gl.uniform3f(u.uC3, pal[6]!, pal[7]!, pal[8]!);
    gl.uniform3f(u.uTint, tinta[0]!, tinta[1]!, tinta[2]!);
    gl.uniform1f(u.uPancada, b);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    desenhou = true;
    ultimaCor = pal;
    if (retoma && !visivel) mostrar();
  };
  const visibilidade = () => {
    if (semNinguemAVer()) pararCiclo();
    else if (!raf && canvas.isConnected) raf = requestAnimationFrame(laco);
  };
  const deixarDeOuvir = ouvirAVista(visibilidade);
  visibilidade();
  return () => {
    pararCiclo();
    vigia.disconnect();
    deixarDeOuvir();
    canvas.removeEventListener('webglcontextlost', perdido);
  };
}

export function SalaDoPalco({ onde, aApagar = false, veu = null, capa = null }: {
  onde: LugarDaSala; aApagar?: boolean; veu?: number | null; capa?: string | null;
}) {
  const destino = useRef<HTMLDivElement | null>(null);
  const escurecimento = useRef<HTMLDivElement | null>(null);
  const ativarSeda = useRef<((ativa: boolean) => void) | null>(null);
  const atual = usePlayer((s) => s.current);
  const foco = useSalaDoPalco((s) => s.foco?.capa ?? null);
  const uri = foco ?? capa ?? (atual ? capaDaFaixa(atual) : null);
  const [paletaCss, setPaletaCss] = useState<PaletaDaSala>(() => (uri && PALETAS.get(uri)) || PALETA_NEUTRA);
  const alvo = useRef<number[]>(paraOShader((uri && PALETAS.get(uri)) || PALETA_NEUTRA));

  // Os botões de seda vestem a mesma cor (`sedaDosBotoes.web.ts`). Ao trocar a sala da
  // janela pela da página, a que sai não apaga a capa da que já entrou.
  useEffect(() => {
    if (aApagar) return;
    const eu = {};
    useSalaDoPalco.setState({ capaDaSala: uri, donoDaCapa: eu });
    return () => { if (useSalaDoPalco.getState().donoDaCapa === eu) useSalaDoPalco.setState({ capaDaSala: null, donoDaCapa: null }); };
  }, [uri, aApagar]);

  const veuJaPosto = useRef(false);
  useLayoutEffect(() => {
    const no = escurecimento.current;
    if (!no || aApagar) return;
    // O mesmo véu cobre o degradê e a Seda. Vale antes do primeiro fotograma (aí sem
    // deslizar). Ao mudar de página desliza (21/12); o rolar da Home, a cada fotograma, não.
    let suaveAte = veuJaPosto.current && !menosMovimento() ? performance.now() + 450 : 0;
    veuJaPosto.current = true;
    const aplicar = () => {
      const { veu: rolado, vazios } = useSalaDoPalco.getState();
      no.style.transition = performance.now() < suaveAte ? 'opacity 420ms var(--dt-curva)' : 'none';
      // Numa página que só tem uma frase (22/12), a risca clara da Seda passava por cima dela.
      no.style.opacity = String(Math.max((veu ?? rolado) * 0.66, vazios ? 0.86 : 0));
    };
    aplicar();
    return useSalaDoPalco.subscribe((estado, anterior) => {
      if (estado.vazios !== anterior.vazios && !menosMovimento()) suaveAte = performance.now() + 450;
      if (estado.vazios !== anterior.vazios || estado.veu !== anterior.veu) aplicar();
    });
  }, [aApagar, veu]);

  useEffect(() => {
    let vivo = true;
    if (!uri) { alvo.current = paraOShader(PALETA_NEUTRA); setPaletaCss(PALETA_NEUTRA); return; }
    void paletaDe(uri).then((p) => {
      if (!vivo || !p) return;
      alvo.current = paraOShader(p);
      setPaletaCss(p);
    });
    return () => { vivo = false; };
  }, [uri]);

  useLayoutEffect(() => {
    const no = destino.current;
    if (!no) return;
    let tela: TelaDaSala | null = null;
    let parar: (() => void) | undefined;
    let quadro = 0;
    let ocioso: number | undefined;
    let espera: number | undefined;
    let tentou = false;
    const cancelarArranque = () => {
      cancelAnimationFrame(quadro);
      if (ocioso !== undefined) window.cancelIdleCallback(ocioso);
      window.clearTimeout(espera);
      quadro = 0;
      ocioso = espera = undefined;
    };
    const ligar = () => {
      if (!tela || parar) return;
      if (!no.contains(tela.canvas)) {
        tela.canvas.setAttribute('data-espera', '');
        tela.canvas.toggleAttribute('data-retoma', tela.uniformes !== null);
        no.append(tela.canvas);
      }
      parar = animarTela(tela, alvo);
    };
    const arrancar = () => {
      tentou = true;
      tela = criarTela(alvo.current);
      ligar();
    };
    ativarSeda.current = (ativa) => {
      if (!ativa) { cancelarArranque(); parar?.(); parar = undefined; return; }
      if (!tela) {
        const guardada = telasEmRepouso.get(onde);
        telasEmRepouso.delete(onde);
        if (guardada && !guardada.gl.isContextLost()) tela = guardada;
      }
      if (tela) { ligar(); return; }
      if (tentou || quadro) return;
      // Primeira abertura: aproveita a primeira folga depois de o compositor
      // ter recebido a página. Nas seguintes já há programa, sem esta espera.
      quadro = requestAnimationFrame(() => {
        if (typeof window.requestIdleCallback === 'function') {
          ocioso = window.requestIdleCallback(arrancar, { timeout: 200 });
        } else espera = window.setTimeout(arrancar, 0);
      });
    };
    return () => {
      ativarSeda.current?.(false);
      ativarSeda.current = null;
      if (!tela) return;
      tela.canvas.remove();
      if (tela.uniformes && !tela.gl.isContextLost() && !telasEmRepouso.has(onde)) {
        telasEmRepouso.set(onde, tela);
      } else tela.gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [onde]);

  useLayoutEffect(() => { ativarSeda.current?.(!aApagar); }, [onde, aApagar]);

  const [viva, base, acento] = paletaCss;
  return <View pointerEvents="none" style={onde === 'janela' ? styles.janelaCor : styles.salaNaPagina}
    {...marcar('sala-do-palco', aApagar ? 'a-apagar' : '')}>
    {/* Sem WebGL, ou até o primeiro fotograma, o degradê com as mesmas três cores. */}
    <View style={[styles.salaSemGl, { backgroundImage: `radial-gradient(70% 80% at 68% 28%, ${rgb(viva, 0.55)}, transparent 70%),`
      + ` radial-gradient(60% 70% at 18% 82%, ${rgb(acento, 0.4)}, transparent 70%), linear-gradient(${rgb(base)}, ${rgb(base)})` } as any]} />
    <div ref={destino} data-dt="sala-tela" aria-hidden="true" style={{ position: 'absolute', inset: 0 }} />
    <div ref={escurecimento} aria-hidden="true" style={{ position: 'absolute', inset: 0, backgroundColor: '#000', opacity: 0 }} />
    <View style={onde === 'janela' ? styles.salaVeu : styles.salaVeuNaPagina} />
  </View>;
}
