import { useMemo } from 'react';
import { artistasDaFaixa, chaveDeArtista, tituloDaFaixa } from '../lib/artistName';
import { nomeJunto, type DestaqueDaPesquisa, type MusicaDaPesquisa } from '../lib/pesquisaPorTipo';
import { trackKey } from '../lib/shuffle';
import type { Track } from '../types';
import { useArtistaEmDestaque } from './usePesquisaPorTipo';

/** As músicas por baixo do artista: as que já tens primeiro, e as da pesquisa até encher. */
const TUAS_NO_MAXIMO = 5, MUSICAS_DO_ARTISTA = 8;
const NENHUMA: Track[] = [];
const comoSeMostra = (t: Track): MusicaDaPesquisa => ({ titulo: tituloDaFaixa(t), artistas: artistasDaFaixa(t) });

/**
 * O topo da pesquisa nas duas plataformas (25/12, a B de `docs/pesquisa-artista-maquete.html`):
 * o artista que se procurou e as músicas dele logo por baixo, com as tuas à frente. O resto da
 * biblioteca e dos resultados fica para as secções de sempre, sem repetir nenhuma.
 */
export function useDestaqueDaPesquisa({ query, ativo, naBiblioteca, procurarNaBiblioteca, results, aCarregar, encontradas }: {
  query: string; ativo: boolean;
  naBiblioteca: Track[]; procurarNaBiblioteca: (texto: string) => Track[];
  /** Os resultados todos, e os que passam no filtro da versão. */
  results: Track[]; encontradas: Track[]; aCarregar: boolean;
}): {
  destaque: DestaqueDaPesquisa | null;
  /** As músicas do artista (só com ele à frente); `tuas` são as da biblioteca. */
  musicas: Track[]; tuas: Track[];
  /** O que sobra da biblioteca e dos resultados. */
  outrasTuas: Track[]; outros: Track[];
} {
  const daBiblioteca = useMemo(() => naBiblioteca.map(comoSeMostra), [naBiblioteca]);
  const online = useMemo(() => (aCarregar && !results.length ? null : results.slice(0, 10).map(comoSeMostra)), [aCarregar, results]);
  const musicasLidas = useMemo(() => ({ daBiblioteca, online }), [daBiblioteca, online]);
  const destaque = useArtistaEmDestaque(query, ativo, musicasLidas);
  const nome = destaque?.aFrente ? destaque.artista.nome : null;
  const tuas = useMemo(() => {
    if (!nome) return NENHUMA;
    const dele = doArtista(nome);
    return procurarNaBiblioteca(nome).filter(dele).slice(0, TUAS_NO_MAXIMO);
  }, [nome, procurarNaBiblioteca]);
  return useMemo(() => {
    if (!nome) return { destaque, musicas: NENHUMA, tuas: NENHUMA, outrasTuas: naBiblioteca, outros: encontradas };
    const vistas = new Set(tuas.map(trackKey)), dele = doArtista(nome);
    const musicas = [...tuas];
    for (const t of encontradas) {
      if (musicas.length >= MUSICAS_DO_ARTISTA) break;
      if (vistas.has(trackKey(t)) || !dele(t)) continue;
      vistas.add(trackKey(t));
      musicas.push(t);
    }
    const sobra = (t: Track) => !vistas.has(trackKey(t));
    return { destaque, musicas, tuas, outrasTuas: naBiblioteca.filter(sobra), outros: encontradas.filter(sobra) };
  }, [nome, destaque, tuas, naBiblioteca, encontradas]);
}

function doArtista(nome: string): (t: Track) => boolean {
  const alvo = nomeJunto(nome, chaveDeArtista);
  return (t) => artistasDaFaixa(t).some((n) => nomeJunto(n, chaveDeArtista) === alvo);
}
