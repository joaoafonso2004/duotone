import { corCaracteristica, luminancia, saturacao, type RGB } from './corDaCapa';

/**
 * A sala do Palco (8/12, a Home do PC, `docs/home-pc-palco-maquete.html`): o fundo
 * vivo da Home, pintado com as cores do que toca. Aqui só as contas, sem DOM: as três
 * cores que o shader mistura, quanto a sala escurece ao rolar e o tamanho do título.
 * O desenho vive em `desktop/SalaDoPalco.web.tsx`.
 *
 * **A Seda** (19/12, `docs/home-fundo-seda-maquete.html`, o João: "faz o cetim"): a
 * tinta deu lugar a uma fita larga de metal acetinado, com as cores da capa no brilho.
 *
 * **A batida só dobra, nunca pisca** (o João, à segunda maquete do Palco: o piscar "é
 * epilético"; e à da Seda: "parece q em 1 frame muda"). Cada bombo da música que toca
 * manda uma onda pela seda, da esquerda para a direita: a onda cresce em 0,2 s, a
 * começar devagar, e morre devagar até zero. Nenhuma onda mexe no brilho, e nenhuma
 * nasce ou some de um fotograma para o outro. Sem música a tocar não há ondas.
 * Uma cor nova chega aos poucos (`PASSO_DA_COR` por fotograma a 30 fps, mais de um segundo).
 */

/** As três cores da sala: a da capa (`viva`), o fundo (`base`) e o acento. */
export type PaletaDaSala = readonly [viva: RGB, base: RGB, acento: RGB];

/** Sem capa (ou uma capa sem cor que se leia): o aço da app, para a sala não ficar preta. */
export const PALETA_NEUTRA: PaletaDaSala = [
  { r: 150, g: 160, b: 180 },
  { r: 28, g: 30, b: 38 },
  { r: 96, g: 120, b: 150 },
];

/** Os fotogramas por segundo do desenho sem ondas: a seda sozinha mexe-se devagar. */
export const FPS_DA_SALA = 30;
/** Com uma onda a passar: a 30 fps a onda subia aos degraus (o dobro do salto por fotograma). */
export const FPS_COM_ONDAS = 60;
/** Quanto a cor anda para a nova a cada fotograma de 30 fps (~1,2 s até lá); a 60 fps conta pelo tempo. */
export const PASSO_DA_COR = 0.08;
/** O mesmo para o véu do rolar: mais depressa, para acompanhar a mão. */
export const PASSO_DO_VEU = 0.15;
/** O passo de um fotograma de `dt` segundos, para a cor andar ao mesmo ritmo a 30 e a 60 fps. */
export const passoNoTempo = (passo: number, dt: number): number => 1 - Math.pow(1 - passo, dt * FPS_DA_SALA);
/** Sair de uma capa: a cor espera um pouco, e de capa em capa desliza sem voltar ao meio. */
export const VOLTA_DA_COR_MS = 350;
/** O rato parado numa capa este tempo toca o refrão (o rato a passar não toca nada). */
export const ESPERA_DO_REFRAO_MS = 900;
/**
 * A resolução do desenho, em fração da largura da janela: a seda tem uma aresta, e a meia
 * resolução de antes (boa para a tinta, que era só névoa) via-se aos degraus. A aresta
 * leva a sua suavização no shader, e o resto é macio.
 */
export const RESOLUCAO_DA_SALA = 0.75;
/** A largura máxima do desenho, em píxeis. */
export const LARGURA_MAXIMA_DA_SALA = 1280;

// --- As ondas da batida -----------------------------------------------------------
/** Quantas ondas cabem ao mesmo tempo (duas `vec4` no shader). */
export const ONDAS_DA_SEDA = 8;
/** Quanto vive uma onda, em segundos: a partir daqui a forma é zero. */
export const VIDA_DA_ONDA_S = 2.6;
/**
 * O menos que pode haver entre duas ondas. Com oito lugares e esta folga, o lugar mais
 * velho já tem uma onda morta quando é preciso (8 × 0,33 s > 2,6 s): na maquete, a nona
 * apagava uma que ainda se via, e era o "muda num frame". Bombos mais juntos do que isto
 * (os rolos de 808) vão na onda que já passa.
 */
export const ENTRE_ONDAS_S = 0.33;

const suave = (a: number, b: number, x: number) => {
  const t = limitarDe(0, 1, (x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
function limitarDe(a: number, b: number, v: number) { return Math.min(b, Math.max(a, v)); }

/** A altura de uma onda com `idade` segundos: sobe em 0,2 s a começar devagar e morre até zero. */
export function formaDaOnda(idade: number): number {
  if (idade < 0 || idade >= VIDA_DA_ONDA_S) return 0;
  return suave(0, 0.2, idade) * Math.exp(-idade * 1.7) * suave(VIDA_DA_ONDA_S, 1.9, idade);
}
/** Onde vai a onda, na largura da seda: nasce à esquerda e atravessa-a. */
export const posicaoDaOnda = (idade: number): number => -3.6 + idade * 3.6;

/** As ondas vivas: há quanto tempo nasceu cada uma e com que força. */
export type OndasDaSeda = { idades: Float32Array; forcas: Float32Array };
export function novasOndas(): OndasDaSeda {
  return { idades: new Float32Array(ONDAS_DA_SEDA).fill(99), forcas: new Float32Array(ONDAS_DA_SEDA) };
}
export function envelhecerOndas(o: OndasDaSeda, dt: number): void {
  for (let i = 0; i < ONDAS_DA_SEDA; i++) o.idades[i] = o.idades[i]! + dt;
}
/**
 * A onda de um bombo. `idade`: há quanto tempo foi (o detetor corre à frente do desenho).
 * Fica de fora (false) a que vem perto demais da anterior, e nunca se apaga uma viva.
 */
export function juntarOnda(o: OndasDaSeda, forca: number, idade = 0): boolean {
  let maisNova = Infinity;
  let lugar = 0;
  for (let i = 0; i < ONDAS_DA_SEDA; i++) {
    if (o.idades[i]! < maisNova) maisNova = o.idades[i]!;
    if (o.idades[i]! > o.idades[lugar]!) lugar = i;
  }
  if (maisNova - idade < ENTRE_ONDAS_S || o.idades[lugar]! < VIDA_DA_ONDA_S) return false;
  o.idades[lugar] = idade;
  o.forcas[lugar] = forca;
  return true;
}
export const haOndas = (o: OndasDaSeda): boolean => o.idades.some((a) => a < VIDA_DA_ONDA_S);
/** A força visual de um bombo do detetor do PC (0,82 a 1): de 0,55 a 1, para o forte se distinguir. */
export const forcaDaOnda = (doDetetor: number): number => limitarDe(0.4, 1, 0.55 + ((doDetetor - 0.82) / 0.18) * 0.45);
/** Para o shader: onde vai cada onda e a altura dela (força × forma). */
export function ondasParaOShader(o: OndasDaSeda, posicoes: Float32Array, alturas: Float32Array): void {
  for (let i = 0; i < ONDAS_DA_SEDA; i++) {
    posicoes[i] = posicaoDaOnda(o.idades[i]!);
    alturas[i] = o.forcas[i]! * formaDaOnda(o.idades[i]!);
  }
}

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
 * Ao rolar (y em píxeis): o véu da sala (0 a 1, escurece para as prateleiras se lerem)
 * e o palco a apagar-se. O topo não ganha fundo (8/12): o rolo apaga-se antes dele.
 */
export function rolarDoPalco(y: number): { veu: number; heroi: number; subida: number } {
  const k = Math.min(1, Math.max(0, y) / 300);
  return {
    veu: limitar(y / 420, 0, 1),
    heroi: limitar(1 - k * 1.1, 0, 1),
    subida: Math.max(0, y) * 0.35,
  };
}

/** A letra do título do palco: grande, e mais pequena num título comprido (uma linha só, ou duas). */
export function letraDoTitulo(titulo: string): number {
  const n = [...titulo].length;
  return n <= 16 ? 56 : n <= 26 ? 46 : n <= 40 ? 38 : 32;
}
