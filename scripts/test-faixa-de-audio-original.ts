// A língua original de um vídeo com dobragens (9/12): lib/faixaDeAudioOriginal.ts
// e o sítio onde o ytstream a usa.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { marcasDoFormato, soAFaixaOriginal, soAsLinhasOriginais } from '../src/lib/faixaDeAudioOriginal.ts';

let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok    ${nome}`); } catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message.split('\n').join('\n        ')}`); }
}
const ler = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

const url = (lingua: string, acont: string) =>
  `https://rr1.example/videoplayback?itag=140&xtags=acont%3D${acont}%3Alang%3D${lingua}&mime=audio%2Fmp4`;
const formato = (itag: number, bitrate: number, lingua: string, acont: string, nome: string, padrao: boolean) => ({
  itag, bitrate, mimeType: itag === 251 ? 'audio/webm; codecs="opus"' : 'audio/mp4; codecs="mp4a.40.2"',
  url: url(lingua, acont), audioTrack: { id: `${lingua}.${acont === 'original' ? 4 : 3}`, displayName: nome, audioIsDefault: padrao },
});

console.log('\nos formatos (adaptiveFormats)');
caso('com dobragens, fica só a original, mesmo com menos bits', () => {
  const lista = [
    formato(140, 131000, 'hi', 'dubbed-auto', 'Hindi (India)', false),
    formato(140, 129000, 'en-US', 'original', 'English (United States) original', true),
    formato(251, 140000, 'hi', 'dubbed-auto', 'Hindi (India)', false),
    formato(251, 135000, 'en-US', 'original', 'English (United States) original', true),
  ];
  const ficou = soAFaixaOriginal(lista);
  assert.equal(ficou.length, 2);
  assert.ok(ficou.every((f) => f.audioTrack.id === 'en-US.4'));
});
caso('o xtags chega sem o nome (outra língua na interface do cliente)', () => {
  const lista = [
    { url: url('es', 'dubbed-auto'), audioTrack: { displayName: 'Spanisch', audioIsDefault: true } },
    { url: url('en', 'original'), audioTrack: { displayName: 'Englisch', audioIsDefault: false } },
  ];
  assert.deepEqual(soAFaixaOriginal(lista).map((f) => f.audioTrack.displayName), ['Englisch']);
});
caso('sem marca de original, a de defeito que não é dobrada', () => {
  const lista = [
    { url: 'https://x/a', audioTrack: { id: 'fr.3', displayName: 'French', audioIsDefault: false } },
    { url: 'https://x/b', audioTrack: { id: 'en.3', displayName: 'English', audioIsDefault: true } },
  ];
  assert.deepEqual(soAFaixaOriginal(lista).map((f) => f.url), ['https://x/b']);
});
caso('sem faixas (quase todas as músicas), a lista como veio', () => {
  const lista = [{ url: 'https://x/a', itag: 140 }, { url: 'https://x/b', itag: 251 }];
  assert.equal(soAFaixaOriginal(lista), lista);
  assert.deepEqual(soAFaixaOriginal([]), []);
});
caso('nunca fica vazia: só dobradas, ficam todas', () => {
  const lista = [{ url: url('hi', 'dubbed-auto'), audioTrack: { displayName: 'Hindi', audioIsDefault: false } }];
  assert.equal(soAFaixaOriginal(lista).length, 1);
});
caso('as marcas leem o xtags codificado uma ou duas vezes', () => {
  assert.equal(marcasDoFormato({ url: 'https://x/v?xtags=acont%253Doriginal%253Alang%253Den' }).original, true);
  assert.equal(marcasDoFormato({ url: 'https://x/v?xtags=acont%3Ddubbed-auto' }).dobrada, true);
  assert.equal(marcasDoFormato({ url: 'https://x/v?itag=140' }).temFaixa, false);
});

console.log('\no HLS (#EXT-X-MEDIA de áudio)');
const linha = (lingua: string, acont: string, nome: string, padrao: boolean, itag = 234) =>
  `#EXT-X-MEDIA:URI="https://manifest.example/api/manifest/hls_playlist/itag/${itag}/xtags/acont%3D${acont}%3Alang%3D${lingua}/index.m3u8",TYPE=AUDIO,GROUP-ID="${itag}",LANGUAGE="${lingua}",NAME="${nome}",DEFAULT=${padrao ? 'YES' : 'NO'},AUTOSELECT=YES`;
caso('com dobragens, só as renditions da original', () => {
  const linhas = [linha('hi', 'dubbed-auto', 'Hindi', true), linha('en', 'original', 'English original', false), linha('hi', 'dubbed-auto', 'Hindi', true, 233), linha('en', 'original', 'English original', false, 233)];
  const ficou = soAsLinhasOriginais(linhas);
  assert.equal(ficou.length, 2);
  assert.ok(ficou.every((l) => l.includes('LANGUAGE="en"')));
});
caso('uma só língua, as linhas como vieram', () => {
  const linhas = ['#EXT-X-MEDIA:URI="https://m/itag/234/x",TYPE=AUDIO,GROUP-ID="234",DEFAULT=YES', '#EXT-X-MEDIA:URI="https://m/itag/233/x",TYPE=AUDIO,GROUP-ID="233",DEFAULT=YES'];
  assert.equal(soAsLinhasOriginais(linhas), linhas);
});
caso('línguas sem marca de original: a de defeito', () => {
  const linhas = [
    '#EXT-X-MEDIA:URI="https://m/itag/234/a",TYPE=AUDIO,LANGUAGE="de",NAME="German",DEFAULT=NO',
    '#EXT-X-MEDIA:URI="https://m/itag/234/b",TYPE=AUDIO,LANGUAGE="en",NAME="English",DEFAULT=YES',
  ];
  assert.deepEqual(soAsLinhasOriginais(linhas), [linhas[1]]);
});

console.log('\no ytstream (o PC e o iPhone escolhem pelo mesmo sítio)');
caso('o pickMp4Audio e o HLS só de áudio passam pela original', () => {
  const yt = ler('src/api/ytstream.ts');
  assert.match(yt, /const formats: any\[\] = soAFaixaOriginal\(\[\n\s+\.\.\.\(streamingData\?\.adaptiveFormats \?\? \[\]\),/);
  assert.match(yt, /const medias = soAsLinhasOriginais\(text\n/);
});

if (falhas) { console.log(`\n${falhas} caso(s) falharam`); process.exit(1); }
console.log('\ntudo bem');
