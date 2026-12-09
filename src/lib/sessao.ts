/**
 * Esta abertura da app (10/12, o João: "sempre que reinicio a app, volta o mesmo
 * feed ao Discover e ao New to you! Isto é gravíssimo"). O que tem de mudar de
 * cada vez que se abre a app (o lote do New to you, a ordem do Discover, as
 * prateleiras que são um conjunto) usa isto em vez do dia. Dentro da mesma
 * abertura não muda: uma lista que se mexe sozinha enquanto se olha é pior.
 */
export const INICIO_DA_SESSAO = Date.now();

/** Uma semente de 31 bits para `baralharComSemente`, a mesma durante a abertura. */
export const SEMENTE_DA_SESSAO = Math.floor(INICIO_DA_SESSAO / 1000) % 2_147_483_647;
