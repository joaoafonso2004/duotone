// O Discover (8/12): as cartas do feed e a passagem à seguinte (lib/feedDescobrir.ts),
// e o separador no lugar dos Artists, com os artistas na Library.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ABAS_DO_FEED, acabouPorSi, cartasDoNovo, cartasDosAmigos, cartasParaTi, faixaDaCarta, MAX_CARTAS,
} from '../src/lib/feedDescobrir.ts';
import { FICHAS_DA_BIBLIOTECA } from '../src/lib/fichasDaBiblioteca.ts';

const ler = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}
const t = (id: string, artist = 'A') => ({ source: 'youtube' as const, sourceId: id, title: `T ${id}`, artist, album: null, artworkUrl: null, durationSeconds: 200 });
const nome = { titulo: (x: { title: string }) => x.title, artista: (x: { artist: string | null }) => x.artist ?? '' };

console.log('as cartas');
caso('For you: duas descobertas e um Rare find, sem repetir', () => {
  const c = cartasParaTi([t('a'), t('b'), t('c'), t('d')], [t('r1'), t('b'), t('r2')], nome);
  assert.deepEqual(c.map((x) => x.faixa?.sourceId), ['a', 'b', 'r1', 'c', 'd', 'r2']);
  assert.equal(c[2].porque, 'Rare find · new to you');
  assert.equal(c[0].porque, 'Close to artists you play');
});
caso('For you tem teto', () => {
  const muitas = Array.from({ length: 100 }, (_, i) => t(`x${i}`));
  assert.equal(cartasParaTi(muitas, muitas, nome).length, MAX_CARTAS);
});
caso('New: uma carta por lançamento, sem música até chegar à frente', () => {
  const l = { id: 'OLAK1', titulo: 'Disco', tipo: 'Album', ano: '2026', capa: 'c.jpg', artista: 'Yeat', chave: 'yeat' };
  const [c] = cartasDoNovo([{ lancamento: l, novo: true }]);
  assert.equal(c.faixa, null);
  assert.equal(c.porque, 'New from Yeat');
  assert.equal(c.lancamento, l);
});
caso('Friends: o que estão a ouvir, uma carta por música', () => {
  const m = { source: 'youtube' as const, sourceId: 'z', title: 'Patek', artist: 'Future', artworkUrl: null, durationSeconds: null };
  const c = cartasDosAmigos([{ friendId: '1', nome: 'RATON', musica: m }, { friendId: '2', nome: 'Outro', musica: m }], nome);
  assert.equal(c.length, 1);
  assert.equal(c[0].porque, 'RATON is playing this');
});
caso('a música de um lançamento é a do artista dele', () => {
  const fs = [t('1', 'Convidado'), t('2', 'Yeat')];
  assert.equal(faixaDaCarta(fs, 'Yeat', (x) => x.artist ?? '')?.sourceId, '2');
  assert.equal(faixaDaCarta(fs, 'Ninguém', (x) => x.artist ?? '')?.sourceId, '1');
  assert.equal(faixaDaCarta([], 'x', () => ''), null);
});
caso('só passa à seguinte quando os 15 s acabaram por si', () => {
  assert.equal(acabouPorSi(1000, 1000), true);
  assert.equal(acabouPorSi(10_000, 2000), false, 'parou antes (Play the whole song, outra música)');
  assert.equal(acabouPorSi(null, 5000), false, 'nunca chegou a soar');
});
caso('as abas e as fichas', () => {
  assert.deepEqual(ABAS_DO_FEED.map((a) => a.rotulo), ['For you', 'New', 'Friends']);
  assert.deepEqual(FICHAS_DA_BIBLIOTECA.map((f) => f.rotulo), ['Playlists', 'Artists', 'Albums']);
});

console.log('\no separador');
caso('o Discover no lugar dos Artists, e as Playlists dizem Library', () => {
  const nav = ler('src/navigation/RootNavigator.tsx');
  assert.match(nav, /<Tab\.Screen name="Discover" component=\{PilhaDoDiscover\} \/>/);
  assert.doesNotMatch(nav, /<Tab\.Screen name="Artists"/);
  const barra = ler('src/navigation/BarraDeSeparadores.tsx');
  assert.match(barra, /Discover: ICONES\.descobrir/);
  assert.match(barra, /Playlists: 'Library'/);
  assert.match(ler('src/lib/vidroDaBase.ts'), /Discover: \['safari', 'safari\.fill'\]/);
});
caso('o destino "artistas" abre a Library na ficha Artists', () => {
  assert.match(ler('src/lib/destinos.ts'), /artistas: \(\) => \(\{ onde: 'separador', ecra: 'Playlists', params: \{ screen: 'Playlists', params: \{ ficha: 'artistas' \} \} \}\)/);
  const bib = ler('src/screens/PlaylistsScreen.tsx');
  assert.match(bib, /title=\{pastaAberta \?\? 'Library'\}/);
  assert.match(bib, /<ArtistasDaBiblioteca cab=\{cab\} topo=\{topo\}/);
  assert.match(bib, /<GrelhaDosAlbuns cab=\{cab\} topo=\{topo\} \/>/);
});
caso('o feed só soa à frente: cala-se ao sair, com a app escondida e com o leitor aberto', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /const focado = useIsFocused\(\) && !leitorAberto;/);
  assert.match(ecra, /if \(focado && ativa\) return;\n\s+const f = useRefrao\.getState\(\)\.faixa;\n\s+if \(f && f\.sourceId === doFeed\.current\) pararRefrao\(\);/);
  assert.match(ecra, /if \(acabouPorSi\(era\.ate, Date\.now\(\)\)\) seguinte\.current\(\);/);
  // Só a carta à frente pede as músicas de um lançamento.
  assert.match(ecra, /if \(!l \|\| !focado \|\| resolvidas\.has\(carta\.chave\)\) return;/);
});

console.log(falhas ? `\n${falhas} falharam` : '\ntudo bem');
process.exit(falhas ? 1 : 0);
