/**
 * As secções novas da Home A (10/12, escolhida pelo João em `docs/home-viva-maquete.html`;
 * o plano `PLANO-HOME-VIVA-2026-12-10.md`, partes 4.2 a 4.6). Regras puras: quem as
 * alimenta é o `state/recomendacoes.ts` (o que já se carregou) e o `SearchScreen`.
 * Nenhuma faz pedidos: tudo sai das descobertas, do catálogo em cache e do histórico.
 */

/** Uma secção com menos do que isto não aparece (parte 4.6). */
export const MINIMO_POR_SECCAO = 4;

// ---------------------------------------------------------------------------
// Picked for today: músicas soltas, cada uma com o seu porquê.

export type FonteDaEscolha = 'inedita' | 'amigo' | 'descoberta';
export type Candidata<T> = { faixa: T; chave: string; artista: string; porque: string; fonte: FonteDaEscolha };

export const ESCOLHIDAS_PARA_HOJE = 8;
/** No máximo três da mesma fonte: a secção é uma mistura de porquês. */
export const ESCOLHIDAS_POR_FONTE = 3;
/** O que cada fonte vale antes do gosto: a descoberta é o palpite mais incerto. */
const PESO_DA_FONTE: Record<FonteDaEscolha, number> = { inedita: 1, amigo: 0.8, descoberta: 0.6 };
/** Um artista que não está no perfil ainda vale isto (um vizinho, um amigo). */
const GOSTO_DE_FORA = 0.25;

/**
 * Um número de 0 a 1 que só depende da música e da semente: a sorte de cada uma não
 * muda quando chegam outras (as descobertas chegam depois dos amigos), e a secção não
 * se baralha toda a meio de se ver.
 */
export function sorteDe(chave: string, semente: number): number {
  let h = (2166136261 ^ semente) >>> 0;
  for (let i = 0; i < chave.length; i++) { h ^= chave.charCodeAt(i); h = Math.imul(h, 16777619); }
  h = (h + 0x6d2b79f5) >>> 0;
  let t = Math.imul(h ^ (h >>> 15), h | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967297;
}

/**
 * Amostragem pesada sem reposição (Efraimidis-Spirakis: a chave é u^(1/w)), com a
 * semente da abertura: a escolha muda a cada abertura, e os mais pesados saem mais.
 * Um artista uma vez só; `porFonte` de cada fonte no máximo.
 */
export function escolherParaHoje<T>(
  candidatas: readonly Candidata<T>[],
  gosto: (chaveDoArtista: string) => number,
  semente: number,
  quantas = ESCOLHIDAS_PARA_HOJE,
  porFonte = ESCOLHIDAS_POR_FONTE,
): Candidata<T>[] {
  const vistas = new Set<string>();
  const comChave = candidatas
    .filter((c) => (vistas.has(c.chave) ? false : (vistas.add(c.chave), true)))
    .map((c) => {
      const w = PESO_DA_FONTE[c.fonte] * Math.max(GOSTO_DE_FORA, gosto(c.artista));
      return { c, k: Math.pow(sorteDe(c.chave, semente), 1 / w) };
    })
    .sort((a, b) => b.k - a.k);
  const artistas = new Set<string>();
  const porCada = new Map<FonteDaEscolha, number>();
  const saida: Candidata<T>[] = [];
  for (const { c } of comChave) {
    if (saida.length >= quantas) break;
    if (c.artista && artistas.has(c.artista)) continue;
    if ((porCada.get(c.fonte) ?? 0) >= porFonte) continue;
    if (c.artista) artistas.add(c.artista);
    porCada.set(c.fonte, (porCada.get(c.fonte) ?? 0) + 1);
    saida.push(c);
  }
  return saida;
}

// ---------------------------------------------------------------------------
// O gosto de cada artista, de 0 a 1.

/**
 * O agora pesa 60 % e o sempre 40 % (parte 4.3, `gosto(a)`), cada um relativo ao
 * artista mais ouvido. Sem perfil do aparelho, as escutas da conta (a raiz, para o
 * primeiro não esmagar os outros).
 */
export function pesosDoGosto(
  agora: ReadonlyMap<string, number> | null,
  sempre: ReadonlyMap<string, number> | null,
  daConta: readonly { chave: string; escutas: number }[] = [],
): Map<string, number> {
  const saida = new Map<string, number>();
  if (sempre && sempre.size) {
    const maxA = Math.max(0, ...(agora ? [...agora.values()] : [0]));
    const maxS = Math.max(0, ...sempre.values());
    for (const [k, s] of sempre) {
      const a = agora?.get(k) ?? 0;
      saida.set(k, 0.6 * (maxA > 0 ? a / maxA : 0) + 0.4 * (maxS > 0 ? s / maxS : 0));
    }
    return saida;
  }
  const max = Math.max(0, ...daConta.map((a) => Math.sqrt(a.escutas)));
  for (const a of daConta) if (max > 0) saida.set(a.chave, Math.sqrt(a.escutas) / max);
  return saida;
}

// ---------------------------------------------------------------------------
// More like <artista>.

/**
 * O artista da secção: o primeiro dos do agora (`ancorasRecentes`) que tem novas que
 * cheguem. Sem nenhum, a secção não aparece.
 */
export function artistaParaMaisComo<T>(
  doAgora: readonly { chave: string; nome: string }[],
  novasDe: (chave: string) => readonly T[],
  minimo = MINIMO_POR_SECCAO,
): { chave: string; nome: string } | null {
  return doAgora.find((a) => novasDe(a.chave).length >= minimo) ?? null;
}

/**
 * Os outros "More like" (23/12, o separador New da Home; o João: "só tem 2 linhas... pouco conteúdo
 * isto e hoje queria descobrir músicas"): as descobertas já vêm por seis artistas e só se mostravam as
 * de um. Aqui saem as dos seguintes, sem o que já se mostrou noutro, e só com músicas que cheguem.
 */
export const OUTROS_MAIS_COMO = 3;
export function outrosMaisComo<T>(
  artistas: readonly { chave: string; nome: string }[],
  novasDe: (chave: string) => readonly T[],
  chaveDe: (t: T) => string,
  fora: { artista: string | null; faixas: readonly T[] },
  quantos = OUTROS_MAIS_COMO,
  minimo = MINIMO_POR_SECCAO,
): { artista: string; faixas: T[] }[] {
  const vistas = new Set(fora.faixas.map(chaveDe));
  const saida: { artista: string; faixas: T[] }[] = [];
  const jaFoi = new Set(fora.artista ? [fora.artista] : []);
  for (const a of artistas) {
    if (saida.length >= quantos) break;
    if (jaFoi.has(a.chave)) continue;
    jaFoi.add(a.chave);
    const faixas = novasDe(a.chave).filter((t) => !vistas.has(chaveDe(t))).slice(0, 10);
    if (faixas.length < minimo) continue;
    for (const t of faixas) vistas.add(chaveDe(t));
    saida.push({ artista: a.nome, faixas });
  }
  return saida;
}

/** As prateleiras do New, por ordem: uma música só aparece na primeira, e uma que fique curta sai. */
export function semRepetirNoNovo<K extends string, T>(
  ordem: readonly K[], listas: Readonly<Record<K, readonly T[]>>, chaveDe: (t: T) => string, minimo = MINIMO_POR_SECCAO,
): Record<K, T[]> {
  const vistas = new Set<string>();
  const saida = {} as Record<K, T[]>;
  for (const k of ordem) {
    const limpas = listas[k].filter((t) => !vistas.has(chaveDe(t)));
    saida[k] = limpas.length >= minimo ? limpas : [];
    for (const t of saida[k]) vistas.add(chaveDe(t));
  }
  return saida;
}

// ---------------------------------------------------------------------------
// Artists you might like.

export type ArtistaParaTi = { nome: string; chave: string; perto: string[] };
export const ARTISTAS_PARA_TI = 10;

/**
 * Os vizinhos (no catálogo) dos teus artistas de topo que nunca ouviste, pelo gosto
 * somado de quem os tem por vizinho: um que está perto de três dos teus vem antes de
 * um que está perto de um só. `perto` são os teus, do que mais pesa para o que menos.
 */
export function artistasParaTi(
  topo: readonly { chave: string; nome: string; peso: number }[],
  vizinhosDe: (chave: string) => readonly string[],
  ouvidos: ReadonlySet<string>,
  chaveDe: (nome: string) => string,
  quantos = ARTISTAS_PARA_TI,
): ArtistaParaTi[] {
  const porChave = new Map<string, { nome: string; pontos: number; perto: { nome: string; peso: number }[] }>();
  const meus = new Set(topo.map((a) => a.chave));
  for (const a of topo) {
    const lista = vizinhosDe(a.chave);
    lista.forEach((nome, i) => {
      const k = chaveDe(nome);
      if (!k || meus.has(k) || ouvidos.has(k)) return;
      // Os primeiros vizinhos do catálogo são os mais parecidos.
      const forca = a.peso * (1 - 0.5 * (i / Math.max(1, lista.length)));
      const v = porChave.get(k) ?? { nome, pontos: 0, perto: [] };
      v.pontos += forca;
      v.perto.push({ nome: a.nome, peso: a.peso });
      porChave.set(k, v);
    });
  }
  return [...porChave.entries()]
    .sort((x, y) => y[1].pontos - x[1].pontos || x[1].nome.localeCompare(y[1].nome))
    .slice(0, quantos)
    .map(([chave, v]) => ({ nome: v.nome, chave, perto: v.perto.sort((p, q) => q.peso - p.peso).map((p) => p.nome) }));
}

/** De que artista teu está perto cada vizinho (o primeiro, o que mais pesa): o "Close to Future". */
export function pertoDeQuem(lista: readonly ArtistaParaTi[]): Record<string, string> {
  const saida: Record<string, string> = {};
  for (const a of lista) if (a.perto[0]) saida[a.chave] = a.perto[0];
  return saida;
}

// ---------------------------------------------------------------------------
// Start listening.

export const PARA_COMECAR = 12;

/**
 * O modo de escuta mais forte das últimas duas semanas: o que soma mais `agora`.
 * -1 sem modos ou sem escutas recentes de nenhum.
 */
export function modoDoAgora(modos: readonly { chaves: readonly string[] }[], agora: ReadonlyMap<string, number>): number {
  let melhor = -1;
  let max = 0;
  modos.forEach((m, i) => {
    const s = m.chaves.reduce((t, k) => t + (agora.get(k) ?? 0), 0);
    if (s > max) { max = s; melhor = i; }
  });
  return melhor;
}

/**
 * Uma sessão pronta: metade conhecidas e metade novas, intercaladas a começar por uma
 * conhecida (o que se reconhece primeiro), sem repetidas. Falta de um lado, enche o outro.
 */
export function paraComecar<T>(conhecidas: readonly T[], novas: readonly T[], chave: (t: T) => string, quantas = PARA_COMECAR): T[] {
  const saida: T[] = [];
  const vistas = new Set<string>();
  const juntar = (t: T | undefined) => {
    if (!t || saida.length >= quantas) return;
    const k = chave(t);
    if (vistas.has(k)) return;
    vistas.add(k);
    saida.push(t);
  };
  const n = Math.max(conhecidas.length, novas.length);
  for (let i = 0; i < n && saida.length < quantas; i++) { juntar(conhecidas[i]); juntar(novas[i]); }
  return saida;
}

// ---------------------------------------------------------------------------
// Albums with songs you like.

export type AlbumDeQueGostas<T> = { album: string; artista: string; faixas: T[] };
export const MUSICAS_PARA_UM_ALBUM = 3;
export const ALBUNS_NA_HOME = 8;

/**
 * Os álbuns de que se têm pelo menos `minimo` músicas na biblioteca (o mesmo campo
 * `album` que a página do álbum da biblioteca filtra, para abrir com essas músicas),
 * do que tem mais para o que tem menos. Um "álbum" com o nome do artista ou vazio não
 * conta (os singles vêm assim).
 */
export function albunsDeQueGostas<T>(
  faixas: readonly T[],
  albumDe: (t: T) => string | null | undefined,
  artistaDe: (t: T) => string,
  minimo = MUSICAS_PARA_UM_ALBUM,
  quantos = ALBUNS_NA_HOME,
): AlbumDeQueGostas<T>[] {
  const porAlbum = new Map<string, T[]>();
  for (const t of faixas) {
    // O nome tal como está: a página do álbum compara-o assim.
    const a = albumDe(t);
    if (!a || !a.trim()) continue;
    if (a.trim().toLowerCase() === artistaDe(t).trim().toLowerCase()) continue;
    const lista = porAlbum.get(a);
    if (lista) lista.push(t); else porAlbum.set(a, [t]);
  }
  return [...porAlbum.entries()]
    .filter(([, l]) => l.length >= minimo)
    .sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]))
    .slice(0, quantos)
    .map(([album, l]) => ({ album, artista: artistaDe(l[0]!), faixas: l }));
}
