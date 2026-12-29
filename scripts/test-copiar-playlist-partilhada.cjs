// Copiar para a conta uma playlist que um amigo mandou (`importSharedPlaylist`, 28/12, auditoria):
// lê-se toda (o Supabase corta às 1000 linhas), e uma falha a meio não deixa uma playlist pela metade.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const TOTAL = 2300;
let playlists, linhas, falharAPosicao, falharNoLote;
const limpar = () => {
  playlists = [{ id: 'dele', name: 'Night drive', owner_id: 'amigo' }];
  linhas = Array.from({ length: TOTAL }, (_, i) => ({ playlist_id: 'dele', track_id: `t${i}`, position: i }));
  falharAPosicao = false; falharNoLote = 0;
};
const faixa = (id) => ({ id, source: 'youtube', source_id: `v${id}`, title: `Song ${id}`, artist: 'A', album: null, artwork_url: null, duration_seconds: 60 });

/** Um Supabase pequeno: filtra, ordena, pagina e corta às 1000, como o verdadeiro. */
function pedido(tabela) {
  const f = {}; let op = 'ler', valor, janela = null, max = 1000, um = false, colunas = '', desce = false;
  const q = {
    select: (c) => { colunas = c; return q; },
    insert: (v) => { op = 'inserir'; valor = v; return q; },
    upsert: (v) => { op = 'juntar'; valor = v; return q; },
    delete: () => { op = 'apagar'; return q; },
    eq: (c, v) => { f[c] = v; return q; },
    order: (c, o) => { if (c === 'position') desce = !o.ascending; return q; },
    range: (a, b) => { janela = [a, b]; return q; },
    limit: (n) => { max = n; return q; },
    single: () => { um = true; return q; }, maybeSingle: () => { um = true; return q; },
    then: (ok, mau) => Promise.resolve().then(correr).then(ok, mau),
  };
  const correr = () => {
    const casa = (l) => Object.entries(f).every(([c, v]) => l[c] === v);
    if (tabela === 'playlists') {
      if (op === 'inserir') { const p = { id: `nova${playlists.length}`, created_at: 'x', ...valor }; playlists.push(p); return { data: p, error: null }; }
      if (op === 'apagar') { playlists = playlists.filter((p) => !casa(p)); return { error: null }; }
      return { data: playlists.find(casa) ?? null, error: null };
    }
    if (op === 'juntar') {
      if (falharNoLote && --falharNoLote === 0) return { error: { message: 'Network request failed' } };
      linhas.push(...valor); return { error: null };
    }
    if (um && falharAPosicao) return { data: null, error: { message: 'Network request failed' } };
    let r = linhas.filter(casa).sort((a, b) => (desce ? b.position - a.position : a.position - b.position));
    r = janela ? r.slice(janela[0], janela[1] + 1) : r;
    r = r.slice(0, Math.min(max, 1000));
    if (colunas.includes('tracks (')) r = r.map((l) => ({ position: l.position, tracks: faixa(l.track_id) }));
    return { data: um ? r[0] ?? null : r, error: null };
  };
  return q;
}

const nada = () => {};
const duplos = {
  '../lib/supabase': { supabase: { from: pedido } },
  '../lib/idDaConta': { idDaConta: async () => 'eu' },
  './library': {
    trackKey: (t) => `${t.source}:${t.sourceId}`,
    upsertTrack: async (t) => t.sourceId.slice(1),
    upsertTracks: async (ts) => new Map(ts.map((t) => [`${t.source}:${t.sourceId}`, t.sourceId.slice(1)])),
  },
  '../lib/profileSchema': { missingProfilePlaylistColumns: () => false },
  '../lib/playlistMerge': {}, '../lib/pastasDePlaylists': {},
  './afinidade': { esquecerAfinidade: nada },
  '../lib/capaLocal': { capaDaqui: (c) => c },
  '../lib/cacheDaBiblioteca': { esquecerAlargada: nada },
  './playlistSnapshot': { esquecerFaixasDasPlaylists: nada, playlistPropriaEmCache: async () => null },
  './capasDasPlaylists': { apagarCapas: async () => {}, assinarCapas: async (p) => p },
  '../lib/capasDasPlaylists': { faltaACapa: () => false },
};
const codigo = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../src/api/playlists.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const modulo = { exports: {} };
vm.runInNewContext(codigo, { module: modulo, exports: modulo.exports, console, setTimeout, clearTimeout,
  require: (n) => { if (!(n in duplos)) throw Error(`Import não simulado: ${n}`); return duplos[n]; } }, { filename: 'playlists.ts' });
const { importSharedPlaylist, addTrackToPlaylist } = modulo.exports;

(async () => {
  limpar();
  const id = await importSharedPlaylist('dele');
  const copia = linhas.filter((l) => l.playlist_id === id);
  assert.equal(copia.length, TOTAL, 'todas as músicas, e não só as primeiras 1000');
  assert.deepEqual(copia.map((l) => l.track_id), Array.from({ length: TOTAL }, (_, i) => `t${i}`), 'pela mesma ordem');

  limpar(); falharNoLote = 3;
  await assert.rejects(importSharedPlaylist('dele'), (e) => /Network/.test(e.message));
  assert.deepEqual(playlists.map((p) => p.id), ['dele'], 'uma falha a meio não deixa uma playlist pela metade');

  limpar(); falharAPosicao = true;
  const antes = linhas.length;
  await assert.rejects(addTrackToPlaylist('dele', { source: 'youtube', sourceId: 'vx', title: 'x', artist: null }), (e) => /Network/.test(e.message));
  assert.equal(linhas.length, antes, 'sem saber a última posição, não entra por cima da primeira música');
  console.log('Copiar uma playlist partilhada: inteira, ou nada.');
})();
