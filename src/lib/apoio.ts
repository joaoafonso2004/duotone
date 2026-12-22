/**
 * A janela "Enjoying Duotone?" (22/12, `docs/apoiar-janela-maquete.html`, a 2; o João: "só uma
 * janela que basicamente mostrasse o support duotone ... só deve aparecer 1 vez para cada user
 * depois de ligarem a 9.2.0 pela primeira vez"). Puro: `scripts/test-apoio.ts`.
 *
 * Uma vez por CONTA (`pref:apoioVisto`, que viaja), e só a quem já usava a app: pedir ajuda a
 * quem chegou agora é cedo. Espera uns segundos sossegados na Home, sem nada por cima.
 */
export const GUARDADAS_PARA_PEDIR = 10;
/** Quanto se espera na Home, com tudo livre. O resumo do mês e a story do ano vão à frente. */
export const ESPERA_DO_APOIO_MS = 6000;

export function podePedirApoio(e: {
  /** Já se viu nesta conta, ou `null` se ainda não se leu. */
  visto: boolean | null;
  /** Quantas guardadas havia ao abrir a app; `null` se a biblioteca ainda não se leu. */
  guardadasAoAbrir: number | null;
  aberturaAFrente: boolean; semRede: boolean; naHome: boolean;
}): boolean {
  return e.visto === false && e.guardadasAoAbrir !== null && e.guardadasAoAbrir >= GUARDADAS_PARA_PEDIR
    && !e.aberturaAFrente && !e.semRede && e.naHome;
}

/** O que a janela diz, igual nas duas plataformas. */
export const FRASES_DO_APOIO = {
  titulo: 'Enjoying Duotone?',
  texto: 'It’s free to use. If you’d like to help, a small donation keeps the server running.',
  estrela: 'Leave a star',
  naoAgora: 'Not now',
} as const;
