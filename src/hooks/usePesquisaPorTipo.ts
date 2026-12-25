import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pesquisarNoYtMusicCru } from '../api/ytMusic';
import { aoVoltar } from '../lib/aoVoltar';
import { chaveDeArtista } from '../lib/artistName';
import {
  decidirDestaque, juntarPlaylists, lerAlbunsDaPesquisa, lerArtistasDaPesquisa, lerPlaylistsDaPesquisa, pareceONome, perguntaSemIntencao,
  type AlbumEncontrado, type ArtistaEncontrado, type DestaqueDaPesquisa, type MusicaDaPesquisa, type PlaylistEncontrada,
} from '../lib/pesquisaPorTipo';

/** O separador de cima da pesquisa: as músicas são o `useMusicSearch` de sempre. */
/** `podcasts` (9/12): a lista de podcasts, por `usePesquisaDePodcasts` (hooks/usePodcast.ts). */
export type SeparadorDaPesquisa = 'musicas' | 'artistas' | 'albuns' | 'playlists' | 'podcasts';

type Resultado = { artistas: ArtistaEncontrado[]; albuns: AlbumEncontrado[]; playlists: PlaylistEncontrada[] };
const VAZIO: Resultado = { artistas: [], albuns: [], playlists: [] };

/**
 * Em memória, por tipo e texto: voltar ao separador (ou à mesma pesquisa) não
 * pede outra vez. Um pedido falhado não fica, para a próxima tentar.
 */
const memoria = new Map<string, Promise<Resultado | null>>();

async function pedirPlaylists(q: string): Promise<Resultado | null> {
  // As de pessoas e as editoriais, em paralelo; basta uma responder.
  const [dePessoas, editoriais] = await Promise.all([
    pesquisarNoYtMusicCru(q, 'playlists'),
    pesquisarNoYtMusicCru(q, 'playlistsEditoriais'),
  ]);
  if (!dePessoas && !editoriais) return null;
  return {
    ...VAZIO,
    playlists: juntarPlaylists(q, lerPlaylistsDaPesquisa(editoriais, true), lerPlaylistsDaPesquisa(dePessoas, false)),
  };
}

function pedir(tipo: Exclude<SeparadorDaPesquisa, 'musicas' | 'podcasts'>, q: string): Promise<Resultado | null> {
  const chave = `${tipo}:${q.toLowerCase()}`;
  let pedido = memoria.get(chave);
  if (!pedido) {
    // "drake playlist" nos artistas e nos álbuns procura "drake": a palavra de
    // intenção só baralhava (vinham os álbuns de toda a gente).
    pedido = tipo === 'playlists' ? pedirPlaylists(q) : pesquisarNoYtMusicCru(perguntaSemIntencao(q), tipo).then((r) => {
      if (!r) return null;
      return tipo === 'artistas'
        ? { ...VAZIO, artistas: lerArtistasDaPesquisa(r) }
        : { ...VAZIO, albuns: lerAlbunsDaPesquisa(r) };
    });
    memoria.set(chave, pedido);
    void pedido.then((r) => { if (!r) memoria.delete(chave); });
  }
  return pedido;
}

/**
 * Os artistas, os álbuns e as playlists de uma pesquisa (29/9,
 * `lib/pesquisaPorTipo.ts`).
 *
 * Só pede o separador que está à vista: quem nunca sai das músicas não paga
 * nada. Sem chave nem quota (YouTube Music).
 */
export function usePesquisaPorTipo(query: string, separador: SeparadorDaPesquisa) {
  const [resultado, setResultado] = useState<Resultado>(VAZIO);
  const [loading, setLoading] = useState(false);
  const [falhou, setFalhou] = useState(false);
  // O "Try again" de uma falha: a MESMA pergunta, outra vez (20/10).
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    const q = query.trim();
    setResultado(VAZIO);
    setFalhou(false);
    if (separador === 'musicas' || separador === 'podcasts' || q.length < 2) { setLoading(false); return; }
    let atual = true;
    setLoading(true);
    const tipo = separador;
    const timer = setTimeout(() => {
      void pedir(tipo, q).then((r) => {
        if (!atual) return;
        setLoading(false);
        if (r) setResultado(r); else setFalhou(true);
      });
    }, 350);
    return () => { atual = false; clearTimeout(timer); };
  }, [query, separador, tentativa]);
  const repetir = useCallback(() => setTentativa((n) => n + 1), []);
  return { ...resultado, loading, falhou, repetir };
}

/** Quanto se espera para voltar a perguntar pelos artistas depois de uma falha. */
const NOVAS_TENTATIVAS_MS = [1500, 6000];

/**
 * O artista em destaque no topo das Songs e das Playlists (29/9, como o YouTube faz com
 * "drake playlist"; a regra é a `decidirDestaque`). Usa a MESMA pesquisa de artistas e a
 * mesma memória do separador Artists, por isso ir lá a seguir não pede nada. `null` quando
 * a pergunta não é o nome de um artista.
 *
 * Uma falha volta a tentar (25/12): calava-se, e o artista não aparecia. E a escrever o
 * resto do nome o cartão fica: o anterior só sai quando se sabe que já não é ele.
 */
export function useArtistaEmDestaque(
  query: string, ativo: boolean,
  musicas: { daBiblioteca: readonly MusicaDaPesquisa[]; online: readonly MusicaDaPesquisa[] | null },
): DestaqueDaPesquisa | null {
  const q = query.trim();
  const [lidos, setLidos] = useState<{ q: string; artistas: ArtistaEncontrado[] } | null>(null);
  useEffect(() => {
    if (!ativo || q.length < 2) return;
    let atual = true, falhou = false, vez = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tentar = () => {
      falhou = false;
      void pedir('artistas', q).then((r) => {
        if (!atual) return;
        if (r) { setLidos({ q, artistas: r.artistas }); return; }
        falhou = true;
        const espera = NOVAS_TENTATIVAS_MS[vez++];
        if (espera) timer = setTimeout(tentar, espera);
      });
    };
    timer = setTimeout(tentar, 350);
    const largar = aoVoltar(() => { if (falhou) { clearTimeout(timer); tentar(); } });
    return () => { atual = false; clearTimeout(timer); largar(); };
  }, [q, ativo]);

  const { daBiblioteca, online } = musicas;
  const decidido = useMemo(() => {
    if (!ativo || q.length < 2) return null;
    if (lidos?.q !== q) return undefined;
    return decidirDestaque({ pergunta: q, artistas: lidos.artistas, chave: chaveDeArtista, daBiblioteca, online });
  }, [ativo, q, lidos, daBiblioteca, online]);
  const anterior = useRef<DestaqueDaPesquisa | null>(null);
  const agora = decidido !== undefined ? decidido
    : anterior.current && pareceONome(q, anterior.current.artista.nome, chaveDeArtista) ? anterior.current : null;
  useEffect(() => { anterior.current = agora; }, [agora]);
  return agora;
}
