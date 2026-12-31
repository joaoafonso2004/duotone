/**
 * O "Go to album" (31/12): de uma música ao álbum dela -- src/lib/albumDaFaixa.ts, com as
 * respostas reais do YouTube Music em scripts/fixtures. Sem rede.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-album-da-faixa.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { albumDaCancao, albumDoVideo, escolherAlbum } from '../src/lib/albumDaFaixa.ts';
import { lerCancoes, type CancaoDoYtMusic } from '../src/lib/cancoesDoYtMusic.ts';
import { lerAlbunsDaPesquisa, type AlbumEncontrado } from '../src/lib/pesquisaPorTipo.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const fixture = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), 'utf8'));
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const mesmoArtista = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

caso('uma faixa de áudio diz o álbum e a página dele', () => {
  assert.deepEqual(albumDoVideo(fixture('ytmusic-radio-de-audio'), 'YZLJ_GWJ5Ag'), { nome: 'Laugh Now Cry Later', pagina: 'MPREb_8hLjL9wgRtZ' });
});
caso('só conta a linha do próprio vídeo, e um videoclipe não diz nada', () => {
  assert.equal(albumDoVideo(fixture('ytmusic-radio-de-audio'), 'outro_video'), null);
  assert.equal(albumDoVideo(fixture('ytmusic-radio-de-videoclipe'), '0mXnlWHPgg4'), null);
  assert.equal(albumDoVideo(null, 'YZLJ_GWJ5Ag'), null);
});
caso('o videoclipe vai pela canção oficial', () => {
  const p = albumDaCancao(lerCancoes(fixture('ytmusic-cancoes')), { videoId: 'videoclipe1', titulo: 'Laugh Now Cry Later', artista: 'Drake', mesmoArtista });
  assert.equal(p?.nome, 'Laugh Now Cry Later');
});
const cancao = (o: Partial<CancaoDoYtMusic>): CancaoDoYtMusic =>
  ({ videoId: 'v', titulo: 'So What', artista: 'Miles Davis', album: 'Kind of Blue', duracaoSec: 560, explicita: false, ...o });
const pedida = { videoId: 'x', titulo: 'So What', artista: 'Miles Davis', mesmoArtista };
caso('outro artista, outra versão ou uma canção sem álbum não servem', () => {
  assert.equal(albumDaCancao([cancao({ artista: 'P!nk' })], pedida), null);
  assert.equal(albumDaCancao([cancao({ titulo: 'So What (Remix)' })], pedida), null);
  assert.equal(albumDaCancao([cancao({ album: null })], pedida), null);
  assert.equal(albumDaCancao([cancao({ titulo: 'きつね' })], { ...pedida, titulo: 'さくら' }), null, 'títulos noutro alfabeto não são todos iguais');
  assert.equal(albumDaCancao([cancao({}), cancao({ videoId: 'x', album: 'O do próprio' })], pedida)?.nome, 'O do próprio');
});

const reais = lerAlbunsDaPesquisa(fixture('ytmusic-pesquisa-albuns'));
caso('a página acha o álbum certo na pesquisa', () => {
  assert.equal(reais[0]!.pagina, 'MPREb_UyrM9yKoEf8');
  const segundo = reais[1]!;
  assert.equal(escolherAlbum(reais, { nome: 'outro nome', pagina: segundo.pagina! }, { artista: 'ninguém', mesmoArtista }), segundo);
});
const album = (id: string, titulo: string, artista: string): AlbumEncontrado => ({ id, titulo, artista, tipo: 'Album', ano: null, capa: null, canais: [] });
caso('sem página: o nome e o artista, o nome exato antes da edição especial', () => {
  const lista = [album('1', 'Scorpion', 'Outro'), album('2', 'Scorpion (Deluxe)', 'Drake'), album('3', 'Scorpion', 'Drake')];
  assert.equal(escolherAlbum(lista, { nome: 'Scorpion', pagina: null }, { artista: 'Drake', mesmoArtista })?.id, '3');
  assert.equal(escolherAlbum(lista.slice(0, 2), { nome: 'Scorpion', pagina: null }, { artista: 'Drake', mesmoArtista })?.id, '2');
  assert.equal(escolherAlbum(lista.slice(0, 1), { nome: 'Scorpion', pagina: null }, { artista: 'Drake', mesmoArtista }), null, 'nunca o de outra pessoa');
});
caso('os três menus que o têm fazem alguma coisa com ele', () => {
  for (const f of ['src/components/TrackActionsSheet.tsx', 'src/components/QueueSheet.tsx', 'src/navigation/RootNavigator.web.tsx'])
    assert.match(ler(f), /case 'ver-album':/, f);
  assert.match(ler('src/screens/FilaScreen.tsx'), /onVerAlbum=/);
  assert.match(ler('src/components/PlayerRoot.tsx'), /verAlbum: \(t\) =>/);
});
caso('a pesquisa espera 300 ms depois da última letra (31/12)', () => {
  assert.match(ler('src/hooks/useMusicSearch.ts'), /imediato\.current \? 0 : 300;/);
});

process.exit(falhas ? 1 : 0);
