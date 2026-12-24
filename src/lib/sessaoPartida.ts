/**
 * A sessão do leitor guardada em DUAS chaves: a fila à parte, o resto (faixa,
 * posição, índice) na chave de sempre.
 *
 * A posição muda a cada segundo, e com ela o `persist` escrevia a sessão
 * inteira de três em três segundos -- fila incluída. Numa fila de 2 000 faixas
 * eram quase 1 MB de JSON serializado e escrito no disco a cada escrita,
 * durante a música toda, para guardar um número (24/9). A fila só se escreve
 * quando MUDA (é imutável na store: mudar é outra referência).
 *
 * A leitura aceita as duas formas: uma sessão gravada por uma versão anterior
 * traz a fila lá dentro e continua a abrir.
 *
 * Sem imports de runtime -- testado em scripts/test-sessao-partida.ts.
 */

export const SUFIXO_DA_FILA = ':fila';
/**
 * O percurso do shuffle, também à parte (24/12): sem ele, reabrir a app baralhava
 * outra vez e desfazia o Up next que se tinha à frente (as sugestões do Smart shuffle
 * incluídas). Em chaves são ~5 % da fila, e só se escreve quando muda.
 */
export const SUFIXO_DA_ORDEM = ':ordem';

type Valor = { state: Record<string, unknown>; version?: number };

/** O que escrever: a sessão sem a fila nem o percurso, e cada um só se não for o último escrito. */
export function partirSessao(valor: Valor, ultimaFila: unknown, ultimaOrdem?: unknown): {
  sessao: string; fila: string | null; filaEscrita: unknown; ordem: string | null; ordemEscrita: unknown;
} {
  const { queue, shuffleOrder, ...resto } = valor.state;
  const sessao = JSON.stringify({ ...valor, state: resto });
  return {
    sessao,
    fila: queue === ultimaFila ? null : JSON.stringify(queue ?? []), filaEscrita: queue,
    ordem: shuffleOrder === ultimaOrdem ? null : JSON.stringify(shuffleOrder ?? []), ordemEscrita: shuffleOrder,
  };
}

/** Junta as duas chaves. Sem fila guardada à parte, vale a de dentro (formato antigo). */
export function juntarSessao(sessao: string | null, fila: string | null, ordem: string | null = null): Valor | null {
  if (!sessao) return null;
  const valor = JSON.parse(sessao) as Valor;
  if (valor?.state && !('queue' in valor.state)) {
    let lida: unknown = null;
    try { lida = fila ? JSON.parse(fila) : null; } catch { lida = null; }
    if (Array.isArray(lida)) valor.state.queue = lida;
    else {
      // A fila perdeu-se (a app morreu entre as duas escritas, ou o disco
      // falhou): fica a faixa atual sozinha, e o índice aponta para ela.
      valor.state.queue = valor.state.current ? [valor.state.current] : [];
      valor.state.queueIndex = 0;
    }
  }
  if (ordem && valor?.state) {
    // Um percurso que não bate com a fila (a app morreu entre as escritas) acerta-se
    // no `reconcileOrder`; um ilegível é como não haver.
    try {
      const lida = JSON.parse(ordem);
      if (Array.isArray(lida)) valor.state.shuffleOrder = lida.filter((k) => typeof k === 'string');
    } catch { /* sem percurso: faz-se um novo */ }
  }
  return valor;
}
