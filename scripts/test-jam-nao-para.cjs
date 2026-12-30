/**
 * A Jam que não pára, do lado da app (24/12): `state/ouvirJuntos.ts` e
 * `hooks/useJamNaoPara.ts` a correr a sério, com a rede e o leitor em duplos.
 *
 * Correr: node scripts/test-jam-nao-para.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const ts = require('typescript');
const { createStore } = require('zustand/vanilla');

// Um relógio nosso: os temporizadores correm quando se manda, e um minuto não demora um minuto.
let agora = 1_000_000, proximoId = 1;
const timers = new Map();
const marcar = (fn, ms, repete) => { const id = proximoId++; timers.set(id, { fn, em: agora + (ms || 0), cada: repete ? ms : 0 }); return id; };
const largar = (id) => { timers.delete(id); };
const ceder = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
async function passar(ms) {
  const fim = agora + ms;
  await ceder();
  for (;;) {
    const [id, t] = [...timers].filter(([, x]) => x.em <= fim).sort((a, b) => a[1].em - b[1].em)[0] ?? [];
    if (!t) break;
    agora = Math.max(agora, t.em);
    if (t.cada) t.em += t.cada; else timers.delete(id);
    t.fn(); await ceder();
  }
  agora = fim;
}
class Relogio extends Date { constructor(...a) { super(...(a.length ? a : [agora])); } static now() { return agora; } }

const carregar = (nome, mocks = {}) => {
  const modulo = { exports: {} };
  const ficheiro = path.resolve(__dirname, '..', nome);
  const codigo = ts.transpileModule(fs.readFileSync(ficheiro, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(codigo, { module: modulo, exports: modulo.exports,
    require: (n) => { if (!(n in mocks)) throw Error(`${nome}: ${n}`); return mocks[n]; },
    setTimeout: (f, ms) => marcar(f, ms, false), clearTimeout: largar,
    setInterval: (f, ms) => marcar(f, ms, true), clearInterval: largar,
    Date: Relogio, console, Promise, Math: Object.assign(Object.create(Math), { random: () => 0, max: Math.max, min: Math.min, round: Math.round }),
  }, { filename: ficheiro });
  return modulo.exports;
};
const faixa = (id, artist = 'Isak') => ({ source: 'youtube', sourceId: id, title: id, artist, durationSeconds: 100 });

const jam = carregar('src/lib/jam.ts');
const relogioPartilhado = carregar('src/lib/relogioPartilhado.ts');
const shuffle = carregar('src/lib/shuffle.ts');

let servidor, fila, falhar, chamadas, candidatas, radioDaMusica, ponte = null, continuar, medicoes, resultadoDaMedicao, leitor;
let minhaPassagem = null, meuTom = false, mudarOTom;
const passagens = carregar('src/state/passagemDaSala.ts', {
  '../lib/seguirAmigo': { chaveDaFaixa: (f) => f ? `${f.source}:${f.sourceId}` : null },
  '../lib/passagemDoAmigo': { lerPassagem: (p) => p, mesmaPassagem: (a, b) => a === b },
});
const seFalha = (qual) => { if (falhar.has(qual)) throw new Error('sem rede'); };
const api = {
  lerSessao: async () => { seFalha('ler'); return servidor; },
  lerFila: async () => { seFalha('ler'); return [...fila]; },
  lerMembros: async () => { seFalha('ler'); return []; },
  avancarFila: async (_id, item) => {
    chamadas.avancar++; seFalha('avancar');
    if (fila[0]?.id !== item) return false;
    servidor = { ...servidor, track: fila[0].track, comecouEmServidor: agora, aTocar: true, pausadaEmMs: 0 };
    fila = fila.slice(1); return true;
  },
  pausar: async (_id, ms) => { chamadas.pausar++; servidor = { ...servidor, aTocar: false, pausadaEmMs: ms }; },
  procurarNaSessao: async (_id, ms) => { seFalha('procurar'); chamadas.procurar.push(ms); servidor = { ...servidor, comecouEmServidor: agora - ms, pausadaEmMs: ms }; },
  tirarDaFila: async (i) => { chamadas.tirar.push(i); fila = fila.filter((x) => x.id !== i); },
  // As contas do servidor (supabase/velocidade-do-jam.sql): a música fica no mesmo segundo.
  mudarVelocidadeDaSessao: async (_id, v, manterTom) => {
    seFalha('velocidade'); chamadas.velocidade.push([v, manterTom]);
    servidor = { ...servidor, velocidade: v, manterTom, comecouEmServidor: agora - (agora - servidor.comecouEmServidor) * servidor.velocidade / v };
  },
  definirFaixa: async (_id, t) => { servidor = { ...servidor, track: t, comecouEmServidor: agora, aTocar: true }; },
  juntarAFila: async () => { chamadas.juntarUma++; seFalha('juntar'); },
  juntarMuitasAFila: async (_id, tracks) => {
    chamadas.lotes.push([...tracks].map((t) => t.sourceId));
    fila = [...fila, ...tracks.map((t, i) => ({ id: `n${chamadas.lotes.length}-${i}`, posicao: 100 + i, track: t, automatica: true }))];
    return tracks.length;
  },
  retratoDaSessao: async () => new Map(),
  medirRelogio: async () => { medicoes++; return resultadoDaMedicao(); },
  continuarSessaoParada: async (_id, item) => { chamadas.continuar.push(item); return continuar(item); },
};
const ouvinte = { getState: () => leitor };
const estado = carregar('src/state/ouvirJuntos.ts', {
  './player': { registarOuvirJuntos: (fn) => { ponte = fn; }, usePlayer: ouvinte,
    memoriaDoRadio: async () => ({ dono: 'eu', jaDescobertas: new Set(), ouvidas: new Map() }), lembrarSugestoesDoRadio: async () => {} },
  zustand: { create: createStore }, 'react-native': { AppState: {} }, '../api/ouvirJuntos': api,
  '../lib/relogioPartilhado': relogioPartilhado, '../lib/sincronizacao': carregar('src/lib/sincronizacao.ts'),
  '../lib/appVisibility': { appEstaVisivel: () => true }, '../lib/avisoDeRemocao': { avisarInfo() {} },
  '../lib/supabase': { supabase: { channel: () => { const c = { on: () => c, subscribe: () => c }; return c; }, removeChannel: async () => {} } },
  '../lib/deviceIdentity': {},
  '../api/descoberta': { candidatasParaDescoberta: async (contexto, _ja, _x, n) => { chamadas.contextos.push([...contexto].map((t) => t.sourceId)); chamadas.pedidas.push(n); return candidatas.shift() ?? []; } },
  '../lib/artistName': { chaveDeArtista: (s) => String(s).toLowerCase(), displayArtist: (t) => t.artist },
  '../api/radio': { fetchRadioTracks: async () => [], radioDasMusicas: async () => { chamadas.radioDaMusica++; return radioDaMusica.map((track) => ({ track, semente: track })); } },
  '../lib/radio': { espalharArtistas: (l) => l }, '../lib/jam': jam,
  '../lib/prefs': { getJamAutoFila: async () => true, setJamAutoFila: async () => {}, getJamDesteAparelho: async () => null, setJamDesteAparelho: async () => {} },
  '../lib/playbackRate': carregar('src/lib/playbackRate.ts'), './tomDaVelocidade': { useTomDaVelocidade: { getState: () => ({ manter: meuTom }) }, ouvirOTom: (f) => { mudarOTom = f; } },
  '../lib/seguirAmigo': { chaveDaFaixa: (f) => f ? `${f.source}:${f.sourceId}` : null, posicaoProjetada: (p, a) => p.positionMs + (a - p.positionAt) * p.ritmo },
  '../lib/passagemDoAmigo': { mesmaPassagem: (a, b) => a === b }, './passagemDaSala': passagens,
  './passagemDoAmigo': { minhaPassagem: () => minhaPassagem, ouvirMinhaPassagem: () => () => {} },
  '../lib/shuffle': shuffle, '../lib/eventos': { registar() {} }, './falhasCaladas': { registarFalhaCalada: () => {} }, '../lib/playbackDiagnostics': { registarNaFila() {} },
});
const loja = estado.useOuvirJuntos;

// Um React do tamanho deste hook: os efeitos correm ao desenhar, pelas dependências.
let efeitos = [], cursor = 0;
const React = { useEffect: (fn, deps) => {
  const i = cursor++, antes = efeitos[i];
  if (antes && antes.deps.every((d, k) => Object.is(d, deps[k]))) return;
  antes?.limpar?.();
  efeitos[i] = { deps, limpar: fn() };
} };
const { useJamNaoPara } = carregar('src/hooks/useJamNaoPara.ts', {
  react: React, '../state/player': { usePlayer: ouvinte },
  '../state/ouvirJuntos': { ...estado, useOuvirJuntos: Object.assign((sel) => sel(loja.getState()), { getState: loja.getState }) },
  '../lib/jam': jam, '../lib/relogioPartilhado': relogioPartilhado, '../lib/playbackDiagnostics': { registarNaFila() {} },
});
let montado = false;
const desenhar = () => { if (!montado) return; cursor = 0; useJamNaoPara(); };
loja.subscribe(desenhar);
const montar = () => { montado = true; desenhar(); };
const desmontar = () => { montado = false; for (const e of efeitos) e.limpar?.(); efeitos = []; timers.clear(); };

const sala = (o = {}) => ({ id: 'jam', hostId: 'eu', track: faixa('t0'), comecouEmServidor: agora, aTocar: true, pausadaEmMs: 0,
  convidadosControlam: false, auxDe: null, radio: false, radioTipo: null, filaVersao: 1, filaAutomaticaPausada: false, acabouEm: null, ...o });
const item = (id) => ({ id: `i-${id}`, posicao: 1, track: faixa(id) });
async function repor({ s = {}, f = [], eu = 'eu', auto = true } = {}) {
  desmontar();
  loja.setState({ sessao: null }); await ceder();
  falhar = new Set(); candidatas = []; radioDaMusica = []; medicoes = 0;
  resultadoDaMedicao = () => ({ desvioMs: 0, incertezaMs: 50, medidaEm: agora });
  continuar = () => 'nada';
  chamadas = { avancar: 0, pausar: 0, juntarUma: 0, lotes: [], contextos: [], pedidas: [], radioDaMusica: 0, continuar: [], procurar: [], tirar: [], tocar: [], velocidade: [] };
  meuTom = false;
  minhaPassagem = null; passagens.esquecerPassagensDaSala();
  servidor = sala(s); fila = f;
  leitor = { current: servidor.track, positionMs: 0, durationMs: 100_000, isPlaying: true, playbackConfirmed: true, buffering: false,
    proximaFaixa: () => jam.proximaFaixa(ponte(), () => null),
    // Como o playTrack de dentro da sala: a música muda logo, e a posição é a que o motor já leva.
    playTrack: async (t) => { chamadas.tocar.push(t.sourceId); leitor = { ...leitor, current: t, positionMs: 0, positionAt: agora }; },
    _onYtStateChange: () => { void ponte().avancar(true).catch(() => {}); } };
  loja.setState({ sessao: servidor, euId: eu, fila: [...f], membros: [], autoFila: auto, aviso: null,
    relogio: { desvioMs: 0, incertezaMs: 50, medidaEm: agora } });
}
const acabou = () => { leitor = { ...leitor, positionMs: 100_000, isPlaying: true, playbackConfirmed: false }; };

let falhas = 0;
async function caso(nome, fn) {
  try { await fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.stack}`); }
}

async function main() {
  await caso('aberta com uma música, a fila enche-se sozinha, sem esperar que alguém avance', async () => {
    await repor(); candidatas = [[1, 2, 3, 4].map((n) => faixa(`c${n}`))];
    montar(); await passar(5_000);
    assert.deepEqual(chamadas.lotes, [['c1', 'c2', 'c3', 'c4']]);
    assert.equal(chamadas.pedidas[0], 6, 'um lote curto');
    await passar(60_000);
    assert.equal(chamadas.lotes.length, 1, 'com a fila composta não se pede mais');
  });
  await caso('uma procura que não traz nada repete-se, com esperas a crescer, e desiste ao fim de sete', async () => {
    await repor(); montar(); await passar(5_000);
    assert.equal(chamadas.contextos.length, 1);
    candidatas = [[], [faixa('c1'), faixa('c2'), faixa('c3')]];
    await passar(70_000);
    assert.equal(chamadas.lotes.length, 1, 'acabou por encher');
    await repor({ s: { aTocar: false } }); montar(); await passar(3_600_000);
    assert.equal(chamadas.contextos.length, 7, 'e não insiste a noite toda');
  });
  await caso('quando o catálogo não conhece os artistas, vai o rádio das próprias músicas', async () => {
    await repor(); radioDaMusica = [faixa('r1'), faixa('t0'), faixa('r2'), faixa('r3')];
    assert.equal(await loja.getState().encherSeSecar(), 'juntou');
    assert.deepEqual(chamadas.lotes, [['r1', 'r2', 'r3']], 'sem a que está a tocar');
  });
  await caso('o que não é para encher continua a não encher', async () => {
    for (const o of [{ eu: 'outro' }, { auto: false }, { s: { filaAutomaticaPausada: true } }, { f: ['a', 'b', 'c'].map(item) }]) {
      await repor(o); candidatas = [[faixa('c1')]]; montar(); await passar(90_000);
      assert.equal(chamadas.contextos.length, 0, JSON.stringify(Object.keys(o)));
    }
  });
  await caso('o fim com a fila vazia espera pelo enchimento antes de calar a sala', async () => {
    await repor(); candidatas = [[faixa('c1'), faixa('c2')]]; acabou();
    await ponte().avancar(true);
    assert.equal(servidor.track.sourceId, 'c1'); assert.equal(chamadas.pausar, 0);
  });
  await caso('sem nada, pausa; e mal alguém põe uma música, segue sozinha', async () => {
    await repor(); acabou(); agora += 100_000; montar();
    await ponte().avancar(true);
    assert.equal(servidor.aTocar, false); assert.equal(servidor.pausadaEmMs, 100_000);
    fila = [item('p1')]; loja.setState({ fila }); await passar(3_000);
    assert.equal(servidor.track.sourceId, 'p1'); assert.equal(servidor.aTocar, true);
  });
  await caso('uma pausa de uma pessoa nunca se desfaz sozinha', async () => {
    await repor({ s: { aTocar: false, pausadaEmMs: 99_500 }, f: [item('p1')] }); montar(); await passar(120_000);
    assert.equal(chamadas.avancar, 0);
  });
  await caso('se o pedido de avançar falha, tenta outra vez', async () => {
    await repor({ f: ['a', 'b', 'c'].map(item) }); montar();
    await passar(100_000); acabou();
    falhar.add('avancar'); await ponte().avancar(true).catch(() => {});
    assert.equal(servidor.track.sourceId, 't0');
    await passar(6_000); falhar.clear(); await passar(20_000);
    assert.equal(servidor.track.sourceId, 'a');
  });
  await caso('com o motor ainda a tocar o fim, ninguém corta a música', async () => {
    await repor({ f: ['a', 'b', 'c'].map(item) }); montar();
    leitor = { ...leitor, positionMs: 80_000 };
    await passar(115_000);
    assert.equal(chamadas.avancar, 0);
  });
  await caso('o ficheiro mais comprido do que a ficha toca até ao fim', async () => {
    await repor({ f: ['a', 'b', 'c'].map(item) }); montar();
    leitor = { ...leitor, durationMs: 160_000, positionMs: 100_000 };
    await passar(155_000);
    assert.equal(chamadas.avancar, 0);
  });
  await caso('um convidado só pede ao servidor, passados 10 s, e com a primeira da fila', async () => {
    await repor({ eu: 'outro', f: ['a', 'b', 'c'].map(item) }); montar(); acabou();
    await passar(108_000);
    assert.deepEqual([chamadas.continuar, chamadas.avancar], [[], 0]);
    await passar(4_000);
    assert.deepEqual(chamadas.continuar, ['i-a']); assert.equal(chamadas.avancar, 0);
  });
  await caso('sem a migração pergunta uma vez e cala-se', async () => {
    await repor({ eu: 'outro', f: [item('a')] }); continuar = () => 'sem-migracao'; montar(); acabou();
    await passar(300_000);
    assert.equal(chamadas.continuar.length, 1);
  });
  await caso('uma leitura falhada não apaga a fila nem acaba a Jam', async () => {
    await repor({ f: ['a', 'b'].map(item) }); falhar.add('ler');
    await loja.getState().actualizar();
    assert.equal(loja.getState().sessao?.id, 'jam'); assert.equal(loja.getState().fila.length, 2);
    assert.equal(loja.getState().acabouSemAviso, false);
    acabou(); await ponte().avancar(true);
    assert.equal(chamadas.pausar, 0, 'e o fim da música avança com a fila que havia');
    assert.equal(chamadas.avancar, 1);
  });
  await caso('o relógio falhado volta a medir-se, com esperas; um bom fica meia hora', async () => {
    await repor({ f: ['a', 'b', 'c'].map(item) }); loja.setState({ relogio: null });
    resultadoDaMedicao = () => null; montar(); await passar(60_000);
    assert.ok(medicoes >= 2 && medicoes <= 4, `mediu ${medicoes}`);
    resultadoDaMedicao = () => ({ desvioMs: 500, incertezaMs: 40, medidaEm: agora });
    await passar(120_000);
    assert.equal(loja.getState().relogio?.desvioMs, 500);
    const feitas = medicoes; servidor = { ...servidor, aTocar: false }; loja.setState({ sessao: servidor });
    await passar(25 * 60_000); assert.equal(medicoes, feitas);
    await passar(10 * 60_000); assert.equal(medicoes, feitas + 1);
  });
  await caso('uma saltada não é ponto de partida, e o artista dela não volta', async () => {
    await repor({ s: { track: faixa('boa', 'A') } }); candidatas = [[faixa('s1', 'B'), faixa('s2', 'C'), faixa('s3', 'B')]];
    await loja.getState().encherSeSecar();
    const muda = (t, passou) => { agora += passou; servidor = { ...servidor, track: t, comecouEmServidor: agora }; loja.setState({ sessao: servidor }); };
    muda(faixa('s1', 'B'), 90_000); muda(faixa('x', 'D'), 5_000); // a s1 foi saltada aos 5 s
    fila = []; loja.setState({ fila: [] });
    candidatas = [[faixa('n1', 'B'), faixa('n2', 'E'), faixa('n3', 'F'), faixa('n4', 'G')]];
    await loja.getState().encherSeSecar();
    assert.deepEqual(chamadas.contextos.at(-1), ['x', 'boa']);
    assert.deepEqual(chamadas.lotes.at(-1), ['n2', 'n3', 'n4']);
  });
  await caso('fora da vez no aux: diz-se, não se pede; e o anterior anda na mesma', async () => {
    await repor({ s: { auxDe: 'outro' }, f: [item('a')] });
    await loja.getState().sugerir(faixa('z'));
    await loja.getState().semearFila([faixa('z'), faixa('y')]);
    assert.deepEqual([chamadas.juntarUma, chamadas.lotes.length], [0, 0]);
    assert.equal(loja.getState().aviso, 'Not your turn with the aux yet');
    servidor = { ...servidor, track: faixa('t1'), comecouEmServidor: agora }; loja.setState({ sessao: servidor });
    assert.equal(await ponte().recuar(), true);
    assert.equal(servidor.track.sourceId, 't0');
  });
  await caso('escolher uma que a app já lá tinha manda-se na mesma', async () => {
    await repor({ f: [{ ...item('a'), automatica: true }, item('b')] });
    await loja.getState().semearFila([faixa('a'), faixa('b'), faixa('c')]);
    assert.deepEqual(chamadas.lotes, [['a', 'c']]);
  });

  // ---- as passagens do AutoMix (30/12) ----
  const passou = (de, para) => { passagens.passagemAcabou(de, para); };
  const PLANO = { de: 't0', para: { sourceId: 'a' }, ganhos: [], plano: { entraEmS: 2, duracaoS: 8 } };
  await caso('com a passagem feita o anfitrião passa logo, e a sala fica na posição em que a música vai', async () => {
    await repor({ f: ['a', 'b', 'c'].map(item) }); minhaPassagem = PLANO;
    agora += 95_000; passou('t0', 'a');
    const p = ponte().avancar(true);
    assert.deepEqual(chamadas.tocar, ['a'], 'antes de qualquer pedido');
    assert.equal(loja.getState().sessao.track.sourceId, 't0', 'a sala ainda não sabe');
    await p;
    assert.equal(servidor.track.sourceId, 'a'); assert.deepEqual(chamadas.procurar, [10_000]);
    assert.equal(loja.getState().posicaoAgora(), 10_000); assert.equal(chamadas.avancar, 1);
    assert.deepEqual(fila.map((i) => i.id), ['i-b', 'i-c']);
  });
  await caso('a posição é a do motor quando ele já a dá', async () => {
    await repor({ f: [item('a')] }); minhaPassagem = PLANO; passou('t0', 'a');
    const p = ponte().avancar(true); leitor._yt = { posicaoDoMotorMs: () => 10_400 }; await p;
    assert.deepEqual(chamadas.procurar, [10_400]);
  });
  await caso('um convidado passa para a que entrou e não manda nada', async () => {
    await repor({ eu: 'outro', f: ['a', 'b'].map(item) }); passou('t0', 'a');
    await ponte().avancar(true);
    assert.deepEqual([chamadas.tocar, chamadas.avancar, chamadas.procurar], [['a'], 0, []]);
    // E não volta à que saiu enquanto a sala não diz a nova.
    assert.equal(passagens.esperaDaSala(loja.getState().sessao, leitor.current, null), 10_000);
    agora += 10_000; assert.equal(passagens.esperaDaSala(loja.getState().sessao, leitor.current, null), 0, 'mas não fica à espera para sempre');
  });
  await caso('sem passagem, o fim é o de sempre', async () => {
    await repor({ f: ['a', 'b', 'c'].map(item) }); passou('outra', 'a'); acabou();
    await ponte().avancar(true);
    assert.deepEqual([chamadas.tocar, chamadas.avancar, chamadas.procurar], [[], 1, []]);
  });
  await caso('puseram outra à frente a meio da passagem: a sala fica com a que se ouve, e a outra espera', async () => {
    await repor({ f: [item('x'), item('a'), item('b')] }); minhaPassagem = PLANO; passou('t0', 'a');
    await ponte().avancar(true);
    assert.equal(servidor.track.sourceId, 'a'); assert.deepEqual(chamadas.tirar, ['i-a']);
    assert.deepEqual(fila.map((i) => i.id), ['i-x', 'i-b']);
  });
  await caso('alguém já tinha avançado a sala: não se salta uma música', async () => {
    await repor({ s: { track: faixa('a') }, f: ['b', 'c'].map(item) });
    leitor = { ...leitor, current: faixa('t0') }; passou('t0', 'a');
    await ponte().avancar(true);
    assert.deepEqual([chamadas.tocar, chamadas.avancar], [['a'], 0]); assert.equal(servidor.track.sourceId, 'a');
  });
  await caso('sem rede no fim da passagem: insiste, e a posição conta o tempo que passou', async () => {
    await repor({ f: ['a', 'b', 'c'].map(item) }); minhaPassagem = PLANO; passou('t0', 'a'); falhar.add('avancar');
    const p = ponte().avancar(true); await passar(1_000); falhar.clear(); await passar(4_000); await p;
    assert.equal(servidor.track.sourceId, 'a'); assert.equal(chamadas.procurar.length, 1);
    assert.equal(chamadas.procurar[0], 13_000);
  });

  // ---- a velocidade da Jam (30/12) ----
  const { mudouDeVelocidadeHaPouco } = estado;
  const mudar = (v, tom) => loja.getState().mudarVelocidade(v, tom);
  const v1 = { velocidade: 1, manterTom: false };
  await caso('a velocidade muda no toque, a música fica no mesmo segundo, e ao servidor vai só a última', async () => {
    await repor({ s: v1 }); await passar(60_000);
    await mudar(1.1); await mudar(1.2); await mudar(1.25);
    assert.equal(loja.getState().sessao.velocidade, 1.25); assert.deepEqual(chamadas.velocidade, []);
    assert.ok(Math.abs(loja.getState().posicaoAgora() - 60_000) < 5);
    assert.equal(mudouDeVelocidadeHaPouco(), true, 'e ninguém salta por causa dela');
    await passar(1_000);
    assert.deepEqual(chamadas.velocidade, [[1.25, false]]);
    assert.ok(Math.abs(loja.getState().posicaoAgora() - 61_250) < 100, 'um segundo a 1,25x são 1,25 s de música');
    await passar(10_000); assert.equal(mudouDeVelocidadeHaPouco(), false);
  });
  await caso('o que chega da sala a meio não desfaz a velocidade pedida', async () => {
    await repor({ s: v1 }); await mudar(1.5);
    servidor = { ...servidor, radio: true }; await loja.getState().actualizar();
    assert.deepEqual([loja.getState().sessao.velocidade, loja.getState().sessao.radio], [1.5, true]);
    await passar(1_000); assert.equal(servidor.velocidade, 1.5);
  });
  await caso('sem rede volta ao que era, e diz-se', async () => {
    await repor({ s: v1 }); await passar(20_000); falhar.add('velocidade'); falhar.add('ler');
    await mudar(1.5); await passar(1_000);
    assert.equal(loja.getState().sessao.velocidade, 1); assert.match(loja.getState().aviso, /Couldn't change the Jam speed/);
  });
  await caso('só quem manda na Jam a muda, e só com a migração', async () => {
    await repor({ s: v1, eu: 'outro' }); await mudar(1.5); await passar(1_000);
    assert.deepEqual([loja.getState().sessao.velocidade, chamadas.velocidade], [1, []]);
    await repor({ s: { ...v1, convidadosControlam: true }, eu: 'outro' }); await mudar(1.5); await passar(1_000);
    assert.deepEqual(chamadas.velocidade, [[1.5, false]]);
    await repor({ s: { velocidade: null, manterTom: null } }); await mudar(1.5); await passar(1_000);
    assert.deepEqual(chamadas.velocidade, []);
  });
  await caso('o tom: quem a tira de 1x traz o dele, e depois fica o da sala até o mudarem à mão', async () => {
    await repor({ s: v1 }); meuTom = true; await mudar(1.5); await passar(1_000);
    meuTom = false; await mudar(1.6); await passar(1_000);
    mudarOTom(false); await passar(1_000);
    assert.deepEqual(chamadas.velocidade, [[1.5, true], [1.6, true], [1.6, false]]);
    await repor({ s: { ...v1, velocidade: 1.5 }, eu: 'outro' }); mudarOTom(true); await passar(1_000);
    assert.deepEqual(chamadas.velocidade, [], 'um convidado sem controlo só muda o dele');
  });
  await caso('sair da Jam a meio esquece o pedido', async () => {
    await repor({ s: v1 }); await mudar(1.5); loja.getState().desligar(); await passar(2_000);
    assert.deepEqual(chamadas.velocidade, []);
  });
  const parada = { aTocar: true, comecouEmServidor: 0, pausadaEmMs: 0, track: { durationSeconds: 180 } };
  assert.equal(jam.acabouHa({ ...parada, velocidade: 2 }, 95_000), 5_000, 'a 2x acaba em metade do tempo');
  assert.equal(jam.acabouHa({ ...parada, velocidade: 0.5 }, 200_000), null);

  assert.equal(jam.acabouHa({ aTocar: true, comecouEmServidor: 0, pausadaEmMs: 0, track: { durationSeconds: null } }, 9e9), null, 'sem duração não se adivinha');
  assert.equal(jam.foiSaltadaNaSala(10_000, 15_000), false, 'numa de 15 s, 10 s já é ouvida');
  assert.deepEqual([...jam.ancorasDaSala('x', ['p1', 'p2', 'a1', 'a2'], (t) => t, new Set(['a2']), new Set(['a1', 'a2']), 3)], ['x', 'p2', 'p1'],
    'as que as pessoas puseram contam antes das da app');
  desmontar();
  if (falhas) { console.error(`${falhas} casos falharam`); process.exit(1); }
  console.log('A Jam não pára: passou.');
}
main().catch((e) => { console.error(e); process.exit(1); });
