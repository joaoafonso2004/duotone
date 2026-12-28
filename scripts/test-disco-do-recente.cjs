/**
 * Um disco guardado no "Jump back in" só com o nome (antes de 28/12) abria o álbum da
 * biblioteca, vazio. `state/discoDoRecente.ts` descobre qual era pelas músicas dele.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function carregar(ficheiro, duplos) {
  const codigo = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', ficheiro), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const m = { exports: {} };
  vm.runInNewContext(codigo, {
    module: m, exports: m.exports, console, Date, Set, Map, JSON,
    require: (id) => { assert.ok(id in duplos, `Import sem duplo: ${id}`); return duplos[id]; },
  });
  return m.exports;
}

const recentes = carregar('src/lib/recentes.ts', {});
const capa = (v) => `https://i.ytimg.com/vi/${v}/hqdefault.jpg`;
const antigo = (nome, videos) => ({ chave: recentes.chaveDoRecente({ tipo: 'album', nome }), tipo: 'album', nome, capas: videos.map(capa), quando: 1 });

function montar({ lista, albuns, faixas, semRede }) {
  const pedidos = { pesquisas: 0, lidos: [], gravado: null };
  let estado = { conta: 'c1', lista };
  const { discoDoRecente } = carregar('src/state/discoDoRecente.ts', {
    '@react-native-async-storage/async-storage': { __esModule: true, default: { setItem: async (k, v) => { pedidos.gravado = [k, JSON.parse(v)]; } } },
    '../api/ytMusic': { pesquisarNoYtMusicCru: async () => { pedidos.pesquisas++; if (semRede) throw new Error('sem rede'); return albuns; } },
    '../lib/albunsDoArtista': { chaveDoTitulo: (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '') },
    '../lib/pesquisaPorTipo': { lerAlbunsDaPesquisa: (r) => r },
    '../lib/recentes': recentes,
    './acoesDoDisco': { faixasDoDisco: async (id) => { pedidos.lidos.push(id); return faixas[id].map((sourceId) => ({ sourceId })); } },
    './recentes': {
      chaveDosRecentes: (c) => `jump-back-in:v1:${c}`,
      useRecentes: { getState: () => estado, setState: (p) => { estado = { ...estado, ...p }; } },
    },
  });
  return { discoDoRecente, pedidos, estado: () => estado };
}

const disco = (id, titulo) => ({ id, titulo, tipo: 'Album', artista: 'X', ano: '2016', capa: `capa-${id}`, canais: [] });
const albuns = [disco('A1', 'Outro Nome'), disco('A2', 'The Life Of Pablo'), disco('A3', 'The Life of Pablo')];
const faixas = { A1: ['aaaaaaaaaaa'], A2: ['bbbbbbbbbbb'], A3: ['ccccccccccc', 'ddddddddddd'] };

(async () => {
  let t = montar({ lista: [antigo('The Life Of Pablo', ['ddddddddddd'])], albuns, faixas });
  assert.equal((await t.discoDoRecente('The Life Of Pablo')).id, 'A3');
  assert.deepEqual([...t.pedidos.lidos], ['A2', 'A3'], 'só os do mesmo nome');
  assert.equal(t.estado().lista.length, 1);
  assert.equal(t.estado().lista[0].id, 'A3');
  assert.deepEqual([...t.estado().lista[0].capas], ['capa-A3']);
  assert.equal(t.pedidos.gravado[0], 'jump-back-in:v1:c1');
  assert.equal(t.pedidos.gravado[1][0].id, 'A3');
  console.log('  ok - entre dois discos com o mesmo nome, o que tem a música que tocou, e fica guardado');

  t = montar({ lista: [antigo('The Life Of Pablo', ['zzzzzzzzzzz'])], albuns, faixas });
  assert.equal(await t.discoDoRecente('The Life Of Pablo'), null);
  assert.equal(t.estado().lista[0].id, undefined);
  console.log('  ok - sem certeza, nenhum: não se abre o disco de outra pessoa');

  t = montar({ lista: [], albuns, faixas });
  assert.equal(await t.discoDoRecente('The Life Of Pablo'), null);
  assert.equal(t.pedidos.pesquisas, 0);
  console.log('  ok - um álbum que não veio do Jump back in não pede nada');

  t = montar({ lista: [antigo('The Life Of Pablo', ['ddddddddddd'])], albuns, faixas, semRede: true });
  assert.equal(await t.discoDoRecente('The Life Of Pablo'), null);
  console.log('  ok - sem rede, a página diz o que dizia');
})().catch((e) => { console.error(e); process.exit(1); });
