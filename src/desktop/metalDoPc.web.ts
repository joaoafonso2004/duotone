/**
 * O metal dos plays no PC (22/12, `lib/metal.ts`): veste os botões que levam as marcas
 * `disco-metal` e `pilula-metal`, sem os ecrãs saberem.
 *
 * Parado, um disco é uma imagem (`--metal-disco`, pintada ao abrir) e uma pílula o seu
 * canvas. Quando o rato chega, ou se carrega, a peça passa a viver: a luz viaja para o outro
 * lado, os riscos rodam e assentam, e o metal cede para onde se carrega. Cada grandeza é uma
 * mola; quando todas param, o laço pára, e parado não se desenha nada.
 *
 * As duas janelas (a principal e o mini leitor) são documentos diferentes com a mesma
 * preferência: o mini ouve-a mudar pelo `storage`.
 */
import { ARO_DO_PC, lerMetal, luzEm, MOLA_DA_LUZ, pintarAro, pintarMetal, type Pixeis, TINTA_DO_METAL, type Metal } from '../lib/metal';
import { desenharMetal } from './metalGl.web';

/** A chave da preferência (`setMetalDosBotoes`, lib/prefs.ts): no PC o AsyncStorage é o localStorage. */
export const CHAVE_DO_METAL = 'pref:metalDosBotoes';
const BOTAO = '[data-dt~="disco-metal"],[data-dt~="pilula-metal"]';
/**
 * Os três desenhos parados do disco, em pontos: os pequenos (`metal-p`), o da barra e os grandes
 * (`metal-g`). Servem o primeiro instante; depois cada disco leva o do seu tamanho (`vestir`).
 */
const PARADOS = [['--metal-disco-p', 26], ['--metal-disco', 36], ['--metal-disco-g', 64]] as const;

export function metalGuardado(): Metal {
  try { return lerMetal(localStorage.getItem(CHAVE_DO_METAL)); } catch { return lerMetal(null); }
}
let metalDeAgora: Metal = metalGuardado();
const menosMovimento = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/** Uma mola por grandeza, em passos de 4 ms (não rebenta se um quadro demorar). */
class Mola {
  v: number; a: number; private vel = 0;
  constructor(v: number, private rigidez: number, private travao: number) { this.v = this.a = v; }
  saltar(v: number) { this.v = this.a = v; this.vel = 0; }
  passo(dt: number): boolean {
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let i = 0; i < n; i++) { this.vel += (this.rigidez * (this.a - this.v) - this.travao * this.vel) * h; this.v += this.vel * h; }
    if (Math.abs(this.a - this.v) > 4e-4 || Math.abs(this.vel) > 4e-3) return true;
    this.v = this.a; this.vel = 0;
    return false;
  }
}

class Viva {
  readonly tela = document.createElement('canvas');
  readonly luz = new Mola(0, MOLA_DA_LUZ.stiffness, MOLA_DA_LUZ.damping);
  readonly ix = new Mola(0, 210, 17);
  readonly iy = new Mola(0, 210, 17);
  readonly giro = new Mola(0, 16, 6.4);
  readonly peso = new Mola(0, 420, 30);
  suja = true;
  readonly pilula: boolean;
  constructor(readonly el: HTMLElement) {
    this.pilula = el.matches('[data-dt~="pilula-metal"]');
    this.tela.setAttribute('aria-hidden', 'true');
    this.tela.dataset.dt = 'metal-vivo';
    // No disco vive na camada do reflexo, por baixo do símbolo; na pílula, por baixo do texto.
    const casa = this.pilula ? el : el.querySelector<HTMLElement>('[data-dt~="reflexo"]') ?? el;
    casa.insertBefore(this.tela, casa.firstChild);
    if (this.pilula && 'ResizeObserver' in window) new ResizeObserver(() => { this.suja = true; acordar(); }).observe(el);
  }
  /** Leva a luz para o outro sítio. */
  mover() {
    this.luz.a = this.luz.a > 0.5 ? 0 : 1;
    this.giro.a += this.luz.a ? 0.9 : -0.9;
    if (menosMovimento()) { this.luz.saltar(this.luz.a); this.giro.saltar(this.giro.a); }
    this.suja = true;
    acordar();
  }
  apontar(e: PointerEvent, forca: number) {
    if (menosMovimento()) return;
    const r = this.el.getBoundingClientRect();
    this.ix.a = ((e.clientX - r.left) / r.width * 2 - 1) * forca * (this.pilula ? 0.7 : 1);
    this.iy.a = -((e.clientY - r.top) / r.height * 2 - 1) * forca;
    acordar();
  }
  largar() { this.peso.a = this.ix.a = this.iy.a = 0; acordar(); }
  /** Um quadro. Diz se ainda se mexe. */
  quadro(dt: number): boolean {
    let mexe = false;
    for (const m of [this.luz, this.ix, this.iy, this.giro, this.peso]) mexe = m.passo(dt) || mexe;
    if (!mexe && !this.suja) return false;
    const largura = this.el.offsetWidth, altura = this.el.offsetHeight;
    if (!largura || !altura) return false;
    this.suja = false;
    const raio = this.pilula ? parseFloat(getComputedStyle(this.el).borderTopLeftRadius) || 0 : altura;
    const t = this.luz.v, feito = desenharMetal({
      metal: metalDeAgora, largura, altura, raio, luz: luzEm(metalDeAgora, t, this.pilula), ix: this.ix.v, iy: this.iy.v, giro: this.giro.v, peso: this.peso.v,
    }, this.tela);
    // Sem placa gráfica: a mesma conta feita aqui, e só com a luz parada.
    if (!feito && !mexe) porNoCanvas(this.tela, metalDeAgora, largura, altura, t, raio);
    return mexe;
  }
}

function porNoCanvas(c: HTMLCanvasElement, metal: Metal, largura: number, altura: number, t: number, raio?: number): void {
  porPixeis(c, pintarMetal(metal, largura, altura, 2, t, raio));
}
function porPixeis(c: HTMLCanvasElement, p: Pixeis): void {
  c.width = p.largura; c.height = p.altura;
  const g = c.getContext('2d');
  if (!g) return;
  const d = g.createImageData(p.largura, p.altura);
  d.data.set(p.dados);
  g.putImageData(d, 0, 0);
}

const vivas = new Map<HTMLElement, Viva>();
let pedido = 0, ultimo = 0;
function laco(agora: number): void {
  const dt = Math.min(0.05, (agora - ultimo) / 1000);
  ultimo = agora; pedido = 0;
  let mexe = false;
  for (const [el, p] of vivas) {
    if (!el.isConnected) { vivas.delete(el); continue; }
    mexe = p.quadro(dt) || mexe;
  }
  if (mexe) pedido = requestAnimationFrame(laco);
}
function acordar(): void {
  if (pedido) return;
  ultimo = performance.now() - 8;
  pedido = requestAnimationFrame(laco);
}
/** A peça viva de um botão, feita na primeira vez que faz falta (e já desenhada, para não piscar). */
function viva(el: HTMLElement): Viva {
  let p = vivas.get(el);
  if (!p) { p = new Viva(el); vivas.set(el, p); p.quadro(0); }
  return p;
}

/** Um disco parado, pintado ao tamanho e à densidade em que se vê. */
const porTamanho = new Map<string, string>();
function discoParado(metal: Metal, lado: number): string {
  const chave = `${metal}:${lado}`;
  let url = porTamanho.get(chave);
  if (url) return url;
  const c = document.createElement('canvas');
  if (!desenharMetal({ metal, largura: lado, altura: lado, raio: lado, luz: luzEm(metal, 0, false), ix: 0, iy: 0, giro: 0, peso: 0 }, c)) porNoCanvas(c, metal, lado, lado, 0);
  url = `url(${c.toDataURL('image/png')})`;
  if (porTamanho.size > 60) porTamanho.clear();
  porTamanho.set(chave, url);
  return url;
}
/**
 * Cada disco leva o metal do SEU tamanho (23/12): um de 52 mostrava a imagem de 64 encolhida,
 * e o chanfro saía desfocado. Fica no próprio botão, para não refazer as regras da página toda.
 */
function vestir(el: HTMLElement): void {
  const lado = Math.round(el.offsetWidth);
  if (!lado) return;
  try { el.style.setProperty('--metal-disco', discoParado(metalDeAgora, lado)); } catch { /* fica o da regra */ }
  const p = vivas.get(el);
  if (p) { p.suja = true; acordar(); }
}
/** O aro da fotografia de um perfil (`AroDeMetal.web.tsx`): parado, por isso é uma imagem, guardada como as dos discos. */
export function vestirAro(el: HTMLElement): void {
  const lado = Math.round(el.offsetWidth) || ARO_DO_PC.lado, chave = `aro:${metalDeAgora}:${lado}`;
  try {
    let url = porTamanho.get(chave);
    if (!url) {
      const c = document.createElement('canvas'), aro = (ARO_DO_PC.largura * lado) / ARO_DO_PC.lado;
      if (!desenharMetal({ metal: metalDeAgora, largura: lado, altura: lado, raio: lado, aro, luz: luzEm(metalDeAgora, 0, false), ix: 0, iy: 0, giro: 0, peso: 0 }, c)) {
        porPixeis(c, pintarAro(metalDeAgora, lado, aro, 2));
      }
      url = `url(${c.toDataURL('image/png')})`;
      porTamanho.set(chave, url);
    }
    el.style.backgroundImage = url;
  } catch { /* fica a fotografia sem aro */ }
}
const tamanhos = typeof ResizeObserver === 'undefined' ? null
  : new ResizeObserver((quais) => { for (const q of quais) vestir(q.target as HTMLElement); });

const pintados = new Map<Metal, Record<string, string>>();
function parados(metal: Metal): Record<string, string> {
  let feito = pintados.get(metal);
  if (feito) return feito;
  feito = {};
  for (const [nome, lado] of PARADOS) feito[nome] = discoParado(metal, lado);
  pintados.set(metal, feito);
  return feito;
}

/** Põe o metal na página: os discos parados, as tintas, e as peças que já vivem. */
export function aplicarMetal(metal: Metal): void {
  metalDeAgora = metal;
  const s = document.documentElement.style, t = TINTA_DO_METAL[metal];
  s.setProperty('--metal-tinta', t.cor);
  s.setProperty('--metal-gravado', t.gravado);
  s.setProperty('--metal-contagem', t.contagem);
  s.setProperty('--metal-fundo', t.fundo);
  s.setProperty('--metal-polido', `linear-gradient(180deg, ${t.polido[0]} 0%, ${t.polido[1]} 48%, ${t.polido[2]} 100%)`);
  try {
    for (const [nome, valor] of Object.entries(parados(metal))) s.setProperty(nome, valor);
  } catch { /* fica o degradê das regras */ }
  document.querySelectorAll<HTMLElement>('[data-dt~="disco-metal"]').forEach(vestir);
  document.querySelectorAll<HTMLElement>('[data-dt~="aro-metal"]').forEach(vestirAro);
  for (const p of vivas.values()) p.suja = true;
  acordar();
}

/** A janela passou para um ecrã com outra escala: o metal pinta-se outra vez para os píxeis dele. */
function ouvirAEscala(): void {
  try {
    window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', () => {
      porTamanho.clear(); pintados.clear();
      aplicarMetal(metalDeAgora);
      ouvirAEscala();
    }, { once: true });
  } catch { /* fica como estava */ }
}

/**
 * A luz muda de sítio quando se carrega. O play da barra, do palco, do modo limpo e do mini
 * leitor mudam-na pelo estado (`moverLuz`, também com o teclado e as teclas de media); os que
 * não têm pausa (`metal-toque`) e as pílulas, a cada clique.
 */
export function moverLuz(reflexo: HTMLElement | null | undefined): void {
  const el = reflexo?.closest<HTMLElement>(BOTAO);
  if (el) viva(el).mover();
}
function aoCarregar(e: Event): void {
  const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-dt~="pilula-metal"],[data-dt~="metal-toque"]') : null;
  if (el) viva(el).mover();
}
/** O rato em cima: só esse botão ouve os movimentos, e deixa de os ouvir quando ele sai. */
function aoEntrar(e: PointerEvent): void {
  const el = e.target instanceof Element ? e.target.closest<HTMLElement>(BOTAO) : null;
  if (!el || el.dataset.metalOuve) return;
  el.dataset.metalOuve = '1';
  const p = viva(el), fim = new AbortController(), o = { signal: fim.signal };
  el.addEventListener('pointermove', (m) => p.apontar(m, p.peso.a ? 0.16 : 0.06), o);
  el.addEventListener('pointerdown', (m) => { p.peso.a = 1; p.apontar(m, 0.16); }, o);
  el.addEventListener('pointerup', () => p.largar(), o);
  el.addEventListener('pointerleave', () => { p.largar(); delete el.dataset.metalOuve; fim.abort(); }, o);
}

/** Ao arrancar, uma vez por documento. */
export function arrancarMetal(): void {
  aplicarMetal(metalGuardado());
  ouvirAEscala();
  document.addEventListener('click', aoCarregar, true);
  document.addEventListener('pointerover', aoEntrar, true);
  // Uma pílula tem a largura do seu texto, por isso não há imagem parada que lhe sirva: a regra
  // `metal-nasce` avisa quando uma aparece na página, sem ninguém andar a vigiar o documento.
  document.addEventListener('animationstart', (e) => {
    if (e.animationName === 'metal-nasce' && e.target instanceof HTMLElement) {
      if (e.target.matches('[data-dt~="pilula-metal"]')) viva(e.target);
      else tamanhos?.observe(e.target);
    }
  }, true);
  // Só chega às OUTRAS janelas: é assim que o mini leitor muda com as Definições abertas.
  window.addEventListener('storage', (e) => { if (e.key === CHAVE_DO_METAL) aplicarMetal(metalGuardado()); });
}
