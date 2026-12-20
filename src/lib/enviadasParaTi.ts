import type { Track } from '../types';

/**
 * O "Sent to you" de antes de escrever na pesquisa (20/12, `docs/pesquisa-maquete.html`):
 * as músicas que os amigos mandaram há pouco e que ainda não estão nas Liked
 * Songs. "Aquela que a Rita me mandou" era das pesquisas mais comuns, e obrigava
 * a ir à conversa.
 *
 * Lê a inbox que o Social já tem (`useSocial().received`): nenhum pedido novo.
 * Não há registo de quais se ouviram, por isso o crivo é o coração: guardada,
 * já não é preciso lembrar.
 */
type Recebida = {
  id: string;
  itemType: string;
  trackData: Track | null;
  createdAt: string;
};

export const MAXIMO_DE_ENVIADAS = 3;
/** Mais velhas do que isto já não são "há pouco". */
export const DIAS_DAS_ENVIADAS = 30;

export function enviadasParaTi<T extends Recebida>(
  recebidas: readonly T[],
  guardada: (faixa: Track) => boolean,
  agora = Date.now(),
  maximo = MAXIMO_DE_ENVIADAS,
): T[] {
  const limite = agora - DIAS_DAS_ENVIADAS * 86_400_000;
  const ordenadas = [...recebidas].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const vistas = new Set<string>();
  const saida: T[] = [];
  for (const r of ordenadas) {
    const f = r.trackData;
    if (r.itemType !== 'track' || !f) continue;
    const quando = Date.parse(r.createdAt);
    if (!Number.isFinite(quando) || quando < limite) continue;
    const chave = `${f.source}:${f.sourceId}`;
    if (vistas.has(chave) || guardada(f)) continue;
    vistas.add(chave);
    saida.push(r);
    if (saida.length >= maximo) break;
  }
  return saida;
}
