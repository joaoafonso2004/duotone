import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { lerCelulasDaCapa } from '../lib/celulasDaCapa';
import {
  FPS_DA_SALA, LARGURA_MAXIMA_DA_SALA, PALETA_NEUTRA, PASSO_DA_COR, PASSO_DO_VEU, paletaDaSala, paraOShader, type PaletaDaSala,
} from '../lib/salaDoPalco';
import { usePlayer } from '../state/player';
import { useSalaDoPalco } from '../state/salaDoPalco';
import { styles } from './estilos.web';
import { capaDaFaixa, marcar } from './ui.web';

/**
 * A sala do Palco (8/12, a Home do PC, `docs/home-pc-palco-maquete.html`): tinta
 * líquida com as cores do que toca, num shader a meia resolução por trás da Home.
 * Passar o rato por uma capa pinta-a com essa (`useSalaDoPalco`); ao rolar escurece.
 *
 * **Sem batida** (o João: o piscar da segunda maquete "é epilético"): nada muda de
 * brilho de repente. A tinta anda devagar e a cor nova chega em mais de um segundo.
 *
 * **O custo**: zero pedidos (a cor sai das células da capa que já está no ecrã,
 * `lerCelulasDaCapa`). Um shader a 30 fps a meia resolução, só com a Home à frente:
 * com a janela escondida não desenha, e fora da Home ou com o Now Playing aberto a
 * camada desmonta e o contexto do WebGL larga-se. Com "Home background: Still" (8/12,
 * `parada` da store) ou o Reduce Motion do Windows é uma imagem parada que só se
 * redesenha quando a cor ou o véu mudam. Sem WebGL, um degradê com as mesmas três cores.
 *
 * **Ao voltar** (10/12, o João: voltar do Now Playing para o Discover deixava o fundo
 * preto uns segundos): o degradê está sempre por baixo, e o desenho só aparece, a
 * esbater, depois do primeiro fotograma. Os shaders compilam sem prender a página
 * (`KHR_parallel_shader_compile`, quando há), e a cor começa na última que se desenhou,
 * em vez de vir do cinzento.
 *
 * `onde`: `janela` (com "Now Playing colour: Whole window", o de origem) enche a janela
 * por baixo da lateral e do leitor, como a cor do artista; `pagina` fica só atrás da Home.
 */
const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
// O shader aprovado na terceira maquete, tal e qual.
const FS = `precision highp float;
uniform vec2 uRes,uRato;uniform float uT,uVeu;uniform vec3 uC1,uC2,uC3;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes;float asp=uRes.x/uRes.y;vec2 p=uv*vec2(asp,1.)*1.5;float t=uT*.035;
  vec2 q=vec2(fbm(p+t),fbm(p+vec2(5.2,1.3)-t));
  vec2 r=vec2(fbm(p+3.*q+vec2(1.7,9.2)+t*1.3),fbm(p+3.*q+vec2(8.3,2.8)-t));
  float f=fbm(p+2.6*r);
  vec3 c=mix(uC2,uC1,smoothstep(.25,.8,f));c=mix(c,uC3,smoothstep(.45,1.1,length(r)));
  c*=.30+.50*f;
  c+=uC1*.14*smoothstep(.45,0.,distance(uv*vec2(asp,1.),uRato*vec2(asp,1.)));
  c*=mix(.55,1.,smoothstep(0.,.6,uv.y));
  c*=mix(1.,.34,uVeu);
  gl_FragColor=vec4(c,1.);}`;

const UNIFORMES = ['uRes', 'uRato', 'uT', 'uVeu', 'uC1', 'uC2', 'uC3'] as const;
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
  const v = compilar(gl.VERTEX_SHADER, VS);
  const f = compilar(gl.FRAGMENT_SHADER, FS);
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
async function paletaDe(uri: string): Promise<PaletaDaSala | null> {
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

/** A cor do último fotograma (as nove componentes): a sala que volta começa nela. */
let ultimaCor: number[] | null = null;

export function SalaDoPalco({ onde, aApagar = false }: { onde: 'janela' | 'pagina'; aApagar?: boolean }) {
  const tela = useRef<HTMLCanvasElement | null>(null);
  const [semGl, setSemGl] = useState(false);
  /** O primeiro fotograma já está desenhado: até lá vê-se o degradê. */
  const [pronta, setPronta] = useState(false);
  const atual = usePlayer((s) => s.current);
  const foco = useSalaDoPalco((s) => s.foco?.capa ?? null);
  const uri = foco ?? (atual ? capaDaFaixa(atual) : null);
  const [paletaCss, setPaletaCss] = useState<PaletaDaSala>(() => (uri && PALETAS.get(uri)) || PALETA_NEUTRA);
  /** Para onde a cor vai (de 0 a 1, as nove componentes): o desenho anda até lá. */
  const alvo = useRef<number[]>(paraOShader((uri && PALETAS.get(uri)) || PALETA_NEUTRA));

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

  useEffect(() => {
    const canvas = tela.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', {
      antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false,
    }) as WebGLRenderingContext | null;
    const prog = gl ? comecar(gl) : null;
    if (!gl || !prog) { setSemGl(true); return; }
    const paralelo = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    let u: Uniformes | null = null;
    let desenhou = false;
    let avisou = false;
    // A opção muda ao vivo: lê-se a cada fotograma, sem refazer o contexto do WebGL.
    const reduzido = menosMovimento();
    const estaParada = () => reduzido || useSalaDoPalco.getState().parada;
    let parado = estaParada();
    const pal = [...(ultimaCor ?? alvo.current)];
    let veu = useSalaDoPalco.getState().veu;
    const rato = [0.62, 0.55];
    // A tinta começa já mexida: no zero, o ruído ainda está todo alinhado.
    let tempo = 40;
    let ultimo = 0;
    let precisa = true;
    let raf = 0;
    const medir = () => {
      const w = Math.max(1, Math.min(LARGURA_MAXIMA_DA_SALA, Math.round(canvas.clientWidth / 2)));
      const h = Math.max(1, Math.round((canvas.clientHeight * w) / Math.max(1, canvas.clientWidth)));
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      precisa = true;
    };
    const vigia = new ResizeObserver(medir);
    vigia.observe(canvas);
    medir();
    // A luz que segue o rato: parada (a opção ou o Reduce Motion), fica onde está.
    const mexer = (e: PointerEvent) => {
      if (parado) return;
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      rato[0] = (e.clientX - r.left) / r.width;
      rato[1] = 1 - (e.clientY - r.top) / r.height;
    };
    if (!reduzido) window.addEventListener('pointermove', mexer, { passive: true });
    const perdido = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); setSemGl(true); };
    canvas.addEventListener('webglcontextlost', perdido);

    const laco = (agora: number) => {
      raf = requestAnimationFrame(laco);
      // A janela escondida (o tabuleiro, minimizada): não desenha nada.
      if (document.hidden) { ultimo = 0; return; }
      // O fotograma de antes já foi para o ecrã: o desenho pode aparecer.
      if (desenhou && !avisou) { avisou = true; setPronta(true); }
      if (!u) {
        // A placa ainda a compilar: o degradê continua, e a página não espera.
        if (paralelo && !gl.getProgramParameter(prog, paralelo.COMPLETION_STATUS_KHR)) return;
        u = montar(gl, prog);
        if (!u) { cancelAnimationFrame(raf); setSemGl(true); return; }
        precisa = true;
      }
      if (ultimo && agora - ultimo < 1000 / FPS_DA_SALA - 2) return;
      const dt = ultimo ? Math.min(0.1, (agora - ultimo) / 1000) : 0;
      ultimo = agora;
      const agoraParada = estaParada();
      if (agoraParada !== parado) { parado = agoraParada; precisa = true; }
      let mudou = false;
      const a = alvo.current;
      for (let i = 0; i < 9; i++) {
        const d = a[i]! - pal[i]!;
        if (Math.abs(d) > 0.002) { pal[i] = pal[i]! + d * PASSO_DA_COR; mudou = true; } else pal[i] = a[i]!;
      }
      const dv = useSalaDoPalco.getState().veu - veu;
      if (Math.abs(dv) > 0.002) { veu += dv * PASSO_DO_VEU; mudou = true; } else veu += dv;
      // Parada: só se redesenha quando a cor ou o véu mudam (ou o tamanho).
      if (parado && !mudou && !precisa) return;
      precisa = false;
      if (!parado) tempo += dt;
      gl.uniform2f(u.uRes, canvas.width, canvas.height);
      gl.uniform1f(u.uT, tempo);
      gl.uniform1f(u.uVeu, veu);
      gl.uniform2f(u.uRato, rato[0]!, rato[1]!);
      gl.uniform3f(u.uC1, pal[0]!, pal[1]!, pal[2]!);
      gl.uniform3f(u.uC2, pal[3]!, pal[4]!, pal[5]!);
      gl.uniform3f(u.uC3, pal[6]!, pal[7]!, pal[8]!);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      desenhou = true;
      ultimaCor = pal;
    };
    raf = requestAnimationFrame(laco);
    return () => {
      cancelAnimationFrame(raf);
      vigia.disconnect();
      window.removeEventListener('pointermove', mexer);
      canvas.removeEventListener('webglcontextlost', perdido);
      // Larga a memória da placa já, em vez de esperar pelo lixo do navegador.
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  const [viva, base, acento] = paletaCss;
  return <View pointerEvents="none" style={onde === 'janela' ? styles.janelaCor : styles.salaNaPagina}
    {...marcar(onde === 'janela' ? 'janela-cor' : 'sala', ...(aApagar ? ['a-apagar'] : []))}>
    {/* Sem WebGL, ou até o primeiro fotograma, o degradê com as mesmas três cores. */}
    <View style={[styles.salaSemGl, { backgroundImage: `radial-gradient(70% 80% at 68% 28%, ${rgb(viva, 0.55)}, transparent 70%),`
      + ` radial-gradient(60% 70% at 18% 82%, ${rgb(acento, 0.4)}, transparent 70%), linear-gradient(${rgb(base)}, ${rgb(base)})` } as any]} />
    {semGl ? null : <canvas ref={tela} data-dt="sala-tela" data-espera={pronta ? undefined : ''} aria-hidden="true" />}
    <View style={onde === 'janela' ? styles.salaVeu : styles.salaVeuNaPagina} />
  </View>;
}
