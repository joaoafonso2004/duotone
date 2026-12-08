// O hook real com relógio e medidas controladas. O Fabric mede a posição no
// conteúdo, sem contentOffset; o teste começa com dez músicas já fora do ecrã.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const raiz = path.resolve(__dirname, '..');
const carregar = (ficheiro, duplos, extras = {}) => {
  const module = { exports: {} };
  const codigo = ts.transpileModule(fs.readFileSync(path.join(raiz, ficheiro), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(codigo, { module, exports: module.exports, require: nome => {
    assert.ok(nome in duplos, `Import sem duplo: ${nome}`); return duplos[nome];
  }, ...extras });
  return module.exports;
};
const contas = carregar('src/lib/arrastarFila.ts', {});
function ensaio(opcoes = {}) {
  let cursor = 0, renderes = 0, segurados = 0;
  const slots = [], efeitos = [], intervalos = new Map(), scrolls = [], reordenacoes = [];
  const iguais = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const React = {
    useState(valor) { const i = cursor++; slots[i] ??= { valor }; return [slots[i].valor, v => { slots[i].valor = v; }]; },
    useRef(current) { const i = cursor++; return slots[i] ??= { current }; },
    useCallback(fn, deps) { const i = cursor++; if (!slots[i] || !iguais(slots[i].deps, deps)) slots[i] = { deps, fn }; return slots[i].fn; },
    useEffect(fn, deps) {
      const i = cursor++;
      if (slots[i] && iguais(slots[i].deps, deps)) return;
      const anterior = slots[i]; slots[i] = { deps, limpar: anterior?.limpar };
      efeitos.push(() => { anterior?.limpar?.(); slots[i].limpar = fn(); });
    },
  };
  React.useLayoutEffect = React.useEffect;
  class Valor { constructor(v) { this.valor = v; } setValue(v) { this.valor = v; } }
  const { useArrastarLista } = carregar('src/hooks/useArrastarLista.ts', {
    react: React, 'react-native': { Animated: { Value: Valor, timing: (v, p) => ({ start(cb) { v.setValue(p.toValue); cb(); }, stop() {} }) }, Easing: { out: x => x, cubic: x => x } },
    '../lib/arrastarFila': contas, '../components/TrackRow': { TRACK_ROW_HEIGHT: 68 },
    '../lib/haptics': { hapticSelection() {} },
    '../state/fluidez': { segurarFluidez() { segurados++; return () => { segurados--; }; } },
  }, { setInterval(fn) { const id = {}; intervalos.set(id, fn); return id; }, clearInterval: id => intervalos.delete(id),
    setTimeout: fn => (opcoes.adiar ? adiados.push(fn) : fn()) });
  const adiados = [];
  let chaves = Array.from({ length: 80 }, (_, i) => `musica-${i}`);
  const render = () => {
    cursor = 0; renderes++;
    const hook = useArrastarLista({ chaves, aoReordenar: (de, para) => {
      reordenacoes.push([de, para]);
      // Como a fila: a música sai de `de` e entra em `para`.
      if (opcoes.reordenar) { const c = chaves.slice(); const [m] = c.splice(de, 1); c.splice(para, 0, m); chaves = c; }
    } });
    for (const fn of efeitos.splice(0)) fn();
    return hook;
  };
  let hook = render();
  const moldura = { measure: cb => cb(0, 0, 390, 400) };
  hook.molduraRef.current = moldura;
  hook.listaRef.current = { setNativeProps() {}, scrollToOffset: p => scrolls.push(p.offset) };
  hook.aoMudarTamanho(390, 80 * 68);
  const rolar = y => hook.aoRolar({ nativeEvent: { contentOffset: { y } } });
  const pegar = (index, medir) => {
    hook.comecarArrasto(index); hook = render();
    const linha = hook.propsDaLinha(index);
    linha.aoPegar(20, { measureLayout: medir ?? ((_m, cb) => cb(0, index * 68)) });
    return linha;
  };
  const passo = (n = 1) => { for (let i = 0; i < n; i++) for (const fn of intervalos.values()) fn(); };
  return { render, rolar, pegar, passo, scrolls, reordenacoes, adiados, get hook() { return hook; }, get renderes() { return renderes; }, get segurados() { return segurados; },
    desmontar() { for (const s of slots) s?.limpar?.(); } };
}

const meio = ensaio();
meio.rolar(680);
const linha = meio.pegar(12); // 816 + 20 - 680 = 156, a meio do viewport.
const antes = meio.renderes;
linha.aoMover(10);
meio.passo(120);
assert.deepEqual(meio.scrolls, [680], 'só pára a inércia: não desce sozinho depois de rolar');
assert.equal(linha.dy.valor, 10, 'a linha segue só o dedo');
assert.equal(meio.renderes, antes, 'os passos do dedo não redesenham o React');
linha.aoLargar(10);
assert.deepEqual(meio.reordenacoes, [], 'um movimento pequeno não muda a ordem');
assert.equal(meio.segurados, 0);

const borda = ensaio();
borda.rolar(680);
const emBaixo = borda.pegar(15); // 360, já na margem inferior ao agarrar.
borda.passo(120);
emBaixo.aoMover(7);
borda.passo(120);
assert.deepEqual(borda.scrolls, [680], 'hold e tremor do dedo não ativam o deslize');
emBaixo.aoMover(16);
borda.passo(12);
assert.ok(borda.scrolls.at(-1) > 680, 'levar o dedo à borda volta a deslizar');
const esperado = contas.destinoDoArrasto(15, 16 + borda.scrolls.at(-1) - 680, 68, 80);
emBaixo.aoLargar(16);
assert.deepEqual(borda.reordenacoes, [[15, esperado]], 'o destino conta o scroll por baixo do dedo');
borda.render();
const parou = borda.scrolls.length;
borda.passo(20);
assert.equal(borda.scrolls.length, parou, 'largar termina o scroll');

const tardio = ensaio();
tardio.rolar(680);
let medidaAntiga;
tardio.pegar(12, (_m, cb) => { medidaAntiga = cb; }).aoCancelar();
const nova = tardio.pegar(12);
medidaAntiga(0, 9000);
nova.aoMover(10);
tardio.passo(20);
assert.deepEqual(tardio.scrolls, [680, 680], 'uma medida antiga do mesmo índice não altera o novo arrasto');
tardio.desmontar();
assert.equal(tardio.segurados, 0, 'fechar a folha larga a taxa alta de animação');
assert.equal(nova.pegadaRef.current, null);
tardio.passo(20);
assert.deepEqual(tardio.scrolls, [680, 680], 'fechar também pára o relógio das bordas');

// 8/12: largar e reordenar sem a lista piscar. Ao assentar, as linhas deixam de
// escrever nos desvios; o render que traz a lista reordenada diz-lhes
// `ordemMudou` (o commit dele leva os desvios), e o seguinte já não.
const ordem = ensaio({ adiar: true, reordenar: true });
const pegada = ordem.pegar(2);
assert.equal(pegada.ativa, true, 'a pegada é ela, pela chave');
assert.equal(pegada.podeEscrever(), true, 'durante o arrasto as linhas escrevem');
pegada.aoMover(68 * 2 + 10);
pegada.aoLargar(68 * 2 + 10);
assert.deepEqual(ordem.reordenacoes, [[2, 4]]);
assert.equal(pegada.podeEscrever(), false, 'assentou: ninguém mexe até a lista chegar');
const comAOrdemNova = ordem.render();
assert.equal(comAOrdemNova.propsDaLinha(4).ordemMudou, true, 'o render da lista reordenada leva os desvios');
assert.equal(comAOrdemNova.propsDaLinha(4).aEsperarOrdem, false);
assert.equal(comAOrdemNova.propsDaLinha(2).ativa, false, 'o índice velho já é outra música, e não fica com ar de pegada');
const depois = ordem.render();
assert.equal(depois.propsDaLinha(4).ordemMudou, false, 'e só esse');
assert.equal(depois.propsDaLinha(4).aEsperarOrdem, false);
assert.equal(ordem.adiados.length, 1, 'o prazo do reordenar');
ordem.adiados[0]();
assert.equal(ordem.render().propsDaLinha(4).ordemMudou, false, 'o prazo de uma ordem que já chegou não faz nada');

// O reordenar que não chega (quem tem a lista recusou): ao fim do prazo, as
// linhas deixam de esperar e voltam ao lugar.
const recusa = ensaio({ adiar: true });
const outra = recusa.pegar(2);
outra.aoMover(68 * 2 + 10);
outra.aoLargar(68 * 2 + 10);
assert.deepEqual(recusa.reordenacoes, [[2, 4]]);
assert.equal(recusa.render().propsDaLinha(3).aEsperarOrdem, true, 'à espera da lista');
for (const fn of recusa.adiados.splice(0)) fn();
const semOrdem = recusa.render().propsDaLinha(3);
assert.equal(semOrdem.aEsperarOrdem, false, 'desistiu: voltam ao lugar');
assert.equal(semOrdem.ordemMudou, false);

const estado = carregar('src/state/filaNativa.ts', { zustand: require('zustand') });
const limpezas = [];
const { FilaScreen } = carregar('src/screens/FilaScreen.tsx', {
  react: { useEffect: fn => limpezas.push(fn()), createElement: () => null },
  'react-native-gesture-handler': { GestureHandlerRootView: 'Gestos' },
  '../components/QueueSheet': { QueueSheet: 'Fila' }, '../state/filaNativa': estado,
  '../components/FundoDaFolha': { FundoDaFolha: 'Fundo' },
});
assert.equal(estado.useFilaNativa.getState().aberta, false);
FilaScreen({ navigation: { canGoBack: () => true, goBack() {} } });
assert.equal(estado.useFilaNativa.getState().aberta, true, 'abrir a fila pausa o movimento atrás dela');
limpezas.forEach(fn => fn());
assert.equal(estado.useFilaNativa.getState().aberta, false, 'sair da fila deixa o leitor retomar');
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8').replace(/\r\n/g, '\n');
const leitor = ler('src/components/PlayerRoot.tsx');
assert.match(leitor, /aVista=\{aberto && !filaAberta\}/, 'a capa 3D pára atrás da fila');
assert.match(leitor, /const aVista = .*&& !filaAberta && AppState/, 'o progresso pára de se animar atrás da fila');
assert.match(ler('src/components/ArtworkLyricsCube.tsx'), /visible=\{aVista&&showLyrics&&!moving\}/, 'a letra não corre scroll escondida');

console.log('Fila rolada: hold parado, dedo no viewport, bordas e destino certos; cleanup ao fechar.');
