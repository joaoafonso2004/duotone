/**
 * A pesquisa pela letra (9/12, feedback de utilizadores: "subtitle search") --
 * src/lib/pesquisaPelaLetra.ts e quem a usa.
 *
 * Correr: node --experimental-strip-types scripts/test-pesquisa-pela-letra.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  aproximarDoVerso, MAXIMO_PELA_LETRA, palavrasDe, pareceUmVerso, soAsNovas, versoQueBate,
} from '../src/lib/pesquisaPelaLetra.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// Quando: só uma pergunta que parece um verso (4 palavras ou mais).
assert.equal(pareceUmVerso('drake'), false);
assert.equal(pareceUmVerso('god\'s plan drake'), false, 'três palavras são um título e um artista');
assert.equal(pareceUmVerso('started from the bottom'), true);
assert.equal(pareceUmVerso('  é   a   vida  meu  '), true);
assert.deepEqual(palavrasDe("Don't stop me NOW"), ['dont', 'stop', 'me', 'now'], 'sem maiúsculas nem apóstrofos');
assert.deepEqual(palavrasDe('Coração à Mão'), ['coracao', 'a', 'mao'], 'sem acentos');

// Só as que a pesquisa principal não trouxe, até 3.
const t = (id: string) => ({ sourceId: id });
assert.deepEqual(soAsNovas([t('a'), t('b'), t('c'), t('d'), t('e')], [t('b')]).map((x) => x.sourceId), ['a', 'c', 'd']);
assert.equal(MAXIMO_PELA_LETRA, 3);
assert.deepEqual(soAsNovas([t('a'), t('a'), t('c')], []).map((x) => x.sourceId), ['a', 'c'], 'sem repetidas');
assert.deepEqual(soAsNovas([t('a')], [t('a')]), []);

// A linha que bate: a com mais palavras da pergunta, e o pedaço a acender.
const letra = [
  'Yeah, yeah',
  'Started from the bottom, now we here',
  'Started from the bottom, now my whole team here',
  'The bottom of the bottle',
];
const v = versoQueBate(letra, 'started from the bottom now my whole team');
assert.ok(v);
assert.equal(v.texto, 'Started from the bottom, now my whole team here');
assert.equal(v.texto.slice(v.inicio, v.fim), 'Started from the bottom, now my whole team');
assert.equal(versoQueBate(letra, 'the and of a'), null, 'duas palavras soltas não são o verso');
assert.equal(versoQueBate(['Baby, baby, baby'], 'baby baby baby oh'), null, 'a mesma palavra conta uma vez');
assert.equal(versoQueBate([], 'started from the bottom'), null);
const acentos = versoQueBate(['Eu sei que vou te amar'], 'eu sei que vou');
assert.equal(acentos?.texto.slice(acentos.inicio, acentos.fim), 'Eu sei que vou');

// Uma linha comprida: o verso fica à vista, numa linha só.
const longa = { texto: 'Yeah I been on the road for a minute and I came back home and now I see you shining', inicio: 62, fim: 83 };
const perto = aproximarDoVerso(longa);
assert.ok(perto.texto.startsWith('…'));
assert.equal(perto.texto.slice(perto.inicio, perto.fim), longa.texto.slice(longa.inicio, longa.fim), 'o pedaço aceso continua o mesmo');
assert.ok(perto.inicio <= 26);
assert.equal(aproximarDoVerso({ texto: 'curta', inicio: 0, fim: 5 }).texto, 'curta');

// Quem pede: ao mesmo tempo que a principal, só com um verso, e só entram as
// que a letra confirmou. A letra vem só do lrclib (sem o videoId).
const hook = ler('src/hooks/useMusicSearch.ts');
assert.match(hook, /const daLetra = pareceUmVerso\(q\) \? cancoesPelaLetra\(q, controller\.signal\)/);
assert.ok(hook.indexOf('const daLetra') < hook.indexOf('await pesquisarMusica(q'), 'pedida antes de esperar pela principal');
assert.match(hook, /const verso = await versoDaCancao\(t, q\);\n\s+if \(!atual\) return;\n\s+if \(!verso\) continue;/, 'uma de cada vez, e sem a linha não entra');
assert.match(hook, /if \(confirmadas\.length >= MAXIMO_PELA_LETRA\) return;/, 'pára nas 3');
assert.match(hook, /setPelaLetra\(\[\]\);/, 'mudar o texto limpa');
const api = ler('src/api/pesquisaPelaLetra.ts');
assert.match(api, /await procurarCancoes\(pergunta, sinal\)/);
assert.match(api, /await fetchLyrics\(id\.title, id\.artist, t\.durationSeconds \?\? undefined\)/, 'sem o videoId: nenhum pedido ao YouTube Music pela letra');

// Quem mostra: as duas plataformas, sem saltos.
const ios = ler('src/components/PelaLetra.tsx');
assert.match(ios, /useSemSalto\(itens\.map/);
assert.match(ios, />From the lyrics</);
assert.ok(ios.indexOf('useSemSalto(') < ios.indexOf('return null'), 'o useSemSalto antes do return null');
assert.match(ler('src/screens/SearchScreen.tsx'), /<PelaLetra itens=\{pelaLetra\}/);
const pc = ler('src/desktop/paginas/BibliotecaPages.web.tsx');
assert.match(pc, /<Revelar aberto=\{pelaLetra\.length > 0\}>/);
assert.match(pc, /rotuloDaCara="Lyrics"/);
const fr = ler('src/i18n/fr.ts');
assert.match(fr, /"From the lyrics": /);
assert.match(fr, /"Lyrics: \{0\}": /);

console.log('Pesquisa pela letra: quando, quais, a linha que bate, e as duas plataformas.');
