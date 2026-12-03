/**
 * O catálogo pergunta outra vez pelas faixas que o aparelho guardou sem género nem
 * ano (3/12, a story do ano sem "Top genre" nem idade musical), e nunca perde o que o
 * aparelho já sabia (`lerCatalogoDeFaixas(…, { refrescarSemGeneroEAno: true })`).
 *
 * Correr: node scripts/test-catalogo-refrescar.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require('typescript');

const carregar = (nome, mocks) => {
  const modulo = { exports: {} };
  const ficheiro = path.resolve(__dirname, '..', nome);
  const codigo = ts.transpileModule(fs.readFileSync(ficheiro, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(codigo, { module: modulo, exports: modulo.exports, console, Promise, Map, Set, setTimeout, clearTimeout,
    require: (n) => { if (!(n in mocks)) throw Error(`${nome}: ${n}`); return mocks[n]; } }, { filename: ficheiro });
  return modulo.exports;
};

const faixa = (o) => ({ artista: 'A', titulo: 'T', album: null, genero: null, ano: null, capa: null, prova: 'artista', ...o });

async function main() {
  // O aparelho: "a" sabida sem género nem ano; "b" sabida com género; "c" sem edição; "d" nunca vista.
  const noAparelho = new Map([
    ['youtube:a', faixa({ titulo: 'Alfa' })],
    ['youtube:b', faixa({ genero: 'Pop' })],
    ['youtube:c', faixa({ artista: '', titulo: '', semEdicao: true })],
  ]);
  const guardadas = [];
  // A tabela: tem "a" agora com género e ano, e "d"; não tem "e".
  const naTabela = [
    { source: 'youtube', source_id: 'a', artist: 'A', title: 'Alfa (tabela)', album: null, artwork_url: null, prova: 'artista', genero: 'Rap/Hip Hop', ano: 2019, sem_edicao: false },
    { source: 'youtube', source_id: 'd', artist: 'D', title: 'Delta', album: null, artwork_url: null, prova: 'artista', genero: null, ano: null, sem_edicao: false },
  ];
  const perguntadas = [];
  const supabase = {
    from: () => ({
      select: () => ({
        eq: () => ({
          in: async (_col, ids) => { perguntadas.push(...ids); return { data: naTabela.filter((l) => ids.includes(l.source_id)), error: null }; },
        }),
      }),
    }),
  };
  const mod = carregar('src/api/catalogoDeFaixas.ts', {
    '../lib/supabase': { supabase },
    '../lib/catalogoNoAparelho': {
      lerDoAparelho: async (chaves) => {
        const sabidas = new Map();
        const porPerguntar = [];
        for (const k of chaves) { if (noAparelho.has(k)) sabidas.set(k, noAparelho.get(k)); else porPerguntar.push(k); }
        return { sabidas, porPerguntar };
      },
      guardarRespostaNoAparelho: async (sabidas, perguntadas) => { guardadas.push({ sabidas: new Map(sabidas), perguntadas: [...perguntadas] }); },
      lembrarNoAparelho: async () => {},
    },
  });
  const chaves = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ source: 'youtube', sourceId: id }));

  // Sem a opção: como sempre, só o que o aparelho não sabe.
  await mod.lerCatalogoDeFaixas(chaves);
  assert.deepEqual(perguntadas.sort(), ['d', 'e'], 'sem a opção só vão as que o aparelho não sabe');

  // Com a opção: vai também a "a" (sem género nem ano); a "b" (com género) e a "c" (sem edição) não.
  perguntadas.length = 0; guardadas.length = 0;
  const mapa = await mod.lerCatalogoDeFaixas(chaves, { refrescarSemGeneroEAno: true });
  assert.deepEqual(perguntadas.sort(), ['a', 'd', 'e']);
  const a = mapa.get('youtube:a');
  assert.equal(a.genero, 'Rap/Hip Hop', 'a "a" ganha o género da tabela');
  assert.equal(a.ano, 2019, 'e o ano');
  assert.equal(a.titulo, 'Alfa', 'mas fica com o que o aparelho já sabia (o título)');
  assert.equal(mapa.get('youtube:b').genero, 'Pop');
  assert.ok(mapa.has('youtube:d'));
  const g = guardadas[0];
  assert.ok(g.sabidas.has('youtube:a') && g.sabidas.get('youtube:a').genero === 'Rap/Hip Hop', 'o aparelho guarda a "a" completa');
  assert.ok(g.perguntadas.includes('youtube:e'), 'a "e" (que a tabela não tem) fica como falta, como sempre');

  // Uma refrescada que a tabela não tem (ou tem sem nada) nunca passa a falta.
  naTabela.splice(0, 1);
  perguntadas.length = 0; guardadas.length = 0;
  const mapa2 = await mod.lerCatalogoDeFaixas(chaves, { refrescarSemGeneroEAno: true });
  assert.equal(mapa2.get('youtube:a').titulo, 'Alfa', 'a "a" continua a do aparelho');
  assert.ok(!guardadas[0].perguntadas.includes('youtube:a'), 'e não se grava como falta');

  console.log('Catálogo: refresca as faixas sem género nem ano, sem perder o que o aparelho sabe.');
}
main().catch((e) => { console.error(e); process.exit(1); });
