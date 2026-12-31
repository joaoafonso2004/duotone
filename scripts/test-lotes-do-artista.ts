/**
 * O Radio só de um artista, lote a lote, com a função verdadeira (31/12, o João com o GUNNR: "o artista
 * tem tipo 90, acabando as 12 deviam aparecer 12 novas"). A rede é de brincar: nenhum pedido.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-duplos.mjs scripts/test-lotes-do-artista.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import * as albuns from '../src/lib/albunsDoArtista.ts';
import * as nomes from '../src/lib/artistName.ts';
import * as identidade from '../src/lib/identidadeDaMusica.ts';
import * as musica from '../src/lib/musica.ts';
import * as ordem from '../src/lib/ordemDoArtista.ts';
import * as radio from '../src/lib/radio.ts';
import * as estilo from '../src/lib/radioDoArtista.ts';
import * as shuffle from '../src/lib/shuffle.ts';
import * as smart from '../src/lib/smartShuffle.ts';

type F = { source: 'youtube'; sourceId: string; title: string; artist: string; durationSeconds: number };
const id = (n: number) => `gunnr${String(n).padStart(6, '0')}`;
const f = (n: number, artist = 'Gunnr'): F => ({ source: 'youtube', sourceId: id(n), title: `song number ${n}`, artist, durationSeconds: 130 });
let pagina: F[] = [], doRadio: F[] = [], recuo = false, preferencias: { kind: string; key: string; label: string }[] = [], pedidos = 0;
const duplos: Record<string, unknown> = {
  '../state/connectivity': { useConnectivity: { getState: () => ({ offline: false }) } },
  '../state/recommendationFeedback': { feedbackReady: async () => {}, useRecommendationFeedback: { getState: () => ({ items: preferencias }) } },
  '../state/versoesClean': { filtroDeExplicitas: async () => (l: unknown) => l },
  '../lib/cacheDaBiblioteca': { lerFaixas: async () => [] },
  '../lib/pedidosAoYouTube': { emRecuo: () => recuo },
  './albunsDoArtista': { paginaDoArtista: async () => ({ musicas: pagina, info: ordem.INFO_VAZIA }) },
  './library': { getLibrary: async () => [] },
  './versaoDeAudio': { eCensurada: () => false, procurarCensuradas: async () => false, versaoDeAudio: async () => null },
  './ytMusic': { lerRadioPeloYtMusic: async () => { pedidos++; return doRadio; }, radioJaLido: () => null, reproducoesConhecidas: () => null },
  '../lib/albunsDoArtista': albuns, '../lib/artistName': nomes, '../lib/identidadeDaMusica': identidade, '../lib/musica': musica,
  '../lib/ordemDoArtista': ordem, '../lib/radio': radio, '../lib/radioDoArtista': estilo, '../lib/shuffle': shuffle, '../lib/smartShuffle': smart,
};
const js = ts.transpileModule(readFileSync('src/api/radioDoArtista.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const modulo: any = {};
new Function('require', 'exports', js)((n: string) => { assert.ok(n in duplos, `import por prever: ${n}`); return duplos[n]; }, modulo);
const lote = (semente: F, fora: F[], aMao = false): Promise<F[]> => modulo.fetchRadioDoArtista(semente, fora, 12, new Set(), new Map(), aMao);

// 90 músicas dele: 7 lotes de doze novas e um com as que sobram, sem nenhuma repetida.
pagina = Array.from({ length: 90 }, (_, i) => f(i));
doRadio = [f(0), f(5), f(900, 'Outro'), f(9), f(901, 'Outro')];
const fila = [f(0)];
const tamanhos: number[] = [];
for (let i = 0; i < 9; i++) { const l = await lote(f(0), fila, i === 0); tamanhos.push(l.length); fila.push(...l); }
assert.deepEqual(tamanhos, [12, 12, 12, 12, 12, 12, 12, 5, 0]);
assert.equal(new Set(fila.map((t) => t.sourceId)).size, 90, 'nenhuma repetida');
assert.ok(fila.every((t) => t.artist === 'Gunnr'), 'nem um outro artista');
assert.deepEqual(fila.slice(1, 3).map((t) => t.sourceId), [id(5), id(9)], 'as do rádio desta música primeiro');
assert.ok(pedidos <= 3 * 9, `no máximo três rádios por lote (${pedidos})`);

// "Menos deste artista" não corta o que se pediu; uma música recusada fica de fora.
preferencias = [{ kind: 'artist', key: 'gunnr', label: 'Gunnr' }, { kind: 'track', key: `youtube:${id(5)}`, label: '' }];
const comMenos = await lote(f(0), [f(0)]);
assert.equal(comMenos.length, 12);
assert.ok(!comMenos.some((t) => t.sourceId === id(5)));
preferencias = [];

// Uma música de dois, com vírgula: é do primeiro.
assert.equal(modulo.artistaDoRadio(f(1, 'Gunnr, Marshmello')), 'Gunnr');
assert.equal((await lote(f(1, 'Gunnr, Marshmello'), [f(1)])).length, 12);

// Sem nada: com o YouTube a recusar não se sabe (falha, e volta-se a pedir); sem recusa, acabou.
pagina = []; doRadio = [];
assert.deepEqual(await lote(f(0), [f(0)]), []);
recuo = true;
await assert.rejects(lote(f(0), [f(0)]), /sem-resposta/);

console.log('O Radio só do artista, lote a lote: sempre novas até acabarem.');
