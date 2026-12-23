/**
 * Uma mensagem aparece na conversa no toque, e a verdade chega depois (23/12, a regra dos
 * botões com estado levada ao chat). Até ali o texto ficava preso no campo, com ele
 * desligado, até o servidor responder e a conversa inteira ser relida.
 *
 * O id nasce no aparelho e é o da linha na `shared_items`: repetir um envio que afinal
 * tinha chegado (a resposta é que se perdeu) dá uma chave repetida, e não duas mensagens.
 *
 * Funções puras: `scripts/test-por-enviar.ts`.
 */

/** O bastante de uma mensagem para a juntar às outras. */
type ComId = { id: string; createdAt: string };
export type EstadoDoEnvio = 'a-enviar' | 'enviada' | 'falhou';
export type PorEnviar<M extends ComId = ComId> = { mensagem: M; estado: EstadoDoEnvio };

/** As da conversa e as que ainda vão a caminho, por ordem. A do servidor ganha à do aparelho. */
export function comAsPorEnviar<M extends ComId>(daConversa: readonly M[], porEnviar: readonly PorEnviar<M>[]): M[] {
  if (!porEnviar.length) return [...daConversa];
  const la = new Set(daConversa.map((m) => m.id));
  return [...daConversa, ...porEnviar.filter((p) => !la.has(p.mensagem.id)).map((p) => p.mensagem)]
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id));
}

/** As que já vieram do servidor saem da lista: mesmo uma que se dera por falhada. */
export function semAsQueChegaram<M extends ComId>(porEnviar: readonly PorEnviar<M>[], chegaram: readonly { id: string }[]): PorEnviar<M>[] {
  const ids = new Set(chegaram.map((m) => m.id));
  return porEnviar.filter((p) => !ids.has(p.mensagem.id));
}

/** A hora de uma mensagem nova: nunca antes da última que se vê (os relógios não batem certo). */
export function horaDaNova(agora: number, ultima?: string | null): string {
  const antes = ultima ? Date.parse(ultima) : NaN;
  return new Date(Number.isFinite(antes) ? Math.max(agora, antes + 1) : agora).toISOString();
}

/** Durante este tempo, o que o campo diz ainda pode ser o que acabou de seguir. */
export const ECO_DO_CAMPO_MS = 600;

/**
 * O que fica no campo quando ele diz alguma coisa logo a seguir a um envio. O corretor do
 * iOS fecha a palavra ao carregar no botão, e essa alteração chega depois de o campo ter
 * sido limpo: sem isto o texto enviado voltava. O que se escreveu a seguir fica.
 */
export function sobraNoCampo(texto: string, enviado: string, passaramMs: number): string {
  const e = enviado.trim();
  if (!e || passaramMs > ECO_DO_CAMPO_MS) return texto;
  const t = texto.trim();
  if (t === e) return '';
  if (t.startsWith(e)) return t.slice(e.length).trimStart();
  // O corretor trocou a palavra ("nao" por "não"): o mesmo tamanho, a começar igual.
  if (e.length >= 3 && t[0] === e[0] && Math.abs(t.length - e.length) <= 2) return '';
  return texto;
}
