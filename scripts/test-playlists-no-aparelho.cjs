/**
 * As playlists que se mantêm descarregadas (29/12, src/state/playlistsNoAparelho.ts): o que
 * entra descarrega sozinho, uma vez, se couber; e o que se desliga não volta.
 *
 * Correr: node scripts/test-playlists-no-aparelho.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { createStore } = require('zustand/vanilla');

const raiz = path.join(__dirname, '..');
function carregar(ficheiro, mocks, extra = {}) {
  const js = ts.transpileModule(fs.readFileSync(path.join(raiz, ficheiro), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const modulo = { exports: {} };
  vm.runInNewContext(js, {
    module: modulo, exports: modulo.exports, console, Date, Promise, Map, Set, JSON, Array, Object, Error, setTimeout, clearTimeout,
    require: (n) => { if (n in mocks) return mocks[n]; throw Error(`${ficheiro}: import sem duplo: ${n}`); }, ...extra,
  }, { filename: ficheiro });
  return modulo.exports;
}
const loja = (inicio) => { const s = createStore(inicio); return Object.assign((f) => (f ? f(s.getState()) : s.getState()), s); };
const passo = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const faixa = (id, durationSeconds = 200) => ({ source: 'youtube', sourceId: id, title: id, artist: 'X', durationSeconds });
const MB = 1024 * 1024;

function montar({ disco = {}, limite = 300 * MB } = {}) {
  const m = {
    disco, limite, lotes: [], cancelados: [], leituras: [], relidas: [], playlists: {}, situacao: {}, aCorrer: new Set(), agora: 1e12,
    auth: loja(() => ({ session: { user: { id: 'eu' } }, offlineUserId: null })),
    rede: loja(() => ({ offline: false })),
    pedidos: loja(() => ({ carregado: 'ok', registo: { pedidos: {} } })),
    listas: loja(() => ({ listaCompleta: null })),
    voltar: null, entrou: null, esperas: [],
  };
  const limites = carregar('src/lib/limiteDoAudio.ts', {}, { Infinity, Number, Math, String });
  m.api = carregar('src/state/playlistsNoAparelho.ts', {
    'react-native': { Platform: { OS: 'ios' } },
    '@react-native-async-storage/async-storage': { __esModule: true, default: {
      getItem: async (k) => { if (m.discoPartido) throw Error('disco'); return m.disco[k] ?? null; }, setItem: async (k, v) => { m.disco[k] = v; },
    } },
    zustand: { create: (f) => (f ? loja(f) : loja) },
    '../api/playlists': {
      getPlaylistTracks: async (id) => { m.leituras.push(id); return m.playlists[id] ?? []; },
      relerPlaylist: async (id) => { m.relidas.push(id); return m.playlists[id] ?? []; },
      ouvirMusicasNovas: (f) => { m.entrou = f; },
    },
    '../api/playlistSnapshot': { lerFaixasDasPlaylists: async () => { m.leituras.push('copia'); } },
    '../lib/aoVoltar': { aoVoltar: (f) => { m.voltar = f; } },
    '../lib/descarregarFaixa': {
      podeDescarregar: (t) => t.source === 'youtube',
      situacaoDoDownloadDe: (t) => m.situacao[t.sourceId] ?? 'nenhum',
      descarregarLista: (chave, f) => { m.lotes.push([chave, f.map((t) => t.sourceId)]); },
      cancelarDownloadDaLista: async (chave) => { m.cancelados.push(chave); },
      estadoDoDownloadDaLista: (chave) => ({ aCorrer: m.aCorrer.has(chave) }),
    },
    '../lib/downloadDaLista': { bytesEstimados: (d) => d.reduce((s, x) => s + (x ?? 210) * 16000, 0) },
    '../lib/downloadsFixados': { useDownloadsFixados: m.pedidos },
    '../lib/limiteDoAudio': limites,
    '../lib/prefs': { setLimiteDoAudio: async () => {} },
    '../lib/youtubeCache': { limiteDoAudioGuardado: () => m.limite, definirLimiteDoAudioGuardado: (b) => { m.limite = b; } },
    './auth': { useAuth: m.auth }, './connectivity': { useConnectivity: m.rede }, './playlists': { usePlaylists: m.listas },
  }, { Date: { now: () => m.agora }, setTimeout: (f) => { m.esperas.push(f); return f; }, clearTimeout: (f) => { m.esperas = m.esperas.filter((x) => x !== f); } });
  return m;
}
const minha = { propria: true, naLista: true };
const guardada = (o) => ({ 'duotone:playlists-mantidas:v1:eu': JSON.stringify(o) });

const casos = [];
const caso = (nome, f) => casos.push([nome, f]);

caso('ligar guarda e descarrega; na abertura seguinte só vai o que entrou', async () => {
  const m = montar();
  m.api.ligarPlaylistsNoAparelho(); await passo();
  m.api.manterDescarregada('p', [faixa('a'), faixa('b')], minha); await passo();
  assert.deepEqual(m.lotes, [['playlist:p', ['a', 'b']]]);
  const n = montar({ disco: m.disco });
  n.situacao = { a: 'descarregada', b: 'em-falta' };
  n.playlists.p = [faixa('a'), faixa('b'), faixa('c')];
  n.api.ligarPlaylistsNoAparelho(); await passo();
  assert.deepEqual(n.lotes, [['playlist:p', ['c']]], 'a que falhou tem quem a retome');
  assert.deepEqual(n.leituras, ['copia', 'p'], 'a cópia local primeiro');
});
caso('várias músicas juntas de seguida são uma leitura só', async () => {
  const m = montar({ disco: guardada({ p: minha }) });
  m.api.ligarPlaylistsNoAparelho(); await passo();
  m.playlists.p = [faixa('x'), faixa('y')];
  m.entrou('p'); m.entrou('p'); m.entrou('outra');
  assert.equal(m.esperas.length, 1);
  m.esperas[0](); await passo();
  assert.deepEqual([m.relidas, m.lotes], [['p'], [['playlist:p', ['x', 'y']]]]);
});
caso('a de outra pessoa lê-se no máximo de 6 em 6 horas', async () => {
  const m = montar({ disco: guardada({ q: { propria: false, naLista: false } }) });
  m.api.ligarPlaylistsNoAparelho(); await passo();
  m.voltar(); await passo();
  assert.deepEqual(m.leituras, ['q']);
  m.agora += 6 * 60 * 60_000; m.voltar(); await passo();
  assert.deepEqual(m.leituras, ['q', 'q']);
});
caso('se não couber não descarrega (apagava outros), e subir o limite resolve', async () => {
  const m = montar({ disco: guardada({ p: minha }), limite: 10 * MB });
  m.api.ligarPlaylistsNoAparelho(); await passo();
  const muitas = Array.from({ length: 40 }, (_, i) => faixa(`f${i}`));
  m.api.juntarAsNovas('p', muitas);
  assert.deepEqual([m.lotes.length, m.api.usePlaylistsNoAparelho.getState().semEspaco.p], [0, true]);
  m.api.subirOLimite(m.api.limiteQuePede(muitas));
  assert.equal(m.api.limiteQuePede(muitas), null);
  m.api.juntarAsNovas('p', muitas);
  assert.deepEqual([m.lotes.length, m.api.usePlaylistsNoAparelho.getState().semEspaco.p], [1, undefined]);
});
caso('com o lote a andar vai a lista inteira, para não perder as que faltam', async () => {
  const m = montar({ disco: guardada({ p: minha }) });
  m.api.ligarPlaylistsNoAparelho(); await passo();
  m.aCorrer.add('playlist:p'); m.situacao = { a: 'em-falta' };
  m.api.juntarAsNovas('p', [faixa('a'), faixa('b')]);
  assert.deepEqual(m.lotes, [['playlist:p', ['a', 'b']]]);
});
caso('desligar pára o lote, e nada volta sozinho', async () => {
  const m = montar({ disco: guardada({ p: minha, q: minha }) });
  m.api.ligarPlaylistsNoAparelho(); await passo();
  await m.api.deixarDeManter('p');
  assert.deepEqual(m.cancelados, ['playlist:p']);
  m.api.juntarAsNovas('p', [faixa('z')]);
  assert.equal(m.lotes.length, 0);
  await m.api.deixarDeManterTodas();
  assert.equal(m.disco['duotone:playlists-mantidas:v1:eu'], '{}');
});
caso('apagada, ou saí dela: deixa-se; a de um amigo que nunca lá esteve fica', async () => {
  const m = montar({ disco: guardada({ p: minha, q: minha, r: { propria: false, naLista: false } }) });
  m.api.ligarPlaylistsNoAparelho(); await passo();
  m.listas.setState({ listaCompleta: { conta: 'outra', playlists: [] } }); await passo();
  assert.equal(m.cancelados.length, 0, 'a lista de outra conta não conta');
  m.listas.setState({ listaCompleta: { conta: 'eu', playlists: [{ id: 'q' }] } }); await passo();
  assert.deepEqual(Object.keys(m.api.usePlaylistsNoAparelho.getState().mantidas), ['q', 'r']);
});
caso('sair da conta pára as dela, e uma leitura falhada não as apaga', async () => {
  const disco = guardada({ p: minha });
  const m = montar({ disco });
  m.api.ligarPlaylistsNoAparelho(); await passo();
  m.auth.setState({ session: null }); await passo();
  assert.deepEqual([m.cancelados, m.api.mantida('p')], [['playlist:p'], false]);
  const n = montar({ disco }); n.discoPartido = true;
  n.api.ligarPlaylistsNoAparelho(); await passo();
  n.api.manterDescarregada('z', [faixa('a')], minha); await passo();
  assert.equal(n.lotes.length, 1, 'descarrega na mesma');
  assert.deepEqual(JSON.parse(disco['duotone:playlists-mantidas:v1:eu']), { p: minha });
});

(async () => {
  let falhas = 0;
  for (const [nome, f] of casos) {
    try { await f(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.message}`); }
  }
  process.exit(falhas ? 1 : 0);
})();
