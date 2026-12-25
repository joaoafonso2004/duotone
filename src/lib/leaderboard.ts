/**
 * A leaderboard do Social (25/12, a B · Seda que enche de `docs/leaderboard-maquete.html`):
 * quem ouviu mais minutos, e que artistas. As contas são do servidor
 * (`supabase/leaderboard.sql`); aqui lê-se a resposta e decide-se o que se escreve.
 * Puro, testado em `scripts/test-leaderboard.ts`.
 */
export type VistaDaLeaderboard = 'friends' | 'artists' | 'everyone';
export type PeriodoDaLeaderboard = 'week' | 'month' | 'all';
export type PessoaDaLeaderboard = { id: string; nome: string; foto: string | null; minutos: number; lugar: number };
export type ArtistaDaLeaderboard = { nome: string; minutos: number; lugar: number; mais: { id: string; nome: string; foto: string | null } | null };
export type Leaderboard = { pessoas: PessoaDaLeaderboard[]; artistas: ArtistaDaLeaderboard[]; entrei: boolean };

export const PERIODOS_DA_LEADERBOARD: readonly { id: PeriodoDaLeaderboard; rotulo: string }[] = [
  { id: 'week', rotulo: 'This week' }, { id: 'month', rotulo: 'This month' }, { id: 'all', rotulo: 'All time' },
];

/** Quanto vale uma lista guardada no aparelho. */
export const VALIDADE_DA_LEADERBOARD_MS = 10 * 60 * 1000;

const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const inteiro = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.round(v) : 0);

/** A resposta do servidor; `null` se não for o que se espera. O que não faz sentido fica de fora. */
export function lerLeaderboard(vista: VistaDaLeaderboard, cru: unknown): Leaderboard | null {
  const r = cru as { linhas?: unknown; entrei?: unknown } | null;
  if (!r || typeof r !== 'object' || !Array.isArray(r.linhas)) return null;
  const pessoas: PessoaDaLeaderboard[] = [], artistas: ArtistaDaLeaderboard[] = [];
  for (const l of r.linhas as Record<string, any>[]) {
    const nome = texto(l?.nome), minutos = inteiro(l?.minutos);
    if (!minutos) continue;
    if (vista === 'artists') {
      if (!nome) continue;
      const id = texto(l.mais?.id);
      artistas.push({ nome, minutos, lugar: artistas.length + 1, mais: id ? { id, nome: texto(l.mais.nome) ?? 'Someone', foto: texto(l.mais.foto) } : null });
    } else {
      const id = texto(l.id), lugar = inteiro(l.lugar);
      if (id && lugar) pessoas.push({ id, nome: nome ?? 'Someone', foto: texto(l.foto), minutos, lugar });
    }
  }
  return { pessoas, artistas, entrei: r.entrei === true };
}

/**
 * Até onde a seda enche, de 0 a 1. Começa nos 40%, onde acaba o nome: a letra fica sempre
 * em cima do tecido, e a diferença vê-se no que sobra.
 */
export function quantoEnche(minutos: number, maior: number): number {
  if (!(maior > 0)) return 0.4;
  return 0.4 + 0.6 * Math.min(1, Math.max(0, minutos / maior));
}

/** Os minutos são uma estimativa (uma música conta inteira a partir da metade): leva o ≈. */
export const minutosPorExtenso = (minutos: number) => `≈ ${minutos.toLocaleString('en-US')} min`;

/**
 * O que a faixa do Social diz. `null` sem ninguém com quem comparar: uma lista de uma
 * pessoa só não é uma leaderboard.
 */
export function resumoDaLeaderboard(pessoas: readonly PessoaDaLeaderboard[], eu: string | null | undefined): { titulo: string; frase: string; caras: PessoaDaLeaderboard[] } | null {
  const outros = pessoas.filter((p) => p.id !== eu);
  if (!outros.length) return null;
  const minha = pessoas.find((p) => p.id === eu);
  const caras = pessoas.slice(0, 3);
  if (!minha) return { titulo: 'Leaderboard', frase: `${outros[0]!.nome} is first this week`, caras };
  // Quem está logo à frente: o mais perto dos que têm mais minutos.
  const frente = outros.filter((p) => p.minutos > minha.minutos).at(-1);
  if (frente) return { titulo: `You're #${minha.lugar} this week`, frase: `${(frente.minutos - minha.minutos).toLocaleString('en-US')} min behind ${frente.nome}`, caras };
  const seguinte = outros[0]!;
  return {
    titulo: `You're #1 this week`,
    frase: seguinte.minutos === minha.minutos ? `Tied with ${seguinte.nome}` : `${(minha.minutos - seguinte.minutos).toLocaleString('en-US')} min ahead of ${seguinte.nome}`,
    caras,
  };
}
