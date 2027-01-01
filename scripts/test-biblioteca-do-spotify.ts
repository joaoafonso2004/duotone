/**
 * Importar do Spotify pela conta (7/10) -- src/lib/bibliotecaDoSpotify.ts e o
 * `importarLinhas` de src/lib/importacaoPorLink.ts.
 *
 * Correr: node --experimental-strip-types scripts/test-biblioteca-do-spotify.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  linhaDaFaixa, listasParaEscolher, MAXIMO_DA_CONTA, quantasLer,
} from '../src/lib/bibliotecaDoSpotify.ts';
import { importarLinhas, ErroDaImportacao, type FaixaImportada } from '../src/lib/importacaoPorLink.ts';

// Uma faixa da API (a forma do /me/tracks e do /playlists/{id}/tracks).
const faixaDaApi = (nome: string, artistas: string[], extra: Record<string, unknown> = {}) => ({
  type: 'track', is_local: false, name: nome, uri: `spotify:track:${nome}`, duration_ms: 180_000,
  album: { name: 'Álbum' }, artists: artistas.map((n) => ({ name: n })), ...extra,
});
assert.deepEqual(linhaDaFaixa(faixaDaApi('Lean 4 Real', ['Skepta', 'Playboi Carti'])),
  { title: 'Lean 4 Real', artist: 'Skepta, Playboi Carti', album: 'Álbum', durationMs: 180_000, uri: 'spotify:track:Lean 4 Real' });
assert.equal(linhaDaFaixa({ ...faixaDaApi('Ep', ['X']), type: 'episode' }), null, 'episódios de podcast ficam de fora');
assert.equal(linhaDaFaixa({ ...faixaDaApi('Local', ['X']), is_local: true }), null, 'ficheiros locais não se encontram');
assert.equal(linhaDaFaixa(faixaDaApi('', ['X'])), null);
assert.equal(linhaDaFaixa(faixaDaApi('Sem artista', [])), null);
assert.equal(linhaDaFaixa(null), null);
assert.equal(linhaDaFaixa({ ...faixaDaApi('Zero', ['X']), duration_ms: 0 })!.durationMs, null);

const playlists = [
  { id: 'p1', nome: 'Minha', capa: 'https://capa', total: 30, doutraPessoa: false },
  { id: 'p2', nome: 'Seguida', capa: null, total: 12, doutraPessoa: true },
  { id: 'p3', nome: 'Vazia', capa: null, total: 0, doutraPessoa: false },
  { id: 'p4', nome: 'Nova API', capa: null, total: 7, doutraPessoa: false },
];
const escolha = listasParaEscolher(250, [playlists[1], playlists[0], playlists[2], playlists[3]]);
assert.deepEqual(escolha.map((l) => l.id), ['gostadas', 'p1', 'p4', 'p2'],
  'Liked Songs primeiro, as da pessoa antes das que segue, sem as vazias');
assert.equal(listasParaEscolher(0, [])[0], undefined, 'sem nada, nada para escolher');

assert.deepEqual(quantasLer(250), { ler: 250, cortada: false });
assert.deepEqual(quantasLer(MAXIMO_DA_CONTA + 5), { ler: MAXIMO_DA_CONTA, cortada: true });

// --- O importarLinhas: só as de confiança, sem repetidas, para o destino certo ---
const faixa = (id: string): FaixaImportada => ({ source: 'youtube', sourceId: id, title: id, artist: 'X', album: null, artworkUrl: null, durationSeconds: 200 });
const linhas = ['A', 'B', 'C'].map((n) => linhaDaFaixa(faixaDaApi(n, ['X']))!);
const chamadas = { criadas: [] as string[], adicionadas: [] as string[][], gostadas: [] as string[][] };
const deps = {
  resolver: async (ls: typeof linhas, aoAvancar: (n: number) => void) => {
    aoAvancar(ls.length);
    return [{ track: faixa('a'), confident: true }, { track: faixa('b'), confident: false }, { track: faixa('a'), confident: true }];
  },
  criarPlaylist: async (nome: string) => { chamadas.criadas.push(nome); return { id: 'nova' }; },
  adicionar: async (_id: string, f: FaixaImportada[]) => { chamadas.adicionadas.push(f.map((x) => x.sourceId)); },
  guardarNasGostadas: async (f: FaixaImportada[]) => { chamadas.gostadas.push(f.map((x) => x.sourceId)); },
};
const progresso: string[] = [];
const r1 = await importarLinhas({ nome: 'Minha', linhas, cortada: false, destino: 'playlist' }, deps, (p) => progresso.push(p.fase));
assert.deepEqual(chamadas.criadas, ['Minha']);
assert.deepEqual(chamadas.adicionadas, [['a']], 'só a de confiança, uma vez');
assert.deepEqual([r1.adicionadas, r1.deFora, r1.playlistId], [1, 2, 'nova']);
assert.deepEqual(progresso, ['a-procurar', 'a-procurar', 'a-guardar']);

const r2 = await importarLinhas({ nome: 'Liked Songs', linhas, cortada: true, destino: 'gostadas' }, deps, () => {});
assert.deepEqual(chamadas.gostadas, [['a']], 'as Liked Songs vão para as Liked Songs');
assert.equal(chamadas.criadas.length, 1, 'e não criam playlist');
assert.deepEqual([r2.playlistId, r2.cortada], ['', true]);

await assert.rejects(importarLinhas({ nome: 'X', linhas: [], cortada: false, destino: 'playlist' }, deps, () => {}),
  (e: unknown) => e instanceof ErroDaImportacao && e.motivo === 'vazia');

// --- A ligação ---
const ecra = readFileSync(new URL('../src/screens/ImportYouTubeScreen.tsx', import.meta.url), 'utf8');
assert.match(ecra, /<ImportarDaContaDoSpotify aoComecar=/);
const loja = readFileSync(new URL('../src/state/importacoes.ts', import.meta.url), 'utf8');
assert.match(loja, /if \(proxima\.conta\.destino === 'gostadas'\) void useSaved\.getState\(\)\.refresh\(\);/,
  'depois das Liked Songs, os corações acendem-se');

console.log('Biblioteca do Spotify: linhas, listas, destino e ligação passaram.');
