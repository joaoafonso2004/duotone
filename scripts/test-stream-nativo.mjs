// Tocar enquanto descarrega PELO DOWNLOAD NATIVO (20/12, 9.0.1): o
// `transmitirAudio` REAL, com a fila, os retries, a renovação, o cancelamento e
// a correção do mp4 de sempre; o URLSession é de mentira (escreve os bocados no
// disco falso, na posição de cada um) e a sessão do motor também. O que se
// prova: o início e o fim do ficheiro pedem-se primeiro e juntos, o resto vai
// vários de cada vez; o motor nunca pode ler um byte diferente do ficheiro
// final; o fim só lhe é dado depois de a cabeça estar corrigida; e nada fica
// para trás quando algo falha ou se cancela.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const nativeRequire = createRequire(import.meta.url);
const drain = async () => { for (let i = 0; i < 80; i++) await Promise.resolve(); };
const deferred = () => {
  let resolve;
  const promise = new Promise((yes) => { resolve = yes; });
  return { promise, resolve };
};
const observe = (promise) => {
  const result = { state: 'pending', value: undefined, error: undefined };
  promise.then((value) => { result.state = 'fulfilled'; result.value = value; },
    (error) => { result.state = 'rejected'; result.error = error; });
  return result;
};

function clock() {
  let now = 1_800_000_000_000;
  let nextId = 1;
  const timers = new Map();
  const add = (fn, delay, interval) => {
    const id = nextId++;
    timers.set(id, { fn, at: now + Math.max(0, delay ?? 0), interval });
    return id;
  };
  return {
    Date: class extends Date { static now() { return now; } },
    setTimeout: (fn, delay) => add(fn, delay, null),
    /** Um setTimeout no relógio virtual, para os portões dos testes. */
    esperar: (fn, delay) => add(fn, delay, null),
    setInterval: (fn, delay) => add(fn, delay, Math.max(1, delay)),
    clearTimeout: (id) => timers.delete(id),
    clearInterval: (id) => timers.delete(id),
    async advance(ms) {
      const end = now + ms;
      await drain();
      for (let steps = 0; ; steps++) {
        assert.ok(steps < 20_000, 'o relógio entrou num ciclo infinito');
        const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        const [id, timer] = next;
        now = timer.at;
        if (timer.interval === null) timers.delete(id);
        else timer.at += timer.interval;
        timer.fn();
        await drain();
      }
      now = end;
      await drain();
    },
  };
}

// ---- m4a do YouTube: ftyp, moov, sidx e fragmentos ---------------------------
const u32 = (v) => [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
const bytes = (s) => [...s].map((c) => c.charCodeAt(0));
const pad = (n) => new Array(n).fill(0);
const box = (tipo, ...p) => { const c = p.flat(); return [...u32(8 + c.length), ...bytes(tipo), ...c]; };
const DUR = 213 * 44100;
const moov = box('moov', box('mvhd', pad(12), u32(44100), u32(DUR), pad(80)),
  box('mvex', box('mehd', pad(4), u32(DUR))), box('trak', box('tkhd', pad(20), u32(DUR), pad(60))));
const cabeca = [...box('ftyp', bytes('dash'), pad(8)), ...moov, ...box('sidx', pad(28))];
const conteudo = (n, i) => { const c = new Uint8Array(n); for (let k = 0; k < n; k++) c[k] = (k * 31 + i) & 0xff; return c; };
function m4a(mdats, depois = []) {
  const partes = [cabeca];
  mdats.forEach((n, i) => {
    partes.push(box('moof', box('mfhd', pad(4), u32(i + 1))));
    partes.push([...u32(8 + n), ...bytes('mdat')], [...conteudo(n, i)]);
  });
  partes.push(depois);
  return new Uint8Array(partes.flat());
}
/** 3,5 MB: cabeça, um lote de três bocados de 1 MB e o resto. */
const grande = m4a([1_500_000, 2_000_000]);
/** O `moov` no FIM (um mp4 que não é de fragmentos): a cabeça nunca fecha. */
const moovNoFim = new Uint8Array([...box('ftyp', bytes('M4A '), pad(8)), ...u32(8 + 900_000), ...bytes('mdat'), ...conteudo(900_000, 7), ...moov]);
/** Uma `sidx` de topo no fim: a correção muda o que o motor já leu cru. */
const sidxNoFim = m4a([700_000, 600_000], box('sidx', pad(28)));
const DOC = 'file:///document/';
const CAUDA = 65_536;
const CABECA = 262_144;

function harness({ ficheiro = grande, status, falharBocado, portao, semChegou = false } = {}) {
  const time = clock();
  const disk = new Map();
  const pedidos = [];
  const cancelados = [];
  class File {
    constructor(dir, name) { this.uri = `${dir.uri}/${name}`; }
    get name() { return this.uri.split('/').at(-1); }
    get exists() { return disk.has(this.uri); }
    get size() { return disk.get(this.uri)?.length ?? 0; }
    create() { disk.set(this.uri, new Uint8Array()); }
    write(data) { disk.set(this.uri, Uint8Array.from(data)); }
    delete() { disk.delete(this.uri); }
    moveSync(dest) { disk.set(dest.uri, disk.get(this.uri)); disk.delete(this.uri); this.uri = dest.uri; }
    open(mode) {
      assert.equal(mode, 'rw', 'o .part do stream nativo abre-se para ler e escrever');
      assert.ok(disk.has(this.uri), 'abrir um ficheiro que não existe');
      const uri = this.uri;
      let aberto = true;
      return {
        offset: 0,
        readBytes(n) {
          assert.ok(aberto, 'ler um ficheiro fechado');
          const a = disk.get(uri);
          const r = a.slice(this.offset, this.offset + n);
          this.offset += r.length;
          return r;
        },
        writeBytes(b) {
          assert.ok(aberto, 'escrever num ficheiro fechado');
          const a = disk.get(uri);
          const fim = Math.max(a.length, this.offset + b.length);
          const c = new Uint8Array(fim);
          c.set(a); c.set(b, this.offset);
          disk.set(uri, c);
          this.offset += b.length;
        },
        close() { aberto = false; },
      };
    }
  }
  const dir = (uri) => ({ uri, list: () => [...disk.keys()].filter((key) => key.startsWith(`${uri}/`)).map((key) => new File({ uri }, key.slice(uri.length + 1))) });

  const nativo = {
    async bocado(p) {
      pedidos.push({ ...p });
      assert.ok(disk.has(p.caminho), 'o bocado escreve num .part que já existe');
      if (portao) await portao(pedidos.length, p);
      if (cancelados.includes(p.id)) throw new Error('download aborted');
      const s = status?.(pedidos.length, p) ?? 206;
      if (s !== 206) return { status: s, escritos: 0 };
      if (falharBocado?.(pedidos.length, p)) throw new Error('Call to function \'DuotoneDownload.bocado\' has been rejected.\n→ Caused by: The network connection was lost.');
      if (!disk.has(p.caminho)) return { status: 206, escritos: p.fim - p.inicio + 1 };
      const a = disk.get(p.caminho);
      const c = new Uint8Array(Math.max(a.length, p.fim + 1));
      c.set(a); c.set(ficheiro.subarray(p.inicio, p.fim + 1), p.inicio);
      disk.set(p.caminho, c);
      return { status: 206, escritos: p.fim - p.inicio + 1 };
    },
    cancelar(id) { cancelados.push(id); },
    async converterOpus() { throw new Error('sem Opus aqui'); },
  };
  const stubs = {
    'react-native': { Platform: { OS: 'ios' }, AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
    '@react-native-async-storage/async-storage': { getItem: async () => null, setItem: async () => {} },
    'expo-file-system': { File, Paths: { document: dir('file:///document'), cache: dir('file:///cache') } },
    zustand: { create: (init) => {
      let state = init();
      const store = (select = (value) => value) => select(state);
      store.setState = (value) => { state = { ...state, ...(typeof value === 'function' ? value(state) : value) }; };
      store.getState = () => state;
      return store;
    } },
  };
  const fetches = [];
  const fetchFalso = async (url) => { fetches.push(url); throw new Error('o stream nativo não passa pelo fetch'); };
  const context = vm.createContext({ console, AbortController, Uint8Array, ArrayBuffer, DataView, Error, ...time, fetch: fetchFalso });
  const modules = new Map();
  const load = (filename) => {
    filename = path.resolve(filename);
    if (modules.has(filename)) return modules.get(filename).exports;
    const module = { exports: {} };
    modules.set(filename, module);
    const source = ts.transpileModule(readFileSync(filename, 'utf8'), {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    const require = (name) => {
      if (Object.hasOwn(stubs, name)) return stubs[name];
      if (name.startsWith('.')) return load(path.resolve(path.dirname(filename), name.endsWith('.ts') ? name : `${name}.ts`));
      return nativeRequire(name);
    };
    new vm.Script(`(function(require, module, exports) {\n${source}\n})`, { filename }).runInContext(context)(require, module, module.exports);
    return module.exports;
  };
  const cache = load(path.join(root, 'src/lib/youtubeCache.ts'));
  const queue = load(path.join(root, 'src/lib/filaDeDownloads.ts'));
  const { fixMp4Duration } = load(path.join(root, 'src/lib/mp4Fixer.ts'));
  const pedacos = load(path.join(root, 'src/lib/pedacosNoDisco.ts'));
  cache.definirDescarregadorNativo(nativo);
  const classico = (f) => { const c = f.slice(); fixMp4Duration(c, 213); return c; };
  const final = classico(ficheiro);

  // O motor de mentira: guarda o que lhe disseram (a mesma conta da sessão
  // nativa, `pedacosNoDisco`) e, a cada aviso, confere que TUDO o que ele pode
  // ler já é, byte a byte, o do ficheiro final -- é isso que o AVPlayer toca.
  const motor = { sessoes: new Map(), erros: [], ordem: [] };
  const conferir = (s, quando) => {
    const disco = disk.get(s.caminho) ?? new Uint8Array();
    const ranges = [[0, s.p.seguidos], ...s.p.soltos];
    for (const [a, b] of ranges) {
      for (let i = a; i < b; i++) {
        if (disco[i] !== s.final[i]) {
          motor.erros.push(`${quando}: o motor pode ler o byte ${i} e ele não é o do ficheiro final`);
          return;
        }
      }
    }
  };
  const ligacao = {
    abrir(sessao, caminho, total) {
      assert.ok(disk.has(caminho), 'a sessão abre um ficheiro que já existe');
      motor.sessoes.set(sessao, { caminho, total, p: pedacos.criarPedacos(total), concluida: false, fechada: false, final, chegou: [] });
      motor.ordem.push('abrir');
      return `duotone-stream://audio/${sessao}.m4a`;
    },
    cresceu(sessao, n) {
      const s = motor.sessoes.get(sessao);
      if (n < s.p.seguidos && s.p.soltos.length === 0) motor.erros.push('o disponível andou para trás');
      pedacos.cresceu(s.p, n);
      motor.ordem.push(`cresceu ${n}`);
      conferir(s, `cresceu(${n})`);
    },
    ...(semChegou ? {} : {
      chegou(sessao, inicio, fim) {
        const s = motor.sessoes.get(sessao);
        s.chegou.push([inicio, fim]);
        pedacos.chegou(s.p, inicio, fim);
        motor.ordem.push(`chegou ${inicio}-${fim}`);
        conferir(s, `chegou(${inicio}, ${fim})`);
      },
    }),
    concluir(sessao) { const s = motor.sessoes.get(sessao); s.concluida = true; pedacos.concluir(s.p); conferir(s, 'concluir'); },
    fechar(sessao) { const s = motor.sessoes.get(sessao); if (s) s.fechada = true; },
  };
  const transmitir = (id, opts = {}) => observe(cache.transmitirAudio(id, `https://audio.test/${id}`, ficheiro.length, 213, ligacao, opts));
  const partes = () => [...disk.keys()].filter((k) => k.endsWith('.part'));
  const andar = async (vezes = 40) => { for (let i = 0; i < vezes; i++) await time.advance(0); };
  const sessao = () => [...motor.sessoes.values()][0];
  atual = { motor };
  return { cache, queue, time, disk, pedidos, cancelados, fetches, motor, ligacao, classico, final, transmitir, partes, andar, sessao };
}

let failures = 0;
let atual = null;
async function check(name, fn) {
  try {
    await fn();
    assert.deepEqual(atual?.motor.erros ?? [], [], 'o motor pôde ler bytes errados');
    console.log(`  ok - ${name}`);
  } catch (error) { failures++; console.error(`  FALHOU - ${name}: ${error.stack}`); }
}
const intervalos = (h) => h.pedidos.map((p) => [p.inicio, p.fim]);

console.log('Tocar enquanto descarrega, pelo download nativo (código real, URLSession e motor de mentira):');

await check('o início e o fim pedem-se juntos; o resto vai três de cada vez, sem passar o fim nem repetir', async () => {
  const h = harness();
  const fins = [];
  h.cache.ouvirFimDosDownloads((f) => fins.push(f));
  const t = h.transmitir('abc');
  await h.andar();
  assert.equal(t.state, 'fulfilled', String(t.error?.stack));
  assert.equal(t.value.tipo, 'stream');
  const T = grande.length;
  const p = intervalos(h);
  assert.deepEqual(p.slice(0, 2).sort((a, b) => a[0] - b[0]), [[0, CABECA - 1], [T - CAUDA, T - 1]], 'os dois primeiros pedidos: a cabeça e o fim');
  for (const [a, b] of p.slice(2)) {
    assert.ok(b < T - CAUDA, `nenhum bocado do meio entra no fim já pedido (${a}-${b})`);
    assert.ok(b - a + 1 <= 1_000_000);
  }
  const somados = p.reduce((n, [a, b]) => n + b - a + 1, 0);
  assert.equal(somados, T, 'cada byte pedido uma vez só');
  assert.equal(h.fetches.length, 0, 'nada passou pelo fetch do JavaScript');
  const uri = await t.value.ficheiro;
  assert.equal(uri, `${DOC}yt-audio-abc.m4a`);
  assert.deepEqual(h.disk.get(uri), h.final, 'o ficheiro publicado é o do caminho de sempre');
  assert.equal(h.sessao().concluida, true);
  assert.deepEqual(h.partes(), []);
  assert.equal(fins.length, 1);
  assert.equal(fins[0].modo, 'stream');
  assert.deepEqual({ ...fins[0].stream }, { nativo: true, cauda: 'servida' });
});

await check('o som pode começar com a cabeça e o fim, com o meio ainda a caminho', async () => {
  const meio = deferred();
  const h = harness({ portao: async (n, p) => { if (p.inicio >= CABECA && p.fim < grande.length - CAUDA) await meio.promise; } });
  const t = h.transmitir('abc');
  await h.andar();
  assert.equal(t.state, 'fulfilled', 'o transmitir entrega a uri antes do download acabar');
  assert.equal(t.value.tipo, 'stream');
  const s = h.sessao();
  assert.ok(s.p.seguidos > 0 && s.p.seguidos <= CABECA, `o motor tem a cabeça (${s.p.seguidos})`);
  assert.deepEqual(s.chegou, [[grande.length - CAUDA, grande.length]], 'e o fim, à parte');
  assert.equal(s.concluida, false);
  meio.resolve();
  await h.andar();
  assert.deepEqual(h.disk.get(await t.value.ficheiro), h.final);
});

await check('o fim que chega antes da cabeça espera por ela (a cabeça é corrigida primeiro)', async () => {
  const cabecaPronta = deferred();
  const h = harness({ portao: async (n, p) => { if (p.inicio === 0) await cabecaPronta.promise; } });
  const t = h.transmitir('abc');
  await h.andar();
  assert.equal(t.state, 'pending', 'sem cabeça não há som');
  assert.deepEqual(h.sessao().chegou, [], 'o fim cru não vai antes da cabeça');
  cabecaPronta.resolve();
  await h.andar();
  assert.equal(t.state, 'fulfilled');
  const ordem = h.motor.ordem.filter((o) => !o.startsWith('abrir'));
  assert.ok(ordem[0].startsWith('cresceu'), `primeiro a cabeça, depois o fim (${ordem.slice(0, 2)})`);
  assert.ok(ordem.some((o) => o.startsWith('chegou')));
  assert.deepEqual(h.disk.get(await t.value.ficheiro), h.final);
});

await check('o fim falha: vem por ordem no fim, e nada muda no resultado', async () => {
  const T = grande.length;
  const fins = [];
  let recusado = false;
  const h = harness({ status: (n, p) => { if (p.inicio === T - CAUDA && !recusado) { recusado = true; return 500; } return 206; } });
  h.cache.ouvirFimDosDownloads((f) => fins.push(f));
  const t = h.transmitir('abc');
  await h.andar();
  await h.time.advance(10_000);
  await h.andar();
  assert.equal(t.state, 'fulfilled', String(t.error?.stack));
  const uri = await t.value.ficheiro;
  assert.deepEqual(h.disk.get(uri), h.final);
  assert.deepEqual(h.sessao().chegou, [], 'nada servido fora de ordem');
  assert.equal(fins[0].stream.cauda, 'nao');
});

await check('um bocado do meio falha: segue um a um, com o mesmo resultado e sem o motor andar para trás', async () => {
  let falhou = false;
  const h = harness({ falharBocado: (n, p) => { if (!falhou && p.inicio > CABECA && p.inicio < 2_000_000) { falhou = true; return true; } return false; } });
  const t = h.transmitir('abc');
  await h.andar();
  await h.time.advance(5_000);
  await h.andar();
  assert.ok(falhou);
  assert.equal(t.state, 'fulfilled', String(t.error?.stack));
  assert.deepEqual(h.disk.get(await t.value.ficheiro), h.final);
  assert.deepEqual(h.partes(), []);
});

await check('um binário sem o `chegou` (anterior à 9.0.1): nem se pede o fim à parte', async () => {
  const h = harness({ semChegou: true });
  const t = h.transmitir('abc');
  await h.andar();
  assert.equal(t.state, 'fulfilled');
  const p = intervalos(h);
  for (let i = 1; i < p.length; i++) assert.ok(p[i][0] > p[i - 1][0], 'tudo por ordem');
  assert.deepEqual(p[0], [0, CABECA - 1]);
  assert.deepEqual(h.disk.get(await t.value.ficheiro), h.final);
});

await check('cancelar a meio: o fim pendente é cancelado e nada fica no disco', async () => {
  const preso = deferred();
  let parar = false;
  const h = harness({ portao: async (n, p) => { if (p.inicio !== 0) await preso.promise; } });
  const t = h.transmitir('abc', { shouldAbort: () => parar });
  await h.andar();
  assert.equal(t.state, 'fulfilled');
  const ficheiro = observe(t.value.ficheiro);
  parar = true;
  h.cache.verificarCancelamentos();
  await h.andar();
  await h.time.advance(2_000);
  await h.andar();
  assert.equal(ficheiro.state, 'rejected');
  assert.equal(String(ficheiro.error?.message), 'download aborted');
  const fim = h.pedidos.find((p) => p.inicio === grande.length - CAUDA);
  assert.ok(fim && h.cancelados.includes(fim.id), 'o pedido do fim foi cancelado no URLSession');
  preso.resolve();
  await h.andar();
  assert.deepEqual(h.partes(), [], 'nenhum .part para trás');
  assert.equal(h.queue.estadoDaFila().aDescarregar, 0, 'a vaga fica livre');
});

await check('o `moov` no fim (não é de fragmentos): o fim nunca vai cru, e o ficheiro não se publica', async () => {
  const h = harness({ ficheiro: moovNoFim });
  const t = h.transmitir('abc');
  await h.andar();
  assert.equal(t.state, 'fulfilled', String(t.error?.stack));
  assert.deepEqual(h.sessao().chegou, [], 'num mp4 com o moov no fim, o fim é a cabeça: nunca se dá cru');
  assert.ok(h.pedidos.some((p) => p.inicio === moovNoFim.length - CAUDA), 'pediu-se, mas ficou guardado');
  // O caso de sempre do `mp4AoVivo` (`exato: false`): o `moov` depois dos dados
  // passa ao motor como veio, toca-se desta vez e não se publica. Igual ao
  // stream pelo JS; nenhum m4a do YouTube é assim.
  assert.equal(await t.value.ficheiro, null, 'não publicado');
  assert.ok(h.motor.erros.every((e) => /byte 9000\d\d/.test(e)), 'só o moov difere');
  h.motor.erros = [];
  assert.deepEqual(h.partes(), []);
});

await check('uma sidx de topo no fim: a correção muda bytes que o motor já tinha, e fica dito', async () => {
  const fins = [];
  const h = harness({ ficheiro: sidxNoFim });
  h.motor.erros = [];
  h.cache.ouvirFimDosDownloads((f) => fins.push(f));
  const t = h.transmitir('abc');
  await h.andar();
  assert.equal(t.state, 'fulfilled', String(t.error?.stack));
  const uri = await t.value.ficheiro.catch(() => null);
  if (uri) assert.deepEqual(h.disk.get(uri), h.final, 'o publicado continua a ser o do caminho de sempre');
  assert.equal(fins[0].stream.cauda, 'mudou');
  // O motor leu o fim cru antes de a correção lá chegar: é o caso que o evento conta.
  assert.ok(h.motor.erros.length > 0, 'o motor de mentira viu a diferença');
  h.motor.erros = [];
});

await check('um ficheiro pequeno: nem se pede o fim à parte', async () => {
  const pequeno = m4a([120_000, 100_000]);
  const h = harness({ ficheiro: pequeno });
  const t = h.transmitir('abc');
  await h.andar();
  assert.equal(t.state, 'fulfilled');
  assert.equal(h.pedidos.filter((p) => p.fim === pequeno.length - 1).length, 1, 'o fim vem uma vez, por ordem');
  assert.deepEqual(h.sessao().chegou, []);
  assert.deepEqual(h.disk.get(await t.value.ficheiro), h.final);
});

await check('o início do motor anda bocado a bocado, sem esperar pelo mais lento do lote', async () => {
  const lento = deferred();
  const h = harness({ portao: async (n, p) => { if (p.inicio >= 2_262_144 && p.fim < grande.length - CAUDA) await lento.promise; } });
  const t = h.transmitir('abc');
  await h.andar();
  assert.equal(t.state, 'fulfilled');
  assert.ok(h.sessao().p.seguidos >= 2_262_144 - 64, `o motor já tem os dois primeiros do lote (${h.sessao().p.seguidos})`);
  lento.resolve();
  await h.andar();
  assert.deepEqual(h.disk.get(await t.value.ficheiro), h.final);
});

await check('ao acaso: 40 ficheiros, bocados a chegar por qualquer ordem e a falhar, e o motor nunca lê um byte errado', async () => {
  let semente = 5;
  const acaso = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
  let publicados = 0;
  for (let volta = 0; volta < 40; volta++) {
    const mdats = Array.from({ length: 1 + Math.floor(acaso() * 4) }, () => 50_000 + Math.floor(acaso() * 1_400_000));
    const ficheiro = m4a(mdats);
    let h = null;
    h = harness({
      ficheiro,
      portao: (n, p) => new Promise((r) => h.time.esperar(r, Math.floor(acaso() * 400))),
      status: () => (acaso() < 0.08 ? 503 : 206),
      falharBocado: () => acaso() < 0.08,
    });
    const t = h.transmitir(`v${volta}`);
    for (let i = 0; i < 600 && t.state === 'pending'; i++) await h.time.advance(250);
    assert.notEqual(t.state, 'pending', `volta ${volta}: o transmitir assentou`);
    if (t.state === 'fulfilled') {
      const f = observe(t.value.tipo === 'stream' ? t.value.ficheiro : Promise.resolve(t.value.uri));
      for (let i = 0; i < 2000 && f.state === 'pending'; i++) await h.time.advance(250);
      assert.notEqual(f.state, 'pending', `volta ${volta}: o download assentou`);
      const r = f.value;
      if (f.state === 'fulfilled' && typeof r === 'string') {
        publicados++;
        assert.deepEqual(h.disk.get(r), h.final, `volta ${volta}: o publicado é o do caminho de sempre`);
      }
    } else {
      // Falhar é permitido (a rede de mentira falha muito); deixar lixo ou ler errado não.
      for (let i = 0; i < 200; i++) await h.time.advance(1000);
    }
    assert.deepEqual(h.motor.erros, [], `volta ${volta}: o motor pôde ler bytes errados`);
    assert.deepEqual(h.partes(), [], `volta ${volta}: nenhum .part para trás`);
  }
  assert.ok(publicados >= 20, `a maior parte chega ao fim (${publicados}/40)`);
});

if (failures) {
  console.error(`\n${failures} caso(s) do stream nativo falharam.`);
  process.exitCode = 1;
} else console.log('\nStream pelo download nativo: todos os casos passaram.');
