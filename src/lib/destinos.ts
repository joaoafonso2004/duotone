/**
 * Os sítios da app, ditos uma vez para as duas plataformas (5/10, auditoria de
 * consistência T1/T2, `docs/AUDITORIA-CONSISTENCIA-PC-IOS.md`).
 *
 * O PC navega por uma união `Route` em kebab (`desktop/rotas.ts`) e o iPhone
 * pelo React Navigation, com nomes mistos (`LibraryGroup`, `Prateleira`...).
 * Os mesmos destinos tinham nomes e parâmetros diferentes, e os componentes
 * partilhados (o perfil, o Social) recebiam uma função por destino -- cada ecrã
 * ligava as que se lembrava, e uma esquecida desaparecia sem erro (o "You two"
 * do PC). Agora um componente diz `irPara({ tipo: 'artista', nome })` e cada
 * plataforma traduz AQUI, numa tabela só; o que não tem tradução não aparece
 * (`podeIrPara`). As rotas reais ficam onde estão.
 *
 * Sem imports em runtime (só tipos): testável em Node puro
 * (`scripts/test-destinos.ts`).
 */
import type { Recente } from './recentes';
import type { Track } from '../types';

export type Plataforma = 'ios' | 'pc';

export type Destino =
  /**
   * A página principal (Home no iPhone, a página "search" no PC). `pesquisa` (28/12): abre já
   * a procurar isto, o "Search everywhere" (`useProcurarEmTudo`). No PC é o `irPara` da casca
   * que o diz à página, por um evento: não vai na rota.
   */
  | { tipo: 'inicio'; pesquisa?: string }
  | { tipo: 'gostadas' }
  | { tipo: 'artistas' }
  | { tipo: 'playlists' }
  | { tipo: 'social' }
  /** Sem `userId`, o próprio. */
  | { tipo: 'perfil'; userId?: string }
  | { tipo: 'definicoes' }
  | { tipo: 'a-tocar' }
  /**
   * `musica`: a música de onde se abriu (15/12, os dois Isak). A página decide quem é
   * pelo artista DELA (o ID do catálogo, ou o canal), e não só pelo nome.
   */
  | { tipo: 'artista'; nome: string; musica?: Track }
  | { tipo: 'album'; nome: string }
  /** Um disco do YouTube Music (a playlist `OLAK5uy_…`, 1/12): a página `album` do PC, o ecrã `Album` do iPhone. */
  | { tipo: 'disco'; id: string; titulo: string; capa?: string | null; artista?: string | null; ano?: string | null; formato?: string | null }
  /** Um podcast (9/12, lib/podcasts.ts): a página `podcast` do PC, o ecrã `Podcast` do iPhone. */
  | { tipo: 'podcast'; id: string; titulo: string; autor?: string | null; capa?: string | null; feed: string }
  /** A ficha Podcasts da Library (9/12). */
  | { tipo: 'podcasts' }
  /** A ficha "Your files" da Library (24/12). */
  | { tipo: 'ficheiros' }
  /** `editar`: abre já na edição (iPhone). */
  | { tipo: 'playlist'; id: string; nome?: string; editar?: boolean }
  /** Uma mistura montada pela app (estilo, rádio, década), por id. */
  | { tipo: 'mistura'; id: string; nome: string }
  /** Uma prateleira das recomendações, pelo nome dela (`NomeDaPrateleira`). */
  | { tipo: 'prateleira'; nome: string; titulo: string }
  | { tipo: 'mistura-do-dia' }
  | { tipo: 'conversa'; kind: 'friend' | 'group'; id: string }
  /** Sem `userId`, as próprias. */
  | { tipo: 'estatisticas'; userId?: string }
  | { tipo: 'retrospetiva'; ano?: number; userId?: string }
  | { tipo: 'voces-os-dois'; userId: string; nome?: string }
  /** Quem ouviu mais, e que artistas (25/12). Só no iPhone. */
  | { tipo: 'leaderboard' }
  | { tipo: 'downloads' }
  | { tipo: 'library-check' }
  | { tipo: 'importar' };

export type TipoDeDestino = Destino['tipo'];
type DoTipo<T extends TipoDeDestino> = Extract<Destino, { tipo: T }>;

/**
 * A rota do PC, com a forma da `Route` de `desktop/rotas.ts` (o
 * `test-destinos.ts` confere os nomes contra esse ficheiro).
 */
export type RotaDoPc = { name: string } & Record<string, unknown>;

/**
 * Onde fica no iPhone: um SEPARADOR (muda de secção) ou um ecrã que entra na
 * PILHA do separador onde se está (todos os detalhes vivem em todas as pilhas,
 * `RootNavigator.tsx`).
 */
export type RotaDoIphone =
  | { onde: 'separador'; ecra: string; params?: object }
  | { onde: 'pilha'; ecra: string; params?: object };

type Tabela<R> = { [T in TipoDeDestino]: ((d: DoTipo<T>) => R) | null };

const NO_PC: Tabela<RotaDoPc> = {
  inicio: () => ({ name: 'search' }),
  gostadas: () => ({ name: 'songs' }),
  artistas: () => ({ name: 'artists' }),
  playlists: () => ({ name: 'playlists' }),
  social: () => ({ name: 'social' }),
  perfil: (d) => (d.userId ? { name: 'friend-profile', userId: d.userId } : { name: 'profile' }),
  definicoes: () => ({ name: 'settings' }),
  'a-tocar': () => ({ name: 'now-playing' }),
  artista: (d) => ({ name: 'artist', value: d.nome, ...(d.musica ? { musica: musicaDoLink(d.musica) } : {}) }),
  // Um álbum da BIBLIOTECA (as músicas guardadas, pelo nome): o PC não tem essa página.
  album: null,
  disco: (d) => ({ name: 'album', id: d.id, titulo: d.titulo, capa: d.capa ?? null, artista: d.artista ?? null, ano: d.ano ?? null, formato: d.formato ?? null }),
  podcast: (d) => ({ name: 'podcast', id: d.id, titulo: d.titulo, autor: d.autor ?? null, capa: d.capa ?? null, feed: d.feed }),
  podcasts: () => ({ name: 'podcasts' }),
  ficheiros: () => ({ name: 'ficheiros' }),
  playlist: (d) => ({ name: 'playlist', id: d.id, title: d.nome || 'Playlist' }),
  mistura: (d) => ({ name: 'mistura', id: d.id, titulo: d.nome }),
  // As prateleiras e a Daily mix vivem na própria página principal do PC.
  prateleira: null,
  'mistura-do-dia': null,
  // O PC mostra a conversa ao lado da lista, na página Social.
  conversa: (d) => (d.kind === 'group' ? { name: 'social', groupId: d.id } : { name: 'social', friendId: d.id }),
  estatisticas: (d) => ({ name: 'stats', userId: d.userId }),
  retrospetiva: (d) => ({ name: 'retrospetiva', ano: d.ano, userId: d.userId }),
  'voces-os-dois': (d) => ({ name: 'voces-os-dois', userId: d.userId, nome: d.nome }),
  // Por desenhar no PC (a maquete de 25/12 é do iPhone).
  leaderboard: null,
  // O leitor do PC não guarda áudio.
  downloads: null,
  'library-check': () => ({ name: 'library-check' }),
  importar: () => ({ name: 'import' }),
};

const NO_IPHONE: Tabela<RotaDoIphone> = {
  // `pop`: com uma página aberta na Home, volta à raiz em vez de pôr outra Home por cima.
  inicio: (d) => ({ onde: 'separador', ecra: 'Search', ...(d.pesquisa ? { params: { screen: 'Search', pop: true, params: { pesquisa: { texto: d.pesquisa } } } } : {}) }),
  gostadas: () => ({ onde: 'separador', ecra: 'Songs' }),
  // Os artistas vivem na Library desde 8/12 (o separador deles é o Discover).
  artistas: () => ({ onde: 'separador', ecra: 'Playlists', params: { screen: 'Playlists', params: { ficha: 'artistas' } } }),
  playlists: () => ({ onde: 'separador', ecra: 'Playlists' }),
  social: () => ({ onde: 'separador', ecra: 'Social' }),
  perfil: (d) => (d.userId ? { onde: 'pilha', ecra: 'FriendProfile', params: { userId: d.userId } } : { onde: 'separador', ecra: 'Profile' }),
  definicoes: () => ({ onde: 'pilha', ecra: 'Settings' }),
  // O leitor é uma camada por cima de tudo, não um sítio para onde se vai.
  'a-tocar': null,
  artista: (d) => ({ onde: 'pilha', ecra: 'LibraryGroup', params: { type: 'artist', name: d.nome, ...(d.musica ? { musica: musicaDoLink(d.musica) } : {}) } }),
  album: (d) => ({ onde: 'pilha', ecra: 'LibraryGroup', params: { type: 'album', name: d.nome } }),
  disco: (d) => ({ onde: 'pilha', ecra: 'Album', params: { id: d.id, titulo: d.titulo, capa: d.capa ?? null, artista: d.artista ?? null, ano: d.ano ?? null, tipo: d.formato ?? null } }),
  podcast: (d) => ({ onde: 'pilha', ecra: 'Podcast', params: { id: d.id, titulo: d.titulo, autor: d.autor ?? null, capa: d.capa ?? null, feed: d.feed } }),
  podcasts: () => ({ onde: 'separador', ecra: 'Playlists', params: { screen: 'Playlists', params: { ficha: 'podcasts' } } }),
  ficheiros: () => ({ onde: 'separador', ecra: 'Playlists', params: { screen: 'Playlists', params: { ficha: 'ficheiros' } } }),
  playlist: (d) => ({ onde: 'pilha', ecra: 'PlaylistDetail', params: { id: d.id, name: d.nome || 'Playlist', ...(d.editar ? { editar: true } : {}) } }),
  mistura: (d) => ({ onde: 'pilha', ecra: 'Prateleira', params: { titulo: d.nome, fonte: { tipo: 'mistura', id: d.id } } }),
  prateleira: (d) => ({ onde: 'pilha', ecra: 'Prateleira', params: { titulo: d.titulo, fonte: { tipo: 'prateleira', nome: d.nome } } }),
  'mistura-do-dia': () => ({ onde: 'pilha', ecra: 'Prateleira', params: { titulo: 'Daily mix', fonte: { tipo: 'doDia' } } }),
  conversa: (d) => ({ onde: 'pilha', ecra: 'Conversa', params: { kind: d.kind, id: d.id } }),
  estatisticas: (d) => ({ onde: 'pilha', ecra: 'ListeningStats', params: d.userId ? { userId: d.userId } : undefined }),
  retrospetiva: (d) => ({ onde: 'pilha', ecra: 'Retrospetiva', params: d.ano === undefined && !d.userId ? undefined : { ano: d.ano, userId: d.userId } }),
  'voces-os-dois': (d) => ({ onde: 'pilha', ecra: 'VocesOsDois', params: { userId: d.userId, nome: d.nome } }),
  leaderboard: () => ({ onde: 'pilha', ecra: 'Leaderboard' }),
  downloads: () => ({ onde: 'pilha', ecra: 'Downloads' }),
  'library-check': () => ({ onde: 'pilha', ecra: 'LibraryCheck' }),
  importar: () => ({ onde: 'pilha', ecra: 'ImportYouTube' }),
};

export const TIPOS_DE_DESTINO = Object.keys(NO_PC) as TipoDeDestino[];

export function rotaNoPc(d: Destino): RotaDoPc | null {
  const f = NO_PC[d.tipo] as ((d: Destino) => RotaDoPc) | null;
  return f ? f(d) : null;
}

export function rotaNoIphone(d: Destino): RotaDoIphone | null {
  const f = NO_IPHONE[d.tipo] as ((d: Destino) => RotaDoIphone) | null;
  return f ? f(d) : null;
}

/** Se a plataforma tem esse sítio. O que não tem, não aparece -- nunca um botão que não faz nada. */
export function podeIrPara(p: Plataforma, tipo: TipoDeDestino): boolean {
  return (p === 'pc' ? NO_PC : NO_IPHONE)[tipo] !== null;
}

/**
 * As portas que a casca de cada plataforma mostra SEMPRE: a lateral do PC (as
 * secções, a linha do perfil com a roda dentada, a barra do leitor) e a barra
 * de separadores do iPhone. Um componente não as repete -- era a decisão do
 * perfil do PC ("a lateral já tem o Social e as Definições"), escrita à mão em
 * cada ecrã. No iPhone o Social é um separador escondido e as Definições não
 * estão na barra: o perfil mostra os dois botões.
 */
export const PORTAS_DA_CASCA: Record<Plataforma, ReadonlySet<TipoDeDestino>> = {
  pc: new Set<TipoDeDestino>(['inicio', 'gostadas', 'artistas', 'playlists', 'social', 'perfil', 'definicoes', 'a-tocar']),
  ios: new Set<TipoDeDestino>(['inicio', 'gostadas', 'artistas', 'playlists', 'perfil']),
};

/** Mostrar um atalho para este sítio dentro de uma página: existe, e a casca ainda não o mostra. */
export function mostrarPorta(p: Plataforma, tipo: TipoDeDestino): boolean {
  return podeIrPara(p, tipo) && !PORTAS_DA_CASCA[p].has(tipo);
}

/** O sítio de onde se ouviu ("Jump back in"), igual nas duas plataformas. */
export function destinoDoRecente(r: Pick<Recente, 'tipo' | 'nome' | 'id'> & { capas?: readonly string[] }): Destino | null {
  switch (r.tipo) {
    case 'guardadas': return { tipo: 'gostadas' };
    case 'playlist': return r.id ? { tipo: 'playlist', id: r.id, nome: r.nome } : null;
    case 'artista': return { tipo: 'artista', nome: r.nome };
    // Um disco abre a página dele (28/12, o João: "the album is empty"): ia só o nome, para
    // o álbum da biblioteca, vazio quando nenhuma das músicas está guardada.
    case 'album': return r.id ? { tipo: 'disco', id: r.id, titulo: r.nome, capa: r.capas?.[0] ?? null } : { tipo: 'album', nome: r.nome };
    case 'mistura': return r.id ? { tipo: 'mistura', id: r.id, nome: r.nome } : null;
    case 'prateleira':
      if (r.id === 'doDia') return { tipo: 'mistura-do-dia' };
      return r.id ? { tipo: 'prateleira', nome: r.id, titulo: r.nome } : null;
    default: return null;
  }
}

/**
 * A música que vai num link para o artista (15/12): só o que a identifica e o que
 * a página mostra. A rota do PC compara-se por JSON, e não leva o resto.
 */
export function musicaDoLink(t: Track): Track {
  return {
    source: t.source, sourceId: t.sourceId, title: t.title, artist: t.artist ?? null,
    album: t.album ?? null, artworkUrl: t.artworkUrl ?? null, durationSeconds: t.durationSeconds ?? null,
  };
}
