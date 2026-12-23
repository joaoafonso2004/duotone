/**
 * O que muda numa playlist ao fechar o "Add tracks" (23/12, auditoria do iPhone, C1).
 *
 * A folha guardava a lista das músicas marcadas, preenchida só DEPOIS de a
 * biblioteca carregar. "Done" antes disso (ou com a biblioteca a falhar) via a
 * lista vazia, lia "desmarcou tudo" e apagava a playlist inteira. Agora guarda-se
 * só aquilo em que a pessoa tocou: o que ela não mexeu fica como está, haja
 * biblioteca ou não, e mesmo que outra pessoa mexa na playlist entretanto.
 *
 * Sem imports: `scripts/test-escolha-de-faixas.ts`.
 */

/** O que a pessoa tocou: `true` marcou, `false` desmarcou. */
export type Mexidas = ReadonlyMap<string, boolean>;

export const estaMarcada = (mexidas: Mexidas, naPlaylist: ReadonlySet<string>, sourceId: string): boolean =>
  mexidas.get(sourceId) ?? naPlaylist.has(sourceId);

/** Tocar numa linha. Voltar ao que estava tira-a das mexidas. */
export function mexer(mexidas: Mexidas, naPlaylist: ReadonlySet<string>, sourceId: string): Map<string, boolean> {
  const novas = new Map(mexidas);
  const fica = !estaMarcada(mexidas, naPlaylist, sourceId);
  if (fica === naPlaylist.has(sourceId)) novas.delete(sourceId);
  else novas.set(sourceId, fica);
  return novas;
}

export function mudancasDaEscolha<B extends { sourceId: string }, P extends { sourceId: string }>(
  mexidas: Mexidas, biblioteca: readonly B[], playlist: readonly P[],
): { juntar: B[]; tirar: P[] } {
  const naPlaylist = new Set(playlist.map((t) => t.sourceId));
  return {
    juntar: biblioteca.filter((t) => mexidas.get(t.sourceId) === true && !naPlaylist.has(t.sourceId)),
    tirar: playlist.filter((t) => mexidas.get(t.sourceId) === false),
  };
}
