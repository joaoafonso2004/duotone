import { create } from 'zustand';
import { getSocialProfileTracks } from '../api/profiles';
import { AMIGOS_A_CONSULTAR } from '../lib/favoritasDosAmigos';
import type { OuvidaDeAmigo } from '../lib/feedDescobrir';

/**
 * O que os amigos tocaram há pouco, para a aba Friends do Discover (8/12, o João:
 * "A aba friends está vazia, devia ter as músicas tocadas por eles"). Antes só
 * entrava quem tinha música a tocar AGORA (a presença), e quase sempre não havia
 * ninguém.
 *
 * Usa o MESMO `get_social_profile_tracks` da página de um amigo (pela ordem do
 * último play, `p_recent`), com a RLS dele: um perfil fechado não entra. Sem SQL
 * novo.
 *
 * **Custo**: só quando se abre a aba Friends, uma leitura por amigo aceite (no
 * máximo 8, como as favoritas dos amigos), 20 músicas cada; guardado 15 min na
 * sessão. Quem abre a aba umas vezes por dia paga umas dezenas de pedidos pequenos.
 * As linhas guardam o id do amigo: quem monta as cartas só usa as dos amigos de
 * agora (outra conta que entre não vê as da anterior).
 */
const VALIDADE_MS = 15 * 60_000;

type Estado = {
  ouvidas: OuvidaDeAmigo[];
  /** Quando chegou a última leitura (0 = nunca). */
  lidasEm: number;
  /** De quem foi essa leitura: um amigo novo pede outra. */
  lidos: string[];
  aLer: boolean;
};

export const useOuvidasDosAmigos = create<Estado>(() => ({ ouvidas: [], lidasEm: 0, lidos: [], aLer: false }));

export type AmigoParaLer = { friendId: string; nome: string; avatarUrl?: string | null };

/**
 * Lê as músicas recentes dos amigos, se a leitura guardada já não servir.
 * `forcar`: o refresh do Discover (8/12), que lê outra vez mesmo dentro dos 15 min.
 */
export async function lerOuvidasDosAmigos(amigos: readonly AmigoParaLer[], forcar = false): Promise<void> {
  const st = useOuvidasDosAmigos.getState();
  if (st.aLer) return;
  const lista = amigos.slice(0, AMIGOS_A_CONSULTAR);
  const lidos = new Set(st.lidos);
  const servem = st.lidasEm > 0 && Date.now() - st.lidasEm < VALIDADE_MS && lista.every((a) => lidos.has(a.friendId));
  if (servem && !forcar) return;
  if (!lista.length) { useOuvidasDosAmigos.setState({ ouvidas: [], lidasEm: Date.now(), lidos: [] }); return; }
  useOuvidasDosAmigos.setState({ aLer: true });
  const porAmigo = await Promise.all(lista.map(async (a): Promise<OuvidaDeAmigo[]> => {
    try {
      // O refresh do Discover passa à frente da memória de 10 min (api/profiles.ts).
      const faixas = await getSocialProfileTracks(a.friendId, true, 0, { fresco: forcar });
      return faixas.filter((f) => f.sourceId).map((f) => ({
        friendId: a.friendId,
        nome: a.nome,
        avatarUrl: a.avatarUrl ?? null,
        quando: Number.isFinite(f.lastPlayed) ? f.lastPlayed : 0,
        faixa: { source: f.source, sourceId: f.sourceId, title: f.title, artist: f.artist, album: f.album ?? null, artworkUrl: f.artworkUrl, durationSeconds: f.durationSeconds },
      }));
    } catch {
      return [];
    }
  }));
  useOuvidasDosAmigos.setState({ ouvidas: porAmigo.flat(), lidasEm: Date.now(), lidos: lista.map((a) => a.friendId), aLer: false });
}
