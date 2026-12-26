// O que enche o maior buraco do JavaScript ao abrir o leitor (26/12, a A3).
// Corre o ReactFabric de produção da app com o `state/medicaoDaAbertura.ts` a sério: um desenho e um
// efeito de duração conhecida têm de sair cada um no seu nome, e a medição tem de largar o React no fim.
process.env.NODE_ENV = 'production';
const assert = require('node:assert/strict'), M = require('node:module'), path = require('node:path'), fs = require('node:fs');
const raiz = path.join(__dirname, '..'), req = M.createRequire(path.join(raiz, 'package.json')), ts = req('typescript');
globalThis.nativeFabricUIManager = {
  unstable_DefaultEventPriority: 32, unstable_DiscreteEventPriority: 2, unstable_ContinuousEventPriority: 8, unstable_IdleEventPriority: 268435456,
  unstable_getCurrentEventPriority: () => 32, registerEventHandler() {}, createNode: () => ({}), cloneNodeWithNewProps: n => ({ ...n }),
  cloneNodeWithNewChildren: n => ({ ...n }), cloneNodeWithNewChildrenAndProps: n => ({ ...n }), createChildSet: () => [], appendChild() {},
  appendChildToSet: (s, c) => { s.push(c); }, completeRoot() {},
};
globalThis.requestAnimationFrame = f => setTimeout(f, 8);
globalThis.cancelAnimationFrame = clearTimeout;
let lixo = 1; // o Hermes dá segundos
globalThis.HermesInternal = { getInstrumentedStats: () => ({ js_gcTime: lixo }) };
const original = M._load;
M._load = function (id, ...a) {
  if (id.includes('ReactPrivate/')) return {
    ReactNativeViewConfigRegistry: { get: () => ({ uiViewClassName: 'V', validAttributes: {}, bubblingEventTypes: {}, directEventTypes: {} }), customBubblingEventTypes: {}, customDirectEventTypes: {} },
    createAttributePayload: () => null, diffAttributePayloads: () => null, createPublicInstance: () => ({}), createPublicTextInstance: () => ({}),
    createPublicRootInstance: () => ({}), RawEventEmitter: { emit() {} }, ReactFiberErrorDialog: { showErrorDialog() {} },
  };
  return original.call(this, id, ...a);
};
const linhas = [], eventos = [], feitos = {};
const duplos = {
  '../../modules/duotone-diagnostico': { medirFotogramas: () => false, lerFotogramas: () => null },
  '../lib/playbackDiagnostics': { registarNaAbertura: l => linhas.push(l) },
  '../lib/eventos': { registar: (n, d) => eventos.push(d) },
};
function carregar(f) {
  if (feitos[f]) return feitos[f].exports;
  const m = feitos[f] = { exports: {} };
  const js = ts.transpileModule(fs.readFileSync(path.join(raiz, f), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('module', 'exports', 'require', js)(m, m.exports, id => duplos[id] ?? carregar(path.posix.join(path.posix.dirname(f), id) + '.ts'));
  return m.exports;
}
// Como na app: o gancho antes de o React carregar.
const trabalha = carregar('src/lib/quemTrabalha.ts');
assert.equal(trabalha.instalarContadorDoReact(), true);
const React = req('react'), Fabric = req('react-native/Libraries/Renderer/implementations/ReactFabric-prod.js'), { create } = req('zustand');
const medir = carregar('src/state/medicaoDaAbertura.ts');

const ocupar = ms => { const t = performance.now(); while (performance.now() - t < ms); };
const loja = create(() => ({ current: 'velha', eco: 0 }));
let DESENHO = 0, EFEITO = 0, eco = false, bater, porNome;
function Leitor() {
  const atual = loja(s => s.current); loja(s => s.eco);
  if (atual !== 'velha') ocupar(DESENHO);
  React.useLayoutEffect(() => { medir.marcarNaAbertura('faixa'); }, [atual]);
  React.useEffect(() => { if (atual === 'velha') return; ocupar(EFEITO); if (eco) loja.setState({ eco: Math.random() }); }, [atual]);
  return React.createElement('V', { atual });
}
// Um desenho sem efeitos nenhuns (longos: a medição fica com o maior buraco, e uma paragem da máquina do CI, de 47 ms, ganhava a desenhos de 25), e um com um efeito que muda a store (prioridade normal, como um `setState` solto).
function SemEfeitos() { const [n, por] = React.useState(0); bater = () => por(x => x + 1); if (n) ocupar(90); return React.createElement('V', { n }); }
function ComEco() {
  const [n, por] = React.useState(0); porNome = por; const e = loja(s => s.eco); if (e) ocupar(30);
  React.useEffect(() => { if (n) { ocupar(60); loja.setState({ eco: 1 }); } }, [n]);
  return React.createElement('V', { n, e });
}
const dormir = ms => new Promise(r => setTimeout(r, ms));
async function abrir(desenho, efeito, comEco = false) {
  loja.setState({ current: 'velha' }); await dormir(30);
  DESENHO = desenho; EFEITO = efeito; eco = comEco; linhas.length = 0; eventos.length = 0;
  medir.comecarMedicaoDaAbertura('toque'); await dormir(40);
  loja.setState({ current: 'nova' }); lixo += 0.02;
  // O som só conta depois de a música entrar no ecrã, como na app.
  await dormir(400); medir.marcarNaAbertura('som'); await dormir(1000);
  assert.equal(linhas.length, 1, 'uma linha por abertura');
  return linhas[0];
}
let falhas = 0;
async function caso(nome, f) { try { await f(); console.log('  ok - ' + nome); } catch (e) { falhas++; console.log('  FALHOU - ' + nome + ': ' + e.message); } }
const de = (l, o) => Number((new RegExp(`[\\[ ]${o.replace('+', '\\+')} (\\d+)`).exec(l) ?? [])[1] ?? NaN);

(async () => {
  Fabric.render(React.createElement(Leitor), 1, null, true); await dormir(30);
  loja.subscribe((s, p) => { if (s.current !== p.current) medir.marcarALojaNaAbertura(); });
  await caso('o lixo é só o da janela, e o evento leva os passos', async () => {
    const l = await abrir(60, 60); assert.match(l, /GC 20 ms/);
    assert.ok(eventos.every(d => typeof d.js_passos === 'string' && d.js_lixo_ms === 20)); assert.ok(eventos.length);
  });
  await caso('o desenho pesado sai na faixa, e o efeito leve não', async () => {
    const l = await abrir(120, 0);
    assert.ok(de(l, 'faixa') >= 115 && de(l, 'faixa') < 200, l); assert.ok(!(de(l, 'efeitos') > 40), l);
  });
  await caso('o efeito pesado sai nos efeitos, e o desenho leve não', async () => {
    const l = await abrir(0, 120);
    assert.ok(de(l, 'efeitos') >= 115 && de(l, 'efeitos') < 200, l); assert.ok(!(de(l, 'faixa') > 40), l);
  });
  await caso('um set dentro do efeito da música nova: o desenho dele sai à parte, com o nome de quem', async () => {
    const l = await abrir(30, 60, true);
    assert.ok(de(l, 'faixa') >= 28 && de(l, 'efeitos') >= 58, l); assert.match(l, /desenho \d+ \(Leitor\)/);
  });
  const seguir = async fazer => {
    linhas.length = 0; medir.comecarMedicaoDaAbertura('toque'); await dormir(40); medir.marcarNaAbertura('faixa');
    await fazer(); await dormir(400); medir.marcarNaAbertura('som'); await dormir(1000); return linhas[0];
  };
  await caso('dois desenhos seguidos sem efeitos não falam de efeitos', async () => {
    Fabric.render(React.createElement(SemEfeitos), 1, null, true); await dormir(30);
    const l = await seguir(() => { bater(); setTimeout(() => bater(), 0); });
    assert.match(l, /desenho \d+/); assert.doesNotMatch(l, /efeitos/, l);
  });
  await caso('os que não se separam dizem-no', async () => {
    loja.setState({ eco: 0 }); Fabric.render(React.createElement(ComEco), 1, null, true); await dormir(30);
    const l = await seguir(() => porNome(1)); assert.ok(de(l, 'efeitos+desenho') >= 85, l);
  });
  Fabric.render(React.createElement(Leitor), 1, null, true); loja.setState({ eco: 0 }); await dormir(30);
  await caso('no fim larga o React: um desenho depois não marca nada', async () => {
    const antes = trabalha.ouvirDesenhos.length; assert.equal(antes, 1);
    loja.setState({ current: 'outra' }); await dormir(60); assert.equal(linhas.length, 1);
    assert.match(fs.readFileSync(path.join(raiz, 'src/state/medicaoDaAbertura.ts'), 'utf8'), /e\.passosFechados = true;\s+ouvirDesenhos\(null\);/);
  });
  if (falhas) { console.log(falhas + ' caso(s) falharam.'); process.exit(1); }
  console.log('Os passos da abertura saem cada um no seu nome.'); process.exit(0);
})();
