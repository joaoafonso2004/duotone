/**
 * As medidas de um cartão no ecrã (o que sobrou do "entrar pelo quadrado").
 *
 * De 24/11 a 8/12 tocar numa playlist, numa pasta, numa mistura ou num artista fazia
 * a cor da página crescer do cartão e a capa voar para o topo, com a página a abrir
 * por baixo sem animação. Saiu a 8/12 (o plano da fluidez, decisão do João depois de
 * comparar com o Spotify): eram ~1 s em duas fases, com a página quase vazia ~200 ms
 * a meio, e a navegação só começava quando a cor tapava o ecrã. Agora as páginas
 * abrem com o deslizar nativo do iOS (`state/vooDoQuadrado.ts`).
 */

export type Retangulo = { x: number; y: number; width: number; height: number };
export type FormaDoQuadrado = 'quadrado' | 'circulo';
