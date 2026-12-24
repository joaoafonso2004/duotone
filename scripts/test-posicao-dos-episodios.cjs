/**
 * Onde fica cada episódio (14/12): o `state/podcasts.ts` a correr com um leitor falso.
 * A posição que se guarda ao pausar e ao trocar, um episódio trocado antes de o som
 * arrancar (gravava 0 por cima de onde ia), e os que tocam a partir da fila.
 *
 * Correr: node scripts/test-posicao-dos-episodios.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { createStore } = require('zustand/vanilla');

const feitos = new Map();
function carregar(nome, mocks = {}) {
  if (feitos.has(nome)) return feitos.get(nome);
  const modulo = { exports: {} };
  const ficheiro = path.resolve(__dirname, '..', nome);
  const codigo = ts.transpileModule(fs.readFileSync(ficheiro, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(codigo, {
    module: modulo, exports: modulo.exports, console, Date, Promise, URL, clearTimeout,
    // Os prazos de gravar em disco não seguram o teste.
    setTimeout: () => 1,
    require: (n) => {
      if (n in mocks) return mocks[n];
      if (n.startsWith('./') || n.startsWith('../lib/')) return carregar(`src/lib/${n.split('/').pop()}.ts`, mocks);
      throw Error(`${nome}: import sem duplo: ${n}`);
    },
  }, { filename: ficheiro });
  feitos.set(nome, modulo.exports);
  return modulo.exports;
}

const store = (inicio) => Object.assign((f) => f(s.getState()), (() => { s = createStore(inicio); return s; })());
let s;
const leitor = createStore(() => ({ current: null, queue: [], isPlaying: false, playbackConfirmed: false, positionMs: 0, durationMs: 0, playTrack: null }));
let corte = null, aoMudarDeEstado = null;
const avisos = [];
let sessao = null;
const { usePodcasts, instalarPodcasts, tocarEpisodio } = carregar('src/state/podcasts.ts', {
  '@react-native-async-storage/async-storage': { default: { getItem: async () => null, setItem: async () => {} }, __esModule: true },
  'react-native': { AppState: { addEventListener: (_, f) => { aoMudarDeEstado = f; return { remove() {} }; } } },
  zustand: { create: (f) => (f ? store(f) : store) },
  '../api/podcasts': {}, '../lib/supabase': { supabase: {} },
  './auth': { useAuth: { getState: () => ({ session: null }), subscribe: () => () => {} } },
  './player': {
    usePlayer: leitor, registarCorteDoEpisodio: (f) => { corte = f; }, registarTocarEpisodio: () => {}, registarVelocidadeDosEpisodios: () => {},
  },
  './ouvirJuntos': { useOuvirJuntos: { getState: () => ({ sessao }) } },
  '../lib/aoVoltar': { aoVoltar: () => () => {} },
  '../lib/avisoDeRemocao': { avisarInfo: (t) => avisos.push(t) },
});

// O leitor: como o `passo` do state/player.ts, só 'a-tocar' confirma o som.
const faixa = (id) => ({ source: 'podcast', sourceId: id, title: id, artist: 'Slow Signals', artworkUrl: null, durationSeconds: 3600 });
const musica = { source: 'youtube', sourceId: 'm', title: 'm', artist: 'x' };
const entra = (t, fila = leitor.getState().queue) => leitor.setState({ current: t, queue: fila, positionMs: 0, durationMs: 0, isPlaying: true, playbackConfirmed: false });
const soa = (segundos) => leitor.setState({ playbackConfirmed: true, isPlaying: true, positionMs: segundos * 1000, durationMs: 3_600_000 });
const pausa = () => leitor.setState({ isPlaying: false, playbackConfirmed: false });
leitor.setState({ playTrack: async (t, fila) => entra(t, fila) });

const PODCAST = { id: '7', titulo: 'Slow Signals', capa: null };
const ep = (id) => ({ id, podcastId: '7', titulo: id, descricao: '', url: `https://a.example/${id}.mp3`, tipo: null, publicado: 1, duracaoS: 3600, capa: null });
const onde = (id) => usePodcasts.getState().posicoes[id]?.posicaoS;
function recomecar(posicoes = {}) {
  leitor.setState({ current: null, queue: [], isPlaying: false, playbackConfirmed: false, positionMs: 0 });
  usePodcasts.setState({
    feeds: { 7: { titulo: 'Slow Signals', autor: '', capa: null, feed: 'https://f', lidoEm: 1, episodios: ['a', 'b', 'c'].map(ep) } },
    posicoes: Object.fromEntries(Object.entries(posicoes).map(([id, [posicaoS, acabado = false]]) => [id, {
      episodioId: id, podcastId: '7', podcastTitulo: 'Slow Signals', titulo: id, url: `https://a.example/${id}.mp3`, capa: null, publicado: 1, duracaoS: 3600, posicaoS, acabado, atualizadoEm: 1,
    }])),
  });
}
let n = 0;
const caso = async (nome, f) => { await f(); n++; console.log(`  ok - ${nome}`); };

(async () => {
  await instalarPodcasts();

  await caso('trocar antes de o som arrancar não apaga onde o episódio ia', async () => {
    recomecar({ a: [1500] });
    await tocarEpisodio(ep('a'), PODCAST);
    assert.equal(corte(faixa('a')).inicioS, 1498);
    entra(musica, [musica]);
    assert.equal(onde('a'), 1500);
  });
  await caso('um episódio da sessão anterior, parado, também não', () => {
    recomecar({ a: [1500] });
    leitor.setState({ current: faixa('a'), queue: [faixa('a')], isPlaying: false });
    aoMudarDeEstado('background');
    assert.equal(onde('a'), 1500);
    entra(musica, [musica]);
    assert.equal(onde('a'), 1500);
  });
  await caso('o "Try again" depois de uma falha volta a esperar pelo som', async () => {
    recomecar();
    await tocarEpisodio(ep('a'), PODCAST);
    soa(1200);
    leitor.setState({ positionMs: 0, playbackConfirmed: false });
    pausa();
    entra(musica, [musica]);
    assert.equal(onde('a'), 1200);
  });
  await caso('pausar guarda logo o segundo certo', async () => {
    recomecar();
    await tocarEpisodio(ep('a'), PODCAST);
    soa(600); soa(603);
    assert.equal(onde('a'), 600);
    pausa();
    assert.equal(onde('a'), 603);
  });
  await caso('trocar a meio guarda onde ficou, mesmo em pausa', async () => {
    recomecar();
    await tocarEpisodio(ep('a'), PODCAST);
    soa(900); soa(904); pausa();
    entra(musica, [musica]);
    assert.equal(onde('a'), 904);
  });
  await caso('da fila: fica registado, retoma onde ia, e guarda onde ficou', () => {
    recomecar({ b: [1500] });
    entra(musica, [musica, faixa('b'), faixa('c')]);
    assert.equal(onde('c'), 0);
    assert.equal(usePodcasts.getState().posicoes.c.url, 'https://a.example/c.mp3');
    // Ainda na fila, já se sabe de onde retoma (o motor pergunta antes).
    assert.equal(corte(faixa('b')).inicioS, 1498);
    assert.equal(corte(faixa('c')), null);
    entra(faixa('b')); assert.equal(onde('b'), 1500); assert.equal(corte(faixa('b')).inicioS, 1498);
    soa(1498); soa(1700);
    entra(faixa('c')); assert.equal(onde('b'), 1700);
    soa(0); soa(42);
    entra(musica); assert.equal(onde('c'), 42);
  });
  await caso('da fila: um já ouvido recomeça do início, só quando chega a vez dele', () => {
    recomecar({ b: [3600, true] });
    entra(musica, [musica, faixa('b')]);
    assert.equal(usePodcasts.getState().posicoes.b.acabado, true);
    entra(faixa('b'));
    assert.deepEqual([onde('b'), usePodcasts.getState().posicoes.b.acabado, corte(faixa('b'))], [0, false, null]);
  });
  await caso('na Jam um episódio não toca, e diz porquê', async () => {
    recomecar(); sessao = { id: 'jam' };
    await tocarEpisodio(ep('a'), PODCAST);
    assert.equal(leitor.getState().current, null);
    assert.deepEqual(avisos, ["Podcasts can't play in a Jam."]);
    sessao = null;
  });
  console.log(`\n${n} casos, tudo bem`);
})().catch((e) => { console.error(e); process.exit(1); });
