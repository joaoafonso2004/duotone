/**
 * O videoclipe de uma música que só se tem em áudio (24/12, o João: "não deu nenhum videoclipe até
 * agora"). Quase tudo no Discover é o áudio da editora (canais "- Topic"), cujo vídeo é a capa parada.
 * O YouTube Music sabe o par de cada um (é o botão Song/Video dele), com o mapa dos tempos: um
 * videoclipe tem quase sempre uma introdução que a gravação não tem.
 *
 * Puro, sem imports: `scripts/test-videoclipe-da-musica.ts`.
 */
export type Bocado = { deMs: number; paraMs: number; duracaoMs: number };
export type ParDaMusica = { videoId: string; mapa: Bocado[] };

const idDe = (r: any): string | null => {
  const id = r?.playlistPanelVideoRenderer?.videoId;
  return typeof id === 'string' && /^[\w-]{11}$/.test(id) ? id : null;
};

function mapaDe(par: any, direito: boolean): Bocado[] {
  const lidos = Array.isArray(par?.segmentMap?.segment) ? par.segmentMap.segment : [];
  return lidos.map((s: any) => {
    const primeiro = Number(s?.primaryVideoStartTimeMilliseconds ?? 0), segundo = Number(s?.counterpartVideoStartTimeMilliseconds ?? 0);
    return { deMs: direito ? primeiro : segundo, paraMs: direito ? segundo : primeiro, duracaoMs: Number(s?.durationMilliseconds) };
  }).filter((b: Bocado) => [b.deMs, b.paraMs, b.duracaoMs].every(Number.isFinite) && b.duracaoMs > 0)
    .sort((a: Bocado, b: Bocado) => a.deMs - b.deMs);
}

/** O par de `videoId` numa resposta do `next`, ou `null` (a música não tem videoclipe). */
export function lerPar(resposta: unknown, videoId: string): ParDaMusica | null {
  let achado: ParDaMusica | null = null;
  const ver = (o: any, fundo: number): void => {
    if (achado || !o || typeof o !== 'object' || fundo > 40) return;
    const w = o.playlistPanelVideoWrapperRenderer;
    if (w) {
      const um = idDe(w.primaryRenderer);
      for (const c of Array.isArray(w.counterpart) ? w.counterpart : []) {
        const outro = idDe(c?.counterpartRenderer);
        if (!um || !outro || um === outro || (um !== videoId && outro !== videoId)) continue;
        achado = { videoId: um === videoId ? outro : um, mapa: mapaDe(c, um === videoId) };
        return;
      }
    }
    for (const k of Object.keys(o)) ver(o[k], fundo + 1);
  };
  ver(resposta, 0);
  return achado;
}

/** O segundo do videoclipe onde soa o segundo `s` da música. Entre bocados, vale o desvio do anterior. */
export function segundoNoVideoclipe(par: ParDaMusica, s: number): number {
  const ms = s * 1000;
  let b = par.mapa[0];
  for (const x of par.mapa) if (x.deMs <= ms) b = x;
  return b ? Math.max(0, ms + b.paraMs - b.deMs) / 1000 : s;
}

/** O que aconteceu com os últimos videoclipes, para o relatório: sem isto não se sabe porque não aparecem. */
const diario = new Map<string, string>();
export function anotarVideoclipe(videoId: string, desfecho: string): void {
  diario.delete(videoId);
  diario.set(videoId, desfecho.replace(/\s+/g, ' ').slice(0, 90));
  for (const k of diario.keys()) { if (diario.size <= 10) break; diario.delete(k); }
}
export const linhasDosVideoclipes = (): string[] => [...diario].map(([id, d]) => `${id}: ${d}`);
