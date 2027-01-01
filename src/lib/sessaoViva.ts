/**
 * Quem está mesmo lá: a onda 3 fez a sessão funcionar quando corre tudo bem, e
 * isto é sobre o resto.
 *
 * Puro e sem imports: testável sem rede, sem áudio e sem duas pessoas. Ver
 * `scripts/test-sessao-viva.ts`.
 */

/**
 * Uma pessoa só conta como presente se bateu à porta há pouco.
 *
 * Sair pela app envia um `p_end` e a linha desaparece. Mas ninguém sai sempre
 * pela app: fecha-se à bruta, a bateria acaba, o metro entra num túnel. Sem
 * isto, essas pessoas ficavam na lista para sempre -- e uma sessão com dois
 * fantasmas é pior do que uma sessão sozinha, porque diz uma coisa falsa em vez
 * de não dizer nada.
 *
 * Dois batimentos e meio de folga: o cliente bate de 30 em 30 segundos, e um
 * atraso de rede não pode fazer alguém piscar para fora da lista.
 */
export const PRESENCA_VALIDA_MS = 75_000;

export type MembroVisto = { userId: string; vistoEm: number; pronta: boolean };

export function estaPresente(m: MembroVisto, agora: number): boolean {
  // `vistoEm` no futuro quer dizer relógio local atrasado face ao servidor.
  // Contar como presente é melhor do que esconder alguém sem motivo.
  return agora - m.vistoEm <= PRESENCA_VALIDA_MS;
}

export function presentes<T extends MembroVisto>(membros: readonly T[], agora: number): T[] {
  return membros.filter((m) => estaPresente(m, agora));
}

/**
 * O que a barra da sessão diz, numa frase.
 *
 * Vive aqui e não no componente porque é uma DECISÃO -- qual das verdades
 * mostrar quando há várias -- e as decisões testam-se. A regra: enquanto
 * alguém não consegue ouvir, é isso que interessa; a lista de presentes pode
 * esperar.
 */
export function estadoDaSessao(entrada: {
  /** Todos menos nós. */
  outros: readonly (MembroVisto & { nome: string; percentagem: number })[];
  agora: number;
}): string {
  const cá = presentes(entrada.outros, entrada.agora);
  if (cá.length === 0) return 'Waiting for your friends';

  const aEsperar = cá.filter((m) => !m.pronta);
  if (aEsperar.length === 1) {
    return `${aEsperar[0]!.nome} · ${aEsperar[0]!.percentagem}%`;
  }
  if (aEsperar.length > 1) return `${aEsperar.length} still loading`;

  if (cá.length === 1) return `Listening with ${cá[0]!.nome}`;
  return `Listening with ${cá.length} friends`;
}
