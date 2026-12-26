/**
 * O scroll das listas grandes, medido (26/12): não havia medição nenhuma. São os fotogramas
 * da thread que desenha (o medidor nativo da abertura do leitor) nos primeiros instantes de
 * um arrasto. Uma lista que não acompanha o dedo não perde fotogramas: fica em branco, e
 * isso isto não vê.
 *
 * Sem imports: `scripts/test-medicao-da-rolagem.ts`.
 */
export type ListaMedida = 'Songs' | 'Artists' | 'Playlist' | 'Home';
export type FotogramasDaRolagem = { quadros: number; perdidos: number; maiorMs: number; periodoMs: number; quem?: string };

export const JANELA_DA_ROLAGEM_MS = 1500;
/** A mesma lista mede-se no máximo uma vez neste tempo: medir não pode ser o que pesa. */
export const ENTRE_ROLAGENS_MS = 20_000;

/** Um salto que se vê: 50 ms seguidos sem desenhar, ou 5 fotogramas perdidos em segundo e meio. */
export function rolagemLenta(f: FotogramasDaRolagem): boolean {
  return f.quadros > 0 && (f.maiorMs > 50 || f.perdidos >= 5);
}

/** A linha do relatório (em inglês, como o resto). `null` sem fotogramas (um binário antigo). */
export function linhaDaRolagem(lista: ListaMedida, f: FotogramasDaRolagem | null): string | null {
  if (!f || f.quadros <= 0) return null;
  return `${rolagemLenta(f) ? 'SLOW ' : ''}scroll ${lista}: ${f.quadros} frames, ${f.perdidos} dropped, worst ${Math.round(f.maiorMs)} ms${f.quem ? ` · stuck in ${f.quem}` : ''}`;
}
