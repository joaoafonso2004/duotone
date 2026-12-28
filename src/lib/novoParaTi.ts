/**
 * O "New to you" da Home (9/12, o João: "sinto q vou à pagina home e sao sempre as
 * mesmas musicas, principalmente no rare finds, sinto q está a mesma musica lá
 * desde que apareceu essa aba"), e o que a Home aprende com o que se guarda dela
 * ("a app deve aprender com o que eu seleciono no home e depois vai para os meus
 * favoritos"). Só contas, sem rede nem disco: `state/recomendacoes.ts` e
 * `state/aceitesDaHome.ts` guardam, e `api/naoLancado.ts` procura.
 *
 * **Porque eram sempre as mesmas.** Os Rare finds partiam sempre dos mesmos três
 * artistas (os primeiros do top que tinham tracker) e das primeiras dez faixas de
 * cada folha, pela ordem da folha. Uma faixa só saía se se ouvisse, guardasse ou
 * ocultasse: vista e passada à frente, voltava no dia seguinte, e no outro. E o
 * refrescar fazia a mesma conta com as mesmas entradas, por isso não mudava nada.
 *
 * **Agora há um monte.** As faixas confirmadas juntam-se num monte do aparelho, e a
 * prateleira mostra um lote dele. Cada dia e cada refrescar mostram o lote seguinte:
 * primeiro as que nunca se mostraram, depois as mostradas há mais tempo. O refrescar
 * é instantâneo (o monte já está no aparelho), e a rede só volta a encher o monte
 * quando sobram poucas por mostrar. Ao encher, os artistas rodam (o dia e as voltas
 * do refrescar), as faixas de cada um vêm baralhadas por uma semente, e o que já
 * está no monte ou já se mostrou não se volta a procurar.
 */

/** Quantas mostra a prateleira de cada vez. */
export const POR_LOTE = 12;
/** O tamanho máximo do monte (as mais antigas saem primeiro). */
export const TAMANHO_DO_MONTE = 60;
/** Com menos do que isto por mostrar, a rede volta a encher o monte. */
export const ENCHER_ABAIXO_DE = POR_LOTE * 2;
/** Uma faixa mostrada não volta antes disto, se houver outras. */
export const DESCANSO_MS = 21 * 24 * 60 * 60 * 1000;
/** Quanto tempo se lembra do que se mostrou. */
export const LEMBRAR_MOSTRADAS_MS = 60 * 24 * 60 * 60 * 1000;

/** Um gerador com semente (mulberry32): o mesmo dia dá a mesma ordem. */
export function aleatorioComSemente(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates com semente (a regra da app para baralhar). */
export function baralharComSemente<T>(lista: readonly T[], semente: number): T[] {
  const saida = [...lista];
  const r = aleatorioComSemente(semente);
  for (let i = saida.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [saida[i], saida[j]] = [saida[j]!, saida[i]!];
  }
  return saida;
}

/**
 * Os artistas por onde encher o monte: os que se aprenderam primeiro (as faixas que
 * se guardaram da Home), depois os outros a rodar `volta` lugares de cada vez, para
 * cada dia e cada refrescar começarem noutro sítio. Sem repetidos (pela `chave`).
 */
export function artistasParaEncher(
  nomes: readonly string[],
  aprendidos: readonly string[],
  volta: number,
  passo: number,
  chave: (nome: string) => string | null,
): string[] {
  const saida: string[] = [];
  const vistos = new Set<string>();
  const juntar = (n: string) => {
    const k = chave(n);
    if (!k || vistos.has(k)) return;
    vistos.add(k);
    saida.push(n);
  };
  for (const n of aprendidos) juntar(n);
  const resto = nomes.filter((n) => { const k = chave(n); return !!k && !vistos.has(k); });
  if (resto.length) {
    const inicio = (((volta * passo) % resto.length) + resto.length) % resto.length;
    for (let i = 0; i < resto.length; i++) juntar(resto[(inicio + i) % resto.length]!);
  }
  return saida;
}

/** O que se mostrou e quando: a chave da faixa e o momento. */
export type Mostradas = Record<string, number>;

/** Tira as que já passaram do prazo e as que não são números. */
export function limparMostradas(m: unknown, agora: number): Mostradas {
  const saida: Mostradas = {};
  if (!m || typeof m !== 'object') return saida;
  for (const [k, v] of Object.entries(m as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > agora - LEMBRAR_MOSTRADAS_MS && v <= agora + 60_000) saida[k] = v;
  }
  return saida;
}

/**
 * O lote seguinte do monte: primeiro as que nunca se mostraram (pela ordem do
 * monte, que é a da chegada), depois as que descansaram mais. As que se mostraram
 * há menos de `DESCANSO_MS` só entram se não houver outras. `podeMostrar` tira o
 * que entretanto se guardou, ouviu ou ocultou.
 */
export function proximoLote<T>(
  monte: readonly T[],
  mostradas: Mostradas,
  agora: number,
  chave: (t: T) => string,
  podeMostrar: (t: T) => boolean = () => true,
  quantas = POR_LOTE,
): T[] {
  const candidatas = monte.filter(podeMostrar);
  const nunca = candidatas.filter((t) => mostradas[chave(t)] === undefined);
  const descansadas = candidatas
    .filter((t) => { const q = mostradas[chave(t)]; return q !== undefined && q <= agora - DESCANSO_MS; })
    .sort((a, b) => mostradas[chave(a)]! - mostradas[chave(b)]!);
  const recentes = candidatas
    .filter((t) => { const q = mostradas[chave(t)]; return q !== undefined && q > agora - DESCANSO_MS; })
    .sort((a, b) => mostradas[chave(a)]! - mostradas[chave(b)]!);
  return [...nunca, ...descansadas, ...recentes].slice(0, quantas);
}

/** Quantas há por mostrar (nunca mostradas, ou já descansadas). */
export function porMostrar<T>(monte: readonly T[], mostradas: Mostradas, agora: number, chave: (t: T) => string, podeMostrar: (t: T) => boolean = () => true): number {
  return monte.filter((t) => {
    if (!podeMostrar(t)) return false;
    const q = mostradas[chave(t)];
    return q === undefined || q <= agora - DESCANSO_MS;
  }).length;
}

/** Marca o lote como mostrado agora. */
export function marcarMostradas<T>(mostradas: Mostradas, lote: readonly T[], agora: number, chave: (t: T) => string): Mostradas {
  const saida = { ...mostradas };
  for (const t of lote) saida[chave(t)] = agora;
  return saida;
}

/** Junta faixas novas ao fim do monte, sem repetidas, e corta as mais antigas. */
export function juntarAoMonte<T>(monte: readonly T[], novas: readonly T[], chave: (t: T) => string, teto = TAMANHO_DO_MONTE): T[] {
  const vistas = new Set(monte.map(chave));
  const saida = [...monte];
  for (const t of novas) {
    const k = chave(t);
    if (vistas.has(k)) continue;
    vistas.add(k);
    saida.push(t);
  }
  return saida.slice(Math.max(0, saida.length - teto));
}

// --- o que se aprende com o que se guarda da Home ------------------------------

/** Uma música tocada a partir da Home e guardada a seguir. */
export type Aceite = { artista: string; nome: string; faixa: string; em: number };

/** Os aceites contam durante isto (28/12: eram 45 dias, e um artista de que já se tinha passado continuava à frente). */
export const JANELA_DOS_ACEITES_MS = 14 * 24 * 60 * 60 * 1000;
export const MAX_ACEITES = 200;

/** Só os válidos, dentro do prazo, sem a mesma faixa duas vezes (fica a mais recente). */
export function lerAceites(valor: unknown, agora: number): Aceite[] {
  if (!Array.isArray(valor)) return [];
  const porFaixa = new Map<string, Aceite>();
  for (const a of valor) {
    if (!a || typeof a.artista !== 'string' || !a.artista || typeof a.nome !== 'string' || !a.nome) continue;
    if (typeof a.faixa !== 'string' || !a.faixa || typeof a.em !== 'number' || !Number.isFinite(a.em)) continue;
    if (a.em < agora - JANELA_DOS_ACEITES_MS || a.em > agora + 60_000) continue;
    const antes = porFaixa.get(a.faixa);
    if (!antes || antes.em < a.em) porFaixa.set(a.faixa, { artista: a.artista, nome: a.nome, faixa: a.faixa, em: a.em });
  }
  return [...porFaixa.values()].sort((a, b) => a.em - b.em).slice(-MAX_ACEITES);
}

/**
 * Os artistas aprendidos, do mais aceite para o menos (e, no empate, o mais
 * recente primeiro). O nome é o último escrito.
 */
export function artistasAprendidos(aceites: readonly Aceite[]): { chave: string; nome: string; vezes: number }[] {
  const por = new Map<string, { chave: string; nome: string; vezes: number; ultimo: number }>();
  for (const a of aceites) {
    const e = por.get(a.artista) ?? { chave: a.artista, nome: a.nome, vezes: 0, ultimo: 0 };
    e.vezes++;
    if (a.em >= e.ultimo) { e.ultimo = a.em; e.nome = a.nome; }
    por.set(a.artista, e);
  }
  return [...por.values()]
    .sort((a, b) => b.vezes - a.vezes || b.ultimo - a.ultimo)
    .map(({ chave, nome, vezes }) => ({ chave, nome, vezes }));
}

/**
 * As escutas por artista com o que se aprendeu: cada aceite vale tanto como as
 * escutas do terceiro artista mais ouvido (ou 10, sem histórico), até três vezes.
 * Um artista guardado uma vez da Home passa a estar entre as âncoras das
 * descobertas, e um que se guardou três vezes fica à frente. Os de fora da
 * biblioteca entram também como `externos`, para poderem ser âncora.
 */
export function escutasComAprendidos(
  escutas: ReadonlyMap<string, number>,
  externos: ReadonlyMap<string, string>,
  aceites: readonly Aceite[],
): { escutas: Map<string, number>; externos: Map<string, string> } {
  const novas = new Map(escutas);
  const fora = new Map(externos);
  const aprendidos = artistasAprendidos(aceites);
  if (!aprendidos.length) return { escutas: novas, externos: fora };
  const ordem = [...escutas.values()].sort((a, b) => b - a);
  const unidade = Math.max(10, ordem[Math.min(2, ordem.length - 1)] ?? 0);
  for (const a of aprendidos) {
    const tinha = novas.get(a.chave);
    novas.set(a.chave, (tinha ?? 0) + unidade * Math.min(3, a.vezes));
    if (tinha === undefined) fora.set(a.chave, a.nome);
  }
  return { escutas: novas, externos: fora };
}
