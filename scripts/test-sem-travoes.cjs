// Nada prende a thread que desenha (30/12, o João: "voltou a encravar na animação de abrir as
// músicas", e "verificar se não está a criar estes lags antes de se criar builds").
//
// As causas que já se provaram no iPhone, todas à espera de alguém na thread principal:
//   24/12  o degradê do Expo pintado no processador      -> test-degrade.ts
//   24/12  a sessão de áudio ligada na principal          -> aqui
//   24/12  a música a entrar antes de a folha arrancar    -> test-folha-antes-da-musica.cjs
//   30/12  o `currentDate()` do expo-video no timeUpdate  -> aqui
//
// Lê o Swift dos nossos módulos e o do expo-video já com os remendos do prebuild. Não mede
// fotogramas: isso é o `abertura_lenta` do iPhone (.claude/decisoes/leitor-ios.md).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '..');
const { patchTimeUpdates } = require('../plugins/velocidade-expo-video.js');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8').replace(/\r\n/g, '\n');

/** O que espera por outro processo, pelo disco ou por outra thread. */
const PRENDE = [
  [/\.?currentDate\(\)/, 'currentDate() espera pelo item a carregar'],
  [/\bcurrentLiveTimestamp:\s*\w+\.|\bcurrentOffsetFromLive:\s*\w+\./, 'a hora de um direto, que chama o currentDate()'],
  [/\b(accessLog|errorLog)\(\)/, 'accessLog()/errorLog() pergunta ao servidor de média'],
  [/\b(Data|String|NSData|NSImage|UIImage)\(contentsOf/, 'ler um ficheiro ou a rede'],
  [/\bcopyCGImage\(/, 'tirar uma imagem de um vídeo'],
  [/\bAVAssetReader\(|\bAVAudioFile\(/, 'ler o áudio'],
  [/\.setActive\(|\.setCategory\(/, 'a sessão de áudio'],
  [/\.wait\(|\bsleep\(|\busleep\(|Thread\.sleep/, 'esperar'],
  [/DispatchQueue\.main\.sync/, 'esperar pela principal'],
];

/**
 * O que se aceita na principal, com o motivo. O que corre enquanto o leitor abre não entra
 * aqui: o sítio dele é uma fila à parte.
 */
const ACEITES = {
  'modules/duotone-escuta/ios/DuotoneEscutaModule.swift: a sessão de áudio': 'o microfone do "What\'s playing?", só no toque do botão dele',
};

/** Sem comentários nem o miolo dos textos, com as linhas no mesmo sítio. */
function limpar(fonte) {
  return fonte.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"/g, (t) => (t[0] === '"' ? '""' : t.replace(/[^\n]/g, ' ')));
}
/** O bloco que abre na primeira chaveta depois de `de`. */
function bloco(fonte, de) {
  const abre = fonte.indexOf('{', de);
  if (abre < 0) return '';
  let nivel = 0;
  for (let i = abre; i < fonte.length; i++) {
    if (fonte[i] === '{') nivel++;
    else if (fonte[i] === '}' && --nivel === 0) return fonte.slice(abre, i + 1);
  }
  return fonte.slice(abre);
}
/** Os bocados que correm na thread principal: a vigia da posição, o main.async, o runOnQueue(.main) e as props das vistas. */
function naPrincipal(fonte) {
  const blocos = [];
  for (const m of fonte.matchAll(/addPeriodicTimeObserver\([^{]*?queue:\s*(\.main|nil|DispatchQueue\.main)/g)) blocos.push([m.index, bloco(fonte, m.index)]);
  for (const m of fonte.matchAll(/DispatchQueue\.main\.async(?:After)?\b/g)) blocos.push([m.index, bloco(fonte, m.index)]);
  for (const m of fonte.matchAll(/\bProp\(/g)) blocos.push([m.index, bloco(fonte, m.index)]);
  for (const m of fonte.matchAll(/\}\s*\.runOnQueue\(\.main\)/g)) {
    let nivel = 0, i = m.index;
    for (; i >= 0; i--) { if (fonte[i] === '}') nivel++; else if (fonte[i] === '{' && --nivel === 0) break; }
    blocos.push([i, fonte.slice(i, m.index + 1)]);
  }
  return blocos;
}
/** Um trabalho mandado para outra fila de dentro do bloco já não é da principal. */
function semOutrasFilas(corpo) {
  let s = corpo;
  for (;;) {
    const m = /(?:DispatchQueue\.global\([^)]*\)|\b\w*[fF]ila\w*)\.async(?:After)?\b/.exec(s);
    if (!m) return s;
    const b = bloco(s, m.index);
    s = s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index + m[0].length).replace(b, b.replace(/[^\n]/g, ' '));
  }
}
function travoes(fonte) {
  const limpa = limpar(fonte), achados = [];
  // E as funções do mesmo ficheiro que esses bocados chamam, e as que elas chamam.
  const funcoes = new Map([...limpa.matchAll(/\bfunc\s+(\w+)/g)].map((m) => [m[1], [m.index, bloco(limpa, m.index)]]));
  const porVer = naPrincipal(limpa), vistas = new Set();
  for (const [em, corpo] of porVer) {
    const seu = semOutrasFilas(corpo);
    for (const m of seu.matchAll(/\b(\w+)\(/g)) {
      if (!funcoes.has(m[1]) || vistas.has(m[1])) continue;
      vistas.add(m[1]);
      porVer.push(funcoes.get(m[1]));
    }
    for (const [padrao, porque] of PRENDE) {
      const m = padrao.exec(seu);
      if (m) achados.push({ linha: limpa.slice(0, em).split('\n').length + seu.slice(0, m.index).split('\n').length - 1, porque });
    }
  }
  return achados;
}
function swift(pasta) {
  return fs.readdirSync(path.join(raiz, pasta), { withFileTypes: true }).flatMap((e) => {
    const f = `${pasta}/${e.name}`;
    return e.isDirectory() ? swift(f) : e.name.endsWith('.swift') ? [f] : [];
  });
}

let falhas = 0;
function caso(nome, f) {
  try { f(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}\n    ${e.message}`); }
}

const VIGIA = 'node_modules/expo-video/ios/VideoPlayerObserver.swift';
const original = ler(VIGIA)
  .replace(/ *\/\/ Duotone: currentDate\(\)[^\n]*\n/, '')
  .replace('currentLiveTimestamp: nil', 'currentLiveTimestamp: owner.currentLiveTimestamp')
  .replace('currentOffsetFromLive: nil', 'currentOffsetFromLive: owner.currentOffsetFromLive')
  .replace('bufferedPosition: -1', 'bufferedPosition: owner.bufferedPosition')
  .replace('guard let self, let player else {', 'guard let self, let player, let owner else {');

caso('a verificação apanha o encravar da 9.6.6 (o expo-video sem o remendo)', () => {
  assert.ok(travoes(original).length > 0, 'com o código de origem tinha de falhar');
});
caso('o remendo tira-o, aplica-se duas vezes sem mudar nada, e avisa se o Expo mudar', () => {
  const p = patchTimeUpdates(original);
  assert.deepEqual(travoes(p), []);
  assert.match(p, /currentTime: player\.currentTime\(\)\.seconds,/, 'a posição continua a ir');
  assert.doesNotMatch(p.slice(p.indexOf('startOrUpdateTimeUpdates'), p.indexOf('func stopTimeUpdates')), /owner/);
  assert.equal(patchTimeUpdates(p), p);
  assert.equal(patchTimeUpdates(original.replace(/\n/g, '\r\n')), p.replace(/\n/g, '\r\n'));
  assert.throws(() => patchTimeUpdates('outra coisa'), /time update guard changed/);
});
caso('o prebuild e a build levam o remendo', () => {
  assert.match(ler('plugins/velocidade-expo-video.js'), /patchTimeUpdates\(como\)/);
  assert.match(ler('scripts/verificar-velocidade-ios.mjs'), /VideoPlayerObserver\\\.swift in Sources/);
  assert.ok(JSON.parse(ler('package.json')).expo.autolinking.ios.buildFromSource.includes('expo-video'));
  assert.ok(ler('app.json').includes('./plugins/velocidade-expo-video'));
});
caso('ninguém lê do evento o que o remendo deixou de mandar', () => {
  for (const f of ['src/components/YouTubePlayerView.tsx', 'src/components/PreEscutaDoRefrao.tsx']) {
    for (const m of ler(f).matchAll(/'timeUpdate', \(([^)]*)\)/g)) assert.ok(['', '{ currentTime }'].includes(m[1]), `${f}: ${m[0]}`);
  }
});

caso('a verificação conhece as formas de correr na principal', () => {
  const mau = (s) => travoes(s).length;
  assert.equal(mau('DispatchQueue.main.async { try? s.setActive(true) }'), 1);
  assert.equal(mau('AsyncFunction("x") { let d = try Data(contentsOf: u) }.runOnQueue(.main)'), 1);
  assert.equal(mau('p.addPeriodicTimeObserver(forInterval: i, queue: nil) { _ in i.accessLog() }'), 1);
  assert.equal(mau('DispatchQueue.main.async { fila.async { try? s.setActive(true) } }'), 0, 'noutra fila não prende');
  assert.equal(mau('DispatchQueue.main.async { self?.ligar() }\nfunc ligar() { som() }\nfunc som() { s.setActive(true) }'), 1, 'e pelas funções que chama');
  assert.equal(mau('fila.async { try? s.setActive(true) }'), 0);
  assert.equal(mau('DispatchQueue.main.async { /* setActive(true) */ x() } // currentDate()'), 0);
});
caso('nenhum módulo nosso prende a thread que desenha', () => {
  const maus = swift('modules').flatMap((f) => travoes(ler(f)).map((t) => ({ f, ...t })));
  assert.deepEqual(maus.filter((t) => !ACEITES[`${t.f}: ${t.porque}`]).map((t) => `${t.f}:${t.linha} ${t.porque}`), []);
  for (const chave of Object.keys(ACEITES)) assert.ok(maus.some((t) => `${t.f}: ${t.porque}` === chave), `exceção que já não serve: ${chave}`);
  for (const f of swift('modules')) assert.doesNotMatch(limpar(ler(f)), /DispatchQueue\.main\.sync|\.currentDate\(\)/, f);
});
caso('nenhum pacote novo vigia a posição na principal sem se ver', () => {
  // Os dois do expo-video estão vistos: o do ecrã bloqueado só lê do item, sem esperar.
  const vistos = [VIGIA, 'node_modules/expo-video/ios/NowPlayingManager.swift'];
  const achados = Object.keys(JSON.parse(ler('package.json')).dependencies)
    .map((d) => `node_modules/${d}/ios`).filter((d) => fs.existsSync(path.join(raiz, d)))
    .flatMap(swift).filter((f) => /addPeriodicTimeObserver/.test(ler(f)));
  assert.deepEqual(achados.filter((f) => !vistos.includes(f)), []);
  assert.deepEqual(travoes(ler(vistos[1])), []);
});

if (falhas) { console.error(`\n${falhas} falha(s): isto encrava a app no iPhone.`); process.exit(1); }
console.log('\nNada prende a thread que desenha.');
