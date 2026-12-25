// Os amigos na Home do iPhone (25/12, a A "Cartão de seda"): lib/amigosNaHome.ts,
// e a forma do cartão (components/AmigosNaHome.tsx) e o sítio dela na Home.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { amigoSeguinte, amigosAOuvirNaHome, luzDaSeda, MAXIMO, paginaDoAmigo, paginasDosAmigos, RODA_MS } from '../src/lib/amigosNaHome.ts';

const ler = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}
const musica = { source: 'youtube', sourceId: 'x', title: 'Patek', artist: 'Future', artworkUrl: null, durationSeconds: 200 };
const amigo = (id: string, extra: Record<string, unknown> = {}) => ({ friendId: id, name: id, username: id, status: 'accepted', ...extra });

console.log('quem aparece');
caso('só quem está a ouvir agora: o online sem música não conta', () => {
  const r = amigosAOuvirNaHome([
    amigo('parado', { online: true }),
    amigo('app', { online: true, currentlyPlaying: musica }),
    amigo('bolso', { musicActivity: { listening: true, track: musica } }),
    amigo('antes', { musicActivity: { listening: false, track: musica } }),
    amigo('pedido', { status: 'pending', currentlyPlaying: musica }),
  ]);
  assert.deepEqual(r.map((a) => a.friendId), ['app', 'bolso']);
});
caso('sem ninguém a ouvir, nada (a linha não existe)', () => {
  assert.deepEqual(amigosAOuvirNaHome([amigo('a', { online: true })]), []);
});
caso('no máximo oito, por nome', () => {
  const muitos = Array.from({ length: 12 }, (_, i) => amigo(`z${String(i).padStart(2, '0')}`, { currentlyPlaying: musica }));
  const r = amigosAOuvirNaHome(muitos);
  assert.equal(r.length, MAXIMO);
  assert.equal(r[0].friendId, 'z00');
});
caso('roda de 5 em 5 s e dá a volta; com um só fica parada', () => {
  assert.equal(RODA_MS, 5000);
  assert.equal(amigoSeguinte(0, 3), 1);
  assert.equal(amigoSeguinte(2, 3), 0);
  assert.equal(amigoSeguinte(0, 1), 0);
  assert.equal(amigoSeguinte(0, 0), 0);
});

console.log('\ndeslizar para os lados (25/12)');
caso('a volta não tem fim: cópias nas pontas, e cada página verdadeira mostra o seu amigo', () => {
  assert.deepEqual(paginasDosAmigos(3), [2, 0, 1, 2, 0]);
  assert.deepEqual(paginasDosAmigos(2), [1, 0, 1, 0]);
  assert.deepEqual(paginasDosAmigos(1), [0], 'com um só não há para onde deslizar');
  assert.deepEqual(paginasDosAmigos(0), []);
  for (const n of [1, 2, 3, 8]) for (let i = 0; i < n; i++) assert.equal(paginasDosAmigos(n)[paginaDoAmigo(i, n)], i);
});
caso('a seda funde-se na do vizinho, sem escurecer a meio e sem salto na volta', () => {
  const em = (l: { inputRange: number[]; outputRange: number[] }, r: number) => {
    const k = Math.max(1, l.inputRange.findIndex((v) => v >= r));
    const [a, b] = [l.inputRange[k - 1]!, l.inputRange[k]!];
    return l.outputRange[k - 1]! + (l.outputRange[k]! - l.outputRange[k - 1]!) * ((r - a) / (b - a));
  };
  for (const n of [2, 3, 5, 8]) {
    const luzes = Array.from({ length: n }, (_, i) => luzDaSeda(i, n));
    for (const l of luzes) {
      for (let k = 1; k < l.inputRange.length; k++) assert.ok(l.inputRange[k]! > l.inputRange[k - 1]!, 'crescente, como o nativo pede');
      assert.equal(l.outputRange[0], l.outputRange.at(-1), 'a cópia e a verdadeira dão o mesmo');
    }
    for (let r = 0; r <= n; r += 0.05) {
      // O que se vê, com as sedas empilhadas pela ordem dos amigos.
      const peso = new Array<number>(n).fill(0);
      let resta = 1;
      for (let i = n - 1; i >= 0; i--) { const o = em(luzes[i]!, r); peso[i] = resta * o; resta *= 1 - o; }
      const de = Math.floor(r + 1e-9) % n, f = r - Math.floor(r + 1e-9);
      const amigoEm = (p: number) => (p + n - 1) % n;
      const quer = new Array<number>(n).fill(0);
      quer[amigoEm(de)]! += 1 - f; quer[amigoEm((de + 1) % n)]! += f;
      assert.ok(resta < 0.01, `${n} amigos, em ${r.toFixed(2)}: vê-se o fundo`);
      peso.forEach((p, i) => assert.ok(Math.abs(p - quer[i]!) < 0.01, `${n} amigos, em ${r.toFixed(2)}, amigo ${i}: ${p.toFixed(3)} e não ${quer[i]!.toFixed(3)}`));
    }
  }
});
caso('desliza no nativo, e com o dedo em cima não passa sozinho', () => {
  const c = ler('src/components/AmigosNaHome.tsx');
  assert.match(c, /horizontal pagingEnabled scrollEnabled=\{quantos > 1\}/);
  assert.match(c, /useNativeDriver: true/);
  assert.match(c, /Animated\.modulo\(Animated\.add\(x, total\), total\)/, 'o fmod do nativo não acerta os negativos');
  assert.match(c, /if \(!roda \|\| comODedo\) return;/);
  assert.match(c, /accessibilityElementsHidden=\{copia\}/, 'o VoiceOver não lê as cópias');
});

console.log('\no cartão');
caso('na Home, só no All, e parada com a pesquisa aberta', () => {
  const home = ler('src/screens/SearchScreen.tsx');
  assert.match(home, /\{ficha === 'tudo' \? <AmigosNaHome aVista=\{!modoPesquisa\} \/> : null\}/);
  assert.ok(home.indexOf('<AmigosNaHome') < home.indexOf('<FeitoParaHoje'), 'por cima do Made for you today');
});
caso('o cartão abre a folha do amigo, o Join segue-o, segurar abre o perfil', () => {
  const c = ler('src/components/AmigosNaHome.tsx');
  assert.match(c, /onPress=\{\(\) => \{ hapticSelection\(\); abrirFolhaDoAmigo\(amigo\.friendId\); \}\}/);
  assert.match(c, /onLongPress=\{\(\) => \{ hapticSelection\(\); abrirPerfil\(\); \}\}/);
  assert.match(c, /await ouvirComAmigo\(amigo, jams\.get\(amigo\.friendId\)\);/);
  assert.match(c, /accessibilityLabel=\{`Listen along with \$\{nome\}`\}/);
});
caso('só roda com a Home à frente e a app aberta; sai enquanto se segue alguém', () => {
  const c = ler('src/components/AmigosNaHome.tsx');
  assert.match(c, /const roda = aVista && focada && ativa && quantos > 1 && !aSeguir;/);
  assert.match(c, /const haAmigos = quantos > 0 && !aSeguir;/);
  assert.doesNotMatch(c, /jamsDosAmigos\(\)\.then/, 'os Jams só se leem no toque do Join');
  assert.doesNotMatch(c, /Animated\.parallel/);
  assert.match(c, /pedirFluidez\(TROCA_MS \+ 150\)/, 'a troca a 120 Hz');
});
caso('chega e vai sem salto (8/12): acende e a Home desce com ela, e ao sair apaga', () => {
  const c = ler('src/components/AmigosNaHome.tsx');
  // A peça comum (components/Revelar.tsx): o commit que a muda vem com o configureNext.
  assert.match(c, /useSemSalto\(haAmigos\);\n\s+if \(!haAmigos\) return null;/);
});
caso('as frases em francês', () => {
  const fr = ler('src/i18n/fr.ts');
  for (const k of ['{0} is listening to {1} by {2}', 'Opens what they are playing. Touch and hold for their profile.', 'Listen along with {0}', 'Join'])
    assert.ok(fr.includes(`"${k}":`), `falta "${k}" no fr.ts`);
});

caso('da linha dos amigos à secção de baixo, 20 pt e não 40 (10/12)', () => {
  // O João, com um print: "entre o new to you e os amigos tem muito espaço livre".
  const c = ler('src/components/AmigosNaHome.tsx');
  assert.match(c, /const ATE_A_SECCAO = 20;/);
  assert.match(c, /marginBottom: ATE_A_SECCAO - HOME\.entreSeccoes,/, 'a secção já traz os seus 32');
});

console.log(falhas ? `\n${falhas} falharam` : '\ntudo bem');
process.exit(falhas ? 1 : 0);
