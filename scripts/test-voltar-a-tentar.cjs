/**
 * O que falha calado volta a tentar-se (24/12): a mesma família de erros do Smart
 * shuffle, nas outras áreas. Uma falha de rede não é uma resposta vazia, e uma leitura
 * que não correu ao abrir tem de correr quando a rede volta.
 *
 * Correr: node scripts/test-voltar-a-tentar.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { createStore } = require('zustand/vanilla');

const raiz = path.join(__dirname, '..');
/** Carrega um módulo com duplos estritos: um import que não esteja aqui parte o teste. */
function carregar(ficheiro, mocks, extra = {}) {
  const js = ts.transpileModule(fs.readFileSync(path.join(raiz, ficheiro), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const modulo = { exports: {} };
  vm.runInNewContext(js, {
    module: modulo, exports: modulo.exports, console, Date, Promise, Map, Set, setTimeout, clearTimeout, JSON, Array, Error,
    require: (n) => { if (n in mocks) return mocks[n]; throw Error(`${ficheiro}: import sem duplo: ${n}`); }, ...extra,
  }, { filename: ficheiro });
  return modulo.exports;
}
const loja = (inicio) => { const s = createStore(inicio); return Object.assign((f) => (f ? f(s.getState()) : s.getState()), s); };
const zustand = { create: (f) => (f ? loja(f) : loja) };
const adiada = () => { let soltar, falhar; const p = new Promise((r, x) => { soltar = r; falhar = x; }); return { p, soltar, falhar }; };
const passo = () => new Promise((r) => setImmediate(r));
const faixa = (id) => ({ source: 'youtube', sourceId: id, title: id, artist: 'X', album: null, artworkUrl: null, durationSeconds: 60 });

const casos = [];
const caso = (nome, f) => casos.push([nome, f]);

caso('volta a tentar com a rede de volta e ao regressar à app, sem repetir em rajada', () => {
  const rede = loja(() => ({ offline: true }));
  let mudou = null; let agora = 1_000_000;
  const { aoVoltar } = carregar('src/lib/aoVoltar.ts', {
    'react-native': { Platform: { OS: 'ios' } }, '../state/connectivity': { useConnectivity: rede },
    './appVisibility': { ouvirVisibilidade: (f) => { mudou = f; return () => { mudou = null; }; } },
  }, { Date: { now: () => agora } });
  let vezes = 0;
  const largar = aoVoltar(() => { vezes++; }, 60_000);
  mudou(true); assert.equal(vezes, 0, 'sem rede não se tenta');
  rede.setState({ offline: false }); assert.equal(vezes, 1);
  mudou(false); mudou(true); assert.equal(vezes, 1, 'dentro do mínimo não repete');
  agora += 61_000; mudou(true); assert.equal(vezes, 2);
  largar(); assert.equal(mudou, null);
  rede.setState({ offline: true }); rede.setState({ offline: false }); assert.equal(vezes, 2, 'largado, não corre');
});

caso('um coração aceso durante a leitura das guardadas não se apaga', async () => {
  let leitura = adiada();
  const { useSaved } = carregar('src/state/saved.ts', {
    zustand, '../api/library': { getLibraryKeys: () => leitura.p },
    '../lib/cacheDaBiblioteca': { ajustarGostada() {}, esquecerBiblioteca() {} },
  });
  const s = () => useSaved.getState();
  const a = s().refresh();
  s().markSaved(faixa('nova'), true);
  s().markSaved(faixa('tirada'), false);
  leitura.soltar(new Set(['youtube:velha', 'youtube:tirada']));
  await a;
  assert.deepEqual([...s().keys].sort(), ['youtube:nova', 'youtube:velha']);
  leitura = adiada(); const b = s().refresh(); leitura.falhar(new Error('rede')); await b;
  assert.equal(s().keys.size, 2, 'uma leitura falhada não mexe em nada');
});

function lojaDasPlaylists(ler) {
  return carregar('src/state/playlists.ts', {
    zustand, '@react-native-async-storage/async-storage': { __esModule: true, default: { getItem: async () => null, setItem: async () => {} } },
    '../api/playlists': { lerListaDePlaylists: ler }, './auth': { useAuth: loja(() => ({ session: { user: { id: 'eu' } } })) },
    './connectivity': { useConnectivity: loja(() => ({ offline: false })) },
  }).usePlaylists;
}
const lida = (...ids) => ({ conta: 'eu', completa: true, playlists: ids.map((id) => ({ id })) });

caso('uma playlist criada durante uma leitura aparece logo', async () => {
  const leituras = [];
  const uso = lojaDasPlaylists(() => { const x = adiada(); leituras.push(x); return x.p; });
  const primeira = uso.getState().carregar();
  await passo();
  const x = uso.getState().carregar(true), y = uso.getState().carregar(true);
  leituras[0].soltar(lida('a'));
  await primeira; await passo(); await passo();
  assert.equal(leituras.length, 2, 'lê outra vez, uma só por dois pedidos');
  leituras[1].soltar(lida('a', 'nova'));
  await Promise.all([x, y]);
  assert.deepEqual(uso.getState().items.map((p) => p.id), ['a', 'nova']);
  const z = uso.getState().carregar(true);
  await passo(); assert.equal(leituras.length, 3, 'e a seguinte volta a ler');
  leituras[2].soltar(lida('a')); await z;
});

function descargas({ estado, emDisco = new Set(), pedir }) {
  const pedidos = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((id, i) => [id, { pedidoEm: 100 - i, faixa: faixa(id) }]));
  const explicitos = carregar('src/lib/downloadsExplicitos.ts', {});
  return carregar('src/state/retomarDownloads.ts', {
    '../lib/downloadsExplicitos': explicitos, './connectivity': { useConnectivity: estado },
    '../lib/downloadsFixados': { temPedido: (id) => id in pedidos, useDownloadsFixados: loja(() => ({ carregado: 'ok', registo: { pedidos, migracao: null } })) },
    '../lib/descarregarFaixa': {
      podeDescarregar: () => true, situacaoDoDownloadDe: (t) => (emDisco.has(t.sourceId) ? 'descarregada' : 'em-falta'),
      pedirDownload: (t) => pedir(t.sourceId, pedidos),
    },
  });
}

caso('os downloads a meio retomam-se em Wi-Fi, um de cada vez', async () => {
  const estado = loja(() => ({ offline: false, dadosMoveis: true }));
  const emDisco = new Set(['b']); const feitos = []; let aoMesmoTempo = 0;
  const m = descargas({ estado, emDisco, pedir: async (id, pedidos) => {
    assert.equal(++aoMesmoTempo, 1); feitos.push(id); await passo(); aoMesmoTempo--; emDisco.add(id);
    if (id === 'c') delete pedidos.d; // tirado a meio
  } });
  await m.retomarDownloads(); assert.deepEqual(feitos, [], 'em dados móveis espera');
  estado.setState({ dadosMoveis: false });
  await Promise.all([m.retomarDownloads(), m.retomarDownloads()]);
  assert.deepEqual(feitos, ['a', 'c', 'e'], 'o que se tirou entretanto não volta');
});

caso('um download que nunca dá não se pede para sempre', async () => {
  const feitos = [];
  const m = descargas({ estado: loja(() => ({ offline: false, dadosMoveis: false })), pedir: async (id) => { feitos.push(id); } });
  for (let i = 0; i < 8; i++) await m.retomarDownloads();
  assert.ok(feitos.length <= 10, `duas vezes por música no máximo (${feitos.length})`);
  assert.deepEqual(feitos.slice(0, 3), ['a', 'b', 'c'], 'e pára às três seguidas');
});

caso('uma falha a adicionar não deixa a playlist importada vazia', async () => {
  const semEspera = { setTimeout: (f) => setImmediate(f) };
  const { importarLeitura } = carregar('src/lib/importacaoPorLink.ts', {}, semEspera);
  const leitura = { origem: 'youtube', nome: 'P', capa: null, faixas: [faixa('a')], total: 1, cortada: false, limite: null };
  let criadas = 0, vezes = 0;
  const deps = { resolver: async () => [], criarPlaylist: async () => { criadas++; return { id: 'p' }; }, adicionar: async () => { if (++vezes < 3) throw new Error('rede'); } };
  const r = await importarLeitura(leitura, 'playlist', deps, () => {});
  assert.deepEqual([r.playlistId, criadas, vezes], ['p', 1, 3]);
  await assert.rejects(importarLeitura(leitura, 'playlist', { ...deps, adicionar: async () => { throw new Error('rede'); } }, () => {}), 'e diz que falhou quando falha mesmo');
});

caso('uma Daily mix curta não fica o dia inteiro', () => {
  const m = carregar('src/lib/misturaDoDia.ts', new Proxy({}, { has: () => true, get: () => ({}) }));
  const guardada = (n, em) => ({ dia: 5, em, faixas: Array.from({ length: n }, (_, i) => faixa(String(i))) });
  const agora = 10 * 3_600_000;
  assert.equal(m.misturaGuardada(guardada(4, agora - 60_000), 5, agora).length, 4);
  assert.equal(m.misturaGuardada(guardada(4, agora - 2 * 3_600_000), 5, agora), null);
  assert.equal(m.misturaGuardada(guardada(30, agora - 9 * 3_600_000), 5, agora).length, 30);
  assert.equal(m.misturaGuardada(guardada(30, agora), 4, agora), null);
});

function lojaDaMistura(responder) {
  const dia = { valor: 7 };
  const { useMisturaDoDia } = carregar('src/state/misturaDoDia.ts', {
    zustand, '@react-native-async-storage/async-storage': { __esModule: true, default: { getItem: async () => null, setItem: async () => {} } },
    '../api/library': {}, '../lib/cacheDaBiblioteca': { lerFaixas: async () => [] }, '../lib/descarregarFaixa': { guardarEmSegundoPlano: async () => 0 },
    '../api/descoberta': { misturaDoDia: responder, modosGuardados: () => [] }, '../lib/idDaConta': { idDaConta: async () => 'eu' },
    '../lib/misturaDoDia': { diaDe: () => dia.valor, MUSICAS_DA_MISTURA: 30, MISTURA_CURTA: 10, REFAZER_A_CURTA_MS: 3_600_000 },
    './versoesClean': { filtroDeExplicitas: async () => (l) => l },
  });
  return { uso: useMisturaDoDia, dia };
}
caso('um arranque sem rede não gasta a Daily mix do dia', async () => {
  let resposta = { faixas: [], modos: [] }, vezes = 0;
  const { uso, dia } = lojaDaMistura(async () => { vezes++; return resposta; });
  await uso.getState().carregar();
  assert.equal(uso.getState().dia, null);
  resposta = { faixas: Array.from({ length: 30 }, (_, i) => faixa(`m${i}`)), modos: [] };
  await uso.getState().carregar();
  assert.equal(uso.getState().faixas.length, 30, 'a rede voltou: há mix');
  await uso.getState().carregar(); assert.equal(vezes, 2, 'a de hoje não vai à rede');
  dia.valor = 8;
  await uso.getState().carregar(); assert.equal(vezes, 3, 'noutro dia, outra mix');
});

caso('o catálogo em baixo não dá uma música por inexistente para toda a gente', async () => {
  let responde = false; const marcadas = [];
  const catalogo = carregar('src/state/catalogoDeFaixas.ts', {
    react: { useEffect() {}, useMemo: (f) => f() }, zustand,
    '../api/catalogo': { CATALOGO_SEM_RESPOSTA: 'x', idDoArtistaResolvido: async () => null, resolverFaixa: async () => { if (!responde) throw new Error('x'); return null; } },
    '../api/catalogoDeFaixas': {
      chaveDoCatalogo: (s, id) => `${s}:${id}`, lerCatalogoDeFaixas: async () => new Map(), guardarNoCatalogo: async () => {},
      marcarSemEdicao: async (c) => { marcadas.push(c.sourceId); }, completarArtistaNoCatalogo() {}, marcarSemArtistaNoCatalogo() {},
    },
    '../lib/artistName': { displayArtist: (t) => t.artist, chaveDeArtista: (n) => n, nomesDeConfianca: () => new Set(), tituloDaFaixa: (t) => t.title, nomeDeFonteFiavel: () => null },
    '../lib/catalogoDaFaixa': {},
  });
  const seis = ['a', 'b', 'c', 'd', 'e', 'f'].map(faixa);
  await catalogo.garantirCatalogo(seis);
  assert.deepEqual(marcadas, [], 'sem resposta, nada se grava');
  await assert.rejects(catalogo.varrerCatalogo(seis, () => {}), 'e a identificação diz que não acabou');
  responde = true;
  await catalogo.garantirCatalogo(seis);
  assert.deepEqual(marcadas, ['a', 'b', 'c', 'd', 'e', 'f'], 'quando responde, volta a perguntar por elas');
  const api = fs.readFileSync(path.join(raiz, 'src/api/catalogo.ts'), 'utf8');
  assert.match(api, /if \(!r\) throw new Error\(CATALOGO_SEM_RESPOSTA\);/);
});

caso('ligado: quem falhava calado passa pelo aoVoltar', () => {
  const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8').replace(/\r\n/g, '\n');
  for (const f of ['src/hooks/useAquecerSeccoes.ts', 'src/state/gostadasNoAparelho.ts', 'src/state/podcasts.ts', 'src/lib/prefsSync.ts', 'src/hooks/useMusicSearch.ts']) {
    assert.match(ler(f), /aoVoltar\(/, f);
  }
  assert.match(ler('src/state/podcasts.ts'), /if \(s\.error \|\| e\.error\) throw/, 'um erro do Supabase não é "sem podcasts"');
  assert.match(ler('src/lib/sessionSync.ts'), /if \(!rows\) \{[^\n]*return; \}/, 'uma leitura falhada não apaga a oferta do outro aparelho');
  assert.match(ler('src/state/recomendacoes.ts'), /cargaIncompleta \|\| diaDaCarga !== diaDe\(\)/);
  assert.match(ler('src/state/social.ts'), /if \(inteira && friendships\.status === 'rejected'\) inboxInteiraPedida = true;/);
});

(async () => {
  let falhas = 0;
  for (const [nome, f] of casos) {
    try { await f(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}\n    ${e.stack}`); }
  }
  if (falhas) { console.log(`\n${falhas} caso(s) falharam.`); process.exit(1); }
  console.log('\nVoltar a tentar: tudo certo.');
})();
