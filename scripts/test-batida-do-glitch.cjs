// O detetor de batidas do glitch do PC (`src/desktop/glitch/beat.web.ts`).
//
// O que este teste prende é UMA coisa: a deteção tem relógio próprio e não
// depende do laço de desenho. Repare-se que aqui nunca se chama `nivel()` --
// a cadeia visual, a que vem com os quadros -- e mesmo assim todas as batidas
// têm de aparecer. Se alguém voltar a pôr a deteção dentro do desenho, este
// teste fica a zero.
//
// Foi exatamente isso que aconteceu em `fd99a32` (4/9/2026): o laço passou a
// 30 fps para a app aquecer menos e o `return` do estrangulamento ficou ANTES
// do `nivel()`, que na altura fazia as duas coisas. A janela do analisador são
// 21 ms e as leituras passaram a 33 ms de distância: 36% do som deixou de ser
// olhado. Em andamentos rápidos perdiam-se batidas, e não havia teste nenhum a
// dizê-lo -- o efeito continuava a "funcionar".
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

const TAXA = 48000;

/** Um gerador com semente: o teste não pode passar ou falhar à sorte. */
function aleatorio(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Som já depois do passa-banda dos 100-200 Hz, que é o que a cadeia de deteção
 * vê: cada bombo é um seno de 150 Hz a decair. `tau` curto de propósito -- é o
 * bombo seco dos géneros rápidos que mais vezes caía no buraco.
 */
function faixa(bpm, segundos, { tau = 0.022, ganho = 1, semente = 7 } = {}) {
  const rnd = aleatorio(semente);
  const n = Math.ceil(TAXA * segundos);
  const som = new Float32Array(n);
  const passo = (60 / bpm) * TAXA;
  const batidas = [];
  for (let k = 0; Math.round(k * passo) < n; k++) {
    const i0 = Math.round(k * passo);
    batidas.push((i0 / TAXA) * 1000);
    for (let i = 0; i < TAXA * 0.25 && i0 + i < n; i++) {
      som[i0 + i] += Math.sin((2 * Math.PI * 150 * i) / TAXA) * Math.exp(-i / TAXA / tau) * 0.9;
    }
  }
  for (let i = 0; i < n; i++) som[i] = (som[i] + (rnd() * 2 - 1) * 0.004) * ganho;
  return { som, batidas };
}

/**
 * Um mundo de browser só com o que o `beat.web.ts` toca, e com o tempo na
 * nossa mão: nada aqui anda sozinho, tudo anda porque o teste manda.
 */
function montarMundo(som) {
  let agora = 0;
  const temporizadores = new Map();
  let proximoId = 1;

  const analisador = () => ({
    fftSize: 2048,
    smoothingTimeConstant: 0,
    connect() {},
    getFloatTimeDomainData(buf) {
      // As últimas `fftSize` amostras até ao instante atual, como o AnalyserNode.
      const fim = Math.min(som.length, Math.round((agora / 1000) * TAXA));
      for (let i = 0; i < buf.length; i++) {
        const j = fim - buf.length + i;
        buf[i] = j >= 0 ? som[j] : 0;
      }
    },
    getByteFrequencyData(buf) { buf.fill(0); },
  });

  const ouvintesDaPista = [];
  const pista = { addEventListener(nome, fn) { if (nome === 'ended') ouvintesDaPista.push(fn); }, stop() {} };
  const fluxo = {
    getVideoTracks: () => [],
    getAudioTracks: () => [pista],
    getTracks: () => [pista],
    removeTrack() {},
  };

  const caixa = {
    console,
    performance: { now: () => agora },
    navigator: { mediaDevices: { getDisplayMedia: async () => fluxo } },
    window: { addEventListener() {}, removeEventListener() {} },
    AudioContext: class {
      constructor() { this.sampleRate = TAXA; }
      createMediaStreamSource() { return { connect() {} }; }
      createAnalyser() { return analisador(); }
      createBiquadFilter() { return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect() {} }; }
      createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
      async suspend() {} async resume() {} async close() {}
    },
    setInterval(fn, ms) {
      const id = proximoId++;
      temporizadores.set(id, { fn, ms, proximo: agora + ms });
      return id;
    },
    clearInterval(id) { temporizadores.delete(id); },
    setTimeout(fn, ms) {
      const id = proximoId++;
      temporizadores.set(id, { fn, ms, proximo: agora + ms, uma: true });
      return id;
    },
    clearTimeout(id) { temporizadores.delete(id); },
  };
  vm.createContext(caixa);

  /** Anda `ms` no relógio, disparando o que estiver marcado pelo caminho. */
  const andar = (ms, aCadaMs) => {
    const fim = agora + ms;
    while (agora < fim) {
      agora = Math.min(fim, agora + 1);
      for (const [id, t] of [...temporizadores]) {
        if (t.uma) { if (t.proximo <= agora) { temporizadores.delete(id); t.fn(); } continue; }
        while (t.proximo <= agora) { t.proximo += t.ms; t.fn(); }
      }
      aCadaMs?.(agora);
    }
  };

  return {
    caixa, andar, fluxo,
    quandoEstamos: () => agora,
    // Os relógios do detetor (os setInterval); as esperas de um disparo não contam.
    quantosRelogios: () => [...temporizadores.values()].filter((t) => !t.uma).length,
    /** A pista acaba por fora (a casca a fechar o som). */
    acabarPista: () => { for (const fn of ouvintesDaPista.splice(0)) fn(); },
  };
}

function carregar(ficheiro, duplos, caixa) {
  if (ficheiro.endsWith('beat.web.ts')) duplos = { '../aVista.web': carregar('src/desktop/aVista.web.ts', {}, caixa), ...duplos };
  const codigo = ts.transpileModule(fs.readFileSync(path.join(root, ficheiro), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  vm.runInContext(`(function(require,module,exports){${codigo}\n})`, caixa, { filename: ficheiro })(
    (nome) => {
      if (!(nome in duplos)) throw new Error('Falta o duplo: ' + nome);
      return duplos[nome];
    },
    mod, mod.exports,
  );
  return mod.exports;
}

const vazio = () => new Promise((r) => setImmediate(r));

/** Corre uma faixa inteira e devolve os instantes em que a pancada acendeu. */
async function correr(bpm, opcoes = {}) {
  const segundos = opcoes.segundos ?? 12;
  const { som, batidas } = faixa(bpm, segundos, opcoes);
  const mundo = montarMundo(som);
  const { iniciarCaptura } = carregar('src/desktop/glitch/beat.web.ts', {
    '../../lib/compasso': { andamentoDosAtaques: () => null },
  }, mundo.caixa);

  const captura = iniciarCaptura();
  await vazio(); await vazio(); // o getDisplayMedia resolve-se numa microtarefa
  assert.equal(captura.estado(), 'ativa', 'a captura montou');
  assert.equal(mundo.quantosRelogios(), 1, 'o detetor tem relógio próprio, e um só');

  // De propósito: NUNCA se chama nivel(). A deteção não pode depender dela.
  const acendeu = [];
  let anterior = 0;
  mundo.andar(segundos * 1000, (t) => {
    const agora = captura.batida(t);
    if (agora > anterior + 1e-9) acendeu.push(t);
    anterior = agora;
  });
  captura.parar();
  assert.equal(mundo.quantosRelogios(), 0, 'parar() também desliga o relógio do detetor');
  return { batidas, acendeu };
}

/** Casa cada bombo com a primeira pancada que acenda à volta dele. */
function pontuar(batidas, acendeu, desde = 600) {
  const reais = batidas.filter((b) => b >= desde);
  const atrasos = [];
  for (const b of reais) {
    const t = acendeu.find((x) => x >= b - 2 && x <= b + 45);
    if (t !== undefined) atrasos.push(t - b);
  }
  return {
    total: reais.length,
    apanhadas: atrasos.length,
    pct: (100 * atrasos.length) / reais.length,
    atrasoMaximo: atrasos.length ? Math.max(...atrasos) : Infinity,
    atrasoMedio: atrasos.reduce((s, d) => s + d, 0) / (atrasos.length || 1),
    acendimentos: acendeu.filter((x) => x >= desde).length,
  };
}

async function run() {
  // --- Nenhum andamento perde batidas -------------------------------------
  // Os rápidos são os que importam: era aí que o buraco de 12 ms mordia. A
  // 190 BPM com o detetor no laço de desenho isto andava pelos 88-95%.
  for (const bpm of [90, 120, 150, 175, 190]) {
    const { batidas, acendeu } = await correr(bpm);
    const p = pontuar(batidas, acendeu);
    assert.ok(p.total >= 15, `${bpm} BPM: a faixa tem bombos que cheguem (${p.total})`);
    assert.equal(p.apanhadas, p.total,
      `a ${bpm} BPM apanharam-se ${p.apanhadas} de ${p.total} bombos (${p.pct.toFixed(0)}%)`);
    // Cair NA batida: o relógio é de 5 ms, por isso a pancada nunca pode
    // chegar com o atraso de um quadro. Era o "não faz no beat".
    assert.ok(p.atrasoMaximo <= 12,
      `a ${bpm} BPM a pancada chegou ${p.atrasoMaximo.toFixed(0)} ms depois do bombo`);
    // E não pode acender entre batidas: o tremor constante foi afinado para
    // fora, e mais sensibilidade não pode trazê-lo de volta.
    assert.ok(p.acendimentos <= p.total * 1.1,
      `a ${bpm} BPM acendeu ${p.acendimentos} vezes para ${p.total} bombos`);
  }

  // --- Uma faixa baixa não é uma faixa sem batidas -------------------------
  // O limiar é adaptativo ao volume da faixa; -12 dB não pode mudar nada.
  for (const bpm of [120, 190]) {
    const { batidas, acendeu } = await correr(bpm, { ganho: 0.25, semente: 23 });
    const p = pontuar(batidas, acendeu);
    assert.equal(p.apanhadas, p.total,
      `a ${bpm} BPM e -12 dB apanharam-se ${p.apanhadas} de ${p.total}`);
  }

  // --- Um bombo mais gordo também ------------------------------------------
  const { batidas, acendeu } = await correr(128, { tau: 0.055, semente: 99 });
  const gordo = pontuar(batidas, acendeu);
  assert.equal(gordo.apanhadas, gordo.total,
    `com o bombo largo apanharam-se ${gordo.apanhadas} de ${gordo.total}`);

  // --- O silêncio é silêncio ------------------------------------------------
  const mudo = await correr(120, { ganho: 0, segundos: 6 });
  assert.equal(mudo.acendeu.length, 0, 'sem som não acende nada');

  // --- Uma captura para a app inteira (11/11) ------------------------------
  // O efeito parava até a um clique: cada música pedia outra captura, e o
  // getDisplayMedia sem um gesto falha. Agora passa de uma capa para a outra.
  {
    const { som } = faixa(120, 4);
    const mundo = montarMundo(som);
    let pedidos = 0;
    const pedirOriginal = mundo.caixa.navigator.mediaDevices.getDisplayMedia;
    mundo.caixa.navigator.mediaDevices.getDisplayMedia = async (...args) => { pedidos++; return pedirOriginal(...args); };
    const adeus = new Map();
    let proximo = 1;
    mundo.caixa.setTimeout = (fn) => { const id = proximo++; adeus.set(id, fn); return id; };
    mundo.caixa.clearTimeout = (id) => { adeus.delete(id); };
    const { pedirCaptura, largarCaptura } = carregar('src/desktop/glitch/beat.web.ts', {
      '../../lib/compasso': { andamentoDosAtaques: () => null },
    }, mundo.caixa);

    const a = pedirCaptura();
    await vazio(); await vazio();
    assert.equal(a.estado(), 'ativa', 'a primeira capa monta a captura');
    mundo.andar(3000);
    let acendeu = false;
    mundo.andar(1000, (t) => { if (a.batida(t) > 0) acendeu = true; });
    assert.ok(acendeu, 'a captura ouve as batidas');

    // A música acaba e a capa seguinte monta-se: a mesma captura, sem pedir outra.
    largarCaptura(a);
    const b = pedirCaptura();
    assert.equal(b, a, 'a capa da música seguinte recebe a mesma captura');
    assert.equal(pedidos, 1, 'sem um getDisplayMedia novo (sem um gesto, falhava)');
    assert.equal(b.batida(mundo.quandoEstamos()), 0, 'mas a batida da música anterior esquece-se');
    assert.equal(adeus.size, 0, 'a folga para parar foi desmarcada');

    // Largada por todos: suspende-se, e depois da folga pára de vez.
    largarCaptura(b);
    assert.equal(mundo.quantosRelogios(), 0, 'suspensa, o relógio do detetor pára');
    assert.equal(adeus.size, 1, 'marca-se a paragem');
    for (const fn of [...adeus.values()]) fn();
    assert.equal(b.terminou(), true, 'depois da folga, parou');
    const c = pedirCaptura();
    await vazio(); await vazio();
    assert.notEqual(c, a, 'uma nova, depois de parada');
    assert.equal(pedidos, 2);
    largarCaptura(c);
    for (const fn of [...adeus.values()]) fn();
  }


  // --- Quem pede acorda-a (20/12) -------------------------------------------
  // A Seda da Home larga a captura a cada pausa e pede-a outra vez ao tocar; vir do Now
  // Playing também a deixava largada. Pedida dentro da folga vinha suspensa, e só a capa
  // (com o seu definirAtiva) a acordava: a Seda ficava sem uma única batida.
  {
    const { som } = faixa(120, 8);
    const mundo = montarMundo(som);
    const { pedirCaptura, largarCaptura } = carregar('src/desktop/glitch/beat.web.ts', {
      '../../lib/compasso': { andamentoDosAtaques: () => null },
    }, mundo.caixa);
    const a = pedirCaptura('yt:um');
    await vazio(); await vazio();
    mundo.andar(1000);
    largarCaptura(a); // a pausa
    assert.equal(mundo.quantosRelogios(), 0, 'largada por todos, suspende-se');
    mundo.andar(2000);
    const b = pedirCaptura('yt:um'); // o play, dois segundos depois: dentro da folga
    assert.equal(b, a, 'a mesma captura');
    assert.equal(mundo.quantosRelogios(), 1, 'quem a pede acorda-a, sem precisar de chamar definirAtiva');
    let ataques = 0;
    let visto = b.ultimoAtaque()?.ms ?? 0;
    mundo.andar(4000, () => { const u = b.ultimoAtaque(); if (u && u.ms !== visto) { visto = u.ms; ataques++; } });
    assert.ok(ataques >= 6, `depois da pausa, os bombos voltam a chegar (${ataques} em 4 s a 120 BPM)`);

    // Um segundo dono da mesma música não apaga o que o primeiro ia ouvindo; outra música sim.
    const antes = b.ultimoAtaque();
    const c = pedirCaptura('yt:um');
    assert.deepEqual(c.ultimoAtaque(), antes, 'quem chega com a mesma música não esquece os ataques');
    const d = pedirCaptura('yt:dois');
    assert.equal(d.ultimoAtaque(), null, 'uma música nova esquece-os');
    largarCaptura(b); largarCaptura(c); largarCaptura(d);
    assert.equal(mundo.quantosRelogios(), 0);
  }

  // --- A janela escondida suspende todos, num sítio só (20/12) ----------------
  {
    const { som } = faixa(120, 3);
    const mundo = montarMundo(som);
    let aoMudar = null;
    let tapar, semVista;
    mundo.caixa.document = {
      hidden: false,
      documentElement: { toggleAttribute(nome, sim) { if (nome === 'data-sem-vista') semVista = sim; } },
      addEventListener(nome, fn) { if (nome === 'visibilitychange') aoMudar = fn; if (nome === 'duotone:tapada') tapar = (sim) => fn({ detail: sim }); },
    };
    const { pedirCaptura, largarCaptura } = carregar('src/desktop/glitch/beat.web.ts', {
      '../../lib/compasso': { andamentoDosAtaques: () => null },
    }, mundo.caixa);
    const a = pedirCaptura();
    await vazio(); await vazio();
    assert.equal(mundo.quantosRelogios(), 1);
    mundo.caixa.document.hidden = true; aoMudar();
    assert.equal(mundo.quantosRelogios(), 0, 'escondida, o detetor pára');
    const b = pedirCaptura();
    assert.equal(mundo.quantosRelogios(), 0, 'e quem a pede escondida não a acorda');
    mundo.caixa.document.hidden = false; aoMudar();
    assert.equal(mundo.quantosRelogios(), 1, 'à vista outra vez, acorda');
    // Tapada por completo por outra janela (22/12: um jogo em ecrã inteiro) é o mesmo que escondida.
    tapar(true);
    assert.equal(mundo.quantosRelogios(), 0, 'tapada, o detetor pára');
    assert.equal(semVista, true, 'e as animações sem fim do CSS também');
    tapar(false);
    assert.equal(mundo.quantosRelogios(), 1, 'destapada, acorda');
    assert.equal(semVista, false);
    largarCaptura(a); largarCaptura(b);
  }

  // --- Na casca do Tauri, sem motor ainda: espera por ele, nunca pede o ecrã (20/12) ----
  {
    const { som } = faixa(120, 4);
    const mundo = montarMundo(som);
    let pedidosAoEcra = 0;
    mundo.caixa.navigator.mediaDevices.getDisplayMedia = async () => { pedidosAoEcra++; throw new Error('não no WebView2'); };
    mundo.caixa.window.__TAURI_INTERNALS__ = {};
    const { pedirCaptura, largarCaptura } = carregar('src/desktop/glitch/beat.web.ts', {
      '../../lib/compasso': { andamentoDosAtaques: () => null },
    }, mundo.caixa);
    const a = pedirCaptura();
    await vazio(); await vazio();
    assert.notEqual(a.estado(), 'ativa', 'ainda sem motor');
    assert.equal(a.terminou(), false, 'sem motor não é uma falha: fica à espera');
    mundo.andar(2500);
    await vazio(); await vazio();
    assert.equal(pedidosAoEcra, 0, 'nunca vai ao getDisplayMedia na casca');
    let doMotor = 0;
    mundo.caixa.window.__duotoneMotor = { fluxoDoSom: () => { doMotor++; return mundo.fluxo; } };
    mundo.andar(1100);
    await vazio(); await vazio();
    assert.equal(a.estado(), 'ativa', 'o motor arrancou: a captura monta-se sozinha, sem gesto');
    assert.equal(doMotor, 1);

    // A pista morre por fora: quem a tem não fica com uma captura morta.
    mundo.acabarPista();
    a.batida(mundo.quandoEstamos()); // uma leitura qualquer de quem a tem
    await vazio(); await vazio();
    assert.equal(doMotor, 2, 'a leitura seguinte pede outra ao motor');
    assert.equal(a.estado(), 'ativa', 'e a mesma fachada volta a ouvir');
    // Outra vez logo a seguir: espera o intervalo, sem pedir ao motor a cada fotograma.
    mundo.acabarPista();
    for (let i = 0; i < 30; i++) a.batida(mundo.quandoEstamos());
    assert.equal(doMotor, 2, 'dentro do intervalo não se pede outra');
    assert.equal(a.estado(), 'indisponivel');
    mundo.andar(3100);
    a.batida(mundo.quandoEstamos());
    await vazio(); await vazio();
    assert.equal(doMotor, 3, 'passado o intervalo, sim');
    assert.equal(a.estado(), 'ativa');
    largarCaptura(a);
  }

  // --- Na casca do Tauri, ligada ao grafo do motor (21/12) ----------------------
  // O João, na 9.0.2: os efeitos reativos só reagiam à primeira música; ao mudar, a capa
  // e a Seda ficavam desligadas. A batida lia uma cópia da pista do motor num segundo
  // AudioContext, que se suspendia e retomava a cada troca. Agora liga-se ao grafo do
  // motor, no contexto dele: nada se suspende, nada se fecha, e a música muda à vontade.
  {
    const { som } = faixa(120, 60);
    const mundo = montarMundo(som);
    const registo = [];
    mundo.caixa.window.__TAURI_INTERNALS__ = { invoke: (_cmd, a) => { registo.push(a.texto); } };
    const Base = mundo.caixa.AudioContext;
    const ctxMotor = new Base();
    ctxMotor.state = 'running';
    let suspensoes = 0, fechos = 0, retomas = 0, contextosNovos = 0, fluxos = 0;
    ctxMotor.suspend = async () => { suspensoes++; };
    ctxMotor.close = async () => { fechos++; };
    ctxMotor.resume = async () => { retomas++; };
    mundo.caixa.AudioContext = class extends Base { constructor() { super(); contextosNovos++; } };
    const ligados = new Set();
    const saida = { connect(n) { ligados.add(n); }, disconnect(n) { ligados.delete(n); } };
    mundo.caixa.window.__duotoneMotor = {
      tomadaDoSom: () => ({ ctx: ctxMotor, saida }),
      fluxoDoSom: () => { fluxos++; return mundo.fluxo; },
    };
    const adeus = new Map();
    let proximo = 1;
    mundo.caixa.setTimeout = (fn) => { const id = proximo++; adeus.set(id, fn); return id; };
    mundo.caixa.clearTimeout = (id) => { adeus.delete(id); };
    const { pedirCaptura, largarCaptura } = carregar('src/desktop/glitch/beat.web.ts', {
      '../../lib/compasso': { andamentoDosAtaques: () => null },
    }, mundo.caixa);

    const contar = (captura, ms) => {
      let n = 0;
      let visto = captura.ultimoAtaque()?.ms ?? 0;
      mundo.andar(ms, () => { const u = captura.ultimoAtaque(); if (u && u.ms !== visto) { visto = u.ms; n++; } });
      return n;
    };

    // A primeira música: a Seda e a capa do Now Playing.
    let seda = pedirCaptura();
    let capa = pedirCaptura('yt:um');
    await vazio(); await vazio();
    assert.equal(capa.estado(), 'ativa');
    assert.equal(ligados.size, 1, 'liga-se à saída do motor por um nó só (o que desfaz o volume)');
    assert.ok(contar(capa, 4000) >= 6, 'a primeira música bate');

    // Cinco trocas de música: a capa larga e pede com a música nova, a Seda larga e pede
    // (o isPlaying cai durante a troca), umas vezes juntas, outras não.
    for (let i = 2; i <= 6; i++) {
      largarCaptura(capa);
      if (i % 2 === 0) { largarCaptura(seda); seda = null; }
      mundo.andar(300);
      if (!seda) seda = pedirCaptura();
      capa = pedirCaptura(`yt:${i}`);
      const n = contar(capa, 4000);
      assert.ok(n >= 6, `a música ${i} também bate na capa (${n} em 4 s a 120 BPM)`);
      assert.ok(seda.batida(mundo.quandoEstamos()) >= 0 && seda.ultimoAtaque(), `e na Seda (música ${i})`);
    }

    // Uma pausa longa (todos largam mais do que a folga) e volta a tocar.
    largarCaptura(capa); largarCaptura(seda);
    for (const fn of [...adeus.values()]) fn();
    assert.equal(ligados.size, 0, 'parada de vez, os nós saem do grafo do motor');
    capa = pedirCaptura('yt:7');
    await vazio(); await vazio();
    assert.equal(capa.estado(), 'ativa');
    assert.ok(contar(capa, 4000) >= 6, 'depois de parada, uma captura nova volta a bater');

    assert.equal(contextosNovos, 0, 'nenhum AudioContext novo: é o do motor');
    assert.equal(suspensoes, 0, 'o contexto do motor nunca se suspende (calava a música)');
    assert.equal(fechos, 0, 'nem se fecha');
    assert.equal(retomas, 0, 'nem se retoma daqui');
    assert.equal(fluxos, 0, 'nem se pede a cópia da pista');
    assert.ok(registo.some((l) => /ligada ao motor/.test(l)), 'o registo da casca diz de onde vem o som');

    // A vigia: com donos e à vista, uma de dentro largada por engano acorda na leitura.
    capa.definirAtiva(false);
    assert.equal(mundo.quantosRelogios(), 0);
    capa.batida(mundo.quandoEstamos());
    assert.equal(mundo.quantosRelogios(), 1, 'quem a lê acorda-a');
    assert.ok(registo.some((l) => /acordada por quem a lia/.test(l)));
    largarCaptura(capa);
    for (const fn of [...adeus.values()]) fn();
  }

  // --- O silêncio teimoso fica no registo, uma vez (21/12) ------------------------
  {
    const mundo = montarMundo(new Float32Array(48000 * 30));
    const registo = [];
    mundo.caixa.window.__TAURI_INTERNALS__ = { invoke: (_cmd, a) => { registo.push(a.texto); } };
    const ctxMotor = new mundo.caixa.AudioContext();
    ctxMotor.state = 'running';
    mundo.caixa.window.__duotoneMotor = { tomadaDoSom: () => ({ ctx: ctxMotor, saida: { connect() {}, disconnect() {} } }) };
    const { pedirCaptura, largarCaptura } = carregar('src/desktop/glitch/beat.web.ts', {
      '../../lib/compasso': { andamentoDosAtaques: () => null },
    }, mundo.caixa);
    const a = pedirCaptura();
    await vazio(); await vazio();
    mundo.andar(25_000);
    assert.equal(registo.filter((l) => /silêncio exato/.test(l)).length, 1, 'uma linha só, ao fim de 10 s');
    largarCaptura(a);
  }

  // --- A voz não é bombo, e o volume não muda o efeito (21/12) -------------------
  // O João, na app de teste: "às vezes sinto que não tocou um grave mas vê-se o efeito
  // visual, ou então na voz do artista", e "o quão alto está o volume influencia a
  // intensidade do efeito". Aqui o grafo filtra a sério (os biquads do Web Audio, RBJ), e
  // as músicas têm bombo, baixo, pratos e uma voz com sílabas. O passa-banda de antes
  // (150 Hz, Q 1,1) dava 3 ataques por segundo só com a voz, e com a voz alta 59 a mais
  // contra 34 dos 38 bombos.
  {
    const biquad = (x, tipo, f0, Q) => {
      const w0 = (2 * Math.PI * f0) / TAXA, c = Math.cos(w0), s = Math.sin(w0);
      const al = s / (2 * (tipo === 'lowpass' || tipo === 'highpass' ? Math.pow(10, Q / 20) : Q));
      const [b0, b1, b2] = tipo === 'lowpass' ? [(1 - c) / 2, 1 - c, (1 - c) / 2]
        : tipo === 'bandpass' ? [al, 0, -al] : (() => { throw new Error('filtro ' + tipo); })();
      const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
      const y = new Float32Array(x.length);
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < x.length; i++) {
        const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
        x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
      }
      return y;
    };
    /** Um grafo que soma, filtra e multiplica de verdade: cada nó calcula o sinal inteiro, e guarda-o. */
    const grafoReal = (mundo, som, volumeEm, atrasoDoSomMs) => {
      const nos = [];
      const no = (calc) => nos[nos.push({
        entradas: [], _sinal: null, connect(d) { d.entradas.push(this); return d; }, disconnect() {},
        sinal() {
          if (!this._sinal) {
            const xs = this.entradas.map((e) => e.sinal());
            this._sinal = calc(xs.length === 1 ? xs[0] : xs.reduce((a, b) => a.map((v, i) => v + b[i])));
          }
          return this._sinal;
        },
      }) - 1];
      // O volume entra no `<audio>`, antes do grafo: a música chega já com ele, amostra a amostra,
      // e o que já estava no buffer do elemento ainda sai com o volume de antes (o atraso).
      const daMusica = Float32Array.from(som, (v, i) => v * volumeEm((i / TAXA) * 1000 - atrasoDoSomMs));
      const saida = no(() => daMusica);
      saida.sinal = () => daMusica;
      const ctx = {
        sampleRate: TAXA, state: 'running',
        createAnalyser() {
          const a = no((x) => x);
          a.fftSize = 2048;
          a.getFloatTimeDomainData = (buf) => {
            const s = a.sinal();
            const fim = Math.min(s.length, Math.round((mundo.quandoEstamos() / 1000) * TAXA));
            for (let i = 0; i < buf.length; i++) { const j = fim - buf.length + i; buf[i] = j >= 0 ? s[j] : 0; }
          };
          a.getByteFrequencyData = (b) => b.fill(0);
          return a;
        },
        createBiquadFilter() {
          const b = no((x) => biquad(x, b.type, b.frequency.value, b.Q.value));
          b.type = 'lowpass'; b.frequency = { value: 350 }; b.Q = { value: 1 };
          return b;
        },
        createGain() {
          // Cada valor fica com o instante em que se pôs, e o sinal refaz-se: o ganho muda no tempo.
          const mudancas = [[0, 1]];
          const g = no((x) => x.map((v, i) => {
            const ms = (i / TAXA) * 1000;
            let k = mudancas.length - 1;
            while (k > 0 && mudancas[k][0] > ms) k--;
            return v * mudancas[k][1];
          }));
          g.gain = {
            get value() { return mudancas[mudancas.length - 1][1]; },
            set value(v) { mudancas.push([mundo.quandoEstamos(), v]); for (const n of nos) n._sinal = null; },
          };
          return g;
        },
        async suspend() { throw new Error('o contexto do motor não se suspende'); },
        async close() { throw new Error('nem se fecha'); },
      };
      return { tomadaDoSom: () => ({ ctx, saida, volume: () => volumeEm(mundo.quandoEstamos()) }) };
    };
    const ruido = aleatorio(11);
    const bombo = (som, t, amp) => {
      const i0 = Math.round(t * TAXA);
      for (let i = 0; i < TAXA * 0.35 && i0 + i < som.length; i++) {
        const s = i / TAXA;
        som[i0 + i] += amp * Math.sin(2 * Math.PI * (50 * s + 1.8 * (1 - Math.exp(-s / 0.03)))) * Math.exp(-s / 0.12);
      }
    };
    const voz = (som, semente, amp) => {
      const r = aleatorio(semente);
      for (let t = 0.5; t < som.length / TAXA;) {
        const dur = 0.12 + r() * 0.26, f0 = 110 + r() * 110, i0 = Math.round(t * TAXA);
        for (let i = 0; i < dur * TAXA && i0 + i < som.length; i++) {
          const s = i / TAXA, env = Math.min(1, s / 0.012) * Math.min(1, (dur - s) / 0.03);
          const f = f0 * (1 + 0.012 * Math.sin(2 * Math.PI * 5.5 * s));
          let v = 0;
          for (let h = 1; h <= 8; h++) v += Math.sin(2 * Math.PI * f * h * s) / h;
          som[i0 + i] += amp * env * v * 0.5;
        }
        t += dur + 0.03 + r() * 0.12;
      }
    };
    const baixoEPratos = (som, bpm) => {
      const notas = [55, 65.4, 73.4, 49], passo = (60 / bpm) * 2;
      for (let k = 0; k * passo * TAXA < som.length; k++) {
        const i0 = Math.round(k * passo * TAXA);
        for (let i = 0; i < passo * TAXA && i0 + i < som.length; i++) {
          const s = i / TAXA;
          som[i0 + i] += 0.3 * Math.min(1, s / 0.015) * Math.exp(-s / 0.8) * Math.sin(2 * Math.PI * notas[k % 4] * s);
        }
      }
      for (let k = 0; (k * 30 / bpm) * TAXA < som.length; k++) {
        const i0 = Math.round((k * 30 / bpm) * TAXA);
        let p = 0;
        for (let i = 0; i < 0.05 * TAXA && i0 + i < som.length; i++) { const n = ruido() * 2 - 1; som[i0 + i] += 0.12 * (n - p) * Math.exp(-i / TAXA / 0.015); p = n; }
      }
    };
    const S = 20;
    const ouvir = async (som, volumeEm, atrasoDoSomMs = 0, pesos = null) => {
      const mundo = montarMundo(som);
      mundo.caixa.window.__duotoneMotor = grafoReal(mundo, som, volumeEm, atrasoDoSomMs);
      const { pedirCaptura, largarCaptura } = carregar('src/desktop/glitch/beat.web.ts', {
        '../../lib/compasso': { andamentoDosAtaques: () => null },
      }, mundo.caixa);
      const c = pedirCaptura();
      await vazio(); await vazio();
      const vistos = [];
      let antes = null;
      mundo.andar(S * 1000, () => {
        const u = c.ultimoAtaque();
        if (u && u.ms !== antes) { antes = u.ms; vistos.push(u.ms); }
        if (pesos && u) pesos.set(u.ms, c.peso());
      });
      largarCaptura(c);
      return vistos.filter((t) => t > 500);
    };
    const contar = (vistos, bombos) => {
      const k = bombos.filter((t) => t > 500 && t < S * 1000 - 200);
      const perto = (x, t) => x >= t - 10 && x <= t + 70;
      return { certos: k.filter((t) => vistos.some((x) => perto(x, t))).length, total: k.length, aMais: vistos.filter((x) => !k.some((t) => perto(x, t))).length };
    };

    // Só a voz: quase nada (era 3 por segundo).
    const soVoz = new Float32Array(TAXA * S);
    voz(soVoz, 3, 0.35);
    const daVoz = contar(await ouvir(soVoz, () => 1), []);
    assert.ok(daVoz.aMais <= 15, `só com a voz, ${daVoz.aMais} ataques em ${S} s`);

    // A voz alta e o bombo baixo: os bombos todos, e poucos a mais (eram 34/38 e 59 a mais).
    const musica = new Float32Array(TAXA * S);
    const bombos = [];
    for (let t = 0; t < S; t += 0.5) { bombo(musica, t, 0.5); bombos.push(t * 1000); }
    voz(musica, 9, 0.5);
    baixoEPratos(musica, 120);
    const cheio = contar(await ouvir(musica, () => 1), bombos);
    assert.ok(cheio.certos >= cheio.total - 1, `com a voz alta, ${cheio.certos} de ${cheio.total} bombos`);
    assert.ok(cheio.aMais <= 16, `com a voz alta, ${cheio.aMais} ataques que não são bombos`);

    // O peso (22/12): um bombo a um quinto da altura dos outros pesa bem menos, e um forte pesa tudo.
    const alternados = new Float32Array(TAXA * S);
    for (let i = 0, t = 0; t < S; t += 1, i++) bombo(alternados, t, i % 2 ? 0.12 : 0.6);
    const pesos = new Map();
    await ouvir(alternados, () => 1, 0, pesos);
    const doLado = (impar) => [...pesos].filter(([ms]) => ms > 1500 && Math.round(ms / 1000) % 2 === impar).map(([, p]) => p);
    assert.ok(doLado(0).length > 3 && doLado(0).every((p) => p > 0.85), `os fortes: ${doLado(0)}`);
    assert.ok(doLado(1).length > 3 && doLado(1).every((p) => p < 0.4), `os fracos: ${doLado(1)}`);

    // O volume da app a um quarto: o mesmo efeito (desfaz-se o volume, que entra antes do grafo).
    const baixinho = contar(await ouvir(musica, () => 0.25), bombos);
    assert.deepEqual(baixinho, cheio, 'com o volume a 25 % vê-se o mesmo que a 100 %');
    // E no fundo da barra (-48 dB; até 21/12 abaixo de 0,02 não se desfazia nada, o João:
    // "devia ser constante mesmo com o volume"). Só o mudo cala o efeito.
    const noFundo = contar(await ouvir(musica, () => 1 / 256), bombos);
    assert.deepEqual(noFundo, cheio, 'no fundo da barra vê-se o mesmo que a 100 %');
    const mudo = await ouvir(musica, () => 0);
    assert.equal(mudo.length, 0, 'com o som mudo não há bombos');

    // Mexer no volume a meio não é um bombo: o salto do botão não conta, nem com o som do
    // elemento a chegar 20 ms depois do volume novo (o que estava no buffer).
    const mexido = await ouvir(musica, (ms) => (ms < 7250 ? 0.25 : 1), 20); // entre dois bombos (7,0 s e 7,5 s)
    assert.ok(!mexido.some((x) => x > 7250 && x < 7450), 'subir o volume entre dois bombos não acende nada');
  }

  // O volume que o motor dá é o que chega à tomada: o do `<audio>` e o ganho fino da barra
  // (a `margem`), que a página lhe manda à parte.
  {
    const motor = fs.readFileSync(path.join(root, 'src/desktop/motorDeAudio.web.tsx'), 'utf8').replace(/\r\n/g, '\n');
    assert.match(motor, /saida: g\.margem, volume: \(\) => ativa\(g\)\.audio\.volume \* g\.fino \}/);
    assert.match(motor, /g\.fino = Number\.isFinite\(fino\) && fino > 0 && fino <= 1 \? fino : 1;/);
    const loja = fs.readFileSync(path.join(root, 'src/state/player.ts'), 'utf8');
    assert.match(loja, /ponte\.aplicarEqualizador\(\{ ganhos, compensacao, fino: ganhoFinoEnviado \}\)/);
  }

  console.log('Batida do glitch: relógio próprio, nenhum bombo perdido de 90 a 190 BPM, quieto em silêncio, a captura partilhada acorda com quem a pede, no Tauri liga-se ao grafo do motor sem suspender nada, a voz não é bombo e o volume não muda o efeito.');
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
