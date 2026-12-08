// Os amigos na Home A do iPhone (8/12, a H1 "A cara na capa"): lib/amigosNaHome.ts,
// e a forma da linha (components/AmigosNaHome.tsx) e o sítio dela na Home.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { amigoSeguinte, amigosAOuvirNaHome, MAXIMO, RODA_MS } from '../src/lib/amigosNaHome.ts';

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

console.log('\na linha');
caso('na Home, só no All, e parada com a pesquisa aberta', () => {
  const home = ler('src/screens/SearchScreen.tsx');
  assert.match(home, /\{ficha === 'tudo' \? <AmigosNaHome aVista=\{!modoPesquisa\} \/> : null\}/);
  assert.ok(home.indexOf('<AmigosNaHome') < home.indexOf('<FeitoParaHoje'), 'por cima do Made for you today');
});
caso('a linha abre a folha do amigo, os auscultadores seguem-no, segurar abre o perfil', () => {
  const c = ler('src/components/AmigosNaHome.tsx');
  assert.match(c, /onPress=\{\(\) => \{ hapticSelection\(\); abrirFolhaDoAmigo\(amigoAVista\.friendId\); \}\}/);
  assert.match(c, /onLongPress=\{\(\) => \{ hapticSelection\(\); irPara\(\{ tipo: 'perfil', userId: amigoAVista\.friendId \}\); \}\}/);
  assert.match(c, /await ouvirComAmigo\(amigoAVista, jams\.get\(amigoAVista\.friendId\)\);/);
  assert.match(c, /accessibilityLabel=\{`Listen along with \$\{nome\}`\}/);
});
caso('só roda com a Home à frente e a app aberta; sai enquanto se segue alguém', () => {
  const c = ler('src/components/AmigosNaHome.tsx');
  assert.match(c, /const roda = aVista && focada && ativa && quantos > 1 && !aSeguir;/);
  assert.match(c, /const faixaAgora = amigo && !aSeguir \? musicaDoAmigo\(amigo\) : null;/);
  assert.doesNotMatch(c, /jamsDosAmigos\(\)\.then/, 'os Jams só se leem no toque dos auscultadores');
  assert.doesNotMatch(c, /Animated\.parallel/);
  assert.match(c, /pedirFluidez\(TROCA_MS \+ 150\)/, 'a troca a 120 Hz');
});
caso('chega e vai sem salto (8/12): a altura abre, e ao sair desenha-se o último à vista', () => {
  const c = ler('src/components/AmigosNaHome.tsx');
  assert.match(c, /create: \{ type: LayoutAnimation\.Types\.easeOut, property: LayoutAnimation\.Properties\.opacity \}/);
  assert.match(c, /delete: \{ type: LayoutAnimation\.Types\.easeOut, property: LayoutAnimation\.Properties\.opacity \}/);
  // O configureNext vem antes do commit que muda a altura, e só sem Reduce Motion.
  assert.match(c, /if \(aparece === mostrar\) return;\n\s+if \(!reduzido\) \{\n\s+pedirFluidez\(APARECER_MS \+ 150\);\n\s+LayoutAnimation\.configureNext\(APARECER_E_SUMIR\);\n\s+\}\n\s+setMostrar\(aparece\);/);
  assert.match(c, /if \(amigo && faixaAgora\) ultimo\.current = \{ amigo, faixa: faixaAgora \};/);
  assert.match(c, /if \(!mostrar \|\| !ultimo\.current\) return null;/);
  assert.match(c, /= aparece \? \{ amigo: amigo!, faixa: faixaAgora! \} : ultimo\.current;/);
});
caso('as frases em francês', () => {
  const fr = ler('src/i18n/fr.ts');
  for (const k of ['{0} is listening to {1} by {2}', 'Opens what they are playing. Touch and hold for their profile.', 'Listen along with {0}'])
    assert.ok(fr.includes(`"${k}":`), `falta "${k}" no fr.ts`);
});

console.log(falhas ? `\n${falhas} falharam` : '\ntudo bem');
process.exit(falhas ? 1 : 0);
