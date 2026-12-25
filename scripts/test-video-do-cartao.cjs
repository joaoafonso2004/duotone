/**
 * O videoclipe de um cartão do Discover, do princípio ao fim (25/12): o gancho verdadeiro
 * (`useVideoDoCartao`) a correr com um React pequeno e um relógio à mão. Preparar atrás, passar à
 * frente, soar, sair com o vídeo, calar com um toque, e voltar atrás.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

let agora = 1_000_000, relogios = [];
const setTimeoutFalso = (fn, ms) => { const t = { fn, em: agora + ms }; relogios.push(t); return t; };
const clearTimeoutFalso = (t) => { relogios = relogios.filter((x) => x !== t); };

let celas = [], i = 0, sujo = false, porCorrer = [];
const iguais = (a, b) => a && b && a.length === b.length && a.every((x, k) => Object.is(x, b[k]));
const React = {
  useState: (v) => {
    const k = i++;
    if (!celas[k]) celas[k] = { v: typeof v === 'function' ? v() : v };
    const c = celas[k];
    return [c.v, (n) => { const novo = typeof n === 'function' ? n(c.v) : n; if (!Object.is(novo, c.v)) { c.v = novo; sujo = true; } }];
  },
  useRef: (v) => { const k = i++; return (celas[k] ??= { current: v }); },
  useMemo: (fn, deps) => { const k = i++; if (!celas[k] || !iguais(celas[k].deps, deps)) celas[k] = { v: fn(), deps }; return celas[k].v; },
  useEffect: (fn, deps) => {
    const k = i++;
    if (celas[k] && iguais(celas[k].deps, deps)) return;
    porCorrer.push(() => { celas[k]?.fim?.(); celas[k] = { deps, fim: fn() }; });
  },
  createElement: () => null,
};
const loja = (inicial) => {
  let s = inicial;
  const usar = (sel) => sel(s);
  usar.getState = () => s;
  usar.setState = (p) => { s = { ...s, ...p }; };
  return usar;
};
const useRefrao = loja({ faixa: null, inicioS: null, ate: null }), usePreparada = loja({ faixa: null });
const useConnectivity = loja({ dadosMoveis: false });
let qualidade = 'high', procuras = [], notas = [];
let achar = (id, s, soOPar) => ({ url: `https://v/${id}${soOPar ? '/par' : ''}`, inicioS: s, doPar: !!soOPar });

const module_ = { exports: {} };
const codigo = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/components/PanoDoCartao.tsx'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText;
const duplos = {
  react: { __esModule: true, default: React, ...React },
  'react-native': { StyleSheet: { absoluteFill: {} } },
  '../../modules/duotone-pano': { PANO_NO_DISCOVER: true, PanoDoCartaoNativo: 'Pano' },
  '../api/refrao': { pontoDoRefrao: async () => 40 },
  '../lib/panoDoPerfil': { coresDoPano: () => null },
  '../lib/prefs': { getAudioQuality: async () => qualidade },
  '../lib/refrao': { PRE_ESCUTA_S: 15 },
  '../lib/videoclipeDaMusica': { anotarVideoclipe: (id, d) => notas.push(`${id}: ${d}`) },
  '../state/connectivity': { useConnectivity },
  '../state/refrao': { usePreparada, useRefrao },
  './PanoDaPagina': { idDa: () => null, useImagens: () => null },
  './PreEscutaDoRefrao': { videoDaPreEscuta: async (id, s, soOPar) => { procuras.push(`${id}${soOPar ? ' par' : ''}`); return achar(id, s, soOPar); } },
};
vm.runInNewContext(codigo, {
  module: module_, exports: module_.exports, setTimeout: setTimeoutFalso, clearTimeout: clearTimeoutFalso, Date: { now: () => agora }, Math, Promise,
  require: (id) => { assert.ok(id in duplos, `Import sem duplo: ${id}`); return duplos[id]; },
});
const { useVideoDoCartao } = module_.exports;

const faixa = (id) => ({ source: 'youtube', sourceId: id, durationSeconds: 200 });
let props = [], ultimo;
/** Desenha até assentar, com as promessas pelo meio. */
async function desenhar(...novas) {
  if (novas.length) props = novas;
  for (let v = 0; v < 12; v++) {
    i = 0; sujo = false;
    ultimo = useVideoDoCartao(...props);
    const efeitos = porCorrer; porCorrer = [];
    efeitos.forEach((e) => e());
    await new Promise((r) => setImmediate(r));
    if (!sujo) return ultimo;
  }
  assert.fail('o gancho não assenta: desenha-se em ciclo');
}
/** Um só desenho, como o ecrã o vê logo a seguir a uma mudança. */
function umDesenho() { i = 0; ultimo = useVideoDoCartao(...props); const e = porCorrer; porCorrer = []; e.forEach((x) => x()); return ultimo; }
async function passar(ms) {
  agora += ms;
  const prontos = relogios.filter((t) => t.em <= agora);
  relogios = relogios.filter((t) => t.em > agora);
  prontos.forEach((t) => t.fn());
  return desenhar();
}
const novo = () => {
  celas = []; relogios = []; procuras = []; notas = [];
  useRefrao.setState({ faixa: null, inicioS: null, ate: null }); usePreparada.setState({ faixa: null });
};
const A = faixa('A'), B = faixa('B');

(async () => {
  // Atrás e por preparar: nada se pede.
  let r = await desenhar(A, true, false, false);
  assert.equal(r.video, null);
  assert.deepEqual(procuras, []);

  // A preparada: abre-se sem som, e o nativo diz que serve antes de chegar à frente.
  usePreparada.setState({ faixa: A });
  r = await desenhar();
  assert.equal(r.video.url, 'https://v/A'); assert.equal(r.video.inicioS, 40); assert.equal(r.video.comecou, 0);
  assert.equal(r.aVerVideo, false);
  r.aoVer(true);
  r = await desenhar();
  assert.equal(r.aVerVideo, true, 'a capa pequena e o nome já estão no sítio');
  assert.ok(notas.at(-1).includes('ready before the sound'));

  // Larga-se o dedo: a pré-escuta passa para ela, e o som entra. É sempre o mesmo vídeo.
  useRefrao.setState({ faixa: A, inicioS: null, ate: null });
  assert.equal(umDesenho().video.url, 'https://v/A', 'sem buraco entre a preparação e o som');
  useRefrao.setState({ inicioS: 40 });
  r = await desenhar(A, true, true, false);
  assert.equal(r.aVerVideo, true);
  useRefrao.setState({ ate: agora + 15_000 });
  r = await desenhar();
  assert.equal(r.video.comecou, agora); assert.equal(r.aVerVideo, true);
  assert.deepEqual(procuras, ['A'], 'uma só procura do princípio ao fim');

  // Passa-se à seguinte: a que sai leva o vídeo com ela, no próprio desenho em que perde o som.
  const comecou = agora;
  await passar(6000);
  usePreparada.setState({ faixa: B }); useRefrao.setState({ faixa: B, inicioS: 50, ate: null });
  r = umDesenho();
  assert.equal(r.video.url, 'https://v/A'); assert.equal(r.video.comecou, comecou, 'o nativo nem dá por isso'); assert.equal(r.aVerVideo, true);
  await passar(460);
  assert.equal(ultimo.aVerVideo, true);
  r = await desenhar(A, true, false, false);
  assert.equal(r.video, null, 'já fora do ecrã, larga-o');

  // Voltar atrás com uma música inteira a tocar: fica a capa, e não um vídeo parado.
  useRefrao.setState({ faixa: null, inicioS: null, ate: null });
  r = await desenhar(A, true, true, false);
  assert.equal(r.video, null); assert.equal(r.aVerVideo, false);
  // Voltar a ouvi-la: a capa pequena espera que o vídeo apareça outra vez.
  useRefrao.setState({ faixa: A, inicioS: 40, ate: agora + 15_000 });
  r = await desenhar();
  assert.equal(r.video.url, 'https://v/A'); assert.equal(r.aVerVideo, false);

  // Um toque na capa: cala, e volta logo à capa.
  r.aoVer(true); await desenhar();
  useRefrao.setState({ faixa: null, inicioS: null, ate: null });
  r = await desenhar(A, true, true, true);
  assert.equal(r.video, null, 'calada com um toque, não espera');

  // A última da pilha: acabam os 15 s, ninguém passa à frente, e volta à capa.
  novo();
  useRefrao.setState({ faixa: A, inicioS: 40, ate: agora + 15_000 });
  r = await desenhar(A, true, true, false);
  r.aoVer(true); await desenhar();
  useRefrao.setState({ faixa: null, inicioS: null, ate: null });
  r = await desenhar();
  assert.equal(r.aVerVideo, true);
  r = await passar(700);
  assert.equal(r.video, null, 'sem seguinte, a capa volta');
  assert.equal(relogios.length, 0);

  // Sair do separador larga logo.
  novo();
  useRefrao.setState({ faixa: A, inicioS: 40, ate: agora + 15_000 });
  await desenhar(A, true, true, false);
  assert.equal((await desenhar(A, false, true, false)).video, null);

  // O vídeo da música traz a capa por cima: tenta o do par, uma vez. Tarde de mais, não gasta pedidos.
  for (const [porque, depois] of [['cover on top', ['A', 'A par']], ['too late', ['A']], ['autoplay is off in iOS', ['A']]]) {
    novo();
    usePreparada.setState({ faixa: A });
    r = await desenhar(A, true, false, false);
    r.aoVer(false, porque);
    r = await desenhar();
    assert.deepEqual(procuras, depois, porque);
    if (depois.length > 1) { r.aoVer(false, 'still image'); await desenhar(); assert.equal(procuras.length, 2, 'o par só se tenta uma vez'); }
  }

  // Data saver em dados móveis: nem se procura.
  novo();
  useConnectivity.setState({ dadosMoveis: true }); qualidade = 'saver';
  usePreparada.setState({ faixa: A });
  assert.equal((await desenhar(A, true, false, false)).video, null);
  assert.deepEqual(procuras, []);
  console.log('O videoclipe de um cartão do Discover, de trás à saída: certo.');
})().catch((e) => { console.error(e); process.exit(1); });
