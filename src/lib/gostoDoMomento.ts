import { sorteDe } from './homeViva';

/**
 * O gosto do MOMENTO (28/12, o João: "eu já n ouço muito o tipo de músicas q aparece na
 * home page recomendada ... os meus liked songs q é o que eu ouço, n costumo ouvir
 * playlists, e as recomendações pouco ou nada seguem aquilo que ouço").
 *
 * O perfil da Home somava os meses todos (30 dias ×4, 180 ×2, o resto ×1): um artista
 * ouvido 170 vezes no verão e 4 na última semana continuava no top. E os doze do top
 * rodavam por igual, o 12.º tantas vezes como o 1.º.
 *
 * - Uma escuta vale metade a cada `MEIA_VIDA_DIAS`, contada da última escuta (umas
 *   férias sem ouvir nada não apagam o gosto).
 * - Uma gostada recente vale `ESCUTAS_DE_UMA_GOSTADA`, a descer com o lugar na lista: a
 *   ordem das Liked Songs já é a de quando se guardaram, e não é preciso a data.
 * - As playlists não entram: ter lá uma música não é ouvi-la.
 *
 * Só a Home, o Discover e a Daily mix leem isto. O Smart Shuffle, o Radio e a Jam ficam
 * com o `topArtistasQueContam`. Puro: `scripts/test-gosto-do-momento.ts`.
 */

const DIA_MS = 86_400_000;
export const MEIA_VIDA_DIAS = 10;
export const ESCUTAS_DE_UMA_GOSTADA = 6;
/** Em quantos lugares da lista uma gostada passa a valer metade, e quantas contam. */
export const MEIA_VIDA_DAS_GOSTADAS = 12;
export const GOSTADAS_QUE_CONTAM = 40;
/** O peso do primeiro: a escala das contagens de antes, que as descobertas comparam com a biblioteca. */
export const PESO_DO_PRIMEIRO = 1000;
/** Para ser "um dos que se ouvem" (o New to you), pelo menos esta parte do primeiro. */
export const PARTE_PARA_CONTAR = 0.15;
const MINIMO_DE_ARTISTAS = 4;

export type EscutaDoMomento = { em: number; chave: string; nome: string; capa: string | null };
export type ArtistaDoMomento = { name: string; plays: number; artworkUrl: string | null };

const pesoDaGostada = (lugar: number): number =>
  (lugar < GOSTADAS_QUE_CONTAM ? ESCUTAS_DE_UMA_GOSTADA * 2 ** (-lugar / MEIA_VIDA_DAS_GOSTADAS) : 0);
const pesoDaEscuta = (em: number, ultima: number): number => 2 ** (-Math.max(0, ultima - em) / (MEIA_VIDA_DIAS * DIA_MS));
const ultimaDe = (escutas: readonly { em: number }[]): number => escutas.reduce((m, e) => Math.max(m, e.em), 0);

/** Os artistas do momento, do que mais pesa para o que menos. `gostadas`: a mais recente primeiro. */
export function artistasDoMomento(
  escutas: readonly EscutaDoMomento[],
  gostadas: readonly { chave: string; nome: string; capa: string | null }[],
  limite: number,
): ArtistaDoMomento[] {
  const ultima = ultimaDe(escutas);
  const por = new Map<string, { nomes: Map<string, number>; peso: number; capa: string | null; capaEm: number }>();
  const somar = (chave: string, nome: string, peso: number, capa: string | null, em: number) => {
    if (!chave || !nome || peso <= 0) return;
    const a = por.get(chave) ?? { nomes: new Map<string, number>(), peso: 0, capa: null, capaEm: -1 };
    a.peso += peso;
    a.nomes.set(nome, (a.nomes.get(nome) ?? 0) + 1);
    if (capa && em > a.capaEm) { a.capa = capa; a.capaEm = em; }
    por.set(chave, a);
  };
  for (const e of escutas) somar(e.chave, e.nome, pesoDaEscuta(e.em, ultima), e.capa, e.em);
  gostadas.slice(0, GOSTADAS_QUE_CONTAM).forEach((g, i) => somar(g.chave, g.nome, pesoDaGostada(i), g.capa, 0));
  const maior = Math.max(0, ...[...por.values()].map((a) => a.peso));
  if (maior <= 0) return [];
  return [...por.values()]
    .map((a) => ({
      name: [...a.nomes].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0]![0],
      plays: Math.max(1, Math.round((a.peso / maior) * PESO_DO_PRIMEIRO)),
      artworkUrl: a.capa,
    }))
    .sort((x, y) => y.plays - x.plays || x.name.localeCompare(y.name))
    .slice(0, limite);
}

/** Os que ainda se ouvem a sério: os de peso pequeno saem (ficam pelo menos quatro). */
export function osQueSeOuvem<T extends { plays: number }>(artistas: readonly T[]): T[] {
  const corte = (artistas[0]?.plays ?? 0) * PARTE_PARA_CONTAR;
  return artistas.filter((a, i) => i < MINIMO_DE_ARTISTAS || a.plays >= corte);
}

/**
 * A ordem do dia, com o peso a mandar: quem mais se ouve sai à frente mais vezes, e os
 * outros aparecem de vez em quando. A mesma semente dá a mesma ordem (a página não se
 * mexe sozinha durante o dia).
 */
export function ordemPeloPeso<T extends { name: string; plays: number }>(artistas: readonly T[], semente: number): T[] {
  const maior = Math.max(1, ...artistas.map((a) => a.plays));
  return artistas
    .map((a) => ({ a, k: sorteDe(a.name, semente) ** (maior / Math.max(1, a.plays)) }))
    .sort((x, y) => y.k - x.k || y.a.plays - x.a.plays)
    .map((x) => x.a);
}

/**
 * As músicas de onde partir hoje (`api/parecidasComAsTuas.ts`): as que mais se ouvem e as
 * que se guardaram agora, uma por artista, sorteadas pelo dia com a raiz do peso. É pela
 * música, e não pelo artista, que um upload "slowed" ou um remix servem de ponto de
 * partida: esses não estão no catálogo dos artistas, e a Home não os via.
 */
export function musicasDeOndePartir<T>(
  escutas: readonly { em: number; faixa: T }[],
  gostadas: readonly T[],
  chaveDe: (t: T) => string,
  artistaDe: (t: T) => string,
  semente: number,
  quantas: number,
): T[] {
  const ultima = ultimaDe(escutas);
  const por = new Map<string, { faixa: T; peso: number }>();
  const somar = (faixa: T, peso: number) => {
    if (peso < 0.01) return;
    const k = chaveDe(faixa);
    const m = por.get(k);
    if (m) m.peso += peso; else por.set(k, { faixa, peso });
  };
  for (const e of escutas) somar(e.faixa, pesoDaEscuta(e.em, ultima));
  gostadas.slice(0, GOSTADAS_QUE_CONTAM).forEach((t, i) => somar(t, pesoDaGostada(i)));
  // Uma volta solta de uma música não faz dela um ponto de partida.
  const servem = [...por.entries()].filter(([, m]) => m.peso >= 1.5);
  const maior = Math.max(1, ...servem.map(([, m]) => Math.sqrt(m.peso)));
  const artistas = new Set<string>();
  const saida: T[] = [];
  for (const { m } of servem
    .map(([chave, m]) => ({ m, k: sorteDe(chave, semente) ** (maior / Math.sqrt(m.peso)) }))
    .sort((x, y) => y.k - x.k)) {
    if (saida.length >= quantas) break;
    const a = artistaDe(m.faixa);
    if (a && artistas.has(a)) continue;
    if (a) artistas.add(a);
    saida.push(m.faixa);
  }
  return saida;
}

/** As parecidas de cada música, alternadas, com um teto por artista e sem repetidas. */
export function juntarParecidas<T>(
  listas: readonly (readonly T[])[],
  serve: (t: T) => boolean,
  chavesDe: (t: T) => readonly string[],
  artistaDe: (t: T) => string,
  limite: number,
  porArtista = 2,
): T[] {
  const saida: T[] = [];
  const vistas = new Set<string>();
  const conta = new Map<string, number>();
  const onde = listas.map(() => 0);
  for (let andou = true; andou && saida.length < limite;) {
    andou = false;
    for (let l = 0; l < listas.length && saida.length < limite; l++) {
      const lista = listas[l]!;
      while (onde[l]! < lista.length) {
        const t = lista[onde[l]!++]!;
        const chaves = chavesDe(t);
        const a = artistaDe(t);
        if (chaves.some((k) => vistas.has(k)) || (a && (conta.get(a) ?? 0) >= porArtista) || !serve(t)) continue;
        chaves.forEach((k) => vistas.add(k));
        if (a) conta.set(a, (conta.get(a) ?? 0) + 1);
        saida.push(t);
        andou = true;
        break;
      }
    }
  }
  return saida;
}
