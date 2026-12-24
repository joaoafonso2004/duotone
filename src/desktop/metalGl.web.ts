/**
 * O metal dos plays em WebGL (22/12): a mesma conta do `lib/metal.ts` (lá está explicada),
 * feita pela placa gráfica para a luz andar ao vivo no PC. Os números de cada metal vêm de
 * lá; quem mexe na conta mexe nas duas.
 *
 * Há UM só contexto, fora da página: desenha uma peça e copia-a para o canvas do botão. Só se
 * chama quando alguma coisa se mexe (`metalDoPc.web.ts`), por isso parado não custa nada.
 */
import { ENCHIMENTO, RECEITAS, type Luz, type Metal } from '../lib/metal';

const VERTICES = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const PINTURA = `precision highp float;
uniform vec2 uRes,uTam,uInc;uniform vec4 uLuz;uniform float uAro,uGiro,uPeso,uRaio,uChanfro,uEspelho,uPx;uniform vec3 uReflexo,uRiscos;
const float PI=3.14159265;
float acaso(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float grade(vec2 i,float volta){return acaso(vec2(i.x,mod(i.y,volta))+7.3);}
float ruido(vec2 x,float volta){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(grade(i,volta),grade(i+vec2(1,0),volta),f.x),mix(grade(i+vec2(0,1),volta),grade(i+vec2(1,1),volta),f.x),f.y);}
vec3 dir(float az,float el){return vec3(cos(az)*sin(el),sin(az)*sin(el),cos(el));}
float painel(vec3 d,vec3 a,float w,float s){float x=acos(clamp(dot(d,a),-1.,1.)),q=w*w+s*s;return exp(-x*x/q)*w/sqrt(q)*1.25;}
vec3 sala(vec3 d,float s){
  vec3 c=mix(vec3(.030),vec3(.30,.305,.315),smoothstep(-.75-s,.95+s,d.y));
  c+=.0175*(1.-smoothstep(-.9,.25,d.y));
  c*=1.-.5*smoothstep(.80,1.,d.z);
  c+=vec3(1.,.985,.96)*3.5*painel(d,dir(uLuz.x,uLuz.y),.30,s);
  c+=vec3(.866,.93,1.)*1.7*painel(d,dir(uLuz.z,uLuz.w),.22,s);
  c+=vec3(.95,.97,1.)*1.1*painel(d,dir(uLuz.x+2.05,1.0),.13,s);
  return c;}
float borda(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec3 tom(vec3 c){c*=.92;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(.4545));}
void main(){
  float pt=uTam.y/uRes.y,H=uTam.y*.5;
  vec2 P=(gl_FragCoord.xy-uRes*.5)*pt,p=P/H;
  bool disco=abs(uTam.x-uTam.y)<.5&&uRaio>=H;
  vec2 b2=uTam*.5-.4;float rr=min(H,uRaio)-.4,sd=borda(P,b2,rr),R=length(P),furo=H-uAro;
  float alfa=clamp(.5-sd/pt,0.,1.),sombra=0.;bool aro=uAro>0.;
  if(aro){alfa=min(alfa,clamp(.5+(R-furo)/pt,0.,1.));if(R<furo+pt)sombra=.42*exp((R-furo)/(uAro*.24));}
  if(alfa<=0.){gl_FragColor=vec4(0.,0.,0.,sombra);return;}
  vec2 e=vec2(.05,0);
  vec2 rad=disco?normalize(P+1e-4):normalize(vec2(borda(P+e.xy,b2,rr)-borda(P-e.xy,b2,rr),borda(P+e.yx,b2,rr)-borda(P-e.yx,b2,rr))+1e-5);
  float vira=aro&&R-furo<-sd?-1.:1.;
  float dentro=vira<0.?R-furo:-sd,larg=aro?uAro*.17:clamp(H*.085,1.7,5.),r=length(p),ang=atan(P.y,P.x);
  float k=clamp(1.-dentro/larg,0.,1.),chanfro=step(dentro,larg);
  float x=(dentro-larg-max(.55,H*.016))/max(.45,H*.013),sulco=aro?0.:exp(-x*x);
  float decl=(chanfro*(-.32-1.98*k*k)+sulco*sign(x)*.9)*vira;
  vec3 n=disco?vec3(-rad*decl-p*.085,1.):vec3(-rad*decl-vec2(0.,p.y*.10),1.);
  n.xy+=uInc*(chanfro>.5?.6:1.);n=normalize(n);
  vec3 v=normalize(vec3(-p*(disco?1.:.62),3.3));
  vec3 c=vec3(0.);
  if(chanfro>.5){
    vec3 d=reflect(-v,n);c=sala(d,.05)*.65+sala(normalize(d+vec3(rad*.16,0.)),.10)*.35;
    c*=uReflexo+(1.-uReflexo)*pow(1.-max(dot(n,v),0.),5.);c*=uChanfro;
  }else{
    float fr=min(1.25,.62/uPx),q=(disco?R:P.y)*fr,lon=disco?(ang+uGiro)/(2.*PI):P.x/260.+uGiro*.02+3.;
    float gr=(ruido(vec2(q,lon*5.),disco?5.:997.)-.5)*.9+(ruido(vec2(q*.53+31.,lon*11.),disco?11.:997.)-.5)*.8+(ruido(vec2(q*2.1+77.,lon*23.),disco?23.:997.)-.5)*.55;
    float g4=ruido(vec2(R*.16+(disco?0.:P.y*.2)+11.,0.),9.);
    float dv=gr*uRiscos.x+(g4-.5)*uRiscos.x*.35;
    vec2 at=mat2(cos(dv),-sin(dv),sin(dv),cos(dv))*(disco?rad:vec2(0.,1.));
    vec3 b=normalize(vec3(at,0.)-n*dot(vec3(at,0.),n));
    float s=uRiscos.y*(1.+gr*.35),soma=0.,jit=(acaso(gl_FragCoord.xy)-.5)*.6;
    float mac=disco?(1.-smoothstep(0.,.16,r))*.35:0.,liso=(uEspelho>0.?.04:.12)+mac;
    for(int i=0;i<26;i++){float fi=((float(i)+.5+jit)/26.*2.-1.)*1.05;
      float w=exp(-fi*fi/(s*s))*cos(fi);c+=sala(reflect(-v,n*cos(fi)+b*sin(fi)),liso)*w;soma+=w;}
    c/=soma;if(!disco)c+=${ENCHIMENTO};
    if(uEspelho>0.){vec3 d=reflect(-v,normalize(n+vec3(-p.x*.42,0.,0.)));float h=d.y+(disco?.35*d.x*d.x:0.);
      vec3 esp=mix(vec3(.045,.047,.053),vec3(.62,.63,.65),smoothstep(-.05,.07,h))*(.75+.6*abs(h));
      if(disco)esp+=2.2*painel(d,dir(uLuz.x,uLuz.y),.2,.06);c=mix(c*1.1,esp,uEspelho);}
    c*=uReflexo*(1.+gr*uRiscos.z)*(1.-.62*sulco)*(1.-.30*exp(-(dentro-larg)/(aro?uAro*.06:max(1.,H*.035))))*(1.-.10*uPeso);
  }
  c=tom(c)+(acaso(gl_FragCoord.xy+3.)-.5)/200.;
  gl_FragColor=vec4(c*alfa,alfa+sombra*(1.-alfa));
}`;

export type Peca = {
  metal: Metal; largura: number; altura: number; raio: number; luz: Luz;
  /** Um anel com esta largura, em vez de um disco cheio. */
  aro?: number;
  /** Para onde a peça cede quando se carrega (-1 a 1), quanto os riscos rodaram, e se está premida. */
  ix: number; iy: number; giro: number; peso: number;
};

let motor: ((p: Peca, tela: HTMLCanvasElement, dpr: number) => void) | null | undefined;
function ligar(): typeof motor {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const programa = gl.createProgram();
  for (const [tipo, texto] of [[gl.VERTEX_SHADER, VERTICES], [gl.FRAGMENT_SHADER, PINTURA]] as const) {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, texto); gl.compileShader(s); gl.attachShader(programa, s);
  }
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) return null;
  gl.useProgram(programa);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const onde = gl.getAttribLocation(programa, 'p');
  gl.enableVertexAttribArray(onde); gl.vertexAttribPointer(onde, 2, gl.FLOAT, false, 0, 0);
  const u = (nome: string) => gl.getUniformLocation(programa, nome);
  const U = { res: u('uRes'), tam: u('uTam'), inc: u('uInc'), luz: u('uLuz'), giro: u('uGiro'), peso: u('uPeso'), raio: u('uRaio'), aro: u('uAro'), chanfro: u('uChanfro'), espelho: u('uEspelho'), reflexo: u('uReflexo'), riscos: u('uRiscos'), px: u('uPx') };
  const meio = document.createElement('canvas');
  // A placa pode largar o contexto (o PC a acordar): as peças ficam como estavam, e a próxima liga outro.
  c.addEventListener('webglcontextlost', () => { motor = undefined; });
  return (p, tela, dpr) => {
    // Mais píxeis do que o botão tem, e depois encolhe-se: os riscos e o chanfro saem sem serrilha.
    // Num ecrã a 100 % são quatro vezes (23/12), encolhidos a metade de cada vez: de uma só vez o
    // browser salta píxeis e o chanfro sai às bolinhas.
    const denso = dpr >= 1.5, k = dpr * (denso ? 2 : 4), w = Math.round(p.largura * k), h = Math.round(p.altura * k), m = RECEITAS[p.metal];
    if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.res, w, h); gl.uniform2f(U.tam, p.largura, p.altura); gl.uniform2f(U.inc, p.ix, p.iy);
    gl.uniform4f(U.luz, p.luz.az, p.luz.el, p.luz.az2, p.luz.el2);
    gl.uniform1f(U.px, 1 / dpr); gl.uniform1f(U.giro, p.giro); gl.uniform1f(U.peso, p.peso); gl.uniform1f(U.raio, p.raio); gl.uniform1f(U.aro, p.aro ?? 0);
    gl.uniform1f(U.chanfro, m.chanfro); gl.uniform1f(U.espelho, m.espelho);
    gl.uniform3f(U.reflexo, ...m.reflexo); gl.uniform3f(U.riscos, m.desvio, m.abre, m.riscos);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const L = Math.round(p.largura * dpr), A = Math.round(p.altura * dpr);
    if (tela.width !== L || tela.height !== A) { tela.width = L; tela.height = A; }
    const g = tela.getContext('2d')!;
    g.clearRect(0, 0, L, A); g.imageSmoothingQuality = 'high';
    if (denso) { g.drawImage(c, 0, c.height - h, w, h, 0, 0, L, A); return; }
    meio.width = L * 2; meio.height = A * 2;
    meio.getContext('2d')!.drawImage(c, 0, c.height - h, w, h, 0, 0, L * 2, A * 2);
    g.drawImage(meio, 0, 0, L * 2, A * 2, 0, 0, L, A);
  };
}

/** Desenha a peça no canvas. Diz `false` se não houver WebGL (e quem chama usa as contas do `lib/metal.ts`). */
export function desenharMetal(p: Peca, tela: HTMLCanvasElement): boolean {
  if (motor === undefined) { try { motor = ligar(); } catch { motor = null; } }
  if (!motor) return false;
  // Os píxeis exatos do ecrã (23/12, o João: "é normal o botao metalico estar com pouca
  // resoluçao?"): pintava-se sempre a 1,5, e num ecrã a 100 % os 54 px encolhiam para 36.
  motor(p, tela, Math.max(1, window.devicePixelRatio || 1));
  return true;
}
