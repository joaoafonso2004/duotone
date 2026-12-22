/**
 * O top 5 com o lugar em cada artista, no "Your 2026" (22/12) -- src/lib/lugaresDoAno.ts,
 * as contas do ano e a página da story.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-lugares-do-ano.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcularAnoEmMusica, nomesDoTopo } from '../src/lib/anoEmMusica.ts';
import { ARTISTAS_POR_PEDIDO, lerLugares, lugarDe, topoEmPercentagem } from '../src/lib/lugaresDoAno.ts';
import type { PlayRow } from '../src/lib/listeningStats.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// --- a percentagem: sobre toda a gente, para cima, nunca 0
assert.equal(topoEmPercentagem({ lugar: 1, ouvintes: 36, pessoas: 340 }), 1);
assert.equal(topoEmPercentagem({ lugar: 3, ouvintes: 36, pessoas: 340 }), 1);
assert.equal(topoEmPercentagem({ lugar: 4, ouvintes: 36, pessoas: 340 }), 2, 'o 4.º de 340 já não é top 1%');
assert.equal(topoEmPercentagem({ lugar: 1, ouvintes: 1, pessoas: 3 }), 34, 'com pouca gente diz-se a verdade');

// --- as linhas do servidor: o que não faz sentido fica de fora
const lugares = lerLugares([
  { chave: 'isak', lugar: 2, ouvintes: 11, pessoas: 340 }, { chave: 'a', lugar: 5, ouvintes: 3, pessoas: 340 },
  { chave: 'b', lugar: 0, ouvintes: 3, pessoas: 340 }, { chave: '', lugar: 1, ouvintes: 1, pessoas: 1 }, null,
  { chave: 'yeat', lugar: 1, ouvintes: 31, pessoas: 340 }, { chave: 'asap rocky', lugar: 23, ouvintes: 26, pessoas: 340 },
]);
assert.deepEqual([...lugares.keys()], ['isak', 'yeat', 'asap rocky']);
assert.equal(lerLugares(undefined).size, 0);
assert.equal(lugarDe(lugares, 'A$AP Rocky')?.lugar, 23, 'pela chave, e não pelo nome escrito');

// --- as contas do ano
const rows: PlayRow[] = [];
const nomes = ['Isak', 'Yeat', 'A$AP Rocky', 'Sem Lugar', 'Outro', 'Sexto'];
nomes.forEach((n, i) => { for (let k = 0; k < 40 - i * 3; k++) rows.push({ playedAt: new Date(2026, k % 11, 2, 12).toISOString(), source: 'youtube', sourceId: `${n}${k}`, title: `T${k}`, artist: n, artworkUrl: null, durationSeconds: 180 }); });
const com = calcularAnoEmMusica(rows, 2026, { lugares })!.dados;
assert.equal(com.pessoas, 340);
assert.deepEqual(com.artistas.map((a) => a.lugar?.lugar ?? null), [2, 1, 23, null, null]);
assert.deepEqual(com.artistas[0]!.lugar, { lugar: 2, ouvintes: 11, topo: 1 });
assert.equal(calcularAnoEmMusica(rows, 2026)!.dados.pessoas, null, 'sem os números, não há página');
assert.equal(calcularAnoEmMusica(rows, 2026, { lugares: lerLugares([{ chave: 'isak', lugar: 1, ouvintes: 2, pessoas: 9 }]) })!.dados.pessoas, null, 'com menos de três, também não');
assert.deepEqual(nomesDoTopo(rows, 2026, 2), ['Isak', 'Yeat']);

// --- as peças: pergunta em paralelo e com prazo, com cópia no aparelho, e a página depende dos números
const api = ler('src/api/anoEmMusica.ts');
assert.match(api, /comTempo\(lugaresDoAno\(/, 'a story não fica à espera do servidor');
const lugaresApi = ler('src/api/lugaresDoAno.ts');
assert.ok(lugaresApi.includes("supabase.rpc('lugares_do_ano'") && lugaresApi.includes('VALIDADE_DOS_LUGARES_MS'));
assert.ok(ler('supabase/lugares-do-ano.sql').includes(`p_artistas[1:${ARTISTAS_POR_PEDIDO}]`), 'o servidor aceita os que a app pede');
const pagina = ler('src/wrapped/historia.html');
assert.match(pagina, /if \(A\.pessoas && arts\.filter\(\(a\) => a\.lugar\)\.length >= 3\) \{/);
assert.match(pagina, /else if \(S == 11\) aros\(col, p\);/);
console.log('ok - lugares do ano');
