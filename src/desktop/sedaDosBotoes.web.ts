/**
 * O tecido dos botões do PC (22/12, `lib/seda.ts`): veste os que levam a marca `seda`
 * (o `Button` e o `BotaoDeSeda` do `ui.web.tsx`), sem os ecrãs saberem.
 *
 * Desenha-se uma fita só, pequena e fora do ecrã, com o shader da Seda visto mais de perto;
 * cada botão copia de lá o seu corte, por isso dez botões custam o mesmo desenho que um. A
 * 30 fotogramas por segundo, e só com algum botão à vista e a janela visível. Com
 * "Background: Still" ou as animações do Windows desligadas, só se redesenha quando a cor muda.
 *
 * O Smart shuffle (`seda-fio`) leva uma segunda tela por cima, com a mesma fita no mesmo
 * instante e a trama tecida (`comFio`): as pregas são as mesmas, e o que se descobre é só o fio.
 */
import { comFio, corDaSetaNova, coresDoTecido, CURVA_DO_FIO_EM_CSS, FIO_A_ENTRAR_MS, FIO_A_SAIR_MS, lerSedaLigada, luzDoLigado, TECIDO_NEUTRO, TROCAS_DO_TECIDO, type SedaLigada } from '../lib/seda';
import { estudioDaLuz, luzDaSala, paraOShader, PASSO_DA_COR, passoNoTempo, type PaletaDaSala } from '../lib/salaDoPalco';
import { usePlayer } from '../state/player';
import { useSalaDoPalco } from '../state/salaDoPalco';
import { useTheme } from '../state/theme';
import { ouvirAVista, semNinguemAVer } from './aVista.web';
import { FS_DA_SEDA, paletaDe, VS_DA_SEDA } from './SalaDoPalco.web';
import { capaDaFaixa } from './ui.web';

/** A chave da preferência (`setSedaLigada`, lib/prefs.ts): no PC o AsyncStorage é o localStorage. */
export const CHAVE_DA_SEDA = 'pref:sedaLigada';
export function sedaLigadaGuardada(): SedaLigada {
  try { return lerSedaLigada(localStorage.getItem(CHAVE_DA_SEDA)); } catch { return lerSedaLigada(null); }
}

/** O shader da Seda visto de perto (`TROCAS_DO_TECIDO`). */
export const FS_DO_TECIDO = TROCAS_DO_TECIDO.reduce((s, [de, para]) => s.replace(de, para), FS_DA_SEDA);

const LARGURA = 720, ALTURA = 120;
/** Um fotograma a cada 30 ms (e 60 sem o foco na janela). */
const COMPASSO_MS = 30, COMPASSO_SEM_FOCO_MS = 60;
const UNIFORMES = ['uRes', 'uT', 'uC1', 'uC2', 'uC3', 'uTint', 'uEstudio'] as const;

/** O que a fita desenha: o tecido liso, ou já com o fio (no escuro e no cetim claro). */
type Trama = 'lisa' | 'fio' | 'fioClaro';
type Programa = { p: WebGLProgram; u: Record<(typeof UNIFORMES)[number], WebGLUniformLocation | null> | null };

export class Fita {
  readonly tela = document.createElement('canvas');
  private readonly gl: WebGLRenderingContext | null;
  private readonly programas: Partial<Record<Trama, Programa>> = {};
  /** A de um botão, ou a do topo de uma janela (`JanelaDoApoio.web.tsx`), que a mostra diretamente. */
  constructor(private readonly largura = LARGURA, private readonly altura = ALTURA) {
    this.tela.width = largura; this.tela.height = altura;
    const gl = this.gl = this.tela.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  /** Uma janela que fecha devolve o contexto à placa. */
  largar(): void { this.tela.remove(); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
  /**
   * A placa já acabou de compilar? Perguntar por outra coisa qualquer antes disso prende a página, e
   * a placa com ela: em frio eram uns 300 ms, a meio da abertura da app (26/12). Sem a extensão, sim.
   */
  pronta(trama: Trama = 'lisa'): boolean {
    const { gl } = this;
    if (!gl || gl.isContextLost()) return true;
    const paralelo = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    const { p, u } = this.programa(gl, trama);
    return !!u || !paralelo || !!gl.getProgramParameter(p, paralelo.COMPLETION_STATUS_KHR);
  }
  /** Compila-se à primeira vez que faz falta: o fio só existe com o Smart shuffle à vista. */
  private programa(gl: WebGLRenderingContext, trama: Trama): Programa {
    const feito = this.programas[trama];
    if (feito) return feito;
    const compilar = (tipo: number, fonte: string) => {
      const s = gl.createShader(tipo)!;
      gl.shaderSource(s, fonte); gl.compileShader(s);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, compilar(gl.VERTEX_SHADER, VS_DA_SEDA));
    gl.attachShader(p, compilar(gl.FRAGMENT_SHADER, trama === 'lisa' ? FS_DO_TECIDO : comFio(FS_DO_TECIDO, trama === 'fioClaro')));
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    return this.programas[trama] = { p, u: null };
  }
  /** Sem placa gráfica (ou com ela perdida) os botões ficam no degradê das regras. */
  desenhar(cores: readonly number[], t: number, trama: Trama = 'lisa'): boolean {
    const { gl } = this;
    if (!gl || gl.isContextLost()) return false;
    const programa = this.programa(gl, trama), { p } = programa;
    const u = programa.u ??= Object.fromEntries(UNIFORMES.map((k) => [k, gl.getUniformLocation(p, k)])) as NonNullable<Programa['u']>;
    gl.useProgram(p);
    gl.uniform2f(u.uRes, this.largura, this.altura);
    gl.uniform1f(u.uT, t);
    gl.uniform3f(u.uC1, cores[0]!, cores[1]!, cores[2]!);
    gl.uniform3f(u.uC2, cores[3]!, cores[4]!, cores[5]!);
    gl.uniform3f(u.uC3, cores[6]!, cores[7]!, cores[8]!);
    gl.uniform3f(u.uTint, 233 / 255, 234 / 255, 238 / 255);
    gl.uniformMatrix3fv(u.uEstudio, false, estudioDaLuz(luzDaSala(t)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }
}

/** Um botão vestido: a tela do tecido e, no "Light satin", a do lado claro. */
class Corte {
  readonly escuro: HTMLCanvasElement;
  claro: HTMLCanvasElement | null = null;
  readonly trama: HTMLCanvasElement | null = null;
  /** Até quando a trama ainda se vê, depois de o Smart shuffle se desligar. */
  private fiadoAte = 0;
  aVista = false;
  suja = true;
  private x = 0; private w = 0; private h = 0;
  constructor(readonly el: HTMLElement) {
    this.escuro = this.tela();
    this.escuro.dataset.dt = 'seda-tecido';
    // A tela da trama nasce com o botão, tapada: criada só ao ligar, o primeiro fio já lá aparecia.
    if (el.matches('[data-dt~="seda-fio"]')) {
      const t = this.trama = document.createElement('canvas');
      t.setAttribute('aria-hidden', 'true');
      t.dataset.dt = 'seda-trama';
      this.escuro.after(t);
    }
    this.medir();
  }
  private tela(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.setAttribute('aria-hidden', 'true');
    this.el.insertBefore(c, this.el.firstChild);
    return c;
  }
  /** Onde o botão está decide de que ponto da fita se corta: dois lado a lado não são iguais. */
  medir() {
    const r = this.el.getBoundingClientRect();
    this.w = this.el.offsetWidth; this.h = this.el.offsetHeight;
    this.x = r.left * 1.1 + r.top * 0.37;
    this.suja = true;
  }
  ligado() { return this.el.matches('[data-dt~="seda-ligada"]'); }
  /** Tem o fio à vista, a entrar ou ainda a sair? */
  fiado(agora: number) {
    if (this.el.matches('[data-dt~="seda-fiada"]')) this.fiadoAte = agora + FIO_A_SAIR_MS + 150;
    return agora < this.fiadoAte;
  }
  copiar(fita: HTMLCanvasElement, claro: boolean, trama = false) {
    const { w, h } = this;
    if (!w || !h || (trama && !this.trama)) return;
    if (!trama && claro && !this.claro) { this.claro = this.tela(); this.claro.dataset.dt = 'seda-clara'; }
    const c = trama ? this.trama! : claro ? this.claro! : this.escuro, k = Math.min(2, (devicePixelRatio || 1) * 1.25);
    const lw = Math.round(w * k), lh = Math.round(h * k);
    if (c.width !== lw || c.height !== lh) { c.width = lw; c.height = lh; }
    const g = c.getContext('2d');
    if (!g) return;
    const alto = ALTURA * 0.8, largo = Math.min(LARGURA * 0.6, alto * w / h), volta = LARGURA - largo;
    const x0 = ((this.x % volta) + volta) % volta;
    g.filter = claro ? 'saturate(.55) contrast(.72) brightness(1.3)' : 'none';
    g.drawImage(fita, x0, ALTURA * 0.1, largo, alto, 0, 0, lw, lh);
  }
}

let ligadaDeAgora = sedaLigadaGuardada();
let fita: Fita | null = null;
const cortes = new Map<Element, Corte>();
let paletaAlvo: PaletaDaSala = TECIDO_NEUTRO;
let cores = [...paraOShader(coresDoTecido(TECIDO_NEUTRO))];
let tempo = 21, pedido = 0, ultimo = 0, corNova = true;

const reduzido = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const parada = () => useSalaDoPalco.getState().parada || reduzido();

function laco(agora: number): void {
  pedido = 0;
  if (semNinguemAVer()) return;
  const compasso = document.hasFocus() ? COMPASSO_MS : COMPASSO_SEM_FOCO_MS;
  if (ultimo && agora - ultimo < compasso - 2) { pedido = requestAnimationFrame(laco); return; }
  const dt = ultimo ? Math.min(0.1, (agora - ultimo) / 1000) : 0;
  ultimo = agora;
  const alvo = paraOShader(coresDoTecido(paletaAlvo)), passo = passoNoTempo(PASSO_DA_COR, dt || 0.03);
  let mudaCor = corNova;
  corNova = false;
  cores = cores.map((v, i) => {
    const d = alvo[i]! - v;
    if (Math.abs(d) < 0.002) return alvo[i]!;
    mudaCor = true;
    return v + d * passo;
  });
  const quieta = parada();
  if (!quieta) tempo += dt;
  const aVista: Corte[] = [];
  for (const [el, c] of cortes) {
    if (!el.isConnected) { cortes.delete(el); vista?.unobserve(el); tamanho?.unobserve(el); continue; }
    if (c.aVista && (!quieta || mudaCor || c.suja)) aVista.push(c);
  }
  if (aVista.length) {
    fita ??= new Fita();
    // Em frio, os botões ficam no degradê das regras enquanto a placa compila.
    if (!fita.pronta()) { corNova = true; pedido = requestAnimationFrame(laco); return; }
    if (!fita.desenhar(cores, tempo)) return;
    for (const c of aVista) { c.copiar(fita.tela, false); c.suja = false; }
    const claros = ligadaDeAgora === 'cetim' ? aVista.filter((c) => c.ligado()) : [];
    if (claros.length && fita.desenhar(paraOShader(coresDoTecido(paletaAlvo, true)), tempo)) {
      for (const c of claros) c.copiar(fita.tela, true);
    }
    const noCetim = ligadaDeAgora === 'cetim', fiados = aVista.filter((c) => c.fiado(agora));
    if (fiados.length && !fita.pronta(noCetim ? 'fioClaro' : 'fio')) mudaCor = corNova = true;
    else if (fiados.length && fita.desenhar(noCetim ? paraOShader(coresDoTecido(paletaAlvo, true)) : cores, tempo, noCetim ? 'fioClaro' : 'fio')) {
      for (const c of fiados) c.copiar(fita.tela, noCetim, true);
    }
  }
  if (mudaCor || (!quieta && aVista.length)) pedido = requestAnimationFrame(laco);
  else ultimo = 0;
}
function acordar(): void { if (!pedido && !semNinguemAVer()) pedido = requestAnimationFrame(laco); }

const vista = typeof IntersectionObserver === 'function' ? new IntersectionObserver((lista) => {
  for (const e of lista) {
    const c = cortes.get(e.target);
    if (!c) continue;
    c.aVista = e.isIntersecting;
    if (c.aVista) c.medir();
  }
  acordar();
}, { rootMargin: '40px' }) : null;
const tamanho = typeof ResizeObserver === 'function' ? new ResizeObserver((lista) => {
  for (const e of lista) cortes.get(e.target)?.medir();
  acordar();
}) : null;

function vestir(el: HTMLElement): void {
  if (cortes.has(el)) return;
  const c = new Corte(el);
  cortes.set(el, c);
  // O primeiro corte já desenhado, para o botão não nascer sem tecido.
  if (fita?.desenhar(cores, tempo)) c.copiar(fita.tela, false);
  vista?.observe(el); tamanho?.observe(el);
  acordar();
}

/** A cor do tecido: a da Seda que está por trás (a capa, ou a foto do artista), ou o neutro. */
let ultimaCapa: string | null | undefined;
async function acertarCor(): Promise<void> {
  const atual = usePlayer.getState().current;
  const capa = useTheme.getState().mode === 'cover'
    ? useSalaDoPalco.getState().capaDaSala ?? (atual ? capaDaFaixa(atual) : null) : null;
  if (capa === ultimaCapa) return;
  ultimaCapa = capa;
  const p = capa ? await paletaDe(capa).catch(() => null) : TECIDO_NEUTRO;
  // Entretanto mudou outra vez, ou a capa não respondeu: fica a cor que estava.
  if (capa !== ultimaCapa || !p) return;
  paletaAlvo = p;
  pintarVariaveis(p);
  corNova = true;
  acordar();
}

/** O que as regras e o símbolo do shuffle leem: a luz de um botão ligado e a cor da seta nova. */
function pintarVariaveis(p: PaletaDaSala): void {
  const s = document.documentElement.style;
  s.setProperty('--seda-luz', luzDoLigado(p));
  s.setProperty('--seda-nova-clara', corDaSetaNova(p));
  s.setProperty('--seda-nova-escura', corDaSetaNova(p, true));
}

/** Muda ao vivo como se mostra um botão ligado (Settings › Appearance). */
export function aplicarSedaLigada(v: SedaLigada): void {
  ligadaDeAgora = v;
  document.documentElement.dataset.seda = v;
  for (const c of cortes.values()) c.suja = true;
  acordar();
}

/** Ao arrancar, uma vez por documento. */
export function arrancarSeda(): void {
  aplicarSedaLigada(sedaLigadaGuardada());
  pintarVariaveis(TECIDO_NEUTRO);
  // Como as pílulas de metal: a regra `seda-nasce` avisa que um botão apareceu na página.
  document.addEventListener('animationstart', (e) => {
    if (e.animationName === 'seda-nasce' && e.target instanceof HTMLElement) vestir(e.target);
  }, true);
  // O cetim abre a partir do sítio onde se carregou; com o teclado, do meio.
  document.addEventListener('pointerdown', (e) => {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-dt~="seda"]') : null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--seda-x', `${e.clientX - r.left}px`);
    el.style.setProperty('--seda-y', `${e.clientY - r.top}px`);
  }, true);
  document.addEventListener('click', () => {
    // O estado muda no toque, e o tecido claro tem de lá estar quando a regra o abre.
    if (ligadaDeAgora === 'cetim') { for (const c of cortes.values()) c.suja = true; acordar(); }
  });
  ouvirAVista(() => { ultimo = 0; acordar(); });
  usePlayer.subscribe((s, a) => {
    if (s.current !== a.current) void acertarCor();
    // Com o fundo parado ninguém desenhava a trama: o fio tem de lá estar quando a regra o descobre.
    if (s.shuffleInteligente !== a.shuffleInteligente) { for (const c of cortes.values()) c.suja = true; acordar(); }
  });
  useTheme.subscribe((s, a) => { if (s.mode !== a.mode) void acertarCor(); });
  useSalaDoPalco.subscribe((s, a) => {
    if (s.capaDaSala !== a.capaDaSala) void acertarCor();
    if (s.parada !== a.parada) acordar();
  });
  void acertarCor();
}

/** As regras: por esta ordem, o tecido, o véu que deixa ler, a luz e a letra. */
export function cssDaSeda(): string {
  return `
    [data-dt~="seda"]{ position: relative; isolation: isolate; overflow: hidden; background: linear-gradient(115deg,#1b1c21,#2b2c32 45%,#1a1b20);
      box-shadow: 0 6px 18px rgba(0,0,0,.35); text-shadow: 0 1px 5px rgba(0,0,0,.65); }
    [data-dt~="seda-tecido"],[data-dt~="seda-clara"]{ position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    [data-dt~="seda-tecido"]{ z-index: -4; }
    [data-dt~="seda"]::before{ content: ""; position: absolute; inset: 0; z-index: -3; pointer-events: none; background: rgba(7,7,10,.66);
      transition: background .35s; animation: seda-nasce 1ms; }
    [data-dt~="seda"]::after{ content: ""; position: absolute; inset: 0; z-index: -1; pointer-events: none; border-radius: inherit;
      box-shadow: inset 0 1px 0 rgba(255,255,255,.13), inset 0 -1px 0 rgba(0,0,0,.35); transition: box-shadow .4s; }
    [data-dt~="seda"]:hover::before,[data-dt~="seda"]:focus-visible::before{ background: rgba(7,7,10,.42); }
    [data-dt~="seda-primeira"]::before{ background: rgba(7,7,10,.24); }
    [data-dt~="seda-primeira"]:hover::before{ background: rgba(7,7,10,.1); }
    [data-dt~="seda-perigo"]::before{ background: rgba(150,34,28,.72); }
    [data-dt~="seda-perigo"]:hover::before,[data-dt~="seda-perigo"]:focus-visible::before{ background: rgba(172,44,36,.72); }
    [data-dt~="seda-ligada"]::before,[data-dt~="seda-ligada"]:hover::before{ background: rgba(7,7,10,.24); }
    [data-dt~="seda-luz"]{ position: absolute; inset: 0; z-index: -2; pointer-events: none; opacity: 0; mix-blend-mode: screen; transition: opacity .4s;
      background: radial-gradient(120% 150% at 50% 128%, color-mix(in srgb, var(--seda-luz) 88%, #fff) 0%, color-mix(in srgb, var(--seda-luz) 30%, transparent) 36%, transparent 74%) 0 0 / 100% 260% no-repeat; }
    :root:not([data-seda="cetim"]) [data-dt~="seda-ligada"] > [data-dt~="seda-luz"]{ opacity: 1; }
    [data-dt~="seda-clara"]{ z-index: -2; clip-path: circle(0 at var(--seda-x,50%) var(--seda-y,50%)); transition: clip-path .55s var(--dt-curva); }
    :root:not([data-seda="cetim"]) [data-dt~="seda-clara"]{ display: none; }
    [data-dt~="seda-ligada"] > [data-dt~="seda-clara"]{ clip-path: circle(150% at var(--seda-x,50%) var(--seda-y,50%)); }
    /* O fio do Smart shuffle: a trama está toda desenhada, e a máscara descobre-a da esquerda para a direita. */
    :root{ --seda-nova: var(--seda-nova-clara); }
    [data-dt~="seda-trama"]{ position: absolute; inset: 0; width: 100%; height: 100%; z-index: -4; pointer-events: none;
      mask: linear-gradient(98deg, #000 42%, transparent 58%) 100% 0 / 240% 100% no-repeat; transition: mask-position ${FIO_A_SAIR_MS}ms ${CURVA_DO_FIO_EM_CSS}; }
    [data-dt~="seda-fiada"] > [data-dt~="seda-trama"]{ mask-position: 0 0; transition-duration: ${FIO_A_ENTRAR_MS}ms; }
    :root[data-seda="cetim"] [data-dt~="seda-trama"]{ z-index: -2; }
    :root[data-seda="cetim"] [data-dt~="seda-ligada"]{ --seda-nova: var(--seda-nova-escura); }
    [data-dt~="nome-do-shuffle"]{ display: inline-grid; justify-items: start; white-space: nowrap; transition: width .55s ${CURVA_DO_FIO_EM_CSS}; }
    [data-dt~="nome-do-shuffle"] > span{ grid-area: 1 / 1; width: max-content; transition: opacity .3s .1s; }
    [data-dt~="nome-do-shuffle"] > [aria-hidden="true"]{ transition: opacity .14s; }
    @media (prefers-reduced-motion: reduce){ [data-dt~="seda-trama"],[data-dt~="nome-do-shuffle"],[data-dt~="nome-do-shuffle"] > span{ transition: none; } }
    :root[data-seda="cetim"] [data-dt~="seda-ligada"]{ text-shadow: none; }
    :root[data-seda="cetim"] [data-dt~="seda-ligada"] > :not(canvas){ color: #0b0b0f !important; }
    :root[data-seda="cetim"] [data-dt~="seda-ligada"]::before{ background: transparent; }
    :root[data-seda="cetim"] [data-dt~="seda-ligada"]::after{ box-shadow: inset 0 1px 0 rgba(255,255,255,.5), inset 0 -1px 0 rgba(0,0,0,.18); }
    @keyframes seda-nasce{ from{ outline-color: transparent; } to{ outline-color: transparent; } }
    @media (prefers-reduced-motion: reduce){ [data-dt~="seda"]::before,[data-dt~="seda"]::after,[data-dt~="seda-luz"],[data-dt~="seda-clara"]{ transition: none; } }
    /* A janela "Enjoying Duotone?" (JanelaDoApoio.web.tsx): o tecido do topo, e o símbolo que se junta ao abrir. */
    [data-dt~="seda-da-janela"]{ position: absolute; inset: 0; background: linear-gradient(115deg,#1b1c21,#2b2c32 45%,#1a1b20);
      -webkit-mask-image: linear-gradient(#000 55%, transparent); mask-image: linear-gradient(#000 55%, transparent); }
    [data-dt~="seda-da-janela"] > canvas{ position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; transition: opacity .32s; }
    [data-dt~="seda-da-janela"][data-pronta] > canvas{ opacity: .8; }
    [data-dt~="metades"]{ position: relative; width: 118px; height: 85.5px; filter: drop-shadow(0 10px 18px rgba(0,0,0,.45)); }
    [data-dt~="metades"] > i{ position: absolute; inset: 0; }
    [data-dt~="metades"] > i:first-child{ clip-path: inset(0 50% 0 0); animation: metade-da-esquerda .9s .12s var(--dt-entrada) both; }
    [data-dt~="metades"] > i:last-child{ clip-path: inset(0 0 0 50%); animation: metade-da-direita .9s .12s var(--dt-entrada) both; }
    @keyframes metade-da-esquerda{ from{ transform: translateX(-34%); opacity: 0; } 50%{ opacity: 1; } }
    @keyframes metade-da-direita{ from{ transform: translateX(34%); opacity: 0; } 50%{ opacity: 1; } }
    @media (prefers-reduced-motion: reduce){ [data-dt~="metades"] > i,[data-dt~="seda-da-janela"] > canvas{ animation: none; transition: none; } }`;
}
