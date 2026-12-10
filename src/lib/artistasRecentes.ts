import { chaveDeArtista } from './artistName';
import type { PlayRow } from './listeningStats';

/**
 * Os artistas que se andam a ouvir, e as músicas deles que ainda não se ouviram
 * (10/12, o João: "tenho ouvido mais 2hollis e gunnr, e lil uzi vert, ainda não
 * apareceu nenhum desses artistas, também devia aparecer músicas que nunca ouvi dos
 * artistas que eu gosto").
 *
 * Os três estavam no top 7 dele, e o Discover não os mostrava por duas razões: as
 * âncoras das descobertas sorteiam-se entre ~25 artistas (os três saíam em ~1 dia em
 * 4), e das âncoras só se procurava o top 15 do catálogo, que para um artista
 * ouvido 700 vezes já está todo ouvido. Daqui saem as âncoras fixas do dia
 * (`ancorasRecentes`) e a fonte "Not heard yet" do For you (`api/ineditasDosTeus.ts`).
 *
 * Só o Discover lê isto: o perfil que o Smart Shuffle usa (`topArtistasQueContam`)
 * fica como estava.
 */

/** Quantos dias contam como "ando a ouvir". */
export const DIAS_DOS_RECENTES = 14;
/** Escutas na janela para um artista contar como recente. */
export const ESCUTAS_PARA_CONTAR = 5;
/** Títulos guardados por artista: as provas para o catálogo (`vizinhancaConfirmada`). */
const AMOSTRA_POR_ARTISTA = 8;

export type FaixaDaAmostra = Pick<PlayRow, 'source' | 'title' | 'artist'>;

/** Um artista que se anda a ouvir: o nome mais escrito, as escutas na janela e umas músicas dele. */
export type ArtistaRecente = { nome: string; chave: string; escutas: number; amostra: FaixaDaAmostra[] };

/** O artista que conta numa escuta (o do histórico do aparelho já vem lido). */
function artistaDaEscuta(r: PlayRow): string | null {
  const nome = r.artistaQueConta !== undefined ? r.artistaQueConta : r.artist?.trim();
  return nome && nome.toLowerCase() !== 'unknown artist' ? nome : null;
}

/**
 * Os mais ouvidos nos últimos `dias`, por escutas (sem os pesos do perfil, que
 * misturam meses: aqui pergunta-se só pelo agora). Abaixo de `minimo` escutas não
 * conta: duas músicas de um artista numa playlist não dizem que se anda a ouvi-lo.
 */
export function artistasRecentes(
  rows: readonly PlayRow[],
  agora: number,
  quantos: number,
  dias = DIAS_DOS_RECENTES,
  minimo = ESCUTAS_PARA_CONTAR,
): ArtistaRecente[] {
  const desde = agora - dias * 86_400_000;
  const porChave = new Map<string, { nomes: Map<string, number>; escutas: number; amostra: FaixaDaAmostra[]; titulos: Set<string> }>();
  for (const r of rows) {
    const em = Date.parse(r.playedAt);
    if (!Number.isFinite(em) || em < desde || em > agora + 60_000) continue;
    const nome = artistaDaEscuta(r);
    if (!nome) continue;
    const k = chaveDeArtista(nome);
    if (!k) continue;
    const a = porChave.get(k) ?? { nomes: new Map<string, number>(), escutas: 0, amostra: [], titulos: new Set<string>() };
    a.escutas++;
    a.nomes.set(nome, (a.nomes.get(nome) ?? 0) + 1);
    if (a.amostra.length < AMOSTRA_POR_ARTISTA && r.title && !a.titulos.has(r.title)) {
      a.titulos.add(r.title);
      a.amostra.push({ source: r.source, title: r.title, artist: r.artist });
    }
    porChave.set(k, a);
  }
  return [...porChave.entries()]
    .filter(([, a]) => a.escutas >= minimo)
    .map(([chave, a]) => ({
      nome: [...a.nomes].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0]![0],
      chave, escutas: a.escutas, amostra: a.amostra,
    }))
    .sort((x, y) => y.escutas - x.escutas || x.nome.localeCompare(y.nome))
    .slice(0, quantos);
}

/** Quantos artistas recentes entram de lado para escolher as âncoras do dia. */
export const RECENTES_DAS_ANCORAS = 6;

/**
 * As âncoras fixas das descobertas: os dois mais ouvidos agora, sempre, e um dos
 * quatro seguintes, a rodar com o dia. O resto das âncoras continua sorteado do
 * perfil (o gosto de sempre e a variedade). `quantas` é o máximo (menos com
 * poucos recentes).
 */
export function ancorasRecentes<T>(recentes: readonly T[], dia: number, quantas = 3): T[] {
  if (quantas <= 0) return [];
  const fixas = recentes.slice(0, Math.min(2, quantas));
  const resto = recentes.slice(2, RECENTES_DAS_ANCORAS);
  if (fixas.length < quantas && resto.length) {
    const i = ((dia % resto.length) + resto.length) % resto.length;
    fixas.push(resto[i]!);
  }
  return fixas;
}

/**
 * As músicas de um artista que ainda não se ouviram, pela ordem do catálogo (a
 * mais ouvida lá primeiro), com as já mostradas nos últimos dias no fim. `chaves`
 * dá as chaves da música (`chavesDoCatalogo`); `ouvidas` tem as de tudo o que se
 * ouviu e do que já se tem.
 */
export function ineditasDoArtista<F>(
  top: readonly F[],
  chaves: (f: F) => readonly string[],
  ouvidas: ReadonlySet<string>,
  mostradas: ReadonlySet<string>,
  quantas: number,
): F[] {
  const porOuvir = top.filter((f) => {
    const ks = chaves(f);
    return ks.length > 0 && !ks.some((k) => ouvidas.has(k));
  });
  const novas = porOuvir.filter((f) => !chaves(f).some((k) => mostradas.has(k)));
  const jaMostradas = porOuvir.filter((f) => chaves(f).some((k) => mostradas.has(k)));
  return [...novas, ...jaMostradas].slice(0, quantas);
}

/** Uma de cada artista antes da segunda de qualquer um. */
export function intercalar<T>(listas: readonly (readonly T[])[]): T[] {
  const saida: T[] = [];
  const maior = Math.max(0, ...listas.map((l) => l.length));
  for (let i = 0; i < maior; i++) for (const l of listas) if (i < l.length) saida.push(l[i]!);
  return saida;
}
