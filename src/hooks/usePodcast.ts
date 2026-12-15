import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { procurarPodcasts } from '../api/podcasts';
import { marcarConteudo } from '../i18n/conteudo';
import { podcastEmDestaque, seguidoEmDestaque } from '../lib/podcastEmDestaque';
import { estadoDoEpisodio, resumoDoEpisodio, type Episodio, type EstadoDoEpisodio, type Podcast } from '../lib/podcasts';
import { filtrarEpisodios, mesesDaLista, type FiltroDosEpisodios } from '../lib/listaDeEpisodios';
import { avisarErro, avisarRemocao } from '../lib/avisoDeRemocao';
import { FRASES_DO_CONTINUAR, FRASES_DO_PODCAST } from '../lib/menuDoPodcast';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import {
  alternarSeguir, episodiosDoPodcast, imagensDosEpisodios, marcarVisto, recomecarOEpisodio, reporAPosicao, tocarEpisodio, usaPodcasts, usePodcasts,
  type PosicaoDoEpisodio,
} from '../state/podcasts';
import { usePlayer } from '../state/player';

/**
 * A página de um podcast nas duas plataformas (9/12, `lib/podcasts.ts`): os
 * episódios guardados já, o feed relido por trás (passada uma hora), e os novos
 * desde a última visita, contados com o `vistoEm` de quando a página abriu (o
 * ponto fica nos episódios enquanto se está nela; quem sai e volta já não o vê).
 */
export function usePodcast(p: Pick<Podcast, 'id' | 'feed'>) {
  const feed = usePodcasts((s) => s.feeds[p.id] ?? null);
  const seguido = usePodcasts((s) => s.seguidos.some((x) => x.id === p.id));
  const [vistoAoAbrir] = useState(() => usePodcasts.getState().seguidos.find((x) => x.id === p.id)?.vistoEm ?? null);
  const [aCarregar, setACarregar] = useState(true);
  const [falhou, setFalhou] = useState('');
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let vivo = true;
    setACarregar(true);
    setFalhou('');
    episodiosDoPodcast(p).then(() => {
      if (vivo) marcarVisto(p.id);
      // As imagens pequenas chegam depois, sem fazer esperar pelos episódios.
      void imagensDosEpisodios(p);
    }).catch((e) => {
      if (vivo) setFalhou(mensagemDeErro(e, "Couldn't load this podcast."));
    }).finally(() => { if (vivo) setACarregar(false); });
    return () => { vivo = false; };
  }, [p.id, p.feed, tentativa]);

  const eNovo = useCallback((e: Pick<Episodio, 'publicado'>) => !!vistoAoAbrir && (e.publicado ?? 0) > vistoAoAbrir, [vistoAoAbrir]);
  return {
    episodios: feed?.episodios ?? null,
    titulo: feed?.titulo ?? null,
    descricao: feed?.descricao ?? null,
    seguido,
    aCarregar: aCarregar && !feed,
    falhou: feed ? '' : falhou,
    tentar: () => setTentativa((n) => n + 1),
    eNovo,
  };
}

/** Seguir ou deixar de seguir: muda no toque, e uma falha volta atrás com o aviso. */
export function seguirOPodcast(p: Podcast): void {
  void alternarSeguir(p).catch((e) => avisarErro(mensagemDeErro(e, FRASES_DO_PODCAST.falhou)));
}

/**
 * Tirar um podcast da Library (14/12, `lib/menuDoPodcast.ts`): deixa de o seguir já,
 * com o aviso e o "Undo" (que o volta a seguir). Uma falha repõe-no e diz porquê.
 */
export function tirarDaBiblioteca(p: Podcast): void {
  if (!usePodcasts.getState().seguidos.some((x) => x.id === p.id)) return;
  const podcast: Podcast = { id: p.id, titulo: p.titulo, autor: p.autor, capa: p.capa, feed: p.feed };
  void alternarSeguir(podcast).catch((e) => avisarErro(mensagemDeErro(e, FRASES_DO_PODCAST.falhou)));
  avisarRemocao({
    tipo: 'feito', texto: FRASES_DO_PODCAST.tirado, detalhe: p.titulo,
    desfazer: () => { if (!usePodcasts.getState().seguidos.some((x) => x.id === p.id)) seguirOPodcast(podcast); },
  });
}

/**
 * Tirar um episódio do Continue listening (15/12, `lib/menuDoPodcast.ts`): volta ao
 * início, com o aviso e o "Undo" (que o põe onde estava).
 */
export function tirarDoContinuar(p: PosicaoDoEpisodio): void {
  const antes = recomecarOEpisodio(p.episodioId);
  if (!antes) return;
  avisarRemocao({ tipo: 'feito', texto: FRASES_DO_CONTINUAR.tirado, detalhe: p.titulo, desfazer: () => reporAPosicao(antes) });
}

const NENHUM: Episodio[] = [];

/**
 * A lista da página (13/12): o filtro, a pesquisa e o mês por cima de cada episódio.
 * A posição do que toca muda de 5 em 5 s: só se volta a desenhar quando muda QUEM está
 * na lista (a chave), e não a cada mudança.
 */
export function useListaDeEpisodios(episodios: Episodio[] | null) {
  const [filtro, setFiltro] = useState<FiltroDosEpisodios>('todos');
  const [termo, setTermo] = useState('');
  const procurado = useDeferredValue(termo);
  const todos = episodios ?? NENHUM;
  // Os títulos e os resumos vêm dos dados: em francês ficam como estão ("Play It Loud").
  useMemo(() => todos.forEach((e) => { marcarConteudo(e.titulo); marcarConteudo(resumoDoEpisodio(e.descricao)); }), [todos]);
  const chave = usePodcasts((s) => (filtro === 'todos' ? '' : filtrarEpisodios(todos, filtro, '', s.posicoes).map((e) => e.id).join()));
  const lista = useMemo(
    () => filtrarEpisodios(todos, filtro, procurado, usePodcasts.getState().posicoes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todos, filtro, procurado, chave],
  );
  const meses = useMemo(() => mesesDaLista(lista), [lista]);
  return { filtro, setFiltro, termo, setTermo, lista, meses, aFiltrar: filtro !== 'todos' || !!procurado.trim() };
}

/** O play de um episódio: põe em pausa o que já toca, e retoma os outros onde ficaram. */
export function tocarOuPausar(e: Episodio, p: Pick<Podcast, 'id' | 'titulo' | 'capa'>): void {
  const c = usePlayer.getState().current;
  if (c?.source === 'podcast' && c.sourceId === e.id) void usePlayer.getState().togglePlay();
  else void tocarEpisodio(e, p);
}

/** Onde ficou um episódio, e se é o que está a tocar (para o botão virar pausa). */
export function useEstadoDoEpisodio(e: Pick<Episodio, 'id' | 'duracaoS'>): { estado: EstadoDoEpisodio; aTocar: boolean; este: boolean } {
  const posicao = usePodcasts((s) => s.posicoes[e.id]);
  const este = usePlayer((s) => s.current?.source === 'podcast' && s.current.sourceId === e.id);
  const aTocar = usePlayer((s) => s.current?.source === 'podcast' && s.current.sourceId === e.id && s.isPlaying);
  const estado = useMemo(
    () => estadoDoEpisodio(posicao?.posicaoS, posicao?.duracaoS ?? e.duracaoS, posicao?.acabado),
    [posicao?.posicaoS, posicao?.duracaoS, posicao?.acabado, e.duracaoS],
  );
  return { estado, aTocar, este };
}

/**
 * As respostas da lista, em memória: a lista aceita uns 20 pedidos por minuto, e o
 * cartão da pesquisa normal e a ficha Podcasts fazem a mesma pergunta. Um pedido
 * falhado não fica, para o "Try again" pedir outra vez.
 */
const respostas = new Map<string, Promise<Podcast[]>>();
const MAXIMO_DE_RESPOSTAS = 40;
function procurarUmaVez(q: string): Promise<Podcast[]> {
  const chave = q.toLowerCase();
  const ja = respostas.get(chave);
  if (ja) return ja;
  const pedido = procurarPodcasts(q);
  respostas.set(chave, pedido);
  if (respostas.size > MAXIMO_DE_RESPOSTAS) respostas.delete(respostas.keys().next().value!);
  pedido.catch(() => { if (respostas.get(chave) === pedido) respostas.delete(chave); });
  return pedido;
}

/** Quanto se espera por quem escreve antes de perguntar: mais do que nas músicas, que aqui há um teto. */
const ESPERA_DO_DESTAQUE_MS = 500;

/**
 * O podcast em destaque na pesquisa normal (14/12, `lib/podcastEmDestaque.ts`): o que se
 * segue aparece logo e sem pedidos; senão pergunta-se à lista, e só por quem já usa
 * podcasts. Uma falha cala-se: a pesquisa é de músicas, e a ficha Podcasts diz o que foi.
 */
export function usePodcastEmDestaque(query: string, ativo: boolean): Podcast | null {
  const q = query.trim();
  const jaUsa = usePodcasts(usaPodcasts);
  const seguidos = usePodcasts((s) => s.seguidos);
  const seguido = useMemo(() => (ativo ? seguidoEmDestaque(q, seguidos) : null), [ativo, q, seguidos]);
  const pergunta = ativo && jaUsa && !seguido && q.length >= 3 ? q : '';
  // A resposta vai com a pergunta dela: a de antes não aparece na nova.
  const [daLista, setDaLista] = useState<{ q: string; podcast: Podcast | null } | null>(null);
  useEffect(() => {
    if (!pergunta) return;
    let atual = true;
    const prazo = setTimeout(() => {
      procurarUmaVez(pergunta).then((r) => { if (atual) setDaLista({ q: pergunta, podcast: podcastEmDestaque(pergunta, r) }); }).catch(() => {});
    }, ESPERA_DO_DESTAQUE_MS);
    return () => { atual = false; clearTimeout(prazo); };
  }, [pergunta]);
  // O que se mostra fica enquanto a pergunta for a mesma: carregar em "Following" no
  // cartão não o faz sumir (deixa de ser um seguido, e a lista ainda não respondeu).
  const mostrado = useRef<{ q: string; podcast: Podcast } | null>(null);
  if (mostrado.current?.q !== q) mostrado.current = null;
  const agora = seguido ?? mostrado.current?.podcast ?? (pergunta && daLista?.q === pergunta ? daLista.podcast : null);
  if (agora) mostrado.current = { q, podcast: agora };
  return ativo ? agora : null;
}

/**
 * A pesquisa de podcasts (a ficha Podcasts da pesquisa): só corre com a ficha
 * escolhida, e uma pergunta que já não é a do ecrã não pinta nada.
 */
export function usePesquisaDePodcasts(termo: string, ligada: boolean) {
  const [resultados, setResultados] = useState<Podcast[] | null>(null);
  const [falhou, setFalhou] = useState('');
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    const q = termo.trim();
    if (!ligada || q.length < 2) { setResultados(null); setFalhou(''); return; }
    let vivo = true;
    setResultados(null);
    setFalhou('');
    const prazo = setTimeout(() => {
      procurarUmaVez(q).then((r) => { if (vivo) setResultados(r); })
        .catch((e) => { if (vivo) setFalhou(mensagemDeErro(e, "Couldn't search podcasts.")); });
    }, 300);
    return () => { vivo = false; clearTimeout(prazo); };
  }, [termo, ligada, tentativa]);
  const tentar = useCallback(() => setTentativa((n) => n + 1), []);
  return { resultados, falhou, tentar, aProcurar: ligada && termo.trim().length >= 2 && !resultados && !falhou };
}
