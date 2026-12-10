// A Home com vida do iPhone (10/12, o João escolheu a Home A, as peças R2, M2 e S1 e o
// Made for you F3 em docs/home-viva-maquete.html): as capas novas, o "Your mixes" e os
// amigos em capas grandes com quem as ouve.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { corDoNome, PALETA_DAS_CAPAS } from '../src/lib/capasDaHome.ts';

const ler = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}
const HOME = ler('src/screens/SearchScreen.tsx');
const CAPAS = ler('src/components/CapasDaHome.tsx');

console.log('as capas (R2 e M2)');
caso('a cor sai do nome: a mesma sempre, e da paleta', () => {
  assert.equal(corDoNome('Playboi Carti radio'), corDoNome('Playboi Carti radio'));
  for (const n of ['Future', 'Gunnr', 'Your mixes', '']) assert.ok(PALETA_DAS_CAPAS.includes(corDoNome(n) as never));
  assert.ok(new Set(['Future', 'Gunnr', 'Isak', 'Yeat', 'Destroy Lonely', 'Lil Uzi Vert', 'Juice WRLD'].map(corDoNome)).size >= 3, 'não é tudo da mesma cor');
});
caso('o rádio leva as caras do artista e de dois parecidos, e a etiqueta RADIO', () => {
  assert.match(CAPAS, /export function CapaDoRadio/);
  assert.match(CAPAS, />RADIO</);
  assert.match(HOME, /case 'radios': return renderPrateleiraDeMisturas\('Radio', radios, 'radio'\);/);
  assert.match(HOME, /<CapaDoRadio artista=\{artista\} vizinhos=\{nomes\.slice\(0, 2\)\}/);
});
caso('a mistura é uma capa com a risca do nome, e não o mosaico', () => {
  assert.match(HOME, /<CapaDaMistura capa=\{capa\} nome=\{m\.nome\}/);
  assert.doesNotMatch(HOME, /styles\.mosaico/);
});

console.log('\nas secções');
caso('"Your mixes" junta os estilos, os géneros e as playlists de artista', () => {
  assert.match(HOME, /const listas = \[misturasDeEstilo, generos, misturasDeArtista\];/);
  assert.match(HOME, /renderPrateleiraDeMisturas\('Your mixes', asMisturas\)/);
  assert.doesNotMatch(HOME, /case 'generos'|case 'playlists'/);
  const ap = ler('src/lib/aparencia.ts');
  assert.match(ap, /estilos: 'Your mixes'/);
  assert.doesNotMatch(ap, /'generos'|'playlists'/);
});
caso('os favoritos dos amigos em capas grandes, com quem os ouve', () => {
  assert.match(HOME, /case 'amigos': return renderRecommendationSection\('amigos', "Your friends' favourites", dosAmigos, jaChegou\('amigos'\), \{\n\s+largura: LADO_DE_HOJE, porque:/);
  assert.match(HOME, /`Loved by \$\{nomes\[0\]\}`/);
});
caso('os textos novos têm francês', () => {
  const fr = ler('src/i18n/fr.ts');
  for (const k of ['"Your mixes"', '"Loved by {0}"', '"Loved by {0} +{1:n}"', '"Daily mix {0:n}"', '"{0:n} new today"', '"NEW SINGLE"']) {
    assert.ok(fr.includes(`${k}:`), k);
  }
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  Todos os casos passaram.\n');
