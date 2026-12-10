/**
 * O perfil de gosto de cada pessoa, calculado no aparelho (10/12, a Home com vida:
 * `.claude/planos/PLANO-HOME-VIVA-2026-12-10.md`, parte 4.1). Entra o histórico de
 * escutas que já está no telemóvel; sai o que a Home precisa para escolher, pontuar e
 * explicar: quanto pesa cada artista agora e de sempre, cada música, as horas em que se
 * ouve, os "modos" de escuta (os artistas que se ouvem na mesma sessão) e o apetite de
 * novidade. Zero pedidos.
 *
 * O artista de cada linha é o que CONTA (`artistaQueConta`, o catálogo já desfez os
 * canais e o "999"), nunca o nome cru do vídeo: a 10/12 os "1029 artistas" do João eram
 * canais, colaborações e escutas soltas, e só 83 tinham 10 ou mais escutas. Por isso um
 * artista só entra nos modos com escutas em dias diferentes.
 *
 * Não substitui o perfil do Smart Shuffle, do rádio e da Jam (`topArtistasQueContam`):
 * é só da Home e do Discover.
 *
 * Sem imports: testado em Node puro (`scripts/test-gosto-do-utilizador.ts`).
 */

const DIA_MS = 86_400_000;
/** Uma escuta vale metade passados estes dias. Valor de partida. */
export const MEIA_VIDA_DIAS = 21;
/** O "agora": os artistas destes últimos dias (o mesmo do `artistasRecentes`). */
export const DIAS_DO_AGORA = 14;
/** Os modos olham para estes últimos dias (a medição de 10/12 foi a 60). */
export const DIAS_DOS_MODOS = 60;
/** Uma sessão acaba com esta pausa sem tocar nada. Valor de partida. */
export const PAUSA_DA_SESSAO_MS = 30 * 60_000;
/** Os artistas que entram na conta dos modos: os mais ouvidos. */
export const ARTISTAS_DOS_MODOS = 12;
/** Um artista entra nos modos com escutas em pelo menos tantos dias diferentes. */
export const DIAS_PARA_CONTAR = 3;
/**
 * Dois artistas ficam no mesmo modo quando aparecem juntos nesta parte das sessões de
 * um ou do outro (sessões em comum ÷ sessões de algum dos dois). Valor de partida: no
 * João dá Carti/Uzi/Future (43-48 %), Destroy Lonely/Yeat (38 %) e Gunnr/Isak (38 %).
 */
export const CORTE_DO_MODO = 0.38;
/** Quem ficou de fora junta-se ao modo com que tem a ligação mais forte, desde esta. */
export const CORTE_PARA_JUNTAR = 0.25;
/** Um modo tem no máximo estes artistas: sem teto, a 35 % o João era um bloco só. */
export const ARTISTAS_POR_MODO = 4;
export const MODOS_MAXIMOS = 3;
/** O apetite de novidade olha para estes últimos dias. */
export const DIAS_DO_APETITE = 30;

/** Uma escuta, já com o artista que conta e a hora local (quem chama lê o relógio). */
export type LinhaDoGosto = {
  /** Quando, em ms. */
  em: number;
  /** A hora local (0-23) de `em`. */
  hora: number;
  /** A chave do artista que conta (`chaveDeArtista`), ou vazia quando não se sabe. */
  chave: string;
  /** O nome para mostrar. */
  nome: string;
  /** A chave da música (`source:sourceId`). */
  faixa: string;
};

/** 0-6, 6-12, 12-18, 18-24. */
export type Janelas = [number, number, number, number];
export type Modo = {
  /** As chaves dos artistas, do que mais pesa para o que menos. */
  chaves: string[];
  nomes: string[];
  /** A soma do peso de sempre dos artistas. */
  peso: number;
};
export type GostoDoUtilizador = {
  escutas: number;
  /** Peso com esquecimento, só dos últimos `DIAS_DO_AGORA`. */
  agora: Map<string, number>;
  /** Peso com esquecimento, de todo o histórico. */
  sempre: Map<string, number>;
  nomes: Map<string, string>;
  /** Peso com esquecimento de cada música. */
  faixas: Map<string, number>;
  /** A parte das escutas da pessoa em cada janela (somam 1). */
  horas: Janelas;
  /** A parte das escutas de cada artista em cada janela. */
  horasDoArtista: Map<string, Janelas>;
  modos: Modo[];
  /** A parte das escutas recentes que foram de músicas ouvidas pela primeira vez nessa janela. */
  apetite: number;
};

export const pesoDaEscuta = (idadeMs: number): number => 2 ** (-Math.max(0, idadeMs) / (MEIA_VIDA_DIAS * DIA_MS));
export const janelaDaHora = (hora: number): 0 | 1 | 2 | 3 => (hora < 6 ? 0 : hora < 12 ? 1 : hora < 18 ? 2 : 3);

function somar(m: Map<string, number>, k: string, v: number): void {
  m.set(k, (m.get(k) ?? 0) + v);
}

/** Os modos: as sessões em que os artistas se juntam (parte 4.1, ponto 4). */
export function modosDeEscuta(
  linhas: readonly LinhaDoGosto[],
  sempre: ReadonlyMap<string, number>,
  nomes: ReadonlyMap<string, string>,
  agora: number,
): Modo[] {
  const desde = agora - DIAS_DOS_MODOS * DIA_MS;
  const recentes = linhas.filter((l) => l.chave && l.em >= desde && l.em <= agora).sort((a, b) => a.em - b.em);
  const dias = new Map<string, Set<number>>();
  for (const l of recentes) {
    const d = dias.get(l.chave) ?? new Set<number>();
    d.add(Math.floor(l.em / DIA_MS));
    dias.set(l.chave, d);
  }
  const candidatos = [...sempre]
    .filter(([k]) => (dias.get(k)?.size ?? 0) >= DIAS_PARA_CONTAR)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, ARTISTAS_DOS_MODOS)
    .map(([k]) => k);
  if (candidatos.length < 2) return [];
  const conta = new Set(candidatos);

  // As sessões: quem aparece em cada uma.
  const sessoes: Set<string>[] = [];
  let atual = new Set<string>();
  let ultima = -Infinity;
  for (const l of recentes) {
    if (l.em - ultima > PAUSA_DA_SESSAO_MS && atual.size) { sessoes.push(atual); atual = new Set(); }
    ultima = l.em;
    if (conta.has(l.chave)) atual.add(l.chave);
  }
  if (atual.size) sessoes.push(atual);

  const em = new Map<string, number>();
  const juntos = new Map<string, number>();
  const par = (a: string, b: string) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);
  for (const s of sessoes) {
    const lista = [...s];
    for (const a of lista) somar(em, a, 1);
    for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) somar(juntos, par(lista[i], lista[j]), 1);
  }
  const ligacao = (a: string, b: string): number => {
    const n = juntos.get(par(a, b)) ?? 0;
    const uniao = (em.get(a) ?? 0) + (em.get(b) ?? 0) - n;
    return uniao > 0 ? n / uniao : 0;
  };

  // As ligações mais fortes primeiro; dois grupos juntam-se se couberem num modo.
  const pares: { a: string; b: string; j: number }[] = [];
  for (let i = 0; i < candidatos.length; i++) {
    for (let k = i + 1; k < candidatos.length; k++) {
      const j = ligacao(candidatos[i], candidatos[k]);
      if (j > 0) pares.push({ a: candidatos[i], b: candidatos[k], j });
    }
  }
  pares.sort((x, y) => y.j - x.j || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
  const grupo = new Map<string, Set<string>>(candidatos.map((k) => [k, new Set([k])]));
  for (const { a, b, j } of pares) {
    if (j < CORTE_DO_MODO) break;
    const ga = grupo.get(a)!, gb = grupo.get(b)!;
    if (ga === gb || ga.size + gb.size > ARTISTAS_POR_MODO) continue;
    for (const k of gb) { ga.add(k); grupo.set(k, ga); }
  }
  // Quem ficou sozinho junta-se ao grupo com que tem a ligação mais forte.
  const sozinhos = candidatos.filter((k) => grupo.get(k)!.size === 1);
  for (const k of sozinhos) {
    let melhor: { g: Set<string>; j: number } | null = null;
    for (const o of candidatos) {
      const g = grupo.get(o)!;
      if (o === k || g.size < 2 || g.size >= ARTISTAS_POR_MODO) continue;
      const j = ligacao(k, o);
      if (j >= CORTE_PARA_JUNTAR && (!melhor || j > melhor.j)) melhor = { g, j };
    }
    if (melhor) { melhor.g.add(k); grupo.set(k, melhor.g); }
  }

  const vistos = new Set<Set<string>>();
  const modos: Modo[] = [];
  for (const k of candidatos) {
    const g = grupo.get(k)!;
    if (vistos.has(g) || g.size < 2) continue;
    vistos.add(g);
    const chaves = [...g].sort((x, y) => (sempre.get(y) ?? 0) - (sempre.get(x) ?? 0) || x.localeCompare(y));
    modos.push({ chaves, nomes: chaves.map((c) => nomes.get(c) ?? c), peso: chaves.reduce((s, c) => s + (sempre.get(c) ?? 0), 0) });
  }
  return modos.sort((a, b) => b.peso - a.peso).slice(0, MODOS_MAXIMOS);
}

export function calcularGosto(linhas: readonly LinhaDoGosto[], agora: number): GostoDoUtilizador {
  const agoraM = new Map<string, number>();
  const sempre = new Map<string, number>();
  const nomes = new Map<string, string>();
  const faixas = new Map<string, number>();
  const janelas = [0, 0, 0, 0];
  const porArtista = new Map<string, number[]>();
  const primeira = new Map<string, number>();
  for (const l of linhas) {
    if (!(l.em <= agora)) continue;
    const p = pesoDaEscuta(agora - l.em);
    if (l.faixa) {
      somar(faixas, l.faixa, p);
      const antes = primeira.get(l.faixa);
      if (antes === undefined || l.em < antes) primeira.set(l.faixa, l.em);
    }
    const w = janelaDaHora(l.hora);
    janelas[w]++;
    if (!l.chave) continue;
    if (!nomes.has(l.chave)) nomes.set(l.chave, l.nome);
    somar(sempre, l.chave, p);
    if (agora - l.em <= DIAS_DO_AGORA * DIA_MS) somar(agoraM, l.chave, p);
    const h = porArtista.get(l.chave) ?? [0, 0, 0, 0];
    h[w]++;
    porArtista.set(l.chave, h);
  }
  const total = janelas.reduce((s, v) => s + v, 0);
  const parte = (h: number[]): Janelas => {
    const t = h.reduce((s, v) => s + v, 0);
    return (t > 0 ? h.map((v) => v / t) : [0, 0, 0, 0]) as Janelas;
  };
  // O apetite: das escutas dos últimos 30 dias, as de músicas que nesses dias se ouviram pela primeira vez.
  const desde = agora - DIAS_DO_APETITE * DIA_MS;
  let recentes = 0, novas = 0;
  for (const l of linhas) {
    if (!l.faixa || l.em < desde || l.em > agora) continue;
    recentes++;
    if ((primeira.get(l.faixa) ?? 0) >= desde) novas++;
  }
  return {
    escutas: total,
    agora: agoraM,
    sempre,
    nomes,
    faixas,
    horas: parte(janelas),
    horasDoArtista: new Map([...porArtista].map(([k, h]) => [k, parte(h)])),
    modos: modosDeEscuta(linhas, sempre, nomes, agora),
    apetite: recentes > 0 ? novas / recentes : 0,
  };
}

/** O modo de um artista (o índice em `modos`), ou -1. */
export function modoDoArtista(gosto: Pick<GostoDoUtilizador, 'modos'>, chave: string): number {
  return gosto.modos.findIndex((m) => m.chaves.includes(chave));
}
