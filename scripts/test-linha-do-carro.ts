/**
 * O Now Playing do carro e do ecrã bloqueado (3/12, plano H2/H3, `docs/carro-maquete.html`):
 * o título limpo, o artista que conta, e a terceira linha (o campo do álbum) a dizer de
 * onde vem a música, com a frase do topo do leitor.
 *
 * Correr: node --experimental-strip-types scripts/test-linha-do-carro.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { artistasDaFaixa, registarArtistasDoVideo } from '../src/lib/artistName.ts';
import { linhaDoNowPlaying, rotuloDaOrigem, ROTULO_DO_JAM } from '../src/lib/origemDaFila.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const normal = { sugerida: false, doRadio: false };

caso('a frase é a do topo do leitor, numa linha', () => {
  assert.equal(linhaDoNowPlaying(rotuloDaOrigem({ tipo: 'guardadas', nome: 'Liked Songs' } as never, normal)), 'From Liked Songs');
  assert.equal(linhaDoNowPlaying(rotuloDaOrigem({ tipo: 'playlist', nome: 'Chill', id: 'p1' } as never, { sugerida: false, doRadio: true })), 'From Radio');
  assert.equal(linhaDoNowPlaying(rotuloDaOrigem({ tipo: 'pesquisa', nome: 'lofi' } as never, normal)), 'From search “lofi”');
  assert.equal(linhaDoNowPlaying(ROTULO_DO_JAM), 'From Jam');
  assert.equal(linhaDoNowPlaying(rotuloDaOrigem(null, normal)), '', 'sem origem, o campo sai');
});

caso('o nativo escreve-a no campo do álbum, e reafirma-a', () => {
  const swift = ler('modules/duotone-remote-commands/ios/DuotoneRemoteCommandsModule.swift');
  assert.match(swift, /Function\("setAlbumLine"\)/);
  assert.match(swift, /info\[MPMediaItemPropertyAlbumTitle\] = linhaDoAlbum/);
  assert.match(swift, /private func marcarComoAudio\(\) \{\n\s+escreverLinhaDoAlbum\(\)/, 'nos mesmos momentos em que se reafirma o áudio');
  // Um binário anterior não tem a função: não faz nada.
  assert.match(ler('modules/duotone-remote-commands/index.ts'), /if \(typeof native\?\.setAlbumLine === 'function'\) native\.setAlbumLine\(texto\);/);
});

caso('quem a manda, e o título limpo', () => {
  assert.match(ler('App.tsx'), /ligarLinhaDoCarro\(\);/);
  const linha = ler('src/state/linhaDoCarro.ts');
  assert.match(linha, /Platform\.OS !== 'ios'/);
  assert.match(linha, /definirLinhaDoAlbum\(linha\)/);
  assert.match(ler('src/components/YouTubePlayerView.tsx'), /title: tituloDaFaixa\(track\),/);
  assert.match(ler('src/components/YouTubePlayerView.tsx'), /artist: artistasDaFaixa\(comCatalogo\(track\)\)\.join\(', '\) \|\| displayArtist\(track\),/, 'todos os artistas (23/12)');
});

caso('o álbum ganha à origem, e chega também a meio da música (23/12)', () => {
  const linha = ler('src/state/linhaDoCarro.ts');
  assert.match(linha, /faixa\.album\?\.trim\(\) \|\| albumDaFaixa\(faixa\) \|\| ''/, 'o que veio com a música antes do catálogo');
  assert.match(linha, /const album = albumAgora\(\);\n\s+if \(album\) return album;\n\s+if \(useOuvirJuntos/, 'a origem só sem álbum');
  assert.match(linha, /faixa\.source === 'podcast'\) return ''/);
  assert.match(linha, /useCatalogoDeFaixas\.subscribe\(\(s, p\) => \{ if \(s\.versao !== p\.versao\) aplicar\(\); \}\)/);
});

caso('o co-artista vai na linha do artista (23/12)', () => {
  registarArtistasDoVideo('uVJoUt0s4n4', ['Santan Dave', 'WizKid']);
  const t = { source: 'youtube', sourceId: 'uVJoUt0s4n4', title: 'System', artist: 'Santan Dave' };
  assert.equal(artistasDaFaixa(t).join(', '), 'Santan Dave, WizKid');
  assert.equal(artistasDaFaixa({ source: 'youtube', sourceId: 'x', title: '???', artist: null }).join(', ') || 'Unknown artist', 'Unknown artist');
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
