/**
 * Ao abrir, o número das mensagens por ler é o de quando a app fechou (24/12, o
 * João: "quando ligo a app, aparece 99+ notificações mas rapidamente desaparece").
 *
 * O Social abre com a cópia do aparelho, antes da rede. Ela trazia as mensagens
 * recebidas e não as marcas de leitura, e contavam todas como novas.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require('typescript');
const { createStore } = require('zustand/vanilla');

function load(name, mocks = {}, globals = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', name), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  vm.runInThisContext(`(function(require,module,exports,${Object.keys(globals).join(',')}){${code}\n})`, { filename: name })(
    (id) => { if (id in mocks) return mocks[id]; throw new Error(`Unexpected import ${id} in ${name}`); },
    module, module.exports, ...Object.values(globals));
  return module.exports;
}
/** Espera pela condição, e não por um tempo certo: com o PC carregado as esperas fixas falhavam. */
const ate = async (cond) => { for (let i = 0; i < 1000 && !cond(); i++) await new Promise((r) => setTimeout(r, 4)); assert.ok(cond(), `não chegou: ${cond}`); };
const guardada = (d) => (d[CHAVE] ? JSON.parse(d[CHAVE]) : {});
const create = (fn) => {
  const state = createStore(() => ({}));
  const hook = Object.assign((selector) => selector(state.getState()), state);
  hook.setState = (patch) => state.setState(typeof patch === 'function' ? patch(state.getState()) : patch);
  hook.setState(fn(hook.setState, hook.getState));
  return hook;
};
const lib = load('src/lib/social.ts');
const CHAVE = 'duotone:social:me';
const LIDA = '2026-12-24T12:00:00.000Z';
const msg = (i, createdAt) => ({ id: `m${i}`, createdAt, sender: { id: 'ana', name: 'Ana', username: 'ana' }, itemType: 'track', trackData: null, message: 'Olá', groupId: null });
const antigas = Array.from({ length: 150 }, (_, i) => msg(i, new Date(Date.parse(LIDA) - (i + 1) * 60_000).toISOString()));

/** O Social com a rede parada até `ambiente.soltar()`, e o aparelho em `disco`. */
function social(disco, { locais = {}, naConta = {}, inbox = antigas } = {}) {
  const ambiente = { numeros: [] };
  const rede = new Promise((r) => { ambiente.soltar = r; });
  const guardar = { getItem: async (k) => disco[k] ?? null, setItem: async (k, v) => { disco[k] = v; }, removeItem: async (k) => { delete disco[k]; } };
  const socialPresence = load('src/lib/socialPresence.ts');
  const canal = { on: () => canal, subscribe: () => canal };
  // A folga de 3 s antes de guardar não faz falta aqui.
  const relogio = (f, ms) => setTimeout(f, ms >= 3000 ? 0 : ms);
  const modulo = load('src/state/social.ts', {
    zustand: { create },
    '@react-native-async-storage/async-storage': { __esModule: true, default: guardar },
    '../lib/oQueMudou': { verificarMudancas: async () => ({ mudou: true, confirmar() {} }) },
    'react-native': { AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) }, Platform: { OS: 'ios' } },
    '../api/social': {
      lerInboxJunta: async () => { await rede; return { itens: inbox, vistos: naConta, resumos: null }; },
      getInboxItems: async () => inbox, getFriendships: async () => { await rede; return [{ friendId: 'ana', status: 'accepted', name: 'Ana' }]; },
      getGrupos: async () => { await rede; return []; }, lerConversasVistas: async () => naConta, marcarConversaVista: async () => {},
    },
    '../lib/prefs': { getChatsVistos: async () => locais, marcarChatVisto: async (id, t) => { locais[id] = t; return { ...locais }; } },
    '../lib/supabase': { supabase: { rpc: async () => { await rede; return { data: { serverTime: new Date().toISOString(), items: [] }, error: null }; },
      channel: () => canal, removeChannel: async () => {} } },
    '../lib/amigosIguais': load('src/lib/amigosIguais.ts'),
    '../lib/socialPresence': socialPresence,
    '../lib/presencaAoVivo': { ouvirPresencasAoVivo: () => ({ atualizar() {}, pausar() {}, retomar() {}, parar() {} }), presencaDoEstado: () => null },
    '../lib/social': lib,
    '../lib/profileMedia': { clearProfileMediaCache() {} },
    '../api/profiles': { getSocialConversations: async () => { await rede; return []; } },
    '../lib/appVisibility': { appEstaVisivel: () => true, intervaloComAppVisivel: () => () => {} },
    '../lib/inAppNotifications': load('src/lib/inAppNotifications.ts'),
    '../lib/recuperacaoDaInbox': load('src/lib/recuperacaoDaInbox.ts'),
    '../lib/socialActivity': load('src/lib/socialActivity.ts', { './socialPresence': socialPresence }),
    '../api/conversationPreviews': { resumosDasLinhas: () => ({}), getConversationPreviews: async () => ({ activity: {}, previews: {}, complete: true }) },
    './connectivity': { useConnectivity: { getState: () => ({ offline: false }) } },
  }, { document: { addEventListener() {}, removeEventListener() {} }, window: {}, setTimeout: relogio, setInterval: () => 0, clearInterval() {}, console: { warn() {} } });
  const conta = () => { const s = modulo.useSocial.getState(); return lib.totalNaoLidas(lib.naoLidasPorAmigo(s.received, s.seen)); };
  modulo.useSocial.subscribe(() => ambiente.numeros.push(conta()));
  return { modulo, ambiente, conta };
}

async function main() {
  // Lida no PC: a marca só existe na conta, e não neste aparelho.
  const disco = {};
  {
    const { modulo, ambiente, conta } = social(disco, { naConta: { ana: LIDA } });
    modulo.iniciarSocial('me'); ambiente.soltar();
    // A cópia leva as marcas, as da conta também.
    await ate(() => guardada(disco).vistos?.ana === LIDA && guardada(disco).received?.length === 150);
    assert.equal(conta(), 0);
  }
  const nova = msg('nova', '2026-12-24T13:00:00.000Z');
  {
    const { modulo, ambiente, conta } = social(disco, { naConta: { ana: LIDA }, inbox: [...antigas, nova] });
    modulo.iniciarSocial('me');
    // A cópia entra antes da rede.
    await ate(() => modulo.useSocial.getState().received.length === 150);
    assert.equal(conta(), 0, 'e o que já foi lido não volta a contar');
    ambiente.soltar();
    // Uma mensagem nova conta, e fica na cópia.
    await ate(() => conta() === 1 && guardada(disco).received?.some((m) => m.id === nova.id));
    assert.ok(Math.max(...ambiente.numeros) <= 1, `o número nunca disparou (${Math.max(...ambiente.numeros)})`);
  }
  // Fechada com uma por ler: ao abrir ela está lá, já antes da rede.
  {
    const { modulo, conta } = social({ ...disco }, { naConta: { ana: LIDA } });
    modulo.iniciarSocial('me'); await ate(() => modulo.useSocial.getState().received.length > 0);
    assert.equal(conta(), 1, 'a que ficou por ler continua a avisar sem rede');
  }
  // A cópia de uma versão antiga, sem marcas: não se sabe o que foi lido, espera pela rede.
  {
    const velha = JSON.parse(disco[CHAVE]); delete velha.vistos;
    const { modulo, ambiente, conta } = social({ [CHAVE]: JSON.stringify(velha) }, { naConta: { ana: LIDA } });
    modulo.iniciarSocial('me');
    // Os amigos entram na mesma.
    await ate(() => modulo.useSocial.getState().friends.length === 1);
    ambiente.soltar(); await ate(() => modulo.useSocial.getState().received.length >= 150);
    assert.equal(conta(), 0);
    assert.equal(Math.max(...ambiente.numeros), 0, 'e na primeira vez depois de atualizar também não pisca');
  }
  // Ler uma conversa guarda-se, mesmo que mais nada mude.
  {
    const casa = { ...disco };
    const { modulo } = social(casa, {});
    modulo.iniciarSocial('me'); await ate(() => modulo.useSocial.getState().received.length > 0);
    await modulo.useSocial.getState().markRead('ana', nova.createdAt);
    await ate(() => guardada(casa).vistos?.ana === nova.createdAt);
  }
  console.log('Os avisos ao abrir: o número é o de quando a app fechou, sem 99+ pelo meio.');
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
