/**
 * O videoclipe de uma música que só se tem em áudio (24/12). A forma da resposta é a do `next` do
 * YouTube Music com o par (`playlistPanelVideoWrapperRenderer`), escrita à mão com dados inventados.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anotarVideoclipe, lerPar, linhasDosVideoclipes, segundoNoVideoclipe } from '../src/lib/videoclipeDaMusica.ts';

const painel = (videoId: string) => ({ playlistPanelVideoRenderer: { videoId } });
const par = (a: string, b: string, segment?: unknown) => ({ playlistPanelVideoWrapperRenderer: {
  primaryRenderer: painel(a), counterpart: [{ counterpartRenderer: painel(b), ...(segment ? { segmentMap: { segment } } : {}) }],
} });
const resposta = (...contents: unknown[]) => ({ contents: { x: { tabs: [{ tabRenderer: { content: { playlistPanelRenderer: { contents } } } }] } } });
const AUDIO = 'audio000001', CLIPE = 'clipe000001', OUTRA = 'outra000001';
const segmentos = [
  { primaryVideoStartTimeMilliseconds: '0', counterpartVideoStartTimeMilliseconds: '12000', durationMilliseconds: '60000' },
  { primaryVideoStartTimeMilliseconds: '60000', counterpartVideoStartTimeMilliseconds: '80000', durationMilliseconds: '90000' },
];

const p = lerPar(resposta(painel(OUTRA), par(AUDIO, CLIPE, segmentos)), AUDIO)!;
assert.equal(p.videoId, CLIPE);
assert.equal(segundoNoVideoclipe(p, 30), 42, 'a introdução do videoclipe conta');
assert.equal(segundoNoVideoclipe(p, 70), 90, 'e a pausa a meio também');
assert.equal(segundoNoVideoclipe(p, 500), 520);
const contrario = lerPar(resposta(par(CLIPE, AUDIO, segmentos)), AUDIO)!;
assert.equal(contrario.videoId, CLIPE, 'o par ao contrário também serve');
assert.equal(segundoNoVideoclipe(contrario, 5), 0, 'nunca antes do princípio');
assert.equal(lerPar(resposta(par(OUTRA, CLIPE, segmentos)), AUDIO), null, 'o par de outra música não é o desta');
assert.equal(lerPar(resposta(painel(AUDIO)), AUDIO), null, 'sem videoclipe');
assert.equal(lerPar(null, AUDIO), null);
assert.equal(segundoNoVideoclipe(lerPar(resposta(par(AUDIO, CLIPE)), AUDIO)!, 40), 40, 'sem mapa, o mesmo segundo');

// O relatório diz porque não apareceu, e só guarda os últimos.
for (let i = 0; i < 14; i++) anotarVideoclipe(`musica${i}`, 'no music video');
anotarVideoclipe('musica13', 'pair shown');
assert.equal(linhasDosVideoclipes().length, 10);
assert.equal(linhasDosVideoclipes().at(-1), 'musica13: pair shown');

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const escuta = ler('src/components/PreEscutaDoRefrao.tsx'), pano = ler('src/components/PanoDoCartao.tsx');
assert.match(escuta, /soOPar \? null : \(await enderecoDoHls\(videoId\)\)\.video/, 'o próprio primeiro: não gasta pedidos');
assert.match(ler('src/api/ytMusic.ts'), /playlistId: `RDAMVM\$\{videoId\}`, isAudioOnly: true/, 'sozinha, a música não traz o par');
assert.match(ler('src/api/ytMusic.ts'), /if \(emRecuo\(\)\) throw new Error\('backing off'\);/);
assert.match(pano, /videoCorte=\{video\?\.doPar \? 0 : corte\}/, 'as barras da capa não são as do videoclipe');
assert.match(ler('src/lib/relatorioDeReproducao.ts'), /linhasDosVideoclipes\(\)/);
console.log('O videoclipe da música em áudio: certo.');
