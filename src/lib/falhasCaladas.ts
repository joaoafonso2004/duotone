/**
 * As falhas caladas (25/12): a app diz que está a tocar e nada anda, a fila acaba com o
 * Radio ligado, o Smart shuffle fica sem sugestões. Nenhuma dá erro, e por isso nenhuma
 * se via: descobriam-se quando alguém se queixava. Aqui só se decide se o som está parado;
 * quem regista é `state/falhasCaladas.ts`.
 *
 * Sem imports de runtime: `scripts/test-falhas-caladas.ts` corre em Node puro.
 */

export type TipoDeFalhaCalada =
  /** Diz que toca, e a posição não anda. */
  | 'som-parado'
  /** A música acabou e não havia seguinte, com o Radio, o Autoplay ou o repetir ligados. */
  | 'fila-acabou'
  /** O Smart shuffle ligado, sem nenhuma sugestão à frente, depois de várias procuras. */
  | 'smart-sem-sugestoes'
  /** Uma Jam que se enche sozinha ficou sem nada na fila. */
  | 'jam-sem-musicas'
  /** A fila e a posição não chegaram ao disco (30/12): a app volta a abrir com as de antes. */
  | 'sessao-por-gravar'
  /** Uma escuta não chegou ao disco: não conta nas estatísticas. */
  | 'escuta-por-gravar';

/** De quanto em quanto se olha. Só com a música a tocar, e sem pedido nenhum. */
export const AMOSTRA_DO_SOM_MS = 20_000;
/** Menos do que isto pode ser só uma rede lenta. */
export const SOM_PARADO_MS = 60_000;
/** O que a posição tem de andar para se dizer que anda. */
const ANDOU_MS = 2_000;

export type AmostraDoSom = {
  agora: number;
  /** `null` sem música. */
  faixa: string | null;
  aTocar: boolean;
  posicaoMs: number;
  /** Sem rede, ou com um aviso à vista: a pessoa já sabe porquê. */
  explicado: boolean;
  /**
   * O PC adormecido também não corre os relógios, e isso não é uma falha. No iPhone é: a
   * app só fica suspensa quando a música parou.
   */
  suspensaConta: boolean;
};

/** Desde quando a posição não sai do mesmo sítio. */
export type EstadoDoSom = { faixa: string; posicaoMs: number; desde: number; visto: number; dita: boolean };

export type Parecer = {
  estado: EstadoDoSom | null;
  /** Passou o limite agora (uma vez por paragem). */
  parou?: { segundos: number; aMeio: boolean; suspensa: boolean };
  /** Voltou a andar depois de se ter dito que parou. */
  voltou?: { segundos: number };
};

export function vigiarOSom(antes: EstadoDoSom | null, a: AmostraDoSom): Parecer {
  if (!a.faixa || !a.aTocar || a.explicado) return { estado: null };
  const novo: EstadoDoSom = { faixa: a.faixa, posicaoMs: a.posicaoMs, desde: a.agora, visto: a.agora, dita: false };
  if (!antes || antes.faixa !== a.faixa) return { estado: novo };
  if (Math.abs(a.posicaoMs - antes.posicaoMs) >= ANDOU_MS) {
    return antes.dita
      ? { estado: novo, voltou: { segundos: Math.round((a.agora - antes.desde) / 1000) } }
      : { estado: novo };
  }
  const suspensa = a.agora - antes.visto > AMOSTRA_DO_SOM_MS * 3;
  if (suspensa && !a.suspensaConta) return { estado: novo };
  const parado = a.agora - antes.desde;
  if (antes.dita || parado < SOM_PARADO_MS) return { estado: { ...antes, visto: a.agora } };
  return {
    estado: { ...antes, visto: a.agora, dita: true },
    parou: { segundos: Math.round(parado / 1000), aMeio: a.posicaoMs > 1000, suspensa },
  };
}

/** Uma falha que se repete não enche a tabela: uma por tipo de 10 em 10 minutos, e 10 por abertura da app. */
export const ENTRE_IGUAIS_MS = 10 * 60_000;
export const MAXIMO_POR_ABERTURA = 10;
export function deveMandar(ultima: number | undefined, mandadas: number, agora: number): boolean {
  return mandadas < MAXIMO_POR_ABERTURA && (ultima === undefined || agora - ultima >= ENTRE_IGUAIS_MS);
}
