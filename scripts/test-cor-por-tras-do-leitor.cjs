/**
 * O aquecimento do iPhone (28/12, o relatório do João na 9.6.1): cada música muda a cor da app em
 * dez passos, e tudo o que tem seda ou acento redesenhava-se dez vezes por baixo do leitor aberto,
 * com a Home inteira e a navegação atrás. O que ele tapa muda agora uma vez, com o ecrã parado.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8').replace(/\r\n/g, '\n');

const duplos = {
  '@react-native-async-storage/async-storage': { default: { getItem: async () => 'cover', setItem: async () => {} }, __esModule: true },
  // Uma capa por endereço: a letra diz a cor, e a mesma letra dá sempre a mesma.
  '../lib/celulasDaCapa': { lerCelulasDaCapa: async (uri) => [
    { a: { r: 200, g: 30, b: 40 }, b: { r: 30, g: 60, b: 210 }, c: { r: 20, g: 170, b: 80 } }[uri],
  ].flatMap((c) => Array.from({ length: 16 }, () => ({ ...c }))) },
};
const carregados = new Map();
function carregar(f) {
  if (carregados.has(f)) return carregados.get(f).exports;
  const m = { exports: {} };
  carregados.set(f, m);
  const js = ts.transpileModule(ler(f), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const req = (id) => duplos[id] ?? (id.startsWith('.') ? carregar(path.posix.join(path.posix.dirname(f), `${id}.ts`)) : require(id));
  vm.runInThisContext(`(function(exports,require,module){${js}\n})`, { filename: f })(m.exports, req, m);
  return m.exports;
}

const { useTheme } = carregar('src/state/theme.ts');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
/** Até a passagem acabar, e não um tempo fixo: a máquina do CI pára às vezes. */
const acabar = async () => { while (useTheme.getState().theme !== useTheme.getState().destino) await esperar(20); };
/** Quantas vezes se redesenha quem lê isto: um valor novo do seletor, um desenho. */
function contar(seletor) {
  let antes = seletor(useTheme.getState()), n = 0;
  const parar = useTheme.subscribe((s) => { const v = seletor(s); if (!Object.is(v, antes)) { antes = v; n++; } });
  return () => { parar(); return n; };
}

(async () => {
  await useTheme.getState().loadTheme();
  let tapado = false, porCorrer = [];
  const porCima = { tapa: () => tapado, depois: (fn) => porCorrer.push(fn) };
  const correr = () => { const f = porCorrer; porCorrer = []; f.forEach((x) => x()); };
  const s = () => useTheme.getState();

  // Fechado: a mesma cor nos dois, passo a passo, como sempre foi.
  let doLeitor = contar((x) => x.theme.color), deTras = contar((x) => x.porTras.color), pano = contar((x) => x.tecidoPorTras);
  let iguais = true;
  const parar = useTheme.subscribe((x) => { if (x.porTras !== x.theme || x.tecidoPorTras !== x.tecido) iguais = false; });
  await s().aplicarCapa('a', porCima);
  await acabar();
  parar();
  const passos = doLeitor();
  assert.ok(passos >= 8, `a passagem suave continua (${passos} passos)`);
  assert.equal(deTras(), passos);
  assert.ok(pano() >= 8);
  assert.ok(iguais, 'com o leitor fechado, a de trás é a mesma cor');

  // Aberto: a do leitor passa suave; a de trás espera pelo sossego e muda uma vez.
  tapado = true;
  doLeitor = contar((x) => x.theme.color); deTras = contar((x) => x.porTras.color); pano = contar((x) => x.tecidoPorTras);
  await s().aplicarCapa('b', porCima);
  await acabar();
  assert.notEqual(s().porTras.color, s().theme.color, 'a meio do movimento não se mexe');
  assert.equal(porCorrer.length, 1, 'um só pedido, e não um por passo');
  correr();
  assert.equal(s().porTras, s().theme);
  assert.equal(s().tecidoPorTras, s().tecido);
  assert.ok(doLeitor() >= 8);
  assert.deepEqual([deTras(), pano()], [1, 1], 'uma vez por música');

  // Dois skips seguidos: a cor que ficou para trás não pinta por cima da nova.
  await s().aplicarCapa('c', porCima);
  const velhos = porCorrer; porCorrer = [];
  await s().aplicarCapa('a', porCima);
  await acabar();
  velhos.forEach((f) => f());
  correr();
  assert.equal(s().porTras, s().destino);

  // Aberto a meio da passagem: o resto dos passos já não chega à de trás.
  tapado = false;
  await s().aplicarCapa('b', porCima);
  await esperar(100);
  tapado = true;
  deTras = contar((x) => x.porTras.color);
  await acabar();
  correr();
  assert.ok(deTras() <= 2);
  assert.equal(s().porTras, s().destino);

  // O PC não diz quem tapa: sempre suave. E sair do "follow cover" limpa as duas.
  await s().aplicarCapa('c');
  await acabar();
  assert.equal(s().porTras, s().theme);
  await s().setMode('steel');
  assert.equal(s().porTras, s().theme);
  assert.equal(s().tecidoPorTras, s().tecido);

  // Quem lê a cor viva (`theme`, `tecido`) é só o que se vê POR CIMA do leitor, ou nele.
  const POR_CIMA = {
    'AvisoDaReproducao.tsx': 'o aviso por cima do leitor', 'BarraDaSessao.tsx': 'a Jam no leitor', 'BarraDeSeguir.tsx': 'o Listen along no leitor',
    'BoasVindas.tsx': 'um ecrã inteiro por cima de tudo', 'BotaoGuardar.tsx': 'o coração, também do leitor do outro aparelho',
    'FolhaDaSessao.tsx': 'uma folha do leitor', 'FolhaDoCorte.tsx': 'uma folha do leitor', 'FolhaDoReconhecimento.tsx': 'só aberta',
    'FolhaSobreAMusica.tsx': 'uma folha do leitor', 'IndicadorDeVisibilidade.tsx': 'no topo do leitor', 'LeitorDoOutroAparelho.tsx': 'um leitor',
    'MenuFlutuante.tsx': 'os menus, também do leitor', 'ModoCarro.tsx': 'só aberto', 'NotificationBanner.tsx': 'por cima de tudo',
    'OutroAparelho.tsx': 'no leitor', 'PainelDeSaude.tsx': 'uma folha', 'PlayerRoot.tsx': 'o leitor', 'ProgressoDaImportacao.tsx': 'por cima de tudo',
    'SimboloDoShuffle.tsx': 'no leitor e na fila, e só com o Smart shuffle', 'TrackRow.tsx': 'só a linha que toca, também na fila',
  };
  const ficheiros = (d) => fs.readdirSync(path.join(raiz, d), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? ficheiros(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  const usados = new Set();
  for (const f of ['src/components', 'src/screens', 'src/navigation', 'src/hooks'].flatMap(ficheiros)) {
    if (!/\.tsx?$/.test(f) || /\.web\.tsx?$/.test(f)) continue;
    const t = ler(f);
    for (const linha of t.split('\n')) {
      if (!/useTheme\(\(?\w\)?\s*=>/.test(linha) || !/\w\.(theme|tecido)\b/.test(linha) || /expanded \? s\.destino/.test(linha)) continue;
      const nome = path.posix.basename(f);
      assert.ok(POR_CIMA[nome], `${f}: por baixo do leitor lê-se \`porTras\`/\`tecidoPorTras\` (${linha.trim()})`);
      usados.add(nome);
    }
  }
  assert.deepEqual(Object.keys(POR_CIMA).filter((n) => !usados.has(n)), [], 'exceções que já não servem');

  // A Home não se redesenha pelo catálogo sem pesquisa, nem pela cor da roda; a navegação, por cor nenhuma.
  assert.match(ler('src/hooks/useMusicSearch.ts'), /useCatalogoAssente\(query\.trim\(\)\.length >= 2\)/);
  assert.match(ler('src/hooks/useCatalogoAssente.ts'), /if \(!ativo\) return undefined;/);
  const puxar = ler('src/components/PuxarParaAtualizar.tsx');
  assert.ok(!puxar.slice(puxar.indexOf('export function usePuxarParaAtualizar'), puxar.indexOf('function RodaNaCorDoTema')).includes('useTheme('));
  const nav = ler('src/navigation/RootNavigator.tsx');
  assert.ok(!nav.includes('useTheme('));
  assert.ok(!/useSocial\(/.test(nav.slice(nav.indexOf('export function RootNavigator'))), 'um amigo que muda de música não a redesenha');
  assert.match(ler('src/state/recentes.ts'), /depoisDoMovimento\(\(\) => \{[\s\S]*useRecentes\.setState\(\{ lista: nova \}\)/);
  console.log('A cor por trás do leitor: tudo certo');
})().catch((e) => { console.error(e); process.exit(1); });
