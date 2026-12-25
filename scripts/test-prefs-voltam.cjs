/**
 * Reinstalar a app não apaga a personalização (25/12, um amigo do João: "fico sempre sem
 * as cores dos botões sempre que meto os updates"). Corre os módulos verdadeiros contra um
 * disco vazio e uma conta com escolhas guardadas.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
const flush = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)); };

function load(ficheiro, duplos = {}) {
  const js = ts.transpileModule(ler(ficheiro), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  const pedir = (n) => { if (n in duplos) return duplos[n]; throw new Error(`${ficheiro}: falta o duplo de ${n}`); };
  vm.runInNewContext(js, { module, exports: module.exports, require: pedir, console, setTimeout, clearTimeout, Promise, Map, Set, Date, JSON }, { filename: ficheiro });
  return module.exports;
}
function disco(inicial = {}) {
  const d = new Map(Object.entries(inicial));
  return { d, api: { __esModule: true, default: {
    getItem: async (k) => d.get(k) ?? null, setItem: async (k, v) => { d.set(k, v); },
    getAllKeys: async () => [...d.keys()], multiGet: async (ks) => ks.map((k) => [k, d.get(k) ?? null]),
    multiSet: async (ps) => { for (const [k, v] of ps) d.set(k, v); }, multiRemove: async (ks) => { for (const k of ks) d.delete(k); },
  } } };
}
const fusao = load('src/lib/prefsFusao.ts');
const regraDaCapa = load('src/lib/capaFlutuante3D.ts');
const capaCom = (api) => load('src/state/capaIOS.ts', {
  '@react-native-async-storage/async-storage': api, zustand: require('zustand'),
  '../lib/haptics': { hapticSelection() {} }, '../lib/capaFlutuante3D': regraDaCapa,
});
/** Uma conta a fingir: a leitura só responde quando se manda. */
function sincronia(api, conta) {
  const estado = { ouvinte: null, volta: null, envios: 0, falha: false, soltar: null };
  const mod = load('src/lib/prefsSync.ts', {
    '@react-native-async-storage/async-storage': api,
    'react-native': { AppState: { addEventListener: (_, f) => { estado.ouvinte = f; return { remove() {} }; } } },
    './aoVoltar': { aoVoltar: (f) => { estado.volta = f; return () => {}; } },
    './supabase': { supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => new Promise((r) => {
      estado.soltar = () => r(estado.falha ? { data: null, error: new Error('sem rede') } : { data: { prefs: { ...conta } }, error: null });
    }) }) }) }) } },
    './accountPrefs': { updateAccountPrefs: async (_, mudar) => { estado.envios++; Object.assign(conta, mudar(conta)); } },
    './prefsFusao': fusao,
  });
  return { ...mod, estado };
}

(async () => {
  const aspeto = JSON.stringify({ metal: 'titanio' });

  // 1. A app reinstalada: o arranque lê a capa com o disco vazio e não grava nada.
  const { d, api } = disco();
  const capa = capaCom(api);
  await capa.loadCapaIOS(); await flush();
  assert.equal(capa.useCapaIOS.getState().style, 'floating', 'até a conta chegar, a de origem');
  assert.equal(d.size, 0, 'ler o de origem não o grava: passava por escolha e tapava a da conta');

  // 2. Bloquear o iPhone antes de a conta responder não lhe escreve nada por cima.
  const conta = { 'pref:aparencia': aspeto, 'pref:artworkStyleIOS': 'poster' };
  const s = sincronia(api, conta);
  const chegaram = [];
  s.sincronizarPreferencias('eu', (c) => chegaram.push(...c));
  await flush();
  d.set('pref:shuffle', '0');
  s.estado.ouvinte('background'); await flush();
  assert.equal(s.estado.envios, 0, 'nada sobe antes de se ler o que lá está');
  // Uma leitura que falha também não conta como lida.
  s.estado.falha = true; s.estado.soltar(); await flush();
  s.estado.ouvinte('background'); await flush();
  assert.equal(s.estado.envios, 0, 'uma leitura falhada não abre o envio');

  // 3. A conta responde: as escolhas voltam ao disco, e diz-se quais.
  s.estado.falha = false; s.estado.volta(); await flush(); s.estado.soltar(); await flush();
  assert.deepEqual(chegaram.sort(), ['pref:aparencia', 'pref:artworkStyleIOS']);
  assert.equal(d.get('pref:aparencia'), aspeto, 'o metal dos botões voltou');
  await capa.voltarALerCapaIOS(); await flush();
  assert.equal(capa.useCapaIOS.getState().style, 'poster', 'e a capa mostra-o sem reabrir a app');

  // 4. Daí em diante, o que se muda sobe, sem perder o resto.
  capa.useCapaIOS.getState().setStyle('simple'); await flush();
  s.estado.ouvinte('background'); await flush();
  assert.equal(s.estado.envios, 1);
  assert.deepEqual([conta['pref:artworkStyleIOS'], conta['pref:aparencia']], ['simple', aspeto]);

  // Uma conta sem nada guardado também passa a enviar.
  const nova = disco({ 'pref:automix': '1' }), contaNova = {};
  const n = sincronia(nova.api, contaNova);
  n.sincronizarPreferencias('outra'); await flush(); n.estado.soltar(); await flush();
  n.estado.ouvinte('background'); await flush();
  assert.equal(contaNova['pref:automix'], '1');

  // 6. O que aparece uma vez por conta (o "Your 2026") espera pela conta, e a marca sobe logo.
  const limpo = disco(), contaVista = { 'pref:anoVistoEm': '2026' };
  const v = sincronia(limpo.api, contaVista);
  let respondeu = null;
  // Quem pergunta pode chegar antes de a sincronização começar (os efeitos dos filhos correm primeiro).
  void v.prefsDaConta('eu').then((r) => { respondeu = r; });
  v.sincronizarPreferencias('eu'); await flush();
  assert.equal(respondeu, null, 'com a conta por ler não há resposta');
  assert.equal(await v.prefsDaConta('eu', 5), false, 'com prazo, desiste');
  v.estado.soltar(); await flush();
  assert.equal(respondeu, true);
  assert.equal(limpo.d.get('pref:anoVistoEm'), '2026', 'e nessa altura o "já visto" está no aparelho');
  assert.equal(await v.prefsDaConta('eu'), true, 'já lida: responde logo');
  assert.equal(await v.prefsDaConta('outra', 5), false, 'a conta de outro não serve');
  await v.guardarJaNaConta(limpo.api.default.setItem('pref:apoioVisto', '1'));
  assert.equal(contaVista['pref:apoioVisto'], '1', 'sem esperar pelo segundo plano');
  const historia = ler('src/components/HistoriaDoAno.tsx');
  assert.match(historia, /if \(qual !== null\) qual = await prefsDaConta\(sessao\.user\.id, ESPERA_PELA_CONTA_MS\) \? await porVer\(\) : null;/);
  for (const f of ['src/components/HistoriaDoAno.tsx', 'src/components/ResumoDoMes.tsx', 'src/state/apoio.ts', 'src/state/boasVindas.ts']) {
    assert.match(ler(f), /await prefsDaConta\(|void prefsDaConta\(/, `${f} espera pela conta`);
    assert.doesNotMatch(ler(f), /void set(AnoVistoEm|ResumoVistoEm|ApoioVisto|BoasVindasFeitas)\(/, `${f}: a marca sobe logo`);
  }

  // Quem vinha do glitch continua a migrar uma vez.
  const antigo = disco({ 'pref:glitchModeIOS': 'off' });
  await capaCom(antigo.api).loadCapaIOS(); await flush();
  assert.equal(antigo.d.get('pref:artworkStyleIOS'), 'simple');

  // 5. Tudo o que o App.tsx lê UMA vez no arranque volta a ler-se quando chega da conta.
  const app = ler('App.tsx'), prefs = ler('src/lib/prefs.ts'), repor = ler('src/state/prefsDaConta.ts');
  assert.match(app, /aplicarPrefsRestauradas\(chaves\);/);
  const constantes = Object.fromEntries([...prefs.matchAll(/const (KEY_\w+) = '([^']+)'/g)].map((m) => [m[1], m[2]]));
  const FORA = {
    getEqGanhos: 'uma chave antiga, que só se limpa', getEqPadrao: 'o App.tsx trata dela logo a seguir',
    getPlaybackRate: 'chega pela linha padrao:global dos ajustes', getPreAmpAutomaticoGuardado: 'é do aparelho e não viaja',
  };
  const lidas = new Set([...app.matchAll(/\b(get[A-Z]\w+)\(\)/g)].map((m) => m[1]).filter((f) => prefs.includes(`export async function ${f}(`)));
  assert.ok(lidas.size >= 12, `leram-se poucas (${lidas.size})`);
  for (const f of lidas) {
    if (FORA[f]) continue;
    const corpo = prefs.slice(prefs.indexOf(`export async function ${f}(`)).split('\n}')[0];
    const chave = corpo.match(/'(pref:[^']+)'/)?.[1] ?? constantes[corpo.match(/KEY_\w+/)?.[0]];
    assert.ok(chave, `${f}: não se achou a chave`);
    assert.ok(repor.includes(`'${chave}':`), `${f} (${chave}) lê-se no arranque e não volta a ler-se quando chega da conta: acrescentar a VOLTAR_A_LER`);
  }
  for (const chave of ['pref:aparencia', 'pref:accentTheme', 'pref:artworkStyleIOS', 'pref:permitirExplicitas', 'pref:saltarPartesSemMusica',
    'pref:manterTomNaVelocidade', 'pref:escutaPrivada', 'pref:hapticsEnabled']) {
    assert.ok(repor.includes(`'${chave}':`), chave);
    assert.ok(!fusao.DE_FORA.has(chave), `${chave} vai na conta`);
  }
  console.log('Reinstalar: a personalização volta da conta logo ao entrar, e o de origem não a apaga lá.');
})().catch((e) => { console.error(e); process.exit(1); });
