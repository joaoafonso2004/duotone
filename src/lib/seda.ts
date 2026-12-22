/**
 * Os botões de seda (22/12, `docs/metal-e-seda-maquete.html`; o João: "adorei os botoes
 * cortados de seda quero esses de origem"): cada botão que não toca música é um corte do
 * tecido que passa por trás da app. O metal continua a ser só do som.
 *
 * A cor é a do que toca quando o acento é "Follow the cover"; com o Steel é um cinzento
 * neutro. Aqui vive o que as duas plataformas partilham; o tecido do PC é ao vivo
 * (`desktop/sedaDosBotoes.web.ts`) e o do iPhone são imagens (`scripts/gerar-seda.mjs`).
 */
import type { PaletaDaSala } from './salaDoPalco';

/** Como se mostra que um botão está ligado, sem contorno (o João: "nao gostei do outline"). */
export type SedaLigada = 'luz' | 'cetim';
export const SEDAS_LIGADAS: readonly SedaLigada[] = ['luz', 'cetim'];
/** A luz por trás do tecido, a de origem. */
export const LIGADA_DE_ORIGEM: SedaLigada = 'luz';
export const NOMES_DA_SEDA_LIGADA: Record<SedaLigada, string> = { luz: 'Backlit', cetim: 'Light satin' };
export const lerSedaLigada = (v: unknown): SedaLigada => (SEDAS_LIGADAS.includes(v as SedaLigada) ? v as SedaLigada : LIGADA_DE_ORIGEM);

/** O tecido sem a cor da capa: cinzento, sem azul nenhum. */
export const TECIDO_NEUTRO: PaletaDaSala = [
  { r: 142, g: 143, b: 147 },
  { r: 78, g: 79, b: 83 },
  { r: 112, g: 113, b: 117 },
];

type Cor = PaletaDaSala[number];
const vezes = (c: Cor, k: number): Cor => ({ r: c.r * k, g: c.g * k, b: c.b * k });

/**
 * As três cores do tecido de um botão. Mais escuras do que as da Seda do fundo, para a letra
 * branca se ler em qualquer capa; o lado claro (o "Light satin") quase não tem cor.
 */
export function coresDoTecido(p: PaletaDaSala, claro = false): PaletaDaSala {
  if (claro) return [p[0], p[1], p[2]].map((c) => ({ r: c.r * 0.5 + 118, g: c.g * 0.5 + 118, b: c.b * 0.5 + 118 })) as unknown as PaletaDaSala;
  return [vezes(p[0], 0.5), p[1], vezes(p[2], 0.55)];
}

/** A cor da lâmpada por trás de um botão ligado: a viva da capa, puxada para o branco. */
export function luzDoLigado(p: PaletaDaSala): string {
  const m = (c: number) => Math.round(c + (255 - c) * 0.42);
  return `rgb(${m(p[0].r)},${m(p[0].g)},${m(p[0].b)})`;
}

/** A fita do iPhone em píxeis, e o instante da Seda em que se fez (`scripts/gerar-seda.mjs`). */
export const FITA_DO_IPHONE = { largura: 1080, altura: 180, tempo: 21 } as const;

/**
 * Que pedaço da fita leva um botão, em pontos: a altura dela dá quatro quintos de fita, e
 * `corte` (de 0 a 1) escolhe onde, para dois botões lado a lado não saírem iguais. Fica-se
 * pela primeira metade, que é onde a cor da capa bate. A largura é a mínima: um botão mais
 * comprido estica a fita (`right: 0`), e não fica nenhuma ponta sem tecido.
 */
export function pedacoDaFita(altura: number, corte: number): { largura: number; altura: number; esquerda: number; cima: number } {
  const alta = altura / 0.8;
  const larga = alta * (FITA_DO_IPHONE.largura / FITA_DO_IPHONE.altura);
  return { largura: larga, altura: alta, esquerda: -(larga - alta) * 0.45 * Math.min(1, Math.max(0, corte)), cima: -alta * 0.1 };
}

/** O corte de um botão, tirado do nome dele: sempre o mesmo, e diferente do vizinho. */
export function corteDoNome(nome: string): number {
  let h = 7;
  for (let i = 0; i < nome.length; i++) h = (h * 31 + nome.charCodeAt(i)) % 997;
  return h / 996;
}

/**
 * O mesmo tecido, visto de perto: a câmara chega-se à fita, que passa a encher a tela, e as
 * pregas ficam mais fundas para se verem em 40 píxeis de altura. O teste confirma que cada
 * troca encontra a sua linha (`test-seda.ts`).
 */
export const TROCAS_DO_TECIDO: readonly (readonly [string, string])[] = [
  ['vec3 ro=vec3(-1.95,-.6,7.7)', 'vec3 ro=vec3(-.2,-.1,3.8)'],
  ['ro.xy*=rot(-.42);rd.xy*=rot(-.42);', 'ro.xy*=rot(-.16);rd.xy*=rot(-.16);'],
  ['col*=smoothstep(-.05,.42,uv.y);', ''],
  ['uTint,.3)*.5*exp', 'uTint,.3)*.24*exp'],
  ['uC1*1.15', 'uC1*.95'],
  ['const float LW=.62;', 'const float LW=3.;'],
  ['uTint,uCaixa;', 'uTint;'],
  ['(-uCaixa-ro)*inv,tb=(uCaixa-ro)*inv', '(-vec3(12.,3.6,1.6)-ro)*inv,tb=(vec3(12.,3.6,1.6)-ro)*inv'],
  ['p.yz*=rot(p.x*.5+t*1.1+.6+', 'p.yz*=rot(.05+.16*sin(p.x*.45+t*.9)+0.*'],
  ['p.z-=.045*sin(p.y*5.+p.x*1.1-uT*.9);', 'p.z-=.15*sin(p.y*2.8+p.x*2.3-uT*.4)+.02*sin(p.y*5.5+p.x*1.9+uT*.3);'],
];
