import { corCaracteristica, luminancia, saturacao, type RGB } from './corDaCapa';

/**
 * A sala do Palco (8/12, a Home do PC, `docs/home-pc-palco-maquete.html`): o fundo
 * vivo da Home, pintado com as cores do que toca. Aqui só as contas, sem DOM: as três
 * cores que o shader mistura, quanto a sala escurece ao rolar e o tamanho do título.
 * O desenho vive em `desktop/SalaDoPalco.web.tsx`.
 *
 * **Sem batida, de propósito** (o João, à segunda maquete: "não gosto do piscar que
 * tem, é epilético"): nada aqui depende do som. A tinta só se mexe devagar, e uma cor
 * nova chega aos poucos (`PASSO_DA_COR` por fotograma, mais de um segundo).
 */

/** As três cores da sala: a da capa (`viva`), o fundo (`base`) e o acento. */
export type PaletaDaSala = readonly [viva: RGB, base: RGB, acento: RGB];

/** Sem capa (ou uma capa sem cor que se leia): o aço da app, para a sala não ficar preta. */
export const PALETA_NEUTRA: PaletaDaSala = [
  { r: 150, g: 160, b: 180 },
  { r: 28, g: 30, b: 38 },
  { r: 96, g: 120, b: 150 },
];

/** Os fotogramas por segundo do desenho: a tinta mexe-se tão devagar que mais não se vê. */
export const FPS_DA_SALA = 30;
/** Quanto a cor anda para a nova a cada fotograma (a 30 fps, ~1,2 s até lá). */
export const PASSO_DA_COR = 0.08;
/** O mesmo para o véu do rolar: mais depressa, para acompanhar a mão. */
export const PASSO_DO_VEU = 0.15;
/** Sair de uma capa: a cor espera um pouco, e de capa em capa desliza sem voltar ao meio. */
export const VOLTA_DA_COR_MS = 350;
/** O rato parado numa capa este tempo toca o refrão (o rato a passar não toca nada). */
export const ESPERA_DO_REFRAO_MS = 900;
/** A largura máxima do desenho, em píxeis: desenha-se a meia resolução da janela. */
export const LARGURA_MAXIMA_DA_SALA = 960;

type HSL = { h: number; s: number; l: number };

function paraHSL({ r, g, b }: RGB): HSL {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? ((G - B) / d + (G < B ? 6 : 0)) / 6 : max === G ? ((B - R) / d + 2) / 6 : ((R - G) / d + 4) / 6;
  return { h, s, l };
}

function deHSL({ h, s, l }: HSL): RGB {
  if (s === 0) { const v = Math.round(l * 255); return { r: v, g: v, b: v }; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const canal = (t: number) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return { r: Math.round(canal(h + 1 / 3) * 255), g: Math.round(canal(h) * 255), b: Math.round(canal(h - 1 / 3) * 255) };
}

const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** A distância entre dois tons, na roda (0 a 0,5). */
const distanciaDoTom = (a: number, b: number) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };

/**
 * As três cores de uma capa, a partir das células dela (a grelha 4x4 de
 * `lerCelulasDaCapa`, a mesma das outras cores da app).
 *
 * - **viva**: a cor característica (a célula mais saturada), num brilho que se vê
 *   sobre o preto sem queimar o branco do título;
 * - **base**: a cor da capa no escuro, que é o fundo da sala;
 * - **acento**: a célula de tom mais longe da viva, ou a viva rodada na roda quando a
 *   capa só tem um tom.
 *
 * Uma capa cinzenta dá uma sala cinzenta (é a cor dela); sem células, `null`, e quem
 * desenha fica na que tinha.
 */
export function paletaDaSala(celulas: readonly RGB[] | null | undefined): PaletaDaSala | null {
  if (!celulas || !celulas.length) return null;
  const lista = [...celulas];
  const crua = corCaracteristica(lista) ?? lista.reduce((a, c) => (luminancia(c) > luminancia(a) ? c : a));
  const v = paraHSL(crua);
  const comCor = v.s >= 0.12;
  const viva = deHSL({ h: v.h, s: comCor ? Math.max(v.s, 0.42) : v.s, l: limitar(v.l, 0.46, 0.62) });

  // O fundo: a célula do meio em luminância, no tom da viva se ela não tiver cor sua.
  const porLuz = [...lista].sort((a, b) => luminancia(a) - luminancia(b));
  const meio = paraHSL(porLuz[Math.floor((porLuz.length - 1) / 2)]!);
  const tomDoFundo = meio.s >= 0.15 ? meio.h : v.h;
  const base = deHSL({ h: tomDoFundo, s: comCor ? limitar(Math.max(meio.s, v.s * 0.6), 0.25, 0.7) : meio.s, l: limitar(meio.l, 0.14, 0.3) });

  // O acento: o tom mais longe da viva, entre as células com cor.
  let melhor: HSL | null = null;
  let melhorNota = 0;
  for (const c of lista) {
    if (saturacao(c) < 0.18) continue;
    const x = paraHSL(c);
    const nota = distanciaDoTom(x.h, v.h) * (0.4 + x.s);
    if (nota > melhorNota) { melhorNota = nota; melhor = x; }
  }
  const acento = melhor && distanciaDoTom(melhor.h, v.h) >= 0.06
    ? deHSL({ h: melhor.h, s: Math.max(melhor.s, 0.4), l: limitar(melhor.l, 0.42, 0.6) })
    : deHSL({ h: (v.h + 0.09) % 1, s: comCor ? Math.max(v.s, 0.42) : v.s, l: limitar(v.l + 0.06, 0.46, 0.66) });
  return [viva, base, acento];
}

/** As nove componentes da paleta, de 0 a 1, pela ordem dos `uniform` do shader. */
export function paraOShader(p: PaletaDaSala): number[] {
  return p.flatMap((c) => [c.r / 255, c.g / 255, c.b / 255]);
}

/**
 * Ao rolar (y em píxeis): o véu da sala (0 a 1, escurece para as prateleiras se lerem),
 * o palco a apagar-se e o fundo do topo, que só aparece depois de sair do primeiro ecrã.
 */
export function rolarDoPalco(y: number): { veu: number; heroi: number; fundoDoTopo: number; subida: number } {
  const k = Math.min(1, Math.max(0, y) / 300);
  return {
    veu: limitar(y / 420, 0, 1),
    heroi: limitar(1 - k * 1.1, 0, 1),
    fundoDoTopo: limitar((y - 120) / 160, 0, 1),
    subida: Math.max(0, y) * 0.35,
  };
}

/** A letra do título do palco: grande, e mais pequena num título comprido (uma linha só, ou duas). */
export function letraDoTitulo(titulo: string): number {
  const n = [...titulo].length;
  return n <= 16 ? 56 : n <= 26 ? 46 : n <= 40 ? 38 : 32;
}
