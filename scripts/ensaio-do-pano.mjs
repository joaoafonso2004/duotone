/**
 * O pano do perfil do iPhone, desenhado aqui (22/12). Não há Mac, e uma build para ver um shader custa
 * meia hora: isto tira o `CORPO_DO_PANO` do `ShaderDoPano.swift`, tal como o iPhone o compila, junta-lhe
 * a cabeça do GLSL e escreve uma página que o desenha em WebGL, com as contas de
 * `scripts/swift/pano-referencia.ts`. Se o shader tiver um erro, a página di-lo.
 *
 *   node scripts/ensaio-do-pano.mjs <fotografia> <saida.html>
 *
 * Na página: `ensaio.por(s)` rola até `s`, `ensaio.andar(n, dt)` dá passos, `ensaio.desenhar()`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const ler = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
export const corpoDoPano = () => /let CORPO_DO_PANO = #"""\n([\s\S]*?)\n"""#/.exec(ler('modules/duotone-pano/ios/ShaderDoPano.swift'))[1];

export const CABECA_GLSL = `#version 300 es
precision highp float;
precision highp int;
#define float2 vec2
#define float3 vec3
#define float4 vec4
#define atan2(a, b) atan(a, b)
#define COM_U
#define COM_UV
#define DAR_U
#define DAR_UV
#define COM_FOTO
#define DAR_FOTO
#define FOTO(p) texture(uFoto, p).rgb
#define FOTO_LOD(p, l) textureLod(uFoto, p, l).rgb
uniform vec4 U[13];
uniform sampler2D uFoto;
`;

export function paginaDoPano(fotoEmBase64, { cores, altura = 760, fim = 112, pele = [0, 0, 0] } = {}) {
  const contas = stripTypeScriptTypes(ler('scripts/swift/pano-referencia.ts')).replace(/^export /gm, '');
  return `<!doctype html><meta charset="utf-8"><title>Ensaio do pano</title><style>body{margin:0;background:#0a0a0d}canvas{display:block}</style><canvas id="t"></canvas><script>
${contas}
const CABECA=${JSON.stringify(CABECA_GLSL)},CORPO=${JSON.stringify(corpoDoPano())};
const VERT=CABECA+CORPO+'in vec2 aP;out vec3 vN;out vec2 vUV;out vec3 vP;out vec4 vR;void main(){Ponto o=vertice(aP);vN=o.n;vUV=o.uv;vP=o.p;vR=vec4(o.w,o.sombra,o.borda,o.len);gl_Position=vec4(o.pos.xy,2.*o.pos.z-o.pos.w,o.pos.w);}';
const FRAG=CABECA+CORPO+'in vec3 vN;in vec2 vUV;in vec3 vP;in vec4 vR;out vec4 sai;void main(){Ponto o;o.n=vN;o.uv=vUV;o.p=vP;o.w=vR.x;o.sombra=vR.y;o.borda=vR.z;o.len=vR.w;sai=pintar(o,gl_FrontFacing,gl_FragCoord.xy);}';
const VCHAO=CABECA+CORPO+'in vec2 aP;out vec2 vA;void main(){vA=aP*uEcra;gl_Position=vec4(aP.x*2.-1.,1.-aP.y*2.,.99,1.);}';
const FCHAO=CABECA+CORPO+'in vec2 vA;out vec4 sai;void main(){sai=chao(vA);}';
const ALT=${altura},FIM=${fim},tela=document.getElementById('t'),dpr=devicePixelRatio;tela.width=440*dpr;tela.height=ALT*dpr;tela.style.width='440px';
const gl=tela.getContext('webgl2',{antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
const sh=(t,x)=>{const o=gl.createShader(t);gl.shaderSource(o,x);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o};
const pr=(v,f)=>{const g=gl.createProgram();gl.attachShader(g,sh(gl.VERTEX_SHADER,v));gl.attachShader(g,sh(gl.FRAGMENT_SHADER,f));gl.bindAttribLocation(g,0,'aP');gl.linkProgram(g);if(!gl.getProgramParameter(g,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(g));return{g,U:gl.getUniformLocation(g,'U[0]')||gl.getUniformLocation(g,'U')}};
const P=pr(VERT,FRAG),C=pr(VCHAO,FCHAO),X=96,Y=230,v=[],ix=[];for(let y=0;y<=Y;y++)for(let x=0;x<=X;x++)v.push(x/X,y/Y);for(let y=0;y<Y;y++)for(let x=0;x<X;x++){const a=y*(X+1)+x,b=a+X+1;ix.push(a,b,a+1,a+1,b,b+1)}
const faz=(d,i)=>{const o=gl.createVertexArray();gl.bindVertexArray(o);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(d),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);if(i){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(i),gl.STATIC_DRAW)}return o};
const malha=faz(v,ix),quad=faz([0,0,1,0,0,1,1,1]),cores=${JSON.stringify(cores ?? [{ r: 200, g: 170, b: 140 }, { r: 60, g: 48, b: 40 }, { r: 140, g: 120, b: 105 }])};
const f=new Fisica();let razao=1.5,fios=4,recorte=[.5,.5,1,1],pele=${JSON.stringify(pele)};
const desenhar=()=>{const u=valoresDoPano(f,FIM,ALT,razao,fios,cores,recorte,pele);gl.viewport(0,0,tela.width,tela.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(C.g);gl.uniform4fv(C.U,u);gl.bindVertexArray(quad);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.useProgram(P.g);gl.uniform4fv(P.U,u);gl.bindVertexArray(malha);gl.drawElements(gl.TRIANGLES,ix.length,gl.UNSIGNED_SHORT,0)};
window.ensaio={f,gl,cores,desenhar,fios:n=>{fios=n},recortar:r=>{recorte=r;desenhar()},vestir:p=>{pele=p;desenhar()},por:s=>{f.pousar(s);desenhar()},andar:(n,dt)=>{for(let i=0;i<n;i++)f.passo(dt);desenhar()}};
const i=new Image();i.onload=()=>{razao=i.width/i.height;gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,i);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);desenhar();window.pronto=true};i.src='data:image/jpeg;base64,${fotoEmBase64}';
</script>`;
}

if (process.argv[1]?.endsWith('ensaio-do-pano.mjs')) {
  const [, , foto, saida] = process.argv;
  if (!foto || !saida) { console.error('uso: node scripts/ensaio-do-pano.mjs <fotografia> <saida.html>'); process.exit(2); }
  writeFileSync(saida, paginaDoPano(readFileSync(foto).toString('base64')));
  console.log(`${saida}: abre-o num browser.`);
}
