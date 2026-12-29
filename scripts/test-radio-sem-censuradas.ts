/**
 * O Radio sem versões censuradas (29/12, `src/api/versaoDeAudio.ts`): parte da faixa de áudio da
 * música, que traz a marca de explícita, e confirma no catálogo as que vierem sem ela.
 *
 * As duas respostas de rádio são reais, recortadas (`scripts/fixtures`). A rede é falsa e conta.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-duplos.mjs scripts/test-radio-sem-censuradas.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eCensurada, procurarCensuradas, versaoDeAudio } from '../src/api/versaoDeAudio.ts';
import { lerRadioPeloYtMusic, marcaDoRadio } from '../src/api/ytMusic.ts';
import { lerRadioDoYtMusic } from '../src/lib/albunsDoArtista.ts';
import { dizClean, faixaDeAudioDe } from '../src/lib/cleanNaBiblioteca.ts';
import { definirPermitirExplicitas } from '../src/lib/explicitas.ts';
import type { Track } from '../src/types.ts';

const fixture = (nome: string) => JSON.parse(readFileSync(new URL(`./fixtures/${nome}`, import.meta.url), 'utf8'));
const faixa = (id: string, title: string, artist = 'Drake', durationSeconds = 262): Track =>
  ({ source: 'youtube', sourceId: id, title, artist, album: null, artworkUrl: null, durationSeconds }) as Track;

const pedidos: string[] = [];
let respostaDaPesquisa: unknown = fixture('ytmusic-cancoes.json');
let catalogo: (pergunta: string) => unknown[] = () => [];
let demoraMs = 0;
globalThis.fetch = (async (url: any) => {
  const u = new URL(String(url));
  if (u.hostname === 'api.deezer.com') {
    pedidos.push('catalogo');
    if (demoraMs) await new Promise((r) => setTimeout(r, demoraMs));
    return new Response(JSON.stringify({ data: catalogo(u.searchParams.get('q') ?? '') }));
  }
  pedidos.push(u.pathname.split('/').pop()!);
  return new Response(JSON.stringify(u.pathname.endsWith('/search') ? respostaDaPesquisa : fixture('ytmusic-radio-de-audio.json')));
}) as typeof fetch;

// O que se mediu: num rádio de videoclipe ninguém tem a marca; no da faixa de áudio têm quase todas.
const video = lerRadioDoYtMusic(fixture('ytmusic-radio-de-videoclipe.json')), audio = lerRadioDoYtMusic(fixture('ytmusic-radio-de-audio.json'));
assert.equal(video.filter((c) => c.audio || c.explicita).length, 0);
assert.ok(video.some((c) => dizClean(c.titulo)), 'e lá está um "Last Resort Censored Version"');
assert.equal(audio.filter((c) => c.audio).length, 30);
assert.equal(audio.filter((c) => c.explicita).length, 29);

// Do videoclipe à faixa de áudio explícita (a clean tem o mesmo título e a mesma duração).
const clipe = faixa('clipeclipe1', 'Laugh Now Cry Later (Official Music Video) ft. Lil Durk', 'Drake', 313);
assert.equal(await versaoDeAudio(clipe, false), null, 'sem poder pedir, não pede');
assert.deepEqual(pedidos, []);
assert.equal(await versaoDeAudio(clipe, true), 'YZLJ_GWJ5Ag');
assert.equal(await versaoDeAudio(clipe, true), 'YZLJ_GWJ5Ag');
assert.equal(await versaoDeAudio(clipe, false), 'YZLJ_GWJ5Ag', 'já se sabe: serve mesmo com o YouTube a recusar');
assert.deepEqual(pedidos, ['search'], 'uma pesquisa por música, uma vez');

const cancao = (videoId: string, titulo: string, artista: string, explicita = false) => ({ videoId, titulo, artista, duracaoSec: 200, explicita });
const alvo = { titulo: 'Rise Up', artistas: ['Drowning Pool'], duracaoSec: 195 };
assert.equal(faixaDeAudioDe(alvo, [cancao('a', 'Rise Up', 'Rihanna'), cancao('b', 'Step Up', 'Drowning Pool')])?.videoId, 'b', 'sem a própria, outra do mesmo artista');
assert.equal(faixaDeAudioDe(alvo, [cancao('a', 'Rise Up', 'Rihanna')]), null, 'nunca a de outro artista');
assert.equal(faixaDeAudioDe(alvo, [cancao('a', 'Rise Up (Clean)', 'Drowning Pool')]), null);

// Uma pesquisa sem resultados é uma recusa: não fica guardada.
respostaDaPesquisa = {}; pedidos.length = 0;
const outra = faixa('clipeclipe2', 'Girls Want Girls', 'Drake', 222);
assert.equal(await versaoDeAudio(outra, true), null);
respostaDaPesquisa = fixture('ytmusic-cancoes.json');
assert.equal(typeof await versaoDeAudio(outra, true), 'string');
assert.deepEqual(pedidos, ['search', 'search']);

// Uma música que um rádio já trouxe em áudio serve ela própria, sem pesquisa.
pedidos.length = 0;
const lidas = await lerRadioPeloYtMusic({ playlistId: 'RDAMVMYZLJ_GWJ5Ag', videoId: 'YZLJ_GWJ5Ag', params: null });
assert.equal(await versaoDeAudio(lidas[1]!, true), lidas[1]!.sourceId);
assert.deepEqual(pedidos, ['next']);

// Só a que veio sem marca se confirma, e só no catálogo.
const semMarca = lidas.find((t) => !marcaDoRadio(t.sourceId)!.explicita)!;
assert.match(semMarca.title, /BUTTERFLY EFFECT/);
const noDeezer = (conteudo: number) => () => [{ title: 'BUTTERFLY EFFECT', artist: { name: 'Travis Scott' }, duration: 190, explicit_content_lyrics: conteudo }];
pedidos.length = 0; catalogo = noDeezer(1); demoraMs = 200;
assert.equal(await procurarCensuradas(lidas, 20), false, 'não prende quem está à espera');
await new Promise((r) => setTimeout(r, 600));
assert.equal(eCensurada(semMarca.sourceId), true, 'mas fica sabido para o lote seguinte');
assert.equal(await procurarCensuradas(lidas, 1000), false);
assert.deepEqual(pedidos, ['catalogo'], 'uma pergunta só, e nenhuma ao YouTube');
assert.equal(eCensurada(lidas[0]!.sourceId), false);

// Com as explícitas desligadas, nada disto: um rádio só de explícitas ficava vazio.
definirPermitirExplicitas(false); pedidos.length = 0;
assert.equal(await versaoDeAudio(faixa('clipeclipe3', 'Fake Love'), true), null);
assert.equal(await procurarCensuradas(lidas, 1000), false);
assert.deepEqual(pedidos, []);
definirPermitirExplicitas(true);

console.log('O Radio parte da faixa de áudio e fica sem as censuradas: ok');
process.exit(0);
