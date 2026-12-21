/**
 * O catálogo não troca o artista de uma faixa do canal do próprio artista (21/12, o
 * João, com um print do PC: a barra dizia "Duplex · Yung Wizze", com outra capa, e a
 * lista "Duplex · Isak"). A barra e o Now Playing mostram `comCatalogo(current)`, e a
 * tabela partilhada tinha para o vídeo do "Isak - Topic" a música de outro artista com
 * o mesmo nome. Ao mostrar, um achado com outro nome não serve; o resto fica igual.
 *
 * Correr: node scripts/test-catalogo-canal-oficial.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require('typescript');
const { createStore } = require('zustand/vanilla');

const carregar = (nome, mocks) => {
  const modulo = { exports: {} };
  const ficheiro = path.resolve(__dirname, '..', nome);
  const codigo = ts.transpileModule(fs.readFileSync(ficheiro, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(codigo, { module: modulo, exports: modulo.exports, console, Promise, Map, Set,
    require: (n) => { if (!(n in mocks)) throw Error(`${nome}: ${n}`); return mocks[n]; } }, { filename: ficheiro });
  return modulo.exports;
};

// As regras a sério (puras); o nome do canal como o `nomeDeFonteFiavel` o lê.
const regras = carregar('src/lib/catalogoDaFaixa.ts', {});
const chave = (n) => String(n ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const catalogo = carregar('src/state/catalogoDeFaixas.ts', {
  react: { useEffect: () => {}, useMemo: (f) => f() },
  zustand: { create: (f) => createStore(f) },
  '../api/catalogo': { resolverFaixa: async () => null, idDoArtistaResolvido: async () => null },
  '../api/catalogoDeFaixas': {
    chaveDoCatalogo: (s, id) => `${s}:${id}`,
    lerCatalogoDeFaixas: async () => new Map(), guardarNoCatalogo: async () => {}, marcarSemEdicao: async () => {},
    completarArtistaNoCatalogo: () => {}, marcarSemArtistaNoCatalogo: () => {},
  },
  '../lib/artistName': {
    displayArtist: (t) => t.artist, chaveDeArtista: chave, nomesDeConfianca: () => new Set(), tituloDaFaixa: (t) => t.title,
    nomeDeFonteFiavel: (c) => (/ - Topic$/.test(c ?? '') ? c.replace(/ - Topic$/, '') : null),
  },
  '../lib/catalogoDaFaixa': regras,
});

let falhas = 0;
const caso = (nome, fn) => {
  try { fn(); console.log(`  ok    ${nome}`); } catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${e.message}`); }
};

const achado = (artista, capa) => ({
  artista, titulo: 'Duplex', album: null, genero: 'Rap', ano: 2024, capa, prova: 'artista', artistaId: 7,
});
const guardar = (sourceId, a) => catalogo.useCatalogoDeFaixas.setState((s) => ({
  porFaixa: { ...s.porFaixa, [`youtube:${sourceId}`]: a }, versao: s.versao + 1,
}));

caso('a faixa do "Isak - Topic" não vira a de outro artista', () => {
  const duplex = { source: 'youtube', sourceId: 'dup', title: 'Duplex', artist: 'Isak - Topic', artworkUrl: 'laranja' };
  guardar('dup', achado('Yung Wizze', 'rosa'));
  const mostrada = catalogo.comCatalogo(duplex);
  assert.equal(mostrada.artist, 'Isak - Topic');
  assert.equal(mostrada.artworkUrl, 'laranja', 'nem a capa do outro');
  assert.equal(catalogo.anoDoCatalogoDe(duplex), null, 'nem o ano dele');
  assert.equal(catalogo.idDoArtistaDaFaixa(duplex), null, 'nem a página do outro artista');
});

caso('o mesmo artista do canal continua a vir do catálogo', () => {
  const duplex = { source: 'youtube', sourceId: 'dup2', title: 'Duplex', artist: 'Isak - Topic', artworkUrl: 'laranja' };
  guardar('dup2', achado('ISAK', 'quadrada'));
  const mostrada = catalogo.comCatalogo(duplex);
  assert.equal(mostrada.artist, 'ISAK');
  assert.equal(mostrada.artworkUrl, 'quadrada');
});

caso('um canal que não é do artista fica como antes (o catálogo corrige-o)', () => {
  const upload = { source: 'youtube', sourceId: 'up', title: 'Duplex', artist: 'Rap Uploads', artworkUrl: 'barras' };
  guardar('up', achado('Yung Wizze', 'quadrada'));
  assert.equal(catalogo.comCatalogo(upload).artist, 'Yung Wizze');
});

caso('a procura diz ao catálogo que o artista é o do canal', () => {
  const s = fs.readFileSync(path.resolve(__dirname, '../src/state/catalogoDeFaixas.ts'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal((s.match(/artistaOficial: !!canalOficial\(t\),/g) ?? []).length, 2, 'no garantirCatalogo e no varrerCatalogo');
});

if (falhas) {
  console.log(`\n${falhas} caso(s) falharam.`);
  process.exit(1);
}
console.log('\nTodos os casos passaram.');
