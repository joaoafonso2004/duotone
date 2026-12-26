/**
 * O que aconteceu depois de cada corte do CDN a meio de um download (26/12).
 *
 * Um 403 a meio pede um URL novo (`criarRenovacao`), ora com uma identidade nova, ora
 * com a da app. Até aqui só se via o fim (caiu no HLS): não se sabia se uma renovação
 * tinha passado, nem qual delas. Sem isso não há como saber se ficar com a identidade
 * nova resolve os cortes no iPhone.
 *
 * Sem o id da faixa nem o URL: o byte, qual das renovações, e o que o CDN respondeu.
 */
export type QualRenovacao = 'nova' | 'mesma';

/** Quem renova diz qual das duas foi, na última vez (`criarRenovacao`). */
export type RenovarUrl = (() => Promise<string | null>) & { qual?: QualRenovacao };

export type Renovacao = {
  byte: number;
  /** `nenhuma`: pediu-se e não veio URL nenhum. */
  qual: QualRenovacao | 'nenhuma';
  /** O que o CDN respondeu ao pedido a seguir; `null` se não chegou a responder. */
  http: number | null;
};

const passou = (r: Renovacao): boolean => r.http === 200 || r.http === 206;

/** Para os eventos: só contagens. Vazio quando não houve corte nenhum. */
export function contasDasRenovacoes(lista: readonly Renovacao[] | null | undefined): Record<string, number> {
  if (!lista?.length) return {};
  const novas = lista.filter((r) => r.qual === 'nova');
  const mesmas = lista.filter((r) => r.qual === 'mesma');
  return {
    renovacoes: lista.length,
    novas: novas.length,
    novas_ok: novas.filter(passou).length,
    mesmas: mesmas.length,
    mesmas_ok: mesmas.filter(passou).length,
  };
}

/** Para o relatório (em inglês, como o resto dele). */
export function textoDasRenovacoes(lista: readonly Renovacao[] | null | undefined): string {
  return (lista ?? []).map((r) => {
    if (r.qual === 'nenhuma') return `@${r.byte} no link`;
    return `@${r.byte} ${r.qual === 'nova' ? 'new identity' : 'app identity'} -> ${r.http ?? 'no answer'}`;
  }).join(', ');
}
