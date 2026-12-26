/**
 * Quanto se esperou pela página de um artista e pela pesquisa (26/12): as duas foram
 * dadas por lentas e o relatório só dizia quantos pedidos houve, não quanto demoraram.
 * As últimas de cada uma, em memória, para o relatório de reprodução. Sem o que se
 * procurou nem o nome do artista. Sem imports: `scripts/test-pagina-do-artista-rapida.ts`.
 */
export type Espera = 'artista' | 'pesquisa';
const NOMES: Record<Espera, string> = { artista: 'artist page', pesquisa: 'search box' };
const ULTIMAS = 12;
const registos: Record<Espera, string[]> = { artista: [], pesquisa: [] };

const segundos = (ms: number) => `${(Math.max(0, ms) / 1000).toFixed(ms < 995 ? 2 : 1)}s`;

export function registarEspera(tipo: Espera, ms: number, como: string): void {
  registos[tipo].push(`${segundos(ms)} (${como})`);
  if (registos[tipo].length > ULTIMAS) registos[tipo].shift();
}

/** A secção do relatório. */
export function textoDasEsperas(): string {
  return ['== Artist pages and searches (last ones, oldest first) ==',
    ...(Object.keys(NOMES) as Espera[]).map((t) => `  ${NOMES[t]}: ${registos[t].join(', ') || 'none yet'}`),
  ].join('\n');
}

export { segundos as segundosDaEspera };
