// A folha do leitor chega ao ecrã antes de a música nova entrar (24/12, o relato da 9.2.2).
// Corre o ReactFabric de produção da app: prova que na mesma tarefa as duas saem juntas, e que a
// espera do `state/aberturaNoToque.ts` as separa.
process.env.NODE_ENV = 'production';
const assert = require('node:assert/strict'), M = require('node:module'), path = require('node:path'), fs = require('node:fs'), vm = require('node:vm');
const raiz = path.join(__dirname, '..'), req = M.createRequire(path.join(raiz, 'package.json'));
let falhas = 0;
globalThis.nativeFabricUIManager = {
  unstable_DefaultEventPriority: 32, unstable_DiscreteEventPriority: 2, unstable_ContinuousEventPriority: 8, unstable_IdleEventPriority: 268435456,
  unstable_getCurrentEventPriority: () => 32, registerEventHandler() {}, createNode: () => ({}), cloneNodeWithNewProps: n => ({ ...n }),
  cloneNodeWithNewChildren: n => ({ ...n }), cloneNodeWithNewChildrenAndProps: n => ({ ...n }), createChildSet: () => [], appendChild() {},
  appendChildToSet: (s, c) => { s.push(c); }, completeRoot() {},
};
const original = M._load;
M._load = function (id, ...a) {
  if (id.includes('ReactPrivate/')) return {
    ReactNativeViewConfigRegistry: { get: () => ({ uiViewClassName: 'V', validAttributes: {}, bubblingEventTypes: {}, directEventTypes: {} }), customBubblingEventTypes: {}, customDirectEventTypes: {} },
    createAttributePayload: () => null, diffAttributePayloads: () => null, createPublicInstance: () => ({}), createPublicTextInstance: () => ({}),
    createPublicRootInstance: () => ({}), RawEventEmitter: { emit() {} }, ReactFiberErrorDialog: { showErrorDialog() {} },
  };
  return original.call(this, id, ...a);
};
const React = req('react'), Fabric = req('react-native/Libraries/Renderer/implementations/ReactFabric-prod.js'), { create } = req('zustand'), ts = req('typescript');
const modulo = { exports: {} };
vm.runInThisContext(`(function(module,exports){${ts.transpileModule(fs.readFileSync(path.join(raiz, 'src/state/aberturaNoToque.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText}\n})`)(modulo, modulo.exports);
const { abrirNoToque, registarAberturaNoToque, esperarQueAFolhaArranque, folhaArrancou } = modulo.exports;

const loja = create(() => ({ current: 'velha', outra: 0 }));
let porPrevia, tarefa = 0, viu = {};
function Leitor() {
  const [previa, definir] = React.useState(null); porPrevia = definir;
  const atual = loja(s => s.current); loja(s => s.outra);
  React.useLayoutEffect(() => { if (previa) viu.folha = tarefa; }, [previa]);
  React.useLayoutEffect(() => { if (atual !== 'velha') viu.musica = tarefa; }, [atual]);
  return React.createElement('V', { previa, atual });
}
const dormir = ms => new Promise(r => setTimeout(r, ms));
async function tocar(comEspera) {
  loja.setState({ current: 'velha' }); porPrevia(null); await dormir(30);
  viu = {}; tarefa = 0;
  const relogio = setInterval(() => { tarefa++; }, 0);
  const abriu = abrirNoToque({ sourceId: 'nova' });
  const folha = comEspera && abriu ? esperarQueAFolhaArranque() : null;
  loja.setState({ outra: Math.random() });
  await (async () => { const mapa = await Promise.resolve({}); return mapa; })().catch(() => null);
  if (folha) await folha;
  loja.setState({ current: 'nova' });
  await dormir(80); clearInterval(relogio);
  return viu;
}
async function caso(nome, f) { try { await f(); console.log('  ok - ' + nome); } catch (e) { falhas++; console.log('  FALHOU - ' + nome + ': ' + e.message); } }

(async () => {
  Fabric.render(React.createElement(Leitor), 1, null, true); await dormir(30);
  // O leitor de verdade: a prévia, e as molas dois fotogramas depois de ela se ver.
  const largar = registarAberturaNoToque(f => { porPrevia(f); setTimeout(folhaArrancou, 33); return true; });
  await caso('sem a espera, a folha e a música saem na mesma tarefa (o defeito)', async () => {
    const v = await tocar(false); assert.equal(v.folha, v.musica);
  });
  await caso('com a espera, a folha vê-se antes', async () => {
    const v = await tocar(true); assert.ok(v.folha < v.musica, JSON.stringify(v));
  });
  largar();
  await caso('se a folha nunca arrancar, a música entra na mesma', async () => {
    const t0 = Date.now(); await esperarQueAFolhaArranque(); const ms = Date.now() - t0;
    assert.ok(ms >= 280 && ms < 600, ms + ' ms');
  });
  await caso('outro toque solta a espera do anterior', async () => {
    const antiga = esperarQueAFolhaArranque(); const t0 = Date.now();
    void esperarQueAFolhaArranque(); await antiga; assert.ok(Date.now() - t0 < 100); folhaArrancou();
  });
  await caso('o playTrack espera antes do set, e confirma depois que o toque ainda é este', () => {
    const s = fs.readFileSync(path.join(raiz, 'src/state/player.ts'), 'utf8').replace(/\r\n/g, '\n');
    assert.match(s, /abrirNoToque\(track\) \? esperarQueAFolhaArranque\(\) : null;/);
    assert.match(s, /if \(folha\) await folha;\n\s*if \(requestId !== playRequestId\) return;/);
  });
  if (falhas) { console.log(falhas + ' caso(s) falharam.'); process.exit(1); }
  console.log('A folha do leitor arranca antes de a música nova entrar.'); process.exit(0);
})();
