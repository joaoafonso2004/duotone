/**
 * Um skip medido no iPhone (31/12, o João: "dar skip ou retroceder também causa lag na app"). A abertura
 * do leitor já se media; do skip só se sabia o que ele dizia. As contas; quem mede é o
 * `state/medicaoDoSkip.ts`. Só tipos importados: `scripts/test-medicao-do-skip.ts`.
 */
import type { FotogramasDaAbertura } from './medicaoDaAbertura';

export type MedicaoDoSkip = {
  direcao: 1 | -1;
  /** O leitor aberto, ou a barra de baixo; e se a capa era a de acrílico. */
  onde: 'leitor' | 'mini';
  acrilico: boolean;
  /** Do toque até a música nova estar desenhada, e até se ouvir. */
  faixa: number | null;
  som: number | null;
  jsMaiorMs: number;
  jsPassos: string;
  ui: FotogramasDaAbertura | null;
};

export const JANELA_DO_SKIP_MS = 1000;
/** A partir de quanto se vê: o JavaScript preso, três imagens perdidas, ou uma pausa de 50 ms. */
export const LIMITES_DO_SKIP = { jsMs: 100, faixaMs: 120, perdidos: 3, maiorMs: 50 } as const;

export function skipLento(m: MedicaoDoSkip): boolean {
  if (m.jsMaiorMs > LIMITES_DO_SKIP.jsMs || (m.faixa ?? 0) > LIMITES_DO_SKIP.faixaMs) return true;
  return !!m.ui && m.ui.quadros > 0 && (m.ui.perdidos >= LIMITES_DO_SKIP.perdidos || m.ui.maiorMs > LIMITES_DO_SKIP.maiorMs);
}

const ms = (v: number | null) => (v == null ? '—' : `${Math.round(v)} ms`);

/** A linha do relatório de reprodução (em inglês, como o resto dele). */
export function linhaDoSkip(m: MedicaoDoSkip): string {
  const ui = m.ui && m.ui.quadros > 0
    ? `UI ${m.ui.quadros} frames, ${m.ui.perdidos} dropped, worst ${ms(m.ui.maiorMs)}${m.ui.quem ? ` · stuck in ${m.ui.quem}` : ''}`
    : 'UI frames unknown';
  return `${skipLento(m) ? 'SLOW ' : ''}skip ${m.direcao > 0 ? 'next' : 'previous'} (${m.onde === 'leitor' ? 'player' : 'mini'}${m.acrilico ? ', acrylic' : ''}): `
    + `song ${ms(m.faixa)} · sound ${ms(m.som)} · JS worst gap ${ms(m.jsMaiorMs)}${m.jsPassos ? ` [${m.jsPassos}]` : ''} · ${ui}`;
}

/** Os números para o `app_events`: nada da música. */
export function dadosDoSkip(m: MedicaoDoSkip): Record<string, string | number | boolean> {
  const d: Record<string, string | number | boolean> = {
    lento: skipLento(m), direcao: m.direcao, onde: m.onde, acrilico: m.acrilico, js_maior_ms: Math.round(m.jsMaiorMs),
  };
  if (m.faixa != null) d.faixa_ms = Math.round(m.faixa);
  if (m.som != null) d.som_ms = Math.round(m.som);
  if (m.jsPassos) d.js_passos = m.jsPassos;
  if (m.ui && m.ui.quadros > 0) {
    d.ui_quadros = m.ui.quadros;
    d.ui_perdidos = m.ui.perdidos;
    d.ui_maior_ms = Math.round(m.ui.maiorMs);
    if (m.ui.quem) d.ui_quem = m.ui.quem.slice(0, 900);
  }
  return d;
}
