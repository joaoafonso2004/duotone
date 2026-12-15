/**
 * Quem é o artista de uma página aberta a partir de uma música (15/12).
 *
 * Um nome não é um artista: o "Isak" de "Goodbye To A Lover Again" (a música de
 * um amigo) abria a página do Isak português da biblioteca, porque a página só
 * conhecia o nome. Agora o link do artista de uma música leva a música, e a
 * página decide pelo ID do catálogo (o Deezer, `track_catalog.artista_id`) e,
 * sem ele, pelo canal que a própria música prova.
 *
 * Aqui fica a parte pura da decisão (testada em Node, sem imports em runtime);
 * a que vai à rede é o `hooks/useIdentidadeDoArtista.ts`.
 */

export type DecisaoDaIdentidade<T> = {
  /**
   * A página é a do artista da MÚSICA, e não a que o nome dá: nada se decide pelo
   * nome (a foto, os parecidos, a pesquisa). Um homónimo, ou um artista que não
   * está na biblioteca.
   */
  pelaMusica: boolean;
  /** As músicas da biblioteca que são deste artista. */
  faixas: T[];
};

/**
 * A decisão pelos IDs, ou `null` se eles não chegam para decidir.
 *
 * `doNome`: as músicas da biblioteca com este nome (o grupo dos Artists).
 * `idDe`: o ID do artista de cada uma, se o catálogo o sabe E for deste nome (um
 * convidado tem o ID do artista principal da música, que não conta).
 *
 * O artista da biblioteca é o ID mais frequente entre as dela. Se a música é
 * dele, a página é a de sempre, sem as que se sabe serem de outro; se não, é um
 * homónimo e só ficam as dele.
 */
export function decidirPelosIds<T>(
  idDaMusica: number | null,
  doNome: readonly T[],
  idDe: (t: T) => number | null,
  musicaNaBiblioteca: boolean,
): DecisaoDaIdentidade<T> | null {
  if (!doNome.length) return { pelaMusica: true, faixas: [] };
  // Sem o ID dela, uma música da biblioteca com este nome é deste nome.
  if (!idDaMusica) return musicaNaBiblioteca ? { pelaMusica: false, faixas: [...doNome] } : null;
  const contagem = new Map<number, number>();
  for (const t of doNome) {
    const id = idDe(t);
    if (id) contagem.set(id, (contagem.get(id) ?? 0) + 1);
  }
  if (!contagem.size) return musicaNaBiblioteca ? { pelaMusica: false, faixas: [...doNome] } : null;
  let principal = 0;
  let maximo = 0;
  for (const [id, n] of contagem) {
    // Num empate ganha o da música: não há razão para a tirar de casa.
    if (n > maximo || (n === maximo && id === idDaMusica)) { principal = id; maximo = n; }
  }
  if (principal === idDaMusica) {
    return { pelaMusica: false, faixas: doNome.filter((t) => { const id = idDe(t); return !id || id === idDaMusica; }) };
  }
  return { pelaMusica: true, faixas: doNome.filter((t) => idDe(t) === idDaMusica) };
}

/**
 * Sem IDs, pelos canais: a música e as da biblioteca levam cada uma ao seu canal.
 * Dois canais diferentes são dois artistas. Sem um dos dois (sem rede, ou sem
 * canal) não se pode dizer, e fica a página de sempre.
 */
export function decidirPelosCanais<T>(
  canalDaMusica: string | null | undefined,
  canalDaBiblioteca: string | null | undefined,
  doNome: readonly T[],
): DecisaoDaIdentidade<T> {
  if (canalDaMusica && canalDaBiblioteca && canalDaMusica !== canalDaBiblioteca) return { pelaMusica: true, faixas: [] };
  return { pelaMusica: false, faixas: [...doNome] };
}

/** A música de onde se abriu entra primeiro nas provas do canal; as da biblioteca a seguir, sem repetir. */
export function provasDaPagina<T extends { source: string; sourceId: string }>(
  decisao: DecisaoDaIdentidade<T>, musica: T | null | undefined,
): T[] {
  if (!decisao.pelaMusica || !musica) return decisao.faixas.length || !musica ? decisao.faixas : [musica];
  const chave = (t: T) => `${t.source}:${t.sourceId}`;
  const daMusica = chave(musica);
  return [musica, ...decisao.faixas.filter((t) => chave(t) !== daMusica)];
}
