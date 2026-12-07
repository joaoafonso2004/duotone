/**
 * Os pesos por género nas descobertas (7/12, o D3 do PLANO-FEEDBACK-2026-12-03).
 *
 * O pedido: o Discover daily com ~70 % dos dois géneros que mais se ouvem, ~20 %
 * dos vizinhos dos artistas de topo e ~10 % de fora, e as outras prateleiras de
 * descoberta com os mesmos pesos.
 *
 * O género de um artista é o do catálogo nas músicas dele que a biblioteca tem
 * (`track_catalog.genero`, o mesmo das misturas por género): sem pedido nenhum. Os
 * géneros de topo saem das escutas por artista (o perfil do aparelho: os últimos 30
 * dias contam a quadruplicar), somadas pelo género de cada um.
 *
 * Os pesos aplicam-se aos CANDIDATOS a âncora, antes do sorteio
 * (`alvosDeProcura`): as âncoras dos géneros de topo saem mais vezes, e cada uma leva
 * lugares na medida do peso (`repartir`). Três lados:
 *
 *  - `topo`: o género do artista é um dos de topo (70 %);
 *  - `vizinhos`: um artista que se ouve, de outro género ou sem género conhecido (20 %);
 *  - `fora`: os vizinhos das playlists, de outro género (10 %).
 *
 * Um lado vazio não fica com a sua parte: reparte-se pelos outros, na mesma
 * proporção. Sem géneros conhecidos, os pesos ficam como estavam.
 *
 * Puro, sem imports: `scripts/test-pesos-por-genero.ts`.
 */

export const PARTES = { topo: 0.7, vizinhos: 0.2, fora: 0.1 } as const;
export type Lado = keyof typeof PARTES;
/** Quantos géneros contam como "de topo". */
export const GENEROS_DE_TOPO = 2;

/**
 * O género de cada artista: o mais frequente nas faixas dele que o catálogo
 * conhece. `artistaDe` e `generoDe` dão as chaves (a do artista e a do género);
 * `null` deixa a faixa de fora. No empate, a chave mais pequena, para a escolha ser
 * sempre a mesma.
 */
export function generosDosArtistas<T>(
  faixas: readonly T[],
  artistaDe: (t: T) => string | null,
  generoDe: (t: T) => string | null,
): Map<string, string> {
  const contas = new Map<string, Map<string, number>>();
  for (const f of faixas) {
    const g = generoDe(f);
    if (!g) continue;
    const a = artistaDe(f);
    if (!a) continue;
    const doArtista = contas.get(a) ?? new Map<string, number>();
    doArtista.set(g, (doArtista.get(g) ?? 0) + 1);
    contas.set(a, doArtista);
  }
  const saida = new Map<string, string>();
  for (const [a, porGenero] of contas) {
    let melhor: string | null = null;
    let n = 0;
    for (const [g, c] of porGenero) {
      if (c > n || (c === n && melhor !== null && g < melhor)) { melhor = g; n = c; }
    }
    if (melhor) saida.set(a, melhor);
  }
  return saida;
}

/** Os géneros que mais se ouvem: as escutas de cada artista somadas pelo género dele. */
export function generosDeTopo(
  escutas: ReadonlyMap<string, number>,
  generoDe: ReadonlyMap<string, string>,
  quantos: number = GENEROS_DE_TOPO,
): string[] {
  const porGenero = new Map<string, number>();
  for (const [artista, n] of escutas) {
    const g = generoDe.get(artista);
    if (!g || !(n > 0)) continue;
    porGenero.set(g, (porGenero.get(g) ?? 0) + n);
  }
  return [...porGenero]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, Math.max(0, quantos))
    .map(([g]) => g);
}

export function ladoDe(
  c: { chave: string; doPerfil: boolean },
  generoDe: ReadonlyMap<string, string>,
  topo: readonly string[],
): Lado {
  const g = generoDe.get(c.chave);
  if (g && topo.includes(g)) return 'topo';
  return c.doPerfil ? 'vizinhos' : 'fora';
}

/**
 * Os pontos de cada candidato com os pesos por género: cada lado soma a sua parte do
 * total (o total não muda), e dentro dele cada um fica na proporção que tinha. Sem
 * géneros de topo, os pontos de antes.
 */
export function pesarPorGenero(
  candidatos: readonly { chave: string; pontos: number; doPerfil: boolean }[],
  generoDe: ReadonlyMap<string, string>,
  topo: readonly string[],
): number[] {
  const pontos = candidatos.map((c) => (Number.isFinite(c.pontos) && c.pontos > 0 ? c.pontos : 0));
  if (!topo.length) return pontos;
  const lados = candidatos.map((c) => ladoDe(c, generoDe, topo));
  const total = pontos.reduce((s, p) => s + p, 0);
  if (!(total > 0)) return pontos;
  const somaDoLado = new Map<Lado, number>();
  lados.forEach((l, i) => somaDoLado.set(l, (somaDoLado.get(l) ?? 0) + pontos[i]!));
  const presentes = ([...somaDoLado].filter(([, s]) => s > 0).map(([l]) => l));
  const partes = presentes.reduce((s, l) => s + PARTES[l], 0);
  return pontos.map((p, i) => {
    const l = lados[i]!;
    const soma = somaDoLado.get(l) ?? 0;
    if (!(soma > 0) || !(partes > 0)) return 0;
    return (p / soma) * (PARTES[l] / partes) * total;
  });
}
