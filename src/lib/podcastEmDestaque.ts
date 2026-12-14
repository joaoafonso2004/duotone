import type { Podcast } from './podcasts';
import { normalizarPesquisa } from './searchText';

/**
 * O podcast em destaque na pesquisa normal (14/12, um utilizador: "I would like the
 * podcast creators to be part of the recommended search just like when searching for
 * artists"). É o par do `artistaEmDestaque`: só aparece quando a pergunta é mesmo o
 * nome do podcast ou de quem o faz.
 *
 * A regra é apertada de propósito. A lista de podcasts responde a tudo: "drake" dá um
 * "Drake - Biography Flash" feito por máquinas, "hello" um sem episódios, "god's plan"
 * vinte e cinco sobre religião. Quem procura uma música não pode dar com isso no topo.
 * As respostas reais de 14/12 estão no `test-podcast-em-destaque.ts`.
 */

/** Um podcast com menos episódios do que isto é quase sempre um abandonado ou uma cópia. */
export const MINIMO_DE_EPISODIOS = 10;
/** Só os primeiros da lista contam: mais abaixo já são os que só falam dele. */
const OS_PRIMEIROS = 5;
/** O apelido sozinho no título ("Huberman Lab") só vale para um podcast grande. */
const EPISODIOS_DE_UM_GRANDE = 100;

/** Palavras que se escrevem ou não, e que não dizem qual é o podcast. */
const SEM_PESO = new Set(['the', 'a', 'an', 'podcast', 'podcasts', 'show', 'experience', 'lab', 'pod']);

/** O nome sem acentos, pontuação nem as palavras sem peso: "The Joe Rogan Experience" -> "joe rogan". */
export function nucleoDoNome(texto: string | null | undefined): string {
  return normalizarPesquisa(texto).replace(/['’`´]/g, '').split(/[^\p{L}\p{N}]+/u)
    .filter((p) => p && !SEM_PESO.has(p)).join(' ');
}

/**
 * Os nomes por que se procura um podcast: o título inteiro, quem o faz e, num "X with
 * Fulano", o X e o Fulano à parte ("The Diary Of A CEO with Steven Bartlett", em que o
 * autor da lista é uma empresa).
 */
function nomesDoPodcast(p: Pick<Podcast, 'titulo' | 'autor'>): { todos: string[]; titulo: string } {
  const [cabeca, pessoa] = p.titulo.split(/\s+(?:with|w\/|com|con|avec)\s+/i);
  const titulo = nucleoDoNome(p.titulo);
  const quem = nucleoDoNome(pessoa);
  return { titulo, todos: [titulo, nucleoDoNome(p.autor), nucleoDoNome(cabeca), quem.includes(' ') ? quem : ''].filter(Boolean) };
}

/** "andrew huberman" e o "Huberman Lab": o título é só o apelido de quem se procura. */
function eOApelido(alvo: string, titulo: string): boolean {
  return titulo.length >= 4 && !titulo.includes(' ') && alvo.endsWith(` ${titulo}`);
}

/** O podcast da lista que é o que se procurou, ou `null`. */
export function podcastEmDestaque(pergunta: string, daLista: readonly Podcast[]): Podcast | null {
  const alvo = nucleoDoNome(pergunta);
  if (!alvo) return null;
  return daLista.slice(0, OS_PRIMEIROS).find((p, i) => {
    const episodios = p.episodios ?? 0;
    if (episodios < MINIMO_DE_EPISODIOS) return false;
    const { todos, titulo } = nomesDoPodcast(p);
    return todos.includes(alvo) || (i === 0 && episodios >= EPISODIOS_DE_UM_GRANDE && eOApelido(alvo, titulo));
  }) ?? null;
}

/** Entre os que já se seguem basta o princípio do nome: são teus, e não custam um pedido. */
export function seguidoEmDestaque<T extends Pick<Podcast, 'titulo' | 'autor'>>(pergunta: string, seguidos: readonly T[]): T | null {
  const alvo = nucleoDoNome(pergunta);
  if (alvo.length < 3) return null;
  return seguidos.find((p) => {
    const { todos, titulo } = nomesDoPodcast(p);
    return todos.some((n) => n.startsWith(alvo)) || eOApelido(alvo, titulo);
  }) ?? null;
}
