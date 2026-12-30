/**
 * A ordem "Custom" das Liked Songs (30/12): lib/ordemPropria.ts e state/ordemDasGostadas.ts.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-ordem-propria.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import * as ordemPropria from '../src/lib/ordemPropria.ts';
import { menuDaFaixa, MOTIVOS } from '../src/lib/menuDaFaixa.ts';

const ts = createRequire(import.meta.url)('typescript');
const { chaveDaOrdem, chavesComNoTopo, porOrdemPropria } = ordemPropria;
let falhas = 0;
async function caso(nome: string, fn: () => void | Promise<void>) {
  try { await fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const m = (id: string) => ({ source: 'youtube', sourceId: id });
const ids = (l: { sourceId: string }[]) => l.map((t) => t.sourceId).join('');
const k = (s: string) => [...s].map((c) => `youtube:${c}`);

console.log('as contas');
await caso('sem ordem é a do Recent', () => {
  assert.equal(ids(porOrdemPropria([m('a'), m('b')], null)), 'ab');
  assert.equal(ids(porOrdemPropria([m('a'), m('b')], [])), 'ab');
});
await caso('as novas vão para o topo, as mais recentes primeiro', () => {
  assert.equal(ids(porOrdemPropria(['n', 'o', 'a', 'b', 'c'].map(m), k('cab'))), 'nocab');
});
await caso('tirar uma não mexe nas outras, e o Undo devolve-a ao lugar', () => {
  assert.equal(ids(porOrdemPropria([m('a'), m('c')], k('cba'))), 'ca');
  assert.equal(ids(porOrdemPropria([m('a'), m('b'), m('c')], k('cba'))), 'cba');
});
await caso('pôr no topo leva-a para cima das novas também', () => {
  const l = porOrdemPropria(['n', 'a', 'b'].map(m), k('ab'));
  assert.deepEqual(chavesComNoTopo(l, m('b')), k('bna'));
  assert.equal(chaveDaOrdem({ source: 'local', sourceId: 'x' }), 'local:x');
});
await caso('milhares numa passagem só', () => {
  const l = Array.from({ length: 20000 }, (_, i) => m(String(i)));
  const antes = performance.now();
  assert.equal(porOrdemPropria(l, l.map(chaveDaOrdem).reverse())[0].sourceId, '19999');
  assert.ok(performance.now() - antes < 1000);
});

console.log('\na loja');
function montar(servidor: any, disco: Record<string, string> = {}) {
  const criar = (f: any) => { let s = f(); const h: any = () => s; h.getState = () => s; h.setState = (p: any) => { s = { ...s, ...(typeof p === 'function' ? p(s) : p) }; }; return h; };
  const rede = { offline: false };
  const duplos: Record<string, any> = {
    '@react-native-async-storage/async-storage': { default: { getItem: async (c: string) => disco[c] ?? null, setItem: async (c: string, v: string) => { disco[c] = v; } } },
    zustand: { create: criar }, '../api/ordemDasGostadas': servidor, '../lib/idDaConta': { idDaConta: async () => 'eu' },
    '../lib/ordemPropria': ordemPropria, '../lib/prefs': { getOrdemDasGostadas: async () => 'custom' },
    './connectivity': { useConnectivity: { getState: () => rede } },
  };
  const js = ts.transpileModule(ler('src/state/ordemDasGostadas.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const mod = { exports: {} as any };
  vm.runInNewContext(js, { module: mod, exports: mod.exports, console, Date, JSON, Promise,
    require: (n: string) => { if (!(n in duplos)) throw new Error(`sem duplo: ${n}`); return n.startsWith('@') ? { __esModule: true, ...duplos[n] } : duplos[n]; } });
  return { ...mod.exports, estado: () => mod.exports.useOrdemDasGostadas.getState(), disco, rede };
}
await caso('sem a tabela na base, o Custom não existe', async () => {
  const l = montar({ lerOrdemDasGostadas: async () => 'sem-tabela' });
  await l.carregarOrdemDasGostadas({ emUso: false });
  assert.equal(l.estado().disponivel, false);
});
await caso('lê uma vez por prazo, com a data que já tem', async () => {
  const pedidos: any[] = [];
  const l = montar({ lerOrdemDasGostadas: async (_: string, em: any) => { pedidos.push(em); return pedidos.length === 1 ? { chaves: ['youtube:a'], em: 'd1' } : null; } });
  await l.carregarOrdemDasGostadas({ emUso: true });
  await l.carregarOrdemDasGostadas({ emUso: true });
  assert.deepEqual(pedidos, [null]);
  await l.carregarOrdemDasGostadas({ emUso: true, forcar: true });
  assert.deepEqual(pedidos, [null, 'd1']);
  assert.equal(l.estado().chaves.join(), 'youtube:a', 'vazio quer dizer igual, e não sem ordem');
});
await caso('várias arrumações seguidas: muda já, e só a última segue', async () => {
  const idas: string[] = [];
  let soltar = () => {};
  const l = montar({
    lerOrdemDasGostadas: async () => null,
    guardarOrdemDasGostadas: async (_: string, c: string[]) => { idas.push(c.join('')); if (idas.length === 1) await new Promise<void>((r) => { soltar = r; }); return `d${idas.length}`; },
  });
  await l.carregarOrdemDasGostadas({ emUso: true });
  const a = l.arrumarGostadas(['1']);
  await new Promise((r) => setTimeout(r, 0));
  const b = l.arrumarGostadas(['2']); const c = l.arrumarGostadas(['3']);
  assert.equal(l.estado().chaves.join(), '3');
  soltar(); await Promise.all([a, b, c]);
  assert.deepEqual(idas, ['1', '3']);
  assert.equal(l.estado().chaves.join(), '3'); assert.equal(l.estado().em, 'd2');
  assert.equal(JSON.parse(l.disco['ordem-das-gostadas:v1:eu']).em, 'd2');
});
await caso('falhou: volta à última confirmada e avisa', async () => {
  let falha = false;
  const l = montar({ lerOrdemDasGostadas: async () => null, guardarOrdemDasGostadas: async () => { if (falha) throw new Error('rede'); return 'd1'; } });
  await l.carregarOrdemDasGostadas({ emUso: true });
  await l.arrumarGostadas(['a', 'b']);
  falha = true;
  await assert.rejects(l.arrumarGostadas(['b', 'a']), /rede/);
  assert.equal(l.estado().chaves.join(''), 'ab');
});
await caso('uma leitura pedida antes de arrumar não desfaz a arrumação', async () => {
  let responder = (_: any) => {};
  let n = 0;
  const l = montar({ lerOrdemDasGostadas: () => (n++ ? new Promise((r) => { responder = r; }) : Promise.resolve(null)), guardarOrdemDasGostadas: async () => 'd2' });
  await l.carregarOrdemDasGostadas({ emUso: true });
  const leitura = l.carregarOrdemDasGostadas({ emUso: true, forcar: true });
  await new Promise((r) => setTimeout(r, 0));
  await l.arrumarGostadas(['nova']);
  responder({ chaves: ['velha'], em: 'd1' }); await leitura;
  assert.equal(l.estado().chaves.join(), 'nova');
});
await caso('sem rede abre a do aparelho, e o Play da lateral segue-a', async () => {
  const l = montar({ lerOrdemDasGostadas: async () => { throw new Error('não se pede'); } },
    { 'ordem-das-gostadas:v1:eu': JSON.stringify({ chaves: k('ba'), em: 'd', disponivel: true }) });
  l.rede.offline = true;
  assert.equal(ids(await l.gostadasPelaOrdemPropria([m('a'), m('b')])), 'ba');
});

console.log('\nos menus e os ecrãs');
await caso('"Move to top" só nas Liked Songs em Custom, e sem rede diz porquê', () => {
  const base = { plataforma: 'ios', onde: 'lista', semRede: false, tocaSemRede: true, guardada: true, podeDescarregar: true, download: 'nenhum', temArtista: true } as const;
  assert.ok(!menuDaFaixa(base).some((a) => a.id === 'por-no-topo'));
  assert.equal(menuDaFaixa({ ...base, arrumar: true }).find((a) => a.id === 'por-no-topo')?.rotulo, 'Move to top');
  assert.equal(menuDaFaixa({ ...base, arrumar: true, semRede: true }).find((a) => a.id === 'por-no-topo')?.indisponivel, MOTIVOS.semRede);
  assert.ok(!menuDaFaixa({ ...base, arrumar: true, onde: 'fila' }).some((a) => a.id === 'por-no-topo'));
});
await caso('não se arruma sem rede nem a pesquisar, nas duas', () => {
  assert.match(ler('src/desktop/paginas/BibliotecaPages.web.tsx'), /const podeArrumar = ordem === 'custom' && !semRede && !query\.trim\(\);/);
  const s = ler('src/screens/SongsScreen.tsx');
  assert.match(s, /const podeArrumar = sortBy === 'custom' && !selectMode && !searchQuery\.trim\(\)/);
  assert.match(s, /<BotaoDeArrumar visivel=\{podeArrumar\} desligado=\{offline\}/);
});
if (falhas) process.exit(1);
console.log('Ordem Custom das Liked Songs: tudo certo.');
