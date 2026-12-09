/**
 * Que codec pedir ao YouTube: o AAC de sempre (itag 140) ou o Opus (251) --
 * entrega 3 do docs/PLANO-AUDIO-IOS-CACHE-OPUS.md.
 *
 * Este módulo só guarda a DECISÃO, e é partilhado pelo resolvedor
 * (`api/ytstream.ts`, que escolhe o formato) e pela cache (`lib/youtubeCache.ts`,
 * que escolhe qual dos ficheiros tocar). Quem decide de facto é
 * `state/saudeDoOpus.ts`, que se liga aqui no arranque (`definirEscolhaDoCodec`):
 * sem ligação -- nos testes, no PC -- é sempre AAC, que é o comportamento de
 * antes.
 *
 * Duas regras que não dependem de ninguém:
 * - o "Data saver" é sempre AAC (o Opus é a qualidade ALTA);
 * - uma faixa cujo Opus o motor já recusou nesta sessão (`evitarOpusPara`)
 *   é AAC até a app fechar, mesmo que o Opus continue ligado para as outras.
 *
 * Sem imports: corre em Node puro.
 */

export type Codec = 'aac' | 'opus';
export type Qualidade = 'high' | 'saver';

/** Onde vivem os ficheiros Opus em cache. O AAC fica no `yt-audio-` de sempre. */
export const PREFIXO_OPUS = 'yt-opus-v1-';

let escolher: () => Codec = () => 'aac';
const evitados = new Set<string>();

export function definirEscolhaDoCodec(fn: () => Codec): void {
  escolher = fn;
}

export function codecPreferido(videoId: string, qualidade: Qualidade): Codec {
  if (qualidade !== 'high' || evitados.has(videoId)) return 'aac';
  return escolher();
}

/**
 * O codec de uma faixa que vai tocar JÁ e não está no telemóvel (9/12): AAC
 * sempre que o motor pode tocar enquanto descarrega, Opus só sem isso.
 *
 * O Opus chega em WebM e só vira MP4 com o ficheiro inteiro, por isso nunca
 * transmite. Com ele por defeito (iOS 17 e acima), o "tocar enquanto
 * descarrega" ligado a 8/12 nunca chegou a correr: nos dados de 6 a 9/12, 0
 * arranques por stream no iPhone, e os que esperavam pelo ficheiro levavam 6,5 s
 * de mediana e 18,7 s no p90 (um episódio longo, minutos). O que se adianta (a
 * seguinte, os downloads) continua a pedir o `codecPreferido`: chega antes de
 * ser precisa.
 */
export function codecParaTocarJa(videoId: string, qualidade: Qualidade, podeTransmitir: boolean): Codec {
  return podeTransmitir ? 'aac' : codecPreferido(videoId, qualidade);
}

export function evitarOpusPara(videoId: string): void {
  evitados.add(videoId);
}

/** Só para testes. */
export function reporCodecParaTestes(): void {
  escolher = () => 'aac';
  evitados.clear();
}
