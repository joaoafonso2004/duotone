/**
 * As imagens do tecido dos botões do iPhone (22/12, `lib/seda.ts`), feitas pelo shader do PC.
 *
 *   node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/gerar-seda.mjs
 *
 * O iPhone não desenha shaders sem um módulo novo, por isso leva a fita já feita: `fita.png`
 * (o cetim cinzento, sem cor da capa), `clara.png` (o lado claro, do "Light satin") e as luzes
 * à parte, brancas e com transparência, que o `tintColor` pinta com as cores da capa: a `viva`,
 * o `acento` e a `luz` por trás de um botão ligado; e o `fio` do Smart shuffle, seis fios
 * soltos que seguem as pregas da mesma fita. O `brilho` e a `cor` são a
 * mesma fita separada em duas: a luz que fica branca e o corpo do tecido, que se pinta (um
 * corte com as cores de uma fotografia, `corDoCorpo`). As `janela-*` são essas camadas no
 * tamanho do topo de uma janela (`TECIDO_DA_JANELA`); com `janela` no fim só se fazem elas.
 * Precisa do Edge
 * ou do Chrome instalados: é o shader verdadeiro que corre, numa página sem janela.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { estudioDaLuz, FUNDO_DA_PANCADA, luzDaSala, MEIA_FITA, TORCAO_DA_PANCADA } from '../src/lib/salaDoPalco.ts';
import { CORPO_CHEIO, FITA_DO_IPHONE, SETA_DO_SHUFFLE, SETA_NOVA_DO_SHUFFLE, TECIDO_DA_JANELA, TROCAS_DO_TECIDO } from '../src/lib/seda.ts';

const DESTINO = 'assets/seda';
const sala = readFileSync('src/desktop/SalaDoPalco.web.tsx', 'utf8').replace(/\r\n/g, '\n');
const inicio = sala.indexOf('FS_DA_SEDA = `') + 'FS_DA_SEDA = `'.length;
let fs = sala.slice(inicio, sala.indexOf('`;', inicio))
  .replace('${FUNDO_DA_PANCADA.toFixed(4)}', FUNDO_DA_PANCADA.toFixed(4))
  .replace('${TORCAO_DA_PANCADA.toFixed(4)}', TORCAO_DA_PANCADA.toFixed(4))
  .replace('${MEIA_FITA.toFixed(1)}', MEIA_FITA.toFixed(1));
for (const [de, para] of TROCAS_DO_TECIDO) {
  if (!fs.includes(de)) throw new Error(`o shader da Seda mudou: ${de}`);
  fs = fs.replace(de, para);
}
// Sem o grão contra as faixas: não se vê a este tamanho e quintuplicava os PNG.
fs = fs.replace('return c+(h21(fc+fract(uT*7.))-.5)/255.;', 'return c;');

const pagina = ({ largura, altura, tempo }) => `<!DOCTYPE html><meta charset=utf-8><body><script>
const L=${largura},A=${altura},c=document.createElement('canvas');c.width=L;c.height=A;
const gl=c.getContext('webgl',{antialias:false,alpha:false,preserveDrawingBuffer:true});
const s=(t,x)=>{const o=gl.createShader(t);gl.shaderSource(o,x);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o};
const programa=f=>{const p=gl.createProgram();gl.attachShader(p,s(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));gl.attachShader(p,s(gl.FRAGMENT_SHADER,f));gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);return p};
const p=programa(${JSON.stringify(fs)});gl.useProgram(p);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
const u=n=>gl.getUniformLocation(p,n);
function fita(c1,c2,c3){gl.uniform2f(u('uRes'),L,A);gl.uniform1f(u('uT'),${tempo});gl.uniform3f(u('uC1'),c1,c1,c1);gl.uniform3f(u('uC2'),c2,c2,c2);gl.uniform3f(u('uC3'),c3,c3,c3);gl.uniform3f(u('uTint'),233/255,234/255,238/255);
 gl.uniformMatrix3fv(u('uEstudio'),false,new Float32Array(${JSON.stringify([...estudioDaLuz(luzDaSala(tempo))])}));gl.uniform1f(u('uPancada'),0);gl.drawArrays(gl.TRIANGLES,0,3);const d=new Uint8Array(L*A*4);gl.readPixels(0,0,L,A,gl.RGBA,gl.UNSIGNED_BYTE,d);return d}
const base=fita(0,.31,0),viva=fita(.5,.31,0),acento=fita(0,.31,.55);
const so=fita(0,0,0),CHEIO=${CORPO_CHEIO};
// O corpo é proporcional à cor do meio: com a cor.png pintada por cima do brilho.png, dá a fita à conta certa.
const corpo=o=>Math.min(.98,Math.max(0,base[o+1]-so[o+1])/CHEIO);
let maior=0;for(let i=0;i<base.length;i+=4)maior=Math.max(maior,base[i+1]-so[i+1]);if(maior>CHEIO)throw new Error('CORPO_CHEIO é pouco: '+maior);
const brilho=o=>{const k=1-corpo(o);return[0,1,2].map(j=>Math.min(255,Math.round(so[o+j]/k))).concat(255)};
function imagem(cor){const t=document.createElement('canvas');t.width=L;t.height=A;const g=t.getContext('2d'),i=g.createImageData(L,A);for(let y=0;y<A;y++)for(let x=0;x<L;x++){const o=((A-1-y)*L+x)*4,k=(y*L+x)*4,[r,v,b,a]=cor(o);i.data[k]=r;i.data[k+1]=v;i.data[k+2]=b;i.data[k+3]=a}g.putImageData(i,0,0);return t.toDataURL('image/png')}
const luz=d=>o=>[255,255,255,Math.round(255*Math.max(0,d[o+1]-base[o+1])/Math.max(1,255-base[o+1]))];
// Os fios soltos do Smart shuffle (22/12, docs/smart-shuffle-fio-maquete.html, a D): seis, que se juntam e
// se abrem com a prega, uns mais claros do que outros, e apanham a luz do tecido. Contas em pontos (3 px).
const luzDoTecido=(()=>{const g=[-3,-2,-1,0,1,2,3].map(i=>Math.exp(-i*i/6)),s=g.reduce((a,b)=>a+b),passa=(v,dx,dy)=>{const r=new Float32Array(L*A);for(let y=0;y<A;y++)for(let x=0;x<L;x++){let t=0;for(let i=-3;i<=3;i++)t+=g[i+3]*v[Math.min(A-1,Math.max(0,y+i*dy))*L+Math.min(L-1,Math.max(0,x+i*dx))];r[y*L+x]=t/s}return r};
 return passa(passa(Float32Array.from({length:L*A},(_,i)=>base[i*4+1]/255),1,0),0,1)})();
const FIOS=[[-15,.34,.5],[-9.5,.5,.8],[-4.5,.42,.45],[2,.62,1],[8,.4,.6],[15,.34,.5]];
const feixe=(x,y)=>{const cen=30+17*Math.sin((x-112)/34),ab=.62+.38*Math.cos((x-108)/24);return FIOS.reduce((m,[o,g,k],i)=>Math.max(m,Math.exp(-(((y-(cen+o*ab+1.4*Math.sin(x/19+i*1.7)))*.9/g)**2))*k*(.35+.65*(.5+.5*Math.sin(x/17+i*2.1))**2)),0)};
const fios=o=>{const i=o/4,x=i%L,y=A-1-Math.floor(i/L);let s=0;for(const a of[.25,.75])for(const b of[.25,.75])s+=feixe((x+a)/3,(y+b)/3)/4;return[255,255,255,Math.round(255*Math.min(1,s*(.45+.9*luzDoTecido[i])))]};
let mi=255,ma=0;for(let i=0;i<base.length;i+=4){mi=Math.min(mi,base[i+1]);ma=Math.max(ma,base[i+1])}
const claro=o=>{const v=Math.round(166+(base[o+1]-mi)/(ma-mi)*84);return[v,v,Math.min(255,v+2),255]};
// A mesma lâmpada do CSS do PC: por baixo do botão, a abrir para os lados.
const lampada=(()=>{const t=document.createElement('canvas');t.width=240;t.height=80;const g=t.getContext('2d'),i=g.createImageData(240,80);for(let y=0;y<80;y++)for(let x=0;x<240;x++){const r=Math.hypot((x/240-.5)/.6,((y/80)/2.6-.4923)/.577),a=r<.36?1-(r/.36)*.7:r<.74?.3*(1-(r-.36)/.38):0,k=(y*240+x)*4;i.data[k]=i.data[k+1]=i.data[k+2]=255;i.data[k+3]=Math.round(255*a)}g.putImageData(i,0,0);return t.toDataURL('image/png')})();
// O símbolo do shuffle em duas metades, para a seta nova levar outra cor (onde não cabe tecido).
const seta=d=>{const t=document.createElement('canvas');t.width=t.height=96;const g=t.getContext('2d');g.scale(96/512,96/512);g.lineWidth=32;g.lineCap=g.lineJoin='round';g.strokeStyle='#fff';g.stroke(new Path2D(d));return t.toDataURL('image/png')};
document.body.textContent=JSON.stringify([imagem(o=>[base[o],base[o+1],base[o+2],255]),imagem(luz(viva)),imagem(luz(acento)),imagem(claro),lampada,imagem(fios),seta(${JSON.stringify(SETA_DO_SHUFFLE)}),seta(${JSON.stringify(SETA_NOVA_DO_SHUFFLE)}),imagem(brilho),imagem(o=>[255,255,255,Math.round(255*corpo(o))])]);
</script>`;

const NOMES = ['fita', 'viva', 'acento', 'clara', 'luz', 'fio', 'seta', 'seta-nova', 'brilho', 'cor'];
const DA_JANELA = ['brilho', 'cor', 'viva', 'acento'];
async function fazer(medidas, nomeDe) {
const exe = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);
if (!exe) throw new Error('preciso do Edge ou do Chrome');
const pasta = mkdtempSync(path.join(tmpdir(), 'seda-'));
const porta = 9300 + Math.floor(Math.random() * 500), dormir = (ms) => new Promise((f) => setTimeout(f, ms));
writeFileSync(path.join(pasta, 's.html'), pagina(medidas));
const browser = spawn(exe, ['--headless=new', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', `--user-data-dir=${path.join(pasta, 'p')}`, '--no-first-run', `--remote-debugging-port=${porta}`, pathToFileURL(path.join(pasta, 's.html')).href], { stdio: 'ignore' });
let ws, id = 0;
const pedir = (method, params = {}) => new Promise((f) => {
  const eu = ++id;
  const ouvir = (m) => { const d = JSON.parse(m.data); if (d.id === eu) { ws.removeEventListener('message', ouvir); f(d.result); } };
  ws.addEventListener('message', ouvir);
  ws.send(JSON.stringify({ id: eu, method, params }));
});
try {
  let alvo;
  for (let i = 0; i < 60 && !alvo; i++) {
    await dormir(200);
    alvo = await fetch(`http://127.0.0.1:${porta}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page' && t.url.startsWith('file:')), () => null);
  }
  if (!alvo) throw new Error('o browser não abriu');
  ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((f) => { ws.onopen = f; });
  let texto = '';
  for (let i = 0; i < 40 && !texto.startsWith('["data:'); i++) {
    await dormir(250);
    texto = (await pedir('Runtime.evaluate', { expression: 'document.body.textContent', returnByValue: true })).result.value ?? '';
  }
  if (!texto.startsWith('["data:')) throw new Error('o shader não correu');
  mkdirSync(DESTINO, { recursive: true });
  NOMES.forEach((deFora, i) => {
    const nome = nomeDe(deFora);
    if (!nome) return;
    const b = Buffer.from(JSON.parse(texto)[i].split(',')[1], 'base64');
    writeFileSync(`${DESTINO}/${nome}.png`, b);
    console.log(`${DESTINO}/${nome}.png  ${Math.round(b.length / 1024)} KB`);
  });
  await Promise.race([pedir('Browser.close'), dormir(800)]);
} finally {
  browser.kill();
  await dormir(400);
  try { rmSync(pasta, { recursive: true, force: true }); } catch { /* o browser ainda a fechar */ }
}
}
if (process.argv[2] !== 'janela') await fazer(FITA_DO_IPHONE, (n) => n);
await fazer(TECIDO_DA_JANELA, (n) => (DA_JANELA.includes(n) ? `janela-${n}` : null));
process.exit(0);
