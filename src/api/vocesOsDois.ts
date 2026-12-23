import { supabase } from '../lib/supabase';
import { getSocialProfileTracks, type ProfileTrack } from './profiles';
import { haMisturaDosDois, misturaDosDois } from '../lib/misturaDosDois';
import { trackKey } from '../lib/shuffle';
import type { Track } from '../types';

/**
 * "Vocês os dois": os números sobre ti e um amigo.
 *
 * Uma ida à base e um jsonb — a conta toda vive no `supabase/voces-os-dois.sql`
 * e não aqui, porque comparar dois históricos inteiros do lado do cliente
 * obrigava a trazer os dois históricos inteiros para o telemóvel. O que vem é
 * agregado: contagens por artista, nunca o que o outro ouviu e quando.
 */

export type Artista = { nome: string; capa: string | null };
export type Obsessao = Artista & { meu: number; teu: number };
export type Trazido = Artista & { vezes: number };
export type Divide = {
  titulo: string;
  artista: string | null;
  capa: string | null;
  /** De quem é o vício: `eu` ou `tu`. */
  deQuem: 'eu' | 'tu';
  vezes: number;
};

export type VocesOsDois = {
  /** 0..100. Jaccard pesado sobre a raiz das escutas -- ver o SQL. */
  compatibilidade: number;
  artistasEmComum: number;
  obsessao: Obsessao | null;
  eleTraria: Trazido | null;
  tuTrarias: Trazido | null;
  cheguei: number;
  chegaste: number;
  divide: Divide | null;
};

const numero = (v: unknown): number => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
};

const artista = (v: any): Trazido | null =>
  v && typeof v.nome === 'string' && v.nome
    ? { nome: v.nome, capa: typeof v.capa === 'string' ? v.capa : null, vezes: numero(v.vezes) }
    : null;

/**
 * Devolve `null` quando a função ainda não existe na base ou não são amigos: é o
 * vazio. Uma falha (a rede, o servidor) ATIRA (23/12, auditoria M5): dizia-se
 * "Not enough yet" a quem só estava sem rede.
 */
export async function lerVocesOsDois(amigoId: string): Promise<VocesOsDois | null> {
    const { data, error } = await supabase.rpc('voces_os_dois', { p_amigo: amigoId });
    if (error && error.code !== 'PGRST202' && error.code !== '42501') throw error;
    if (error || !data || typeof data !== 'object') return null;
    const d = data as any;
    const o = d.obsessao;
    const v = d.divide;
    return {
      compatibilidade: Math.max(0, Math.min(100, numero(d.compatibilidade))),
      artistasEmComum: numero(d.artistas_em_comum),
      obsessao: o && typeof o.nome === 'string' && o.nome
        ? { nome: o.nome, capa: typeof o.capa === 'string' ? o.capa : null, meu: numero(o.meu), teu: numero(o.teu) }
        : null,
      eleTraria: artista(d.ele_traria),
      tuTrarias: artista(d.tu_trarias),
      cheguei: numero(d.cheguei_primeiro),
      chegaste: numero(d.chegaste_primeiro),
      divide: v && typeof v.titulo === 'string' && v.titulo
        ? {
            titulo: v.titulo,
            artista: typeof v.artista === 'string' ? v.artista : null,
            capa: typeof v.capa === 'string' ? v.capa : null,
            deQuem: v.de_quem === 'tu' ? 'tu' : 'eu',
            vezes: numero(v.vezes),
          }
        : null,
    };
}

/** Há aqui alguma coisa para mostrar? */
export function valeAPena(d: VocesOsDois | null): boolean {
  return !!d && (d.artistasEmComum > 0 || !!d.eleTraria || !!d.tuTrarias || !!d.divide);
}

/**
 * A mistura dos dois, para ouvir a dois -- ver `lib/misturaDosDois.ts`.
 *
 * As mais ouvidas de cada um, duas páginas de vinte, pelo mesmo caminho do
 * perfil: quem o tem fechado não entra, e aí não há mistura. Falhar é lista
 * vazia, e o botão simplesmente não aparece.
 */
export async function lerMisturaDosDois(meuId: string, amigoId: string): Promise<Track[]> {
  const maisOuvidas = async (id: string): Promise<ProfileTrack[]> => {
    const [primeira, segunda] = await Promise.all([
      getSocialProfileTracks(id).catch(() => [] as ProfileTrack[]),
      getSocialProfileTracks(id, false, 20).catch(() => [] as ProfileTrack[]),
    ]);
    return [...primeira, ...segunda];
  };
  const [minhas, dele] = await Promise.all([maisOuvidas(meuId), maisOuvidas(amigoId)]);
  const mistura = misturaDosDois(minhas, dele, trackKey);
  return haMisturaDosDois(mistura, minhas.length, dele.length) ? mistura : [];
}
