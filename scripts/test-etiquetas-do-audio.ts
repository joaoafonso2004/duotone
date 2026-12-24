/**
 * As etiquetas dos ficheiros de áudio (src/lib/etiquetasDoAudio.ts, 24/12), lidas de
 * ficheiros a sério (`scripts/fixtures/etiquetas/`, feitos com o ffmpeg a partir de um tom),
 * e o que acontece com um ficheiro cortado ou com lixo.
 * Correr: node --experimental-strip-types scripts/test-etiquetas-do-audio.ts
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { lerEtiquetas } from '../src/lib/etiquetasDoAudio.ts';

const pasta = 'scripts/fixtures/etiquetas/';
const bytes = (f: string) => new Uint8Array(readFileSync(pasta + f));
const capa = bytes('capa.jpg');
const COM_CAPA = new Set(['a.flac', 'a.m4a', 'a.mp3']);
const audios = readdirSync(pasta).filter((f) => !f.endsWith('.jpg')).sort();
assert.equal(audios.length, 9);

for (const nome of audios) {
  const e = lerEtiquetas(bytes(nome));
  assert.ok(e, nome);
  // Um AAC solto não tem onde guardar etiquetas: fica com o nome do ficheiro.
  const semNome = nome === 'a.aac';
  assert.equal(e.titulo, semNome ? null : 'Canção Única', nome);
  assert.equal(e.artista, semNome ? null : 'Lena Ardent', nome);
  assert.equal(e.album, semNome ? null : 'Paper Lanterns', nome);
  assert.ok(Math.abs((e.duracaoS ?? 0) - 2) < 0.15, `${nome}: ${e.duracaoS} s`);
  assert.equal(!!e.capa, COM_CAPA.has(nome), nome);
  if (e.capa) assert.deepEqual(e.capa.bytes, capa, `${nome}: a capa sai igual`);
  assert.equal(!!e.semPerdasDaApple, nome === 'alac.m4a', nome);
}

// Cortado a meio, ou com bytes trocados: nunca rebenta nem fica preso.
const antes = Date.now();
for (const nome of audios) {
  const b = bytes(nome);
  for (let k = 0; k <= 40; k++) lerEtiquetas(b.slice(0, Math.floor((b.length * k) / 40)));
  let x = 7;
  for (let v = 0; v < 60; v++) {
    const c = b.slice();
    for (let j = 0; j < 25; j++) { x = (x * 1103515245 + 12345) & 0x7fffffff; c[x % Math.min(c.length, 600)] = x >> 8; }
    lerEtiquetas(c);
  }
}
assert.ok(Date.now() - antes < 20_000, 'um ficheiro estragado não prende a app');
assert.equal(lerEtiquetas(new Uint8Array([1, 2, 3])), null, 'o que não é áudio não entra');
console.log('test-etiquetas-do-audio: tudo certo');
