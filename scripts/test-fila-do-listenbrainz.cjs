// A fila do ListenBrainz não perde escutas (28/12, auditoria): uma que entra durante um envio, e
// duas que falham ao mesmo tempo. Corre o `state/scrobbling.ts` a sério, com o disco e a rede fingidos.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const disco = new Map();
const passo = () => new Promise((r) => setImmediate(r));
// O disco leva o seu tempo, como o do telemóvel: é aí que duas mudanças se cruzavam.
const AsyncStorage = {
  getItem: async (k) => { await passo(); return disco.get(k) ?? null; },
  setItem: async (k, v) => { await passo(); disco.set(k, v); },
  removeItem: async (k) => { await passo(); disco.delete(k); },
  multiRemove: async (ks) => { await passo(); ks.forEach((k) => disco.delete(k)); },
};
let responder;
const pedidos = [];
const fetchFalso = async (url, o) => {
  if (url.endsWith('/validate-token')) return { ok: true, status: 200, json: async () => ({ valid: true, user_name: 'eu' }) };
  const corpo = JSON.parse(o.body); pedidos.push(corpo);
  const estado = await responder(corpo);
  if (estado === null) throw new Error('sem rede');
  return { ok: estado < 300, status: estado };
};
function carregar(ficheiro, duplos) {
  const m = { exports: {} };
  const codigo = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '..', ficheiro), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(codigo, { module: m, exports: m.exports, console, Date, Math, fetch: fetchFalso,
    require: (n) => { if (!(n in duplos)) throw Error(`Import não simulado: ${n}`); return duplos[n]; } }, { filename: ficheiro });
  return m.exports;
}
const create = () => (f) => { let e = f(); return Object.assign(() => e, { getState: () => e, setState: (p) => { e = { ...e, ...p }; } }); };
const s = carregar('src/state/scrobbling.ts', {
  '@react-native-async-storage/async-storage': { default: AsyncStorage, __esModule: true },
  zustand: { create: (f) => (f ? create()(f) : create()) },
  '../lib/artistName': { displayArtist: (t) => t.artist, tituloDaFaixa: (t) => t.title },
  '../lib/buildInfo': { APP_VERSION: '0' },
  '../lib/scrobbling': carregar('src/lib/scrobbling.ts', {}),
  '../lib/segredos': { guardarSegredo: async () => {}, lerSegredo: async () => null },
  './privacidade': { usePrivacidade: { getState: () => ({ privada: false }) } },
});
const CHAVE = 'duotone:scrobbles-por-enviar:v1';
const naFila = () => JSON.parse(disco.get(CHAVE) ?? '[]').map((e) => e.titulo).sort();
const musica = (n) => ({ source: 'youtube', sourceId: n, title: n, artist: 'A', album: null, durationSeconds: 200 });
const contou = (n, seg) => s.scrobblerDoListenBrainz.contou(musica(n), new Date(seg * 1000));
const assentar = async () => { for (let i = 0; i < 60; i++) await passo(); };

(async () => {
  await s.ligarListenBrainz('t');
  // Duas a falhar ao mesmo tempo: ficam as duas.
  responder = async () => null;
  contou('uma', 1); contou('duas', 2);
  await assentar();
  assert.deepEqual(naFila(), ['duas', 'uma']);

  // Volta a rede: a "tres" segue, e as duas da fila começam a ir. A meio desse envio, outra falha.
  let soltar;
  responder = async (c) => {
    if (c.payload.length === 2) { await new Promise((r) => { soltar = r; }); return 200; }
    return c.payload[0].track_metadata.track_name === 'quatro' ? null : 200;
  };
  contou('tres', 3);
  await assentar();
  assert.ok(soltar, 'o lote da fila está a meio');
  contou('quatro', 4);
  await assentar();
  responder = async () => null;
  soltar();
  await assentar();
  assert.deepEqual(naFila(), ['quatro'], 'as enviadas saem, e a que entrou a meio fica');

  // Desligar a meio não deixa a fila de volta no aparelho.
  contou('cinco', 5);
  await s.desligarListenBrainz();
  await assentar();
  assert.deepEqual(naFila(), []);
  console.log('A fila do ListenBrainz não perde escutas.');
})().catch((e) => { console.error(e); process.exit(1); });
