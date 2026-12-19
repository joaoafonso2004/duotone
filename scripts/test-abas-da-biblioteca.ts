// A Library sem as pílulas (19/12): o João escolheu a A · Abas em texto de
// docs/library-fichas-maquete.html ("nao gosto muito destas pilulas"). As secções
// passam a palavras em linha, com uma risca branca por baixo da escolhida que desliza
// para a seguinte, no iPhone e no PC. As fichas da Home continuam.
//
// Correr: node --experimental-strip-types scripts/test-abas-da-biblioteca.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}

const ABAS = ler('src/components/AbasDaBiblioteca.tsx');
const BIB = ler('src/screens/PlaylistsScreen.tsx');
const PC = ler('src/desktop/FichasDaBiblioteca.web.tsx');

console.log('o iPhone');
caso('a Library usa as abas, e não as fichas da Home', () => {
  assert.match(BIB, /<AbasDaBiblioteca valor=\{ficha\} aoEscolher=\{escolherFicha\} \/>/);
  assert.doesNotMatch(BIB, /<Ficha /);
  assert.match(ABAS, /FICHAS_DA_BIBLIOTECA\.map/, 'as mesmas secções de sempre');
  assert.match(ABAS, /accessibilityRole="tab" accessibilityState=\{\{ selected: aberta \}\}/);
});
caso('a risca desliza no nativo, a 120 Hz, e sem um parallel', () => {
  assert.equal(ABAS.match(/useNativeDriver: true/g)?.length, 3, 'o acender e as duas do deslizar');
  assert.match(ABAS, /pedirFluidez\(DESLIZA_MS \+ 150\);\n\s+\/\/[^\n]*\n\s+Animated\.timing\(x,/);
  assert.doesNotMatch(ABAS, /Animated\.parallel/);
  // A largura não anda no nativo: estica-se com o scaleX a partir da esquerda.
  assert.match(ABAS, /transform: \[\{ translateX: x \}, \{ scaleX: escala \}\]/);
  assert.match(ABAS, /transformOrigin: 'left'/);
});
caso('a risca chega a acender, e com o Reduce Motion muda sem andar', () => {
  assert.match(ABAS, /if \(!desenhada\.current \|\| reduzido\) \{\n\s+x\.setValue\(aqui\.x\);/);
  assert.match(ABAS, /Animated\.timing\(acende, \{ toValue: 1, duration: 200, useNativeDriver: true \}\)/);
});
caso('a escolhida vem para a vista quando a fila não cabe', () => {
  assert.match(ABAS, /if \(antes < rolado\.current\) rolo\.current\?\.scrollTo\(\{ x: Math\.max\(0, antes\), animated: !reduzido \}\);/);
  assert.match(ABAS, /else if \(depois > rolado\.current\) rolo\.current\?\.scrollTo\(\{ x: depois, animated: !reduzido \}\);/);
});
caso('letra de 16 e tocar na escolhida não faz nada', () => {
  assert.match(ABAS, /texto: \{ fontSize: 16,/);
  assert.match(ABAS, /onPress=\{\(\) => \{ if \(aberta\) return; hapticSelection\(\); aoEscolher\(f\.id\); \}\}/);
});

console.log('\no PC');
caso('as abas em texto, com a risca que desliza (o desliza dos separadores)', () => {
  assert.match(PC, /accessibilityRole=\{'tab' as any\} accessibilityState=\{\{ selected: aberta \}\}/);
  assert.match(PC, /\{risca \? <View pointerEvents="none" \{\.\.\.marcar\('desliza'\)\}/);
  assert.match(PC, /abaTexto: \{ fontFamily: FONT\.display, fontSize: 16, fontWeight: '650' as any, color: COR\.textoMedio \}/);
  assert.match(ler('src/desktop/casca.web.tsx'), /\[data-dt~="desliza"\]\{ transition: transform var\(--dt-normal\)/);
});
caso('cada secção é uma página: a nova começa onde a outra deixou a risca', () => {
  assert.match(PC, /const \[risca, setRisca\] = useState<Risca \| null>\(ultimaRisca\);/);
  assert.match(PC, /ultimaRisca = aqui;/);
  assert.match(PC, /requestAnimationFrame\(\(\) => \{ segundo = requestAnimationFrame\(\(\) => setRisca\(aqui\)\); \}\)/);
});
caso('a Library já não usa as fichas; a Home continua com elas', () => {
  const lib = PC.slice(PC.indexOf('export function FichasDaBiblioteca'), PC.indexOf('const estilosDasAbas'));
  assert.doesNotMatch(lib, /FichaDoPc/);
  assert.match(ler('src/desktop/PalcoDaHome.web.tsx'), /FichaDoPc/);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
