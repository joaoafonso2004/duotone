/**
 * A lista de episódios da página de um podcast (13/12, a A de
 * `docs/podcasts-maquete.html`, escolhida pelo João): as imagens em pequeno, os
 * filtros, a pesquisa e os meses. As mesmas contas no iPhone e no PC, sem efeitos;
 * quem pede as imagens é `api/podcasts.ts`.
 */
import { estadoDoEpisodio, idDoEpisodio, type Episodio, type EstadoDoEpisodio } from './podcasts';
import { prepararTexto, textoContem } from './searchText';

// ------------------------------------------------------------ as imagens dos episódios

/**
 * As imagens pequenas (13/12). O feed traz uma por episódio, mas em grande (as do Joe
 * Rogan são 618 KB a 3000 px, e o servidor ignora o tamanho pedido): uma lista delas
 * gastava dezenas de MB. A lista de podcasts tem as mesmas, em qualquer tamanho, dos 200
 * episódios mais recentes, com o `guid` do feed.
 */
export const MAXIMO_DE_IMAGENS = 200;
export function urlDasImagens(podcastId: string, quantas = MAXIMO_DE_IMAGENS): string {
  return `https://itunes.apple.com/lookup?id=${encodeURIComponent(podcastId)}&media=podcast&entity=podcastEpisode&limit=${quantas}`;
}

const DE_QUALQUER_TAMANHO = /^(https:\/\/[a-z0-9-]+\.mzstatic\.com\/.*\/)\d+x\d+bb\.(jpg|png|webp)$/i;

/** Uma capa que existe em qualquer tamanho (as da lista de podcasts). */
export function daQualquerTamanho(url: string | null | undefined): boolean {
  return !!url && DE_QUALQUER_TAMANHO.test(url);
}

/** A mesma capa com `lado` píxeis; uma que só existe num tamanho fica como está. */
export function capaComLado(url: string | null | undefined, lado: number): string | null {
  if (!url) return null;
  const m = DE_QUALQUER_TAMANHO.exec(url);
  return m ? `${m[1]}${Math.round(lado)}x${Math.round(lado)}bb.${m[2]}` : url;
}

/** A imagem de um episódio numa LISTA: a dele em pequeno, ou a do podcast. Nunca a original do feed. */
export function capaNaLista(doEpisodio: string | null | undefined, doPodcast: string | null | undefined, lado: number): string | null {
  return capaComLado(daQualquerTamanho(doEpisodio) ? doEpisodio : doPodcast, lado);
}

/** As imagens da resposta da lista, pelo id do episódio. */
export function lerImagensDosEpisodios(resposta: unknown, feed: string): Record<string, string> {
  const lista = (resposta as any)?.results;
  const fora: Record<string, string> = {};
  if (!Array.isArray(lista)) return fora;
  for (const r of lista) {
    if (r?.wrapperType !== 'podcastEpisode' || typeof r.episodeGuid !== 'string' || !r.episodeGuid.trim()) continue;
    const url = capaComLado(r.artworkUrl600 ?? r.artworkUrl160, 600);
    if (daQualquerTamanho(url)) fora[idDoEpisodio(feed, r.episodeGuid)] = url!;
  }
  return fora;
}

/** Os episódios com as imagens que se conhecem; a mesma lista se nada mudou. */
export function comImagens<T extends Pick<Episodio, 'id' | 'capa'>>(episodios: T[], imagens: Readonly<Record<string, string>>): T[] {
  let mudou = false;
  const novos = episodios.map((e) => {
    const capa = imagens[e.id];
    if (!capa || capa === e.capa) return e;
    mudou = true;
    return { ...e, capa };
  });
  return mudou ? novos : episodios;
}

/**
 * Quantas imagens pedir: todas na primeira vez, e depois só as dos episódios novos (um
 * que saiu desde o último pedido, ou um dos recentes ainda sem imagem no dia seguinte).
 * Sem nenhuma em falta, 0; as mais fundas que a lista não tinha não se voltam a pedir.
 */
const IMAGENS_DOS_NOVOS = 25;
export function imagensAPedir(episodios: readonly Pick<Episodio, 'capa' | 'publicado'>[], pedidasEm: number | null | undefined, agora = Date.now()): number {
  const recentes = episodios.slice(0, MAXIMO_DE_IMAGENS);
  const emFalta = recentes.filter((e) => !daQualquerTamanho(e.capa));
  if (!emFalta.length) return 0;
  if (!pedidasEm) return MAXIMO_DE_IMAGENS;
  const novos = recentes.slice(0, IMAGENS_DOS_NOVOS).filter((e) => !daQualquerTamanho(e.capa));
  const saiuUm = novos.some((e) => (e.publicado ?? 0) > pedidasEm);
  return saiuUm || (novos.length && agora - pedidasEm > 86_400_000) ? IMAGENS_DOS_NOVOS : 0;
}

// ------------------------------------------------------------ a lista de episódios

/** Os filtros da página de um podcast (13/12, a A de `docs/podcasts-maquete.html`). */
export type FiltroDosEpisodios = 'todos' | 'por-ouvir' | 'a-meio';
export const FILTROS_DOS_EPISODIOS: readonly { id: FiltroDosEpisodios; rotulo: string }[] = [
  { id: 'todos', rotulo: 'All' },
  { id: 'por-ouvir', rotulo: 'Unplayed' },
  { id: 'a-meio', rotulo: 'In progress' },
];

type OndeFicou = { posicaoS: number; duracaoS: number | null; acabado: boolean };

/** Os episódios de um filtro e de uma pesquisa (no título e nas notas, sem acentos, maiúsculas nem pontuação). */
export function filtrarEpisodios<T extends Pick<Episodio, 'id' | 'titulo' | 'descricao' | 'duracaoS'>>(
  episodios: T[], filtro: FiltroDosEpisodios, termo: string, posicoes: Readonly<Record<string, OndeFicou | undefined>>,
): T[] {
  const q = prepararTexto(termo);
  if (filtro === 'todos' && !q.bruto) return episodios;
  return episodios.filter((e) => {
    if (filtro !== 'todos') {
      const p = posicoes[e.id];
      const tipo = estadoDoEpisodio(p?.posicaoS, p?.duracaoS ?? e.duracaoS, p?.acabado).tipo;
      // "Unplayed" é o que ainda não se ouviu até ao fim: um a meio também conta.
      if (filtro === 'a-meio' ? tipo !== 'a-meio' : tipo === 'ouvido') return false;
    }
    return !q.bruto || textoContem(prepararTexto(e.titulo), q) || textoContem(prepararTexto(e.descricao), q);
  });
}

const MESES_POR_EXTENSO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "December", ou "December 2025" noutro ano. */
export function mesDoEpisodio(ms: number | null | undefined, agora = Date.now()): string | null {
  if (!ms) return null;
  const d = new Date(ms);
  const mes = MESES_POR_EXTENSO[d.getMonth()];
  return d.getFullYear() === new Date(agora).getFullYear() ? mes : `${mes} ${d.getFullYear()}`;
}

/** O mês a escrever por cima de cada episódio: só onde muda. */
export function mesesDaLista(episodios: readonly Pick<Episodio, 'publicado'>[], agora = Date.now()): (string | null)[] {
  let anterior: string | null = null;
  return episodios.map((e) => {
    const mes = mesDoEpisodio(e.publicado, agora);
    if (!mes || mes === anterior) return null;
    anterior = mes;
    return mes;
  });
}

/** O que o botão grande de um episódio faz: "Pause", "Resume" (a meio) ou "Play". */
export function acaoDoEpisodio(estado: EstadoDoEpisodio, aTocar: boolean): 'Pause' | 'Resume' | 'Play' {
  return aTocar ? 'Pause' : estado.tipo === 'a-meio' ? 'Resume' : 'Play';
}

/** A página de um podcast que qualquer pessoa abre, com ou sem a app (o Share da página). */
export function ligacaoDoPodcast(podcastId: string): string | null {
  return /^[0-9]{1,15}$/.test(podcastId) ? `https://podcasts.apple.com/podcast/id${podcastId}` : null;
}
