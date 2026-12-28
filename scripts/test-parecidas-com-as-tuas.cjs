/**
 * As recomendações que partem das músicas que se ouvem e guardam agora (28/12, o João: "as
 * recomendações pouco ou nada seguem aquilo que ouço"), pelos ficheiros verdadeiros: do
 * histórico e das Liked Songs até ao New to you e às descobertas. Só a rede é um duplo.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const raiz = path.resolve(__dirname, '..');
const DIA = 86_400_000;
const faixa = (id, artista, titulo = `Song ${id}`) => ({
  source: 'youtube', sourceId: id.padEnd(11, '0'), title: titulo, artist: artista, album: null, artworkUrl: null, durationSeconds: 150,
});
const escuta = (t, dias, conta) => ({
  playedAt: new Date(Date.now() - dias * DIA).toISOString(), source: t.source, sourceId: t.sourceId, title: t.title,
  artist: t.artist, artworkUrl: null, durationSeconds: 150, artistaQueConta: conta === undefined ? t.artist : conta,
});
const vezes = (n, f) => Array.from({ length: n }, f);

function montar({ rows, gostadas, radios, offline = false }) {
  const pedidos = [];
  const recurso = [];
  const duplos = {
    '../state/connectivity': { useConnectivity: { getState: () => ({ offline }) } },
    '../state/recommendationFeedback': { feedbackReady: async () => {}, filterSuggestions: (l) => l },
    '../state/versoesClean': { filtroDeExplicitas: async () => (l) => l },
    './listeningStats': { escutasNoAparelho: async () => rows },
    './library': { getLikedSongs: async () => gostadas },
    './ytMusic': { lerRadioPeloYtMusic: async (m) => { pedidos.push(m.videoId); return radios(m.videoId); } },
    '../lib/cacheDaBiblioteca': { lerFaixas: (f) => f() },
    '../lib/pedidosAoYouTube': { emRecuo: () => false },
    './plays': { artistasParaRecomendacoes: async () => { recurso.push('plays'); return [{ name: 'Do servidor', plays: 5, artworkUrl: null }]; } },
    './perfilDeRecomendacoes': { lerPerfilDeRecomendacoes: async () => { recurso.push('perfil'); return { escutas: new Map(), externos: new Map() }; } },
  };
  const feitos = new Map();
  const carregar = (abs) => {
    if (feitos.has(abs)) return feitos.get(abs).exports;
    const m = { exports: {} };
    feitos.set(abs, m);
    const js = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const daqui = Module.createRequire(abs);
    const pedir = (nome) => {
      if (duplos[nome]) return duplos[nome];
      if (!nome.startsWith('.')) return daqui(nome);
      const alvo = path.resolve(path.dirname(abs), nome);
      const f = [alvo, `${alvo}.ts`, `${alvo}.tsx`].find((x) => fs.existsSync(x) && fs.statSync(x).isFile());
      if (!f) throw new Error(`sem ficheiro: ${nome}`);
      return carregar(f);
    };
    new Function('exports', 'require', 'module', js)(m.exports, pedir, m);
    return m.exports;
  };
  return {
    pedidos, recurso,
    ...carregar(path.join(raiz, 'src/api/parecidasComAsTuas.ts')),
    ...carregar(path.join(raiz, 'src/api/gostoDoMomento.ts')),
  };
}

const isak = faixa('isak', 'Isak');
const slowed = faixa('slowed', 'neverbadagain', 'We R Who We R (Slowed)');
const velha = faixa('velha', 'Yeat');
const gostei = faixa('gostei', 'Tonser');
const rows = [
  ...vezes(40, (_, i) => escuta(isak, i % 9)),
  // O canal de um upload não conta como artista: antes, isto não chegava à Home.
  ...vezes(12, (_, i) => escuta(slowed, i % 6, null)),
  ...vezes(300, (_, i) => escuta(velha, 90 + (i % 30))),
];
const doRadio = (id) => [
  { ...faixa(id, 'eco'), sourceId: id }, isak, velha, // a própria, uma ouvida e uma de há meses
  ...vezes(30, (_, i) => faixa(`${id.slice(0, 4)}${i}`, `Artista ${id.slice(0, 4)} ${i % 10}`)),
  faixa(`${id.slice(0, 3)}beat`, 'Produtor', 'Dark type beat'),
];

(async () => {
  const t = montar({ rows, gostadas: [gostei, slowed], radios: doRadio });

  const artistas = await t.artistasDeAgora(10);
  assert.deepEqual(artistas.map((a) => a.name), ['Isak', 'Tonser', 'Yeat'], 'quem se ouve agora, a gostada nova, e só depois as 300 de há meses');
  assert.ok(artistas[2].plays < 10, `o antigo quase não pesa (${artistas[2].plays} em 1000)`);
  assert.ok(!artistas.some((a) => a.name === 'neverbadagain'), 'o canal que o histórico recusou não vira artista por estar nas gostadas');
  const perfil = await t.perfilDoMomento();
  assert.equal(perfil.escutas.get('isak'), 1000);
  assert.deepEqual(t.recurso, [], 'sem ir ao servidor');

  const lib = [gostei, slowed];
  const r = await t.parecidasComAsTuas(lib, 20);
  assert.deepEqual([...t.pedidos].sort(), [gostei.sourceId, isak.sourceId, slowed.sourceId].sort(), 'um rádio por música, e o upload slowed também serve; a antiga não');
  assert.equal(r.length, 20);
  const ids = new Set(r.map((x) => x.sourceId));
  assert.equal(ids.size, 20, 'sem repetidas');
  for (const fora of [isak, velha, slowed, gostei]) assert.ok(!ids.has(fora.sourceId), `${fora.title} já se conhece`);
  assert.ok(!r.some((x) => /type beat/i.test(x.title)));
  const porArtista = {};
  r.forEach((x) => { porArtista[x.artist] = (porArtista[x.artist] ?? 0) + 1; });
  assert.ok(Math.max(...Object.values(porArtista)) <= 2, 'duas por artista, no máximo');
  assert.deepEqual(new Set(r.slice(0, 3).map((x) => x.sourceId.slice(0, 4))).size, 3, 'alternadas entre as músicas de partida');

  const outra = await t.parecidasComAsTuas(lib, 20, new Set(r.map((x) => `youtube:${x.sourceId}`)));
  assert.ok(outra.length > 0 && !outra.some((x) => ids.has(x.sourceId)), 'o que já se mostrou não volta');

  const semRede = montar({ rows, gostadas: [gostei], radios: doRadio, offline: true });
  assert.deepEqual(await semRede.parecidasComAsTuas(lib, 20), []);
  assert.deepEqual(semRede.pedidos, []);
  const falha = montar({ rows, gostadas: [gostei], radios: () => { throw new Error('403'); } });
  assert.deepEqual(await falha.parecidasComAsTuas(lib, 20), [], 'o YouTube a recusar não parte nada');

  const nova = montar({ rows: rows.slice(0, 10), gostadas: [], radios: doRadio });
  assert.equal(await nova.artistasDeAgora(5), null);
  assert.equal((await nova.artistasParaAHome(5))[0].name, 'Do servidor', 'uma conta nova fica com o perfil de antes');
  await nova.perfilDoMomento();
  assert.deepEqual(nova.recurso, ['plays', 'perfil']);
  console.log('parecidas com as tuas: ok');
})().catch((e) => { console.error(e); process.exit(1); });
