import type { Track } from '../types';
import { chaveDeArtista, displayArtist } from './artistName';
import { escolherParaHoje, MINIMO_POR_SECCAO, type Candidata } from './homeViva';
import { trackKey } from './shuffle';

/**
 * O que a Home com vida tira do que já chegou, para o PC desenhar (10/12, fase 6;
 * `docs/home-pc-viva-maquete.html`). As mesmas regras que o `SearchScreen` do iPhone
 * aplica às mesmas listas da `state/recomendacoes.ts`: zero pedidos novos.
 */

/** Os artistas de uma mistura, pela ordem em que aparecem, sem o `fora` (o do rádio). */
export function artistasDaMistura(faixas: readonly Track[], fora: string): string[] {
  const vistos = new Set([chaveDeArtista(fora)]);
  const nomes: string[] = [];
  for (const t of faixas) {
    const n = displayArtist(t);
    const k = chaveDeArtista(n);
    if (!k || vistos.has(k) || n === 'Unknown artist') continue;
    vistos.add(k);
    nomes.push(n);
    if (nomes.length >= 3) break;
  }
  return nomes;
}

/** Os amigos que andam a ouvir uma música (`lib/favoritasDosAmigos.ts` põe-nos em `nomes`). */
const amigosDe = (t: Track): string[] => (t as { nomes?: string[] }).nomes ?? [];

/** O porquê de uma música dos amigos (S1): "Loved by Rita", ou "Loved by Rita +2". */
export function porqueDoAmigo(t: Track): string | null {
  const nomes = amigosDe(t);
  return nomes.length === 0 ? null : nomes.length === 1 ? `Loved by ${nomes[0]}` : `Loved by ${nomes[0]} +${nomes.length - 1}`;
}

/**
 * "Picked for today": músicas soltas de três fontes que já chegaram (as que nunca se
 * ouviram dos teus, as dos amigos e as descobertas), cada uma com o seu porquê,
 * pesadas pelo gosto e sorteadas a cada abertura (`escolherParaHoje`). Com menos de
 * `MINIMO_POR_SECCAO`, nenhuma: a secção não aparece.
 */
export function escolhidasParaHoje({ dosTeus, dosAmigos, descobrir, pertoDe, pesos, semente }: {
  dosTeus: readonly Track[]; dosAmigos: readonly Track[]; descobrir: readonly Track[];
  pertoDe: Readonly<Record<string, string>>; pesos: Readonly<Record<string, number>>; semente: number;
}): Candidata<Track>[] {
  const deQuem = (t: Track) => chaveDeArtista(displayArtist(t));
  const candidatas: Candidata<Track>[] = [
    ...dosTeus.map((t) => ({ faixa: t, chave: trackKey(t), artista: deQuem(t), porque: 'Unheard', fonte: 'inedita' as const })),
    ...dosAmigos.map((t) => {
      const quem = amigosDe(t)[0];
      return { faixa: t, chave: trackKey(t), artista: deQuem(t), porque: quem ? `Loved by ${quem}` : 'Loved by your friends', fonte: 'amigo' as const };
    }),
    ...descobrir.map((t) => {
      const perto = pertoDe[deQuem(t)];
      return { faixa: t, chave: trackKey(t), artista: deQuem(t), porque: perto ? `Close to ${perto}` : 'Fresh find', fonte: 'descoberta' as const };
    }),
  ];
  const gosto = (k: string) => pesos[k] ?? (pertoDe[k] ? 0.8 * (pesos[chaveDeArtista(pertoDe[k]!)] ?? 0) : 0);
  const r = escolherParaHoje(candidatas, gosto, semente);
  return r.length >= MINIMO_POR_SECCAO ? r : [];
}

/** Várias listas numa só, uma de cada à vez: "Your mixes" (os estilos, os géneros e as playlists de artista). */
export function intercalar<T>(listas: readonly (readonly T[])[]): T[] {
  const saida: T[] = [];
  const total = listas.reduce((n, l) => n + l.length, 0);
  for (let i = 0; saida.length < total; i++) for (const l of listas) if (l[i] !== undefined) saida.push(l[i]!);
  return saida;
}
