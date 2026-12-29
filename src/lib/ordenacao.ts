/**
 * As ordens das listas, partilhadas pelas duas plataformas.
 *
 * A regra que este ficheiro serve: **a decisão é partilhada, só o desenho é que
 * é por plataforma**. Custou aprendê-la — o mesmo perfil enquadrava a capa de
 * duas maneiras e tirava a cor de duas fontes, e dava resultados diferentes no
 * telemóvel e no PC.
 *
 * As três decisões que estavam duplicadas, e em que já divergiam:
 *
 *  - **comparar texto** — o PC usava `sensitivity: 'base'` e o telemóvel não,
 *    por isso `Ángel` e `angel` ordenavam em sítios diferentes;
 *  - **ordenar artistas** — o PC pelo histórico de escuta, o telemóvel pelo
 *    número de faixas;
 *  - **filtrar artistas** — o PC por pedaço da chave canónica, o telemóvel pelo
 *    comparador de pesquisa sem acentos. A mesma palavra dava listas
 *    diferentes.
 *
 * Funções puras -- ver scripts/test-ordenacao.ts.
 */

/** Ignora maiúsculas e acentos: `Ángel`, `ángel` e `ANGEL` valem o mesmo. */
export function compararTexto(a: string, b: string): number {
  return (a ?? '').localeCompare(b ?? '', undefined, { sensitivity: 'base' });
}

export type OrdemDeFaixas = 'title' | 'artist' | 'duration' | 'album';

export function ordenarFaixas<T extends { title: string; artist: string | null; durationSeconds?: number | null }>(
  faixas: readonly T[],
  modo: OrdemDeFaixas,
  /**
   * O texto por que se ordena, quando não é o campo cru: a lista mostra o
   * título limpo e o artista a sério (`tituloDaFaixa`/`displayArtist`), e
   * ordenar pelo `title` do upload punha "Juice WRLD - X" nos J com o ecrã a
   * dizer "X". Por parâmetro para este ficheiro continuar sem imports.
   */
  texto: { titulo?: (t: T) => string; artista?: (t: T) => string; album?: (t: T) => string | null } = {},
): T[] {
  const titulo = texto.titulo ?? ((t: T) => t.title);
  const artista = texto.artista ?? ((t: T) => t.artist ?? '');
  const copia = [...faixas];
  if (modo === 'album') {
    // Por álbum (7/12, o pedido de um amigo): os álbuns de A a Z, cada um com as
    // suas juntas e pela ordem em que estavam (o sort é estável), o artista a
    // separar dois álbuns com o mesmo nome. Sem álbum conhecido, no fim.
    const album = texto.album ?? ((t: T) => (t as { album?: string | null }).album ?? null);
    const chave = new Map<T, string | null>(copia.map((t) => [t, album(t)?.trim() || null] as [T, string | null]));
    return copia.sort((a, b) => {
      const x = chave.get(a) ?? null;
      const y = chave.get(b) ?? null;
      if (!x || !y) return x === y ? 0 : x ? -1 : 1;
      return compararTexto(x, y) || compararTexto(artista(a), artista(b));
    });
  }
  if (modo === 'duration') {
    // Sem duração conhecida vai para o fim, e não para a frente como faria um
    // zero: uma faixa por medir não é a mais curta da biblioteca.
    return copia.sort((a, b) => {
      const x = a.durationSeconds ?? Infinity;
      const y = b.durationSeconds ?? Infinity;
      return x !== y ? x - y : compararTexto(titulo(a), titulo(b));
    });
  }
  if (modo === 'artist') {
    return copia.sort((a, b) =>
      compararTexto(artista(a), artista(b)) || compararTexto(titulo(a), titulo(b)));
  }
  // O título lê-se uma vez por música, e não duas por comparação: o limpo custa contas.
  return copia.map((t) => ({ t, titulo: titulo(t) })).sort((a, b) => compararTexto(a.titulo, b.titulo)).map(({ t }) => t);
}

export type GrupoOrdenavel = { nome: string; chave: string; faixas: readonly unknown[] };

/**
 * Artistas por ESCUTA, e não por alfabeto.
 *
 * A ordem alfabética parece neutra e é o contrário: põe à cabeça tudo o que
 * começa por símbolo ou número, que é onde se acumulam os nomes que a extração
 * não acertou. Quem tem duzentos artistas não procura pelo nome, procura por
 * quem ouve.
 *
 * O `ranking` vem do histórico e pode não conhecer toda a gente; quem não está
 * lá ordena-se pelo peso na biblioteca, que é o melhor sinal que sobra.
 */
export function ordenarArtistas<T extends GrupoOrdenavel>(
  grupos: readonly T[],
  ranking: ReadonlyMap<string, number> = new Map(),
  favoritos: ReadonlySet<string> = new Set(),
): T[] {
  return [...grupos].sort((a, b) => {
    // Os favoritos ficam ACIMA de tudo, e entre eles vale a ordem do costume.
    // Favoritar existe para os pôr à mão: um favorito abaixo de alguém que se
    // ouviu mais nesta semana não servia de nada.
    const fa = favoritos.has(a.chave) ? 0 : 1;
    const fb = favoritos.has(b.chave) ? 0 : 1;
    if (fa !== fb) return fa - fb;
    const ra = ranking.get(a.chave) ?? Infinity;
    const rb = ranking.get(b.chave) ?? Infinity;
    if (ra !== rb) return ra - rb;
    if (a.faixas.length !== b.faixas.length) return b.faixas.length - a.faixas.length;
    return compararTexto(a.nome, b.nome);
  });
}
