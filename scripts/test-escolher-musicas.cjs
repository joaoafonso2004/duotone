// Escolher várias músicas no iPhone (24/12, o relato de um utilizador: "the select option
// isn't working properly in liked songs"). Corre a Legend List verdadeira: uma linha à vista
// só se refaz quando muda o `extraData`.
process.env.NODE_ENV = 'production';
const assert = require('node:assert/strict'), M = require('node:module'), path = require('node:path'), fs = require('node:fs');
const raiz = path.join(__dirname, '..'), req = M.createRequire(path.join(raiz, 'package.json'));
let falhas = 0;
async function caso(nome, f) { try { await f(); console.log('  ok - ' + nome); } catch (e) { falhas++; console.log('  FALHOU - ' + nome + ': ' + e.message); } }
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
globalThis.nativeFabricUIManager = {
  unstable_DefaultEventPriority: 32, unstable_DiscreteEventPriority: 2, unstable_ContinuousEventPriority: 8, unstable_IdleEventPriority: 268435456,
  unstable_getCurrentEventPriority: () => 32, registerEventHandler() {}, createNode: () => ({}), cloneNodeWithNewProps: (n) => ({ ...n }),
  cloneNodeWithNewChildren: (n) => ({ ...n }), cloneNodeWithNewChildrenAndProps: (n) => ({ ...n }), createChildSet: () => [], appendChild() {},
  appendChildToSet: (s, c) => { s.push(c); }, completeRoot() {},
};
globalThis.requestAnimationFrame ??= (f) => setTimeout(() => f(Date.now()), 16);
globalThis.cancelAnimationFrame ??= clearTimeout;
const React = req('react');
class Valor { constructor(v) { this.v = v; } setValue(v) { this.v = v; } interpolate() { return this; } addListener() {} removeListener() {} removeAllListeners() {} }
const medida = { x: 0, y: 0, width: 390, height: 800 };
const vista = (nome) => React.forwardRef((p, ref) => {
  React.useImperativeHandle(ref, () => ({ measure: (cb) => cb(0, 0, 390, 800, 0, 0), getBoundingClientRect: () => medida, unstable_getBoundingClientRect: () => medida, scrollTo() {}, getScrollableNode: () => 1 }));
  React.useEffect(() => { p.onLayout?.({ nativeEvent: { layout: medida } }); }, []);
  return React.createElement(nome, null, p.children);
});
const RN = {
  View: vista('View'), Text: vista('Text'), ScrollView: vista('ScrollView'), RefreshControl: vista('RefreshControl'),
  Animated: { View: vista('View'), ScrollView: vista('ScrollView'), Value: Valor, event: () => () => {}, createAnimatedComponent: (c) => c, add: () => new Valor(0) },
  Platform: { OS: 'ios', select: (o) => o.ios ?? o.default }, StyleSheet: { create: (o) => o, flatten: (s) => Object.assign({}, ...[s].flat(9).filter(Boolean)), compose: (a, b) => [a, b] },
  Dimensions: { get: () => ({ width: 390, height: 800, scale: 3, fontScale: 1 }), addEventListener: () => ({ remove() {} }) }, I18nManager: { isRTL: false },
  AccessibilityInfo: { addEventListener: () => ({ remove() {} }), isScreenReaderEnabled: async () => false }, unstable_batchedUpdates: (f) => f(),
  useWindowDimensions: () => ({ width: 390, height: 800 }), PixelRatio: { get: () => 3, roundToNearestPixel: (n) => n },
};
const original = M._load;
M._load = function (id, ...a) {
  if (id === 'react-native') return RN;
  if (id.includes('ReactPrivate/')) return {
    ReactNativeViewConfigRegistry: { get: () => ({ uiViewClassName: 'V', validAttributes: {}, bubblingEventTypes: {}, directEventTypes: {} }), customBubblingEventTypes: {}, customDirectEventTypes: {} },
    createAttributePayload: () => null, diffAttributePayloads: () => null, createPublicInstance: () => ({}), createPublicTextInstance: () => ({}),
    createPublicRootInstance: () => ({}), RawEventEmitter: { emit() {} }, ReactFiberErrorDialog: { showErrorDialog() {} },
  };
  return original.call(this, id, ...a);
};
const Fabric = req('react-native/Libraries/Renderer/implementations/ReactFabric-prod.js');
// Pelo caminho do ficheiro: por nome, o Node escolhe a versão da Web.
globalThis.global ??= globalThis;
const { LegendList } = require(path.join(raiz, 'node_modules/@legendapp/list/react-native.js'));
const dados = Array.from({ length: 6 }, (_, i) => ({ id: 'm' + i }));
let raizes = 0;
async function escolherNumaLista(comExtra) {
  const linhas = {}; let escolher;
  const Linha = ({ id, estado }) => { linhas[id] = estado; return null; };
  function Ecra() {
    const [sel, set] = React.useState(null); escolher = set;
    const desenhar = React.useCallback(({ item }) => React.createElement(Linha, { id: item.id, estado: sel ? (sel.has(item.id) ? 'marcada' : 'caixa') : 'normal' }), [sel]);
    return React.createElement(LegendList, { data: dados, keyExtractor: (t) => t.id, getFixedItemSize: () => 68, estimatedItemSize: 68,
      estimatedListSize: { width: 390, height: 800 }, renderItem: desenhar, ...(comExtra ? { extraData: desenhar } : {}) });
  }
  Fabric.render(React.createElement(Ecra), 11 + 10 * raizes++, null, true); await dormir(250);
  const antes = { ...linhas };
  escolher(new Set()); await dormir(120); const aberta = { ...linhas };
  escolher(new Set(['m1'])); await dormir(120);
  return { antes, aberta, depois: { ...linhas } };
}
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8').replace(/\r\n/g, '\n');

(async () => {
  await caso('sem o extraData, as linhas à vista ficam como estavam (o defeito)', async () => {
    const r = await escolherNumaLista(false);
    assert.equal(r.antes.m0, 'normal', 'a lista desenhou as linhas');
    assert.equal(r.aberta.m0, 'normal'); assert.equal(r.depois.m1, 'normal');
  });
  await caso('com ele, aparecem as caixas e a que se toca fica marcada', async () => {
    const r = await escolherNumaLista(true);
    assert.equal(r.antes.m0, 'normal'); assert.equal(r.aberta.m0, 'caixa');
    assert.equal(r.depois.m1, 'marcada'); assert.equal(r.depois.m0, 'caixa');
  });
  await caso('os dois ecrãs passam a função das linhas, e o tipo obriga a isso', () => {
    assert.match(ler('src/components/ListaAnimada.tsx'), /\n  extraData: unknown;/);
    for (const f of ['src/screens/SongsScreen.tsx', 'src/screens/PlaylistDetailScreen.tsx']) {
      const s = ler(f);
      assert.match(s, /extraData=\{desenharLinha\}/, f); assert.match(s, /renderItem=\{desenharLinha\}/, f);
      assert.match(s, /const desenharLinha = useCallback\(/, f); assert.match(s, /<BarraDasEscolhidas /, f);
      // Fechar a folha das playlists sem escolher nenhuma não larga as marcadas.
      assert.match(s, /onDone=\{acabarDeEscolher\}/, f);
    }
  });
  await caso('tirar uma só das Liked Songs esquece a lista em memória, senão voltava', () => {
    assert.match(ler('src/screens/SongsScreen.tsx'), /const reler = \(\) => \{ esquecerBiblioteca\(\);/);
  });
  await caso('numa playlist, tirar é de quem a edita, e vai em lotes', () => {
    assert.match(ler('src/screens/PlaylistDetailScreen.tsx'), /aoTirar=\{canEdit \? /);
    assert.match(ler('src/api/playlists.ts'), /\.in\('track_id', trackIds\.slice\(i, i \+ TIRAR_DE_CADA_VEZ\)\)/);
  });
  if (falhas) { console.log(falhas + ' caso(s) falharam.'); process.exit(1); }
  console.log('Escolher músicas: as linhas à vista mudam com o toque.'); process.exit(0);
})();
