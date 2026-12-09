// A língua original de um vídeo com dobragens (9/12, feedback: um episódio do
// Joe Rogan tocou "dobrado numa língua indiana").
//
// Um vídeo com dobragens automáticas traz uma faixa de áudio por língua, todas
// com os mesmos itags. Cada formato diz qual é a sua no `audioTrack`
// (`{ id: 'en.4', displayName: 'English original', audioIsDefault }`) e no
// parâmetro `xtags` do URL (`acont=original` ou `acont=dubbed-auto`). Escolher só
// pelo bitrate apanhava a dobragem que tivesse mais bits. Aqui fica a original;
// sem marca de original, a que o vídeo dá por defeito; sem nenhuma marca (o
// caso de quase todas as músicas), tudo como estava.
//
// O mesmo no HLS: cada `#EXT-X-MEDIA` de áudio é uma língua.

type FaixaDeAudio = { id?: unknown; displayName?: unknown; audioIsDefault?: unknown };
type FormatoComFaixa = { url?: unknown; audioTrack?: FaixaDeAudio | null };

function xtags(texto: string): string {
  let t = texto;
  // O xtags vem codificado uma ou duas vezes (no URL e no caminho do HLS).
  for (let i = 0; i < 2; i++) {
    try { t = decodeURIComponent(t); } catch { break; }
  }
  return t.toLowerCase();
}

/** O que um formato diz da sua faixa: original, dobrada, a de defeito. */
export function marcasDoFormato(f: FormatoComFaixa): { original: boolean; dobrada: boolean; padrao: boolean; temFaixa: boolean } {
  const faixa = f.audioTrack ?? null;
  const nome = typeof faixa?.displayName === 'string' ? faixa.displayName.toLowerCase() : '';
  const url = typeof f.url === 'string' ? xtags(f.url) : '';
  const original = /acont=original/.test(url) || /\boriginal/.test(nome);
  const dobrada = /acont=dubbed/.test(url) || /\bdubbed\b/.test(nome);
  return { original, dobrada, padrao: faixa?.audioIsDefault === true, temFaixa: !!faixa || /acont=/.test(url) };
}

/** Só os formatos da faixa original (ou da de defeito); sem faixas marcadas,
 * a lista como veio. Nunca devolve uma lista vazia se a de entrada não o era. */
export function soAFaixaOriginal<T extends FormatoComFaixa>(formatos: T[]): T[] {
  const marcas = formatos.map(marcasDoFormato);
  if (!marcas.some((m) => m.temFaixa)) return formatos;
  const originais = formatos.filter((_, i) => marcas[i].original);
  if (originais.length) return originais;
  const padrao = formatos.filter((_, i) => marcas[i].padrao && !marcas[i].dobrada);
  if (padrao.length) return padrao;
  const naoDobradas = formatos.filter((_, i) => !marcas[i].dobrada);
  return naoDobradas.length ? naoDobradas : formatos;
}

/** O mesmo para as linhas `#EXT-X-MEDIA:...TYPE=AUDIO` de um manifesto HLS. */
export function soAsLinhasOriginais(linhas: string[]): string[] {
  const marcas = linhas.map((l) => {
    const nome = (/NAME="([^"]*)"/.exec(l)?.[1] ?? '').toLowerCase();
    const resto = xtags(l);
    return {
      original: /acont=original/.test(resto) || /acont\/original/.test(resto) || /\boriginal/.test(nome),
      dobrada: /acont=dubbed/.test(resto) || /acont\/dubbed/.test(resto) || /\bdubbed\b/.test(nome),
      padrao: /DEFAULT=YES/.test(l),
    };
  });
  const comLinguas = new Set(linhas.map((l) => /LANGUAGE="([^"]*)"/.exec(l)?.[1] ?? '')).size > 1;
  if (!comLinguas && !marcas.some((m) => m.original || m.dobrada)) return linhas;
  const originais = linhas.filter((_, i) => marcas[i].original);
  if (originais.length) return originais;
  const padrao = linhas.filter((_, i) => marcas[i].padrao && !marcas[i].dobrada);
  if (padrao.length) return padrao;
  const naoDobradas = linhas.filter((_, i) => !marcas[i].dobrada);
  return naoDobradas.length ? naoDobradas : linhas;
}
