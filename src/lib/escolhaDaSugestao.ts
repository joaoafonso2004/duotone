/**
 * Que sugestão o Smart Shuffle mete na fila, e quando não mete nenhuma.
 *
 * A descoberta já ordenava as candidatas pela posição no Deezer e pelo gosto,
 * mas a pontuação perdia-se pelo caminho: o leitor recebia faixas soltas e
 * metia a primeira que servisse, fosse qual fosse (auditoria de 16/9, ponto 6).
 * Agora cada candidata traz a sua proveniência até aqui.
 *
 * Sem imports de runtime: `scripts/test-escolha-da-sugestao.ts` corre em Node
 * puro.
 */

export type Proveniencia = {
  /** A âncora que a trouxe, pela chave (`chaveDeArtista`). */
  ancora: string;
  /** A faixa é do próprio artista âncora. */
  propria: boolean;
  /** Posição na lista do Deezer para essa âncora: 0 é a própria. */
  posicaoNoCatalogo: number;
  /** Catálogo + gosto, 0 a 2 (`pontuarPorGosto`). */
  pontos: number;
  /** 0 é a faixa mais ouvida do artista no Deezer, 1 a segunda, etc. */
  ronda: number;
};

/**
 * O mínimo para entrar na fila sozinha: o próprio artista âncora ou um dos
 * dez primeiros semelhantes do Deezer. Mais abaixo, o catálogo já está a
 * adivinhar, e ninguém está lá para corrigir a escolha. Decisão do João a 16/9.
 */
export const POSICAO_MAXIMA_NO_CATALOGO = 10;

export function confiante(p: Proveniencia | undefined): p is Proveniencia {
  return !!p && (p.propria || p.posicaoNoCatalogo <= POSICAO_MAXIMA_NO_CATALOGO);
}

/** Em intervalos, para a analítica: sem conteúdo nenhum da pessoa. */
export function intervaloDosPontos(pontos: number): 'baixo' | 'medio' | 'alto' {
  if (pontos >= 1.5) return 'alto';
  if (pontos >= 1) return 'medio';
  return 'baixo';
}

/**
 * As candidatas pela ordem em que devem entrar, só as de confiança.
 *
 * - **Primeiro a âncora da música que está a tocar**, depois as das ouvidas
 *   antes, pela ordem de `ancorasDoContexto`. As outras vêm a seguir, pela
 *   ordem em que apareceram.
 * - **As âncoras alternam**, como na descoberta: senão as três primeiras
 *   sugestões voltavam a ser todas do mesmo lado.
 * - **Dentro de uma âncora, uma faixa por artista antes da segunda**, e em
 *   cada ronda o artista com mais pontos primeiro. Por pontos puros, o melhor
 *   artista dava as cinco sugestões seguintes.
 * - **As do próprio artista âncora só no fim** (30/9). Eram as primeiras: o
 *   artista que está a tocar tem sempre os pontos mais altos (é o primeiro do
 *   catálogo e o mais ouvido), e por isso a sugestão era quase sempre uma
 *   faixa DELE que a pessoa não tinha -- muitas vezes por não a querer. "Vai
 *   buscar uma música random do artista que estavas a ouvir", nas palavras de
 *   quem a ouviu. Os semelhantes, ordenados pelo gosto, são o que o Smart
 *   Shuffle promete; as do próprio só entram se não houver mais nenhuma.
 *
 * Sem nenhuma de confiança devolve vazio, e o leitor não mete nada.
 */
export function ordenarParaInserir<T>(
  candidatas: readonly T[],
  proveniencia: (t: T) => Proveniencia | undefined,
  ancorasDoContexto: readonly string[] = [],
): T[] {
  type Entrada = { t: T; p: Proveniencia; i: number };
  const semelhantes = new Map<string, Entrada[]>();
  const proprias = new Map<string, Entrada[]>();
  candidatas.forEach((t, i) => {
    const p = proveniencia(t);
    if (!confiante(p)) return;
    const grupos = p.propria ? proprias : semelhantes;
    const grupo = grupos.get(p.ancora);
    if (grupo) grupo.push({ t, p, i }); else grupos.set(p.ancora, [{ t, p, i }]);
  });

  const lugar = (ancora: string) => {
    const i = ancorasDoContexto.indexOf(ancora);
    return i < 0 ? ancorasDoContexto.length : i;
  };
  const alternar = (grupos: Map<string, Entrada[]>): T[] => {
    const ordemDosGrupos = [...grupos.keys()]
      .map((ancora, i) => ({ ancora, i }))
      .sort((a, b) => lugar(a.ancora) - lugar(b.ancora) || a.i - b.i)
      .map((g) => grupos.get(g.ancora)!
        .sort((a, b) => a.p.ronda - b.p.ronda || b.p.pontos - a.p.pontos || a.i - b.i));
    const saida: T[] = [];
    for (let r = 0; ; r++) {
      let houve = false;
      for (const grupo of ordemDosGrupos) {
        if (r < grupo.length) { saida.push(grupo[r].t); houve = true; }
      }
      if (!houve) break;
    }
    return saida;
  };
  return [...alternar(semelhantes), ...alternar(proprias)];
}

/** Uma candidata à espera de lugar: de que artista é, e de que artista da pessoa veio. */
export type NaReserva<T> = { t: T; artista: string; ancora: string };

/**
 * Que candidata da reserva cabe num lugar da fila (24/12). Devolve o índice, ou -1.
 *
 * - melhor uma parecida com a música que toca imediatamente antes: é aí que uma
 *   sugestão soa a continuação e não a engano;
 * - nunca encostada a outra do mesmo artista, se houver alternativa;
 * - e um artista já sugerido nesta fila espera pelos outros.
 *
 * Em empate manda a ordem da reserva, que já vem pela pontuação (`ordenarParaInserir`).
 */
export function escolherParaOLugar<T>(
  reserva: readonly NaReserva<T>[],
  { antes, depois, usados }: { antes: string; depois: string; usados: ReadonlySet<string> },
): number {
  let melhor = -1, pontos = -Infinity;
  reserva.forEach((c, i) => {
    const encostada = !!c.artista && (c.artista === antes || c.artista === depois);
    const p = (c.ancora && c.ancora === antes ? 2 : 0) - (encostada ? 4 : 0) - (usados.has(c.artista) ? 3 : 0);
    if (p > pontos) { pontos = p; melhor = i; }
  });
  return melhor;
}
