/**
 * A pesquisa pela letra (9/12, feedback de utilizadores: "subtitle search", que
 * o Spotify tem; a de docs/feedback-9-12-maquete.html, escolhida pelo João).
 *
 * A pesquisa principal (`pesquisarMusica`, o InnerTube do YouTube) procura nos
 * títulos. A de canções do YouTube Music (`procurarCancoes`, a mesma da
 * importação) encontra também pela letra. Com uma pergunta que parece um verso
 * (4 palavras ou mais), corre ao mesmo tempo, e as até 3 canções que a de cima
 * não trouxe vão para "From the lyrics", com a linha da letra por baixo.
 *
 * Aqui só as contas, sem imports (corre em Node puro). Quem pede é o
 * `useMusicSearch`; quem mostra, a pesquisa das duas plataformas.
 */

export const PALAVRAS_DE_UM_VERSO = 4;
export const MAXIMO_PELA_LETRA = 3;

/** Uma palavra para comparar: sem acentos, sem maiúsculas, sem o apóstrofo. */
export function normalizarPalavra(p: string): string {
  return p.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]/g, '');
}

const PALAVRA = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;

export function palavrasDe(texto: string): string[] {
  return (String(texto ?? '').match(PALAVRA) ?? []).map(normalizarPalavra).filter(Boolean);
}

/** A pergunta parece um verso: 4 palavras ou mais. Com menos, a pesquisa é a de sempre. */
export function pareceUmVerso(pergunta: string): boolean {
  return palavrasDe(pergunta).length >= PALAVRAS_DE_UM_VERSO;
}

/** As canções da letra que a pesquisa principal não trouxe, até `maximo`, pela ordem delas. */
export function soAsNovas<T extends { sourceId: string }>(
  daLetra: readonly T[], principais: readonly { sourceId: string }[], maximo = MAXIMO_PELA_LETRA,
): T[] {
  const vistas = new Set(principais.map((t) => t.sourceId));
  const fora: T[] = [];
  for (const t of daLetra) {
    if (vistas.has(t.sourceId)) continue;
    vistas.add(t.sourceId);
    fora.push(t);
    if (fora.length >= maximo) break;
  }
  return fora;
}

export type VersoQueBate = {
  /** A linha da letra, tal como vem. */
  texto: string;
  /** O pedaço que se acende: da primeira à última palavra que bate (índices no `texto`). */
  inicio: number;
  fim: number;
};

/**
 * A linha da letra com mais palavras da pergunta, e o pedaço delas para acender.
 * Precisa de pelo menos 3 palavras da pergunta (ou todas, se forem menos), senão
 * `null`: uma linha com "the" e "and" não é o verso que se escreveu.
 */
export function versoQueBate(linhas: readonly string[], pergunta: string): VersoQueBate | null {
  const procuradas = new Set(palavrasDe(pergunta));
  if (!procuradas.size) return null;
  const minimo = Math.min(3, procuradas.size);
  let melhor: (VersoQueBate & { pontos: number }) | null = null;
  for (const bruta of linhas) {
    const texto = String(bruta ?? '').trim();
    if (!texto) continue;
    const achadas = new Set<string>();
    let inicio = -1;
    let fim = -1;
    for (const m of texto.matchAll(PALAVRA)) {
      const p = normalizarPalavra(m[0]);
      if (!procuradas.has(p)) continue;
      achadas.add(p);
      if (inicio < 0) inicio = m.index!;
      fim = m.index! + m[0].length;
    }
    const pontos = achadas.size;
    if (pontos >= minimo && (!melhor || pontos > melhor.pontos)) melhor = { texto, inicio, fim, pontos };
  }
  return melhor ? { texto: melhor.texto, inicio: melhor.inicio, fim: melhor.fim } : null;
}

/**
 * A linha cortada à frente quando o pedaço que bate começa longe: numa linha só
 * (`numberOfLines={1}`), o fim é que se corta, e o verso ficava fora. Começa numa
 * palavra, com "…" à frente.
 */
export function aproximarDoVerso(v: VersoQueBate, antes = 24): VersoQueBate {
  if (v.inicio <= antes) return v;
  const corte = v.texto.lastIndexOf(' ', v.inicio - antes);
  const desde = corte >= 0 ? corte + 1 : v.inicio - antes;
  const tirado = desde - 1;
  return { texto: `…${v.texto.slice(desde)}`, inicio: v.inicio - tirado, fim: v.fim - tirado };
}
