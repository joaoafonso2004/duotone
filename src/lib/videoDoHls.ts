/**
 * O videoclipe do cartão do Discover (24/12): do manifesto mestre que a pré-escuta já descarrega, tira
 * a lista só de imagem mais pequena que ainda se vê bem num cartão. Nenhum pedido a mais.
 *
 * Só H.264 (`avc1`): é o que todos os iPhones descodificam em hardware. O lado menor perto de 360 chega
 * para um cartão de 361 pontos com tecido por cima, e são uns 75 KB por segundo.
 */
const LADO_MENOR = 360;
const LADO_MENOR_ATE = 480;

export function videoDoMaster(master: string, base?: string): string | null {
  const linhas = master.split(/\r?\n/);
  let melhor: { url: string; lado: number; ritmo: number } | null = null;
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i]!;
    if (!l.startsWith('#EXT-X-STREAM-INF:') || !/CODECS="[^"]*avc1/.test(l)) continue;
    const r = /RESOLUTION=(\d+)x(\d+)/.exec(l);
    const uri = linhas.slice(i + 1).find((x) => x.trim() && !x.startsWith('#'))?.trim();
    if (!r || !uri) continue;
    const lado = Math.min(Number(r[1]), Number(r[2]));
    if (lado > LADO_MENOR_ATE) continue;
    const ritmo = Number(/[:,]BANDWIDTH=(\d+)/.exec(l)?.[1] ?? 0);
    const longe = Math.abs(lado - LADO_MENOR), antes = melhor ? Math.abs(melhor.lado - LADO_MENOR) : Infinity;
    if (longe > antes || (longe === antes && ritmo >= melhor!.ritmo)) continue;
    let url = uri;
    if (!/^https?:/.test(uri)) {
      if (!base) continue;
      try { url = new URL(uri, base).toString(); } catch { continue; }
    }
    melhor = { url, lado, ritmo };
  }
  return melhor?.url ?? null;
}

/** Um canal "- Topic" só tem a capa parada: não há videoclipe a procurar. */
export const semVideoclipe = (canal: unknown): boolean => typeof canal === 'string' && / - Topic$/.test(canal);
