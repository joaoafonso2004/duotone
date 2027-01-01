/**
 * "O teu mês" (7/10; em seda desde 1/1/2027): as contas do resumo do mês
 * anterior, que aparece por cima de tudo na primeira abertura do mês. A página
 * é o `wrapped/mes.html`; o que se lhe manda, o `lib/paginaDoMes.ts`.
 *
 * As contas são as do resto da app: as linhas do `plays` (que só recebe o
 * que se OUVIU -- ver lib/contagemDeEscuta.ts), agregadas pelo `computeStats`
 * como as estatísticas. Os minutos são uma estimativa e a UI di-lo (`≈`).
 *
 * Sem imports de runtime (a não ser as contas puras das estatísticas):
 * `scripts/test-resumo-do-mes.ts`.
 */
import { computeStats, type PlayRow } from './listeningStats';

const MESES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Os primeiros dias do mês em que o resumo do anterior ainda aparece. */
export const DIAS_DE_JANELA = 7;
/** Abaixo disto não há resumo: um mês quase parado não merece um ecrã inteiro. */
export const MINIMO_DE_ESCUTAS = 20;

export type Mes = { ano: number; mes: number };

/** O mês anterior ao de `agora`, em hora local. */
export function mesAnterior(agora: Date): Mes {
  const d = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);
  return { ano: d.getFullYear(), mes: d.getMonth() };
}

export const chaveDoMes = (m: Mes) => `${m.ano}-${String(m.mes + 1).padStart(2, '0')}`;
export const nomeDoMes = (m: Mes) => MESES[m.mes]!;

/** Mostra-se nos primeiros `DIAS_DE_JANELA` dias, uma vez por mês. */
export function mostrarResumo(agora: Date, vistoEm: string | null): boolean {
  if (agora.getDate() > DIAS_DE_JANELA) return false;
  return vistoEm !== chaveDoMes(mesAnterior(agora));
}

/** O primeiro instante do mês ANTES do resumido: é de lá que se lê (para comparar). */
export function inicioDaLeitura(agora: Date): number {
  return new Date(agora.getFullYear(), agora.getMonth() - 2, 1).getTime();
}

const doMes = (r: PlayRow, m: Mes) => {
  const t = Date.parse(r.playedAt);
  if (!Number.isFinite(t)) return false;
  const d = new Date(t);
  return d.getFullYear() === m.ano && d.getMonth() === m.mes;
};

export type ResumoDoMes = {
  mes: Mes;
  nome: string;
  minutos: number;
  escutas: number;
  dias: number;
  /** Os dias que o mês tem (28 a 31). */
  diasDoMes: number;
  /** Diferença dos minutos para o mês antes, em %, ou `null` sem nada lá. */
  variacao: number | null;
  /** Os minutos do mês antes, para as duas barras da página do tempo, ou `null`. */
  minutosAntes: number | null;
  /** O nome curto do mês antes ("Sep"). */
  nomeAntes: string;
  artistas: {
    nome: string; escutas: number; capa: string | null;
    /** A parte das escutas do mês que foi dele, em %. */
    parte: number;
  }[];
  musicas: {
    titulo: string; artista: string | null; escutas: number; capa: string | null;
    /** Para o "Play your top 5": as escutas trazem a faixa. */
    source: string; sourceId: string; durationSeconds: number | null;
    /** Quanto tempo dela se ouviu no mês (a mesma estimativa dos minutos). */
    minutos: number;
  }[];
  /** A hora do dia a que mais se ouviu (0-23). */
  hora: number | null;
  /** Os dias seguidos com música mais longos, dentro do mês. */
  seguidos: number;
  /** Artistas ouvidos este mês que não se ouviram no anterior. */
  novos: number;
  /**
   * O calendário (1/11, `docs/recap-maquete.html`): os minutos de cada dia do
   * mês, do dia 1 ao último. Sai das mesmas escutas: zero pedidos.
   */
  porDia: number[];
  /** O dia da semana do dia 1, com a segunda a 0 (a grelha começa à segunda). */
  primeiroDia: number;
  /** O relógio: as escutas de cada hora do dia, das 0 às 23. */
  porHora: number[];
  /** A música que mais se ouviu (em tempo) em cada dia do mês; `null` num dia sem música. */
  musicaDoDia: (MusicaDeUmMomento | null)[];
  /** A que mais vezes tocou em cada hora do dia. */
  musicaDaHora: (MusicaDeUmMomento | null)[];
};

export type MusicaDeUmMomento = { titulo: string; artista: string | null; capa: string | null; source: string; sourceId: string };

/** A música que mais pesa em cada gaveta (um dia, uma hora). Num empate fica a primeira a chegar lá. */
function maisOuvidas(linhas: readonly PlayRow[], gavetas: number, gaveta: (d: Date) => number, peso: (r: PlayRow) => number): (MusicaDeUmMomento | null)[] {
  const somas = Array.from({ length: gavetas }, () => new Map<string, { soma: number; r: PlayRow }>());
  for (const r of linhas) {
    const m = somas[gaveta(new Date(Date.parse(r.playedAt)))]!;
    const k = `${r.source}:${r.sourceId}`;
    const ja = m.get(k);
    if (ja) { ja.soma += peso(r); if (!ja.r.artworkUrl && r.artworkUrl) ja.r = r; } else m.set(k, { soma: peso(r), r });
  }
  return somas.map((m) => {
    let melhor: { soma: number; r: PlayRow } | null = null;
    for (const v of m.values()) if (!melhor || v.soma > melhor.soma) melhor = v;
    return melhor && { titulo: melhor.r.title, artista: melhor.r.artist ?? null, capa: melhor.r.artworkUrl ?? null, source: melhor.r.source, sourceId: melhor.r.sourceId };
  });
}

const MESES_CURTOS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Os dias que `m` tem. */
export function diasNoMes(m: Mes): number {
  return new Date(m.ano, m.mes + 1, 0).getDate();
}

/** O resumo de `m`, a partir das linhas que cobrem o mês e o anterior. `null` se não vale um resumo. */
export function calcularResumoDoMes(linhas: readonly PlayRow[], m: Mes): ResumoDoMes | null {
  const antes = mesAnterior(new Date(m.ano, m.mes, 15));
  const doMesResumido = linhas.filter((r) => doMes(r, m));
  if (doMesResumido.length < MINIMO_DE_ESCUTAS) return null;
  const doMesAntes = linhas.filter((r) => doMes(r, antes));
  const base = computeStats(doMesResumido, 'all');
  const anterior = doMesAntes.length ? computeStats(doMesAntes, 'all') : null;

  const diasDoMes = diasNoMes(m);
  const dias = new Set<number>();
  const porHora = Array.from({ length: 24 }, () => 0);
  const segundosPorDia = Array.from({ length: diasDoMes }, () => 0);
  // Os segundos de cada faixa (a chave do `computeStats`): o "about 3 h of it".
  const segundosPorFaixa = new Map<string, number>();
  for (const r of doMesResumido) {
    const d = new Date(Date.parse(r.playedAt));
    const s = Math.max(0, r.durationSeconds ?? 0);
    dias.add(d.getDate());
    porHora[d.getHours()]! += 1;
    segundosPorDia[d.getDate() - 1]! += s;
    const k = `${r.source}:${r.sourceId}`;
    segundosPorFaixa.set(k, (segundosPorFaixa.get(k) ?? 0) + s);
  }
  let hora: number | null = null;
  porHora.forEach((n, h) => { if (n > 0 && (hora === null || n > porHora[hora]!)) hora = h; });
  let seguidos = 0, corrida = 0;
  for (let dia = 1; dia <= 31; dia++) {
    corrida = dias.has(dia) ? corrida + 1 : 0;
    seguidos = Math.max(seguidos, corrida);
  }
  const artistaDe = (r: PlayRow) => (r.artistaQueConta !== undefined ? r.artistaQueConta : r.artist?.trim())?.toLowerCase() || null;
  const ouvidosAntes = new Set(doMesAntes.map(artistaDe).filter(Boolean));
  const ouvidosAgora = new Set(doMesResumido.map(artistaDe).filter((a): a is string => !!a && a !== 'unknown artist'));
  let novos = 0;
  for (const a of ouvidosAgora) if (!ouvidosAntes.has(a)) novos++;

  const minutos = Math.round(base.estimatedMinutes);
  const minutosAntes = anterior ? Math.round(anterior.estimatedMinutes) : 0;
  const escutas = doMesResumido.length;
  const duracaoDe = new Map(doMesResumido.map((r) => [`${r.source}:${r.sourceId}`, r.durationSeconds ?? null]));
  return {
    mes: m,
    nome: nomeDoMes(m),
    minutos,
    escutas,
    dias: dias.size,
    diasDoMes,
    variacao: minutosAntes > 0 ? Math.round(((minutos - minutosAntes) / minutosAntes) * 100) : null,
    minutosAntes: minutosAntes > 0 ? minutosAntes : null,
    nomeAntes: MESES_CURTOS[antes.mes]!,
    artistas: base.topArtists.slice(0, 5).map((a) => ({
      nome: a.name, escutas: a.plays, capa: a.artworkUrl ?? null, parte: Math.round((a.plays / escutas) * 100),
    })),
    musicas: base.topTracks.slice(0, 5).map((t) => ({
      titulo: t.title, artista: t.artist, escutas: t.plays, capa: t.artworkUrl ?? null,
      source: t.source, sourceId: t.sourceId, durationSeconds: duracaoDe.get(`${t.source}:${t.sourceId}`) ?? null,
      minutos: Math.round((segundosPorFaixa.get(`${t.source}:${t.sourceId}`) ?? 0) / 60),
    })),
    hora,
    seguidos,
    novos: anterior ? novos : 0,
    porDia: segundosPorDia.map((s) => Math.round(s / 60)),
    primeiroDia: (new Date(m.ano, m.mes, 1).getDay() + 6) % 7,
    porHora,
    musicaDoDia: maisOuvidas(doMesResumido, diasDoMes, (d) => d.getDate() - 1, (x) => Math.max(0, x.durationSeconds ?? 0)),
    musicaDaHora: maisOuvidas(doMesResumido, 24, (d) => d.getHours(), () => 1),
  };
}

/** "3 h 52 min", "45 min", "2 h": quanto se ouviu de uma música. */
export function duracaoEmTexto(minutos: number): string {
  const h = Math.floor(minutos / 60), min = minutos % 60;
  if (!h) return `${min} min`;
  return min ? `${h} h ${min} min` : `${h} h`;
}

/**
 * A frase debaixo do número grande: "That's 8 days of nonstop music." Com
 * menos de um dia inteiro, a média por dia em que se ouviu, que diz mais.
 */
export function fraseDoTempo(r: Pick<ResumoDoMes, 'minutos' | 'dias'>): string {
  const diasInteiros = Math.round(r.minutos / (24 * 60));
  if (diasInteiros >= 1) return `That's ${diasInteiros} ${diasInteiros === 1 ? 'day' : 'days'} of nonstop music.`;
  const porDia = Math.round(r.minutos / Math.max(1, r.dias));
  return `About ${porDia} minutes on each day you listened.`;
}

/** A frase da primeira página: "You played music on all 31 days." ou "… on 22 of 31 days." */
export function fraseDoCalendario(r: Pick<ResumoDoMes, 'dias' | 'diasDoMes'>): string {
  return r.dias >= r.diasDoMes ? `You played music on all ${r.diasDoMes} days.` : `You played music on ${r.dias} of ${r.diasDoMes} days.`;
}

/**
 * O mês ao lado do anterior, na unidade do número grande ("54 hours less than in
 * November."). Sem o mês antes, a `fraseDoTempo`.
 */
export function fraseDeComparar(r: Pick<ResumoDoMes, 'minutos' | 'dias' | 'minutosAntes' | 'mes'>): string {
  if (r.minutosAntes === null) return fraseDoTempo(r);
  const antes = nomeDoMes(mesAnterior(new Date(r.mes.ano, r.mes.mes, 15)));
  const emHoras = tempoGrande(r.minutos).unidade === 'hours';
  const n = emHoras ? Math.round(r.minutos / 60) - Math.round(r.minutosAntes / 60) : r.minutos - r.minutosAntes;
  if (!n) return `About the same as in ${antes}.`;
  const quanto = Math.abs(n), unidade = emHoras ? 'hour' : 'minute';
  return `${quanto.toLocaleString('en')} ${unidade}${quanto === 1 ? '' : 's'} ${n > 0 ? 'more' : 'less'} than in ${antes}.`;
}

/**
 * Que ouvinte se é, pela hora a que mais se ouviu: a manhã (5-11), a tarde
 * (12-17), a noite (18-21) e a madrugada (22-4).
 */
export function tipoDeOuvinte(hora: number): string {
  if (hora >= 5 && hora <= 11) return 'A morning listener';
  if (hora >= 12 && hora <= 17) return 'An afternoon listener';
  if (hora >= 18 && hora <= 21) return 'An evening listener';
  return 'A night owl';
}

/** "≈ 38 h" ou "≈ 45 min": o número grande da primeira página. */
export function tempoGrande(minutos: number): { valor: string; unidade: string } {
  if (minutos >= 120) return { valor: `${Math.round(minutos / 60)}`, unidade: 'hours' };
  return { valor: `${minutos}`, unidade: 'minutes' };
}

/** "11 pm", "midnight", "noon". */
export function horaEmTexto(hora: number): string {
  if (hora === 0) return 'midnight';
  if (hora === 12) return 'noon';
  return `${hora % 12} ${hora < 12 ? 'am' : 'pm'}`;
}
