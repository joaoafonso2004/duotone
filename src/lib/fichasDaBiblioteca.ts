import { SERVIDOR_DOS_FICHEIROS } from './ficheirosLocais';

/**
 * A Library (8/12, `docs/sem-artists-maquete.html`): o separador das Playlists com
 * fichas, como no Spotify. Os artistas saíram do separador deles (que é agora o
 * Discover) e vivem aqui, ao lado das playlists e dos álbuns guardados.
 */
export type FichaDaBiblioteca = 'playlists' | 'artistas' | 'albuns' | 'podcasts' | 'ficheiros';

export const FICHAS_DA_BIBLIOTECA: readonly { id: FichaDaBiblioteca; rotulo: string }[] = [
  { id: 'playlists', rotulo: 'Playlists' },
  { id: 'artistas', rotulo: 'Artists' },
  { id: 'albuns', rotulo: 'Albums' },
  // Os podcasts seguidos (9/12, lib/podcasts.ts), ao lado dos álbuns.
  { id: 'podcasts', rotulo: 'Podcasts' },
  // As músicas da pessoa (24/12, lib/ficheirosLocais.ts), só com o servidor delas a existir.
  ...(SERVIDOR_DOS_FICHEIROS ? [{ id: 'ficheiros' as const, rotulo: 'Your files' }] : []),
];
