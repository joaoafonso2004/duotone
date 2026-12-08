import type { Lancamento } from './novosLancamentos';
import type { Track } from '../types';

/**
 * O Discover (8/12, a variante A de `docs/sem-artists-maquete.html`): o separador
 * que ficou no lugar dos Artists. Uma música de cada vez, no ecrã todo, a tocar a
 * partir do refrão (a pré-escuta de `state/refrao.ts`); desliza-se para a seguinte.
 *
 * Aqui só se montam as cartas, sem pedidos: tudo o que entra já está na memória da
 * app (as descobertas e os Rare finds da Home, os lançamentos da prateleira New
 * releases, a música dos amigos que a presença traz). A única ida à rede é a das
 * músicas de um lançamento, e só da carta que está à frente (no ecrã).
 */

export type AbaDoFeed = 'paraTi' | 'novo' | 'amigos';

export const ABAS_DO_FEED: readonly { id: AbaDoFeed; rotulo: string }[] = [
  { id: 'paraTi', rotulo: 'For you' },
  { id: 'novo', rotulo: 'New' },
  { id: 'amigos', rotulo: 'Friends' },
];

export type CartaDoFeed = {
  chave: string;
  /** Porque é que está ali, numa linha ("New from Yeat", "RATON is playing this"). */
  porque: string;
  titulo: string;
  artista: string;
  capa: string | null;
  /** A música; `null` num lançamento cujas músicas ainda não se leram. */
  faixa: Track | null;
  /** Num lançamento: o disco, para ler as músicas quando a carta chega à frente. */
  lancamento?: Lancamento;
};

/** Quantas cartas, no máximo, em cada aba: um feed, não a biblioteca inteira. */
export const MAX_CARTAS = 40;

type Nome = { titulo: (t: Track) => string; artista: (t: Track) => string };

function daFaixa(t: Track, porque: string, nome: Nome): CartaDoFeed {
  return { chave: `${t.source}:${t.sourceId}`, porque, titulo: nome.titulo(t), artista: nome.artista(t), capa: t.artworkUrl, faixa: t };
}

/**
 * For you: as descobertas (artistas vizinhos) e os Rare finds (o que os teus nunca
 * lançaram), duas e uma, sem repetir a mesma música.
 */
export function cartasParaTi(descobrir: readonly Track[], raros: readonly Track[], nome: Nome): CartaDoFeed[] {
  const vistas = new Set<string>();
  const saida: CartaDoFeed[] = [];
  const meter = (t: Track | undefined, porque: string) => {
    if (!t || saida.length >= MAX_CARTAS) return;
    const chave = `${t.source}:${t.sourceId}`;
    if (vistas.has(chave)) return;
    vistas.add(chave);
    saida.push(daFaixa(t, porque, nome));
  };
  for (let i = 0, j = 0; (i < descobrir.length || j < raros.length) && saida.length < MAX_CARTAS;) {
    meter(descobrir[i++], 'Close to artists you play');
    meter(descobrir[i++], 'Close to artists you play');
    meter(raros[j++], 'Rare find · new to you');
  }
  return saida;
}

/** New: os lançamentos dos teus artistas, pela ordem da prateleira (os novos primeiro). */
export function cartasDoNovo(itens: readonly { lancamento: Lancamento; novo: boolean }[]): CartaDoFeed[] {
  return itens.slice(0, MAX_CARTAS).map(({ lancamento: l }) => ({
    chave: `l:${l.id}`,
    porque: `New from ${l.artista}`,
    titulo: l.titulo,
    artista: l.artista,
    capa: l.capa,
    faixa: null,
    lancamento: l,
  }));
}

export type MusicaDeAmigo = {
  friendId: string;
  nome: string;
  musica: { source: Track['source']; sourceId: string; title: string; artist: string | null; artworkUrl: string | null; durationSeconds: number | null };
};

/** Friends: o que os amigos estão a ouvir agora, uma carta por música. */
export function cartasDosAmigos(amigos: readonly MusicaDeAmigo[], nome: Nome): CartaDoFeed[] {
  const vistas = new Set<string>();
  const saida: CartaDoFeed[] = [];
  for (const a of amigos) {
    const m = a.musica;
    const chave = `${m.source}:${m.sourceId}`;
    if (!m.sourceId || vistas.has(chave)) continue;
    vistas.add(chave);
    const t: Track = { source: m.source, sourceId: m.sourceId, title: m.title, artist: m.artist, album: null, artworkUrl: m.artworkUrl, durationSeconds: m.durationSeconds };
    saida.push(daFaixa(t, `${a.nome} is playing this`, nome));
  }
  return saida.slice(0, MAX_CARTAS);
}

/**
 * A música de um lançamento para a carta: a primeira do artista dele (num álbum com
 * convidados, a faixa de abertura pode ser de outro), senão a primeira.
 */
export function faixaDaCarta(faixas: readonly Track[], chaveDoArtista: string, chaveDe: (t: Track) => string): Track | null {
  return faixas.find((t) => chaveDe(t) === chaveDoArtista) ?? faixas[0] ?? null;
}

/**
 * Chegou ao fim dos 15 s: passa à seguinte. Só quando a pré-escuta desta carta
 * acabou por si (o prazo passou): parar com o "Play the whole song", com outra
 * música ou a sair do separador não salta nada.
 */
export function acabouPorSi(ate: number | null, agora: number): boolean {
  return ate != null && agora >= ate - 400;
}
