import type { Track } from '../types';
import { mesmaVersao } from './catalogoDaFaixa';
import { chavesDaMusica, chavesDoCatalogo } from './identidadeDaMusica';

/**
 * "Esta música já é tua?", pelo nome e pelo artista, para a aba New do Discover (13/12,
 * relato: "recomendou-me uma música que eu já tenho favoritada na aba New"). Um
 * lançamento só traz o nome do disco, sem o vídeo, e a música guardada pode ser outro
 * upload (o vídeo em vez do áudio): o `source:sourceId` não chega.
 *
 * A mesma música é a mesma identidade (`identidadeDaMusica.ts`) E a mesma versão: com a
 * original guardada, um remix ou um ao vivo acabado de sair continua a ser novo.
 *
 * Barato: as chaves de uma biblioteca inteira levam segundos no iPhone. Aqui só se
 * calculam as das músicas cujo título tem a palavra mais comprida do nome que se procura.
 */

const titulosEmMinusculas = new WeakMap<readonly Track[], string[]>();

function palavraMaisComprida(titulo: string): string {
  const palavras = (t: string) => t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const fora = palavras(titulo.replace(/\([^)]*\)|\[[^\]]*\]/g, ' '));
  return (fora.length ? fora : palavras(titulo)).reduce((a, b) => (b.length > a.length ? b : a), '');
}

export function jaTens(gostadas: readonly Track[], alvo: { titulo: string; artista: string }): boolean {
  const palavra = palavraMaisComprida(alvo.titulo);
  if (!palavra) return false;
  let titulos = titulosEmMinusculas.get(gostadas);
  if (!titulos) {
    titulos = gostadas.map((t) => (t.title ?? '').toLowerCase());
    titulosEmMinusculas.set(gostadas, titulos);
  }
  let chaves: Set<string> | null = null;
  for (let i = 0; i < gostadas.length; i++) {
    if (!titulos[i].includes(palavra)) continue;
    chaves ??= new Set(chavesDoCatalogo(alvo));
    const t = gostadas[i];
    if (mesmaVersao(t.title, alvo.titulo) && chavesDaMusica(t).some((k) => chaves!.has(k))) return true;
  }
  return false;
}
