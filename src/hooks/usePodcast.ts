import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { procurarPodcasts } from '../api/podcasts';
import { marcarConteudo } from '../i18n/conteudo';
import { estadoDoEpisodio, resumoDoEpisodio, type Episodio, type EstadoDoEpisodio, type Podcast } from '../lib/podcasts';
import { filtrarEpisodios, mesesDaLista, type FiltroDosEpisodios } from '../lib/listaDeEpisodios';
import { avisarErro } from '../lib/avisoDeRemocao';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { alternarSeguir, episodiosDoPodcast, imagensDosEpisodios, marcarVisto, tocarEpisodio, usePodcasts } from '../state/podcasts';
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
  void alternarSeguir(p).catch((e) => avisarErro(mensagemDeErro(e, "Couldn't update your podcasts.")));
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
    const controlo = new AbortController();
    let vivo = true;
    setResultados(null);
    setFalhou('');
    const prazo = setTimeout(() => {
      procurarPodcasts(q, controlo.signal).then((r) => { if (vivo) setResultados(r); })
        .catch((e) => { if (vivo) setFalhou(mensagemDeErro(e, "Couldn't search podcasts.")); });
    }, 300);
    return () => { vivo = false; clearTimeout(prazo); controlo.abort(); };
  }, [termo, ligada, tentativa]);
  const tentar = useCallback(() => setTentativa((n) => n + 1), []);
  return { resultados, falhou, tentar, aProcurar: ligada && termo.trim().length >= 2 && !resultados && !falhou };
}
