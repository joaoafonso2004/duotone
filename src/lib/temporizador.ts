/**
 * As contas do temporizador de dormir (28/12, a 3B de `docs/auditoria-2026-12-28-maquete.html`):
 * os minutos à escolha e a descida do volume nos últimos 30 segundos. O prazo e quem o vigia
 * continuam em `playerQueue.ts` e na store (`sleepTimerEndsAt`, um instante absoluto).
 *
 * Sem imports: `scripts/test-temporizador.ts`.
 */
export const MINUTOS_MINIMO = 5;
export const MINUTOS_MAXIMO = 120;
export const PASSO_DOS_MINUTOS = 5;
export const MINUTOS_DE_ORIGEM = 30;

/** Um número qualquer (do disco, do dedo) no degrau mais perto; o que não é número dá os 30 de origem. */
export function minutosCertos(n: unknown): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return MINUTOS_DE_ORIGEM;
  const noDegrau = Math.round(n / PASSO_DOS_MINUTOS) * PASSO_DOS_MINUTOS;
  return Math.max(MINUTOS_MINIMO, Math.min(MINUTOS_MAXIMO, noDegrau));
}

/** Onde está a bola na barra, de 0 a 1, e os minutos de um ponto dela. */
export const fraccaoDosMinutos = (min: number): number => (minutosCertos(min) - MINUTOS_MINIMO) / (MINUTOS_MAXIMO - MINUTOS_MINIMO);
export const minutosDaFraccao = (f: number): number => minutosCertos(MINUTOS_MINIMO + f * (MINUTOS_MAXIMO - MINUTOS_MINIMO));

/** Quanto dura a descida. */
export const DESCIDA_PARA_DORMIR_MS = 30_000;

/**
 * Quanto falta para a música parar, ou `null` se nada a vai parar. Com os minutos é o prazo;
 * com o "End of song" é o que resta desta música, à velocidade a que toca.
 */
export function faltaParaDormirMs(e: {
  fimEm: number | null; noFimDaFaixa: boolean; agora: number;
  posicaoS: number; duracaoS: number | null; velocidade: number;
}): number | null {
  if (e.fimEm) return Math.max(0, e.fimEm - e.agora);
  if (!e.noFimDaFaixa || !e.duracaoS || !(e.duracaoS > 0)) return null;
  const ritmo = e.velocidade > 0 ? e.velocidade : 1;
  return Math.max(0, ((e.duracaoS - e.posicaoS) / ritmo) * 1000);
}

/**
 * O volume da descida, de 1 a 0. Ao quadrado: a direito, o ouvido só dava por ela nos
 * últimos segundos, e acabava de repente.
 */
export function volumeParaDormir(faltaMs: number | null): number {
  if (faltaMs === null || !(faltaMs < DESCIDA_PARA_DORMIR_MS)) return 1;
  const x = Math.max(0, faltaMs) / DESCIDA_PARA_DORMIR_MS;
  return x * x;
}
