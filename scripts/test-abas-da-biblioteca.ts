// A Library sem as pílulas (19/12): o João escolheu a A · Abas em texto de
// docs/library-fichas-maquete.html ("nao gosto muito destas pilulas"). As secções
// passam a palavras em linha, com uma risca branca por baixo da escolhida que desliza
// para a seguinte, no iPhone e no PC. A Home também (19/12: "a Home também em abas").
//
// Correr: node --experimental-strip-types scripts/test-abas-da-biblioteca.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}

const ABAS = ler('src/components/AbasDeTexto.tsx');
const BIB = ler('src/screens/PlaylistsScreen.tsx');
const BIB_ABAS = ler('src/components/AbasDaBiblioteca.tsx');
const HOME = ler('src/components/FichasDaHome.tsx');
const PC = ler('src/desktop/FichasDaBiblioteca.web.tsx');
const PALCO = ler('src/desktop/PalcoDaHome.web.tsx');

console.log('o iPhone');
caso('a Library usa as abas, e não as fichas da Home', () => {
  assert.match(BIB, /<AbasDaBiblioteca valor=\{ficha\} aoEscolher=\{escolherFicha\} \/>/);
  assert.doesNotMatch(BIB, /<Ficha /);
  assert.match(BIB_ABAS, /<AbasDeTexto abas=\{FICHAS_DA_BIBLIOTECA\} valor=\{valor\} aoEscolher=\{aoEscolher\} \/>/, 'as mesmas secções; tocar na escolhida não faz nada');
  assert.match(ABAS, /accessibilityRole="tab"/);
});
caso('a Home também (19/12, "a Home também em abas"): tocar na escolhida volta ao All', () => {
  assert.match(HOME, /<AbasDeTexto abas=\{FICHAS\} valor=\{valor\} style=\{styles\.abas\} aoEscolher=\{aoEscolher\}/);
  assert.match(HOME, /aoTocarNaEscolhida=\{\(f\) => \{ if \(f !== 'tudo'\) aoEscolher\('tudo'\); \}\}/);
  assert.doesNotMatch(HOME, /<ScrollView|<Ficha /);
});
caso('o "Your 2026" saiu da Home do iPhone para o próprio perfil (22/12): o primeiro círculo do "Your listening"', () => {
  assert.doesNotMatch(HOME, /useAnoNaHome|abrirHistoriaDoAno|Watch your/);
  assert.doesNotMatch(ABAS, /MaskedView|\bacao\b/, 'uma aba é sempre uma vista');
  const perfil = ler('src/components/SocialProfileView.tsx');
  assert.match(perfil, /const discoDoAno=!web&&own\?anoDaStory:null;\n\s+useSemSalto\(discoDoAno!==null\);/, 'só no próprio, e sem salto');
  assert.match(perfil, /fila\(<>\{discoDoAno!==null&&<DiscoDoAno ano=\{discoDoAno\}\/>\}\{artistas\.map/, 'antes dos artistas');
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
caso('letra de 15 (a escala do iPhone de 20/12; era 16)', () => {
  assert.match(ABAS, /texto: \{ fontSize: 15,/);
});

console.log('\no PC');
caso('as abas em texto, com a risca que desliza (o desliza dos separadores)', () => {
  assert.match(PC, /accessibilityRole=\{\(a\.acao \? 'button' : 'tab'\) as any\}/);
  assert.match(PC, /\{risca \? <View pointerEvents="none" \{\.\.\.marcar\('desliza'\)\}/);
  assert.match(PC, /abaTexto: \{ fontFamily: FONT\.display, fontSize: 16, fontWeight: '650' as any, color: COR\.textoMedio \}/);
  assert.match(ler('src/desktop/casca.web.tsx'), /\[data-dt~="desliza"\]\{ transition: transform var\(--dt-normal\)/);
});
caso('na Library cada secção é uma página: a nova começa onde a outra deixou a risca', () => {
  assert.match(PC, /<AbasComRisca abas=\{FICHAS_DA_BIBLIOTECA\} valor=\{valor\} memoria="biblioteca"/);
  assert.match(PC, /useState<Risca \| null>\(memoria \? ultimaRisca\.get\(memoria\) \?\? null : null\)/);
  assert.match(PC, /if \(memoria\) ultimaRisca\.set\(memoria, aqui\);/);
  assert.match(PC, /requestAnimationFrame\(\(\) => \{ segundo = requestAnimationFrame\(\(\) => setRisca\(aqui\)\); \}\)/);
});
caso('a Home do PC em abas, sem a linha, e o "Your 2026" nas cores da story', () => {
  assert.match(PALCO, /<AbasComRisca abas=\{abas\} valor=\{valor\} semLinha rotulo="Home"/);
  assert.match(PALCO, /aoTocarNaEscolhida=\{\(f\) => \{ if \(f !== 'tudo' && f !== 'ano'\) aoEscolher\('tudo'\); \}\}/);
  assert.match(PALCO, /emCor: true, acao: \(\) => abrirHistoriaDoAno\(ano\)/);
  assert.match(PC, /\{\.\.\.\(a\.emCor \? marcar\('palavra-do-ano'\) : \{\}\)\}/);
  assert.match(ler('src/desktop/casca.web.tsx'), /\[data-dt~="palavra-do-ano"\]\{ background-image: linear-gradient/);
  assert.doesNotMatch(PALCO + PC, /FichaDoPc/, 'as pílulas saíram das duas');
});

caso('a risca segue a aba quando o "Your 2026" chega depois das outras (21/12)', () => {
  // O onLayout do RNW só avisa quando uma aba muda de tamanho: as medidas leem-se todas do DOM.
  assert.match(PC, /if \(no\) novas\[a\.id\] = \{ x: no\.offsetLeft, largura: no\.offsetWidth \};/);
  assert.match(PC, /useLayoutEffect\(medirTodas, \[chaveDasAbas\]\);/);
  assert.match(PC, /onLayout=\{medirTodas\}/);
  assert.doesNotMatch(PC, /e\.nativeEvent\.layout/, 'nenhuma medida de uma aba só');
});
caso('a cor do "Your 2026" anda devagar, e pára com o Reduce Motion (21/12)', () => {
  const casca = ler('src/desktop/casca.web.tsx');
  assert.match(casca, /background-size: 300% 100%; animation: dt-palavra-do-ano 12s linear infinite alternate;/);
  assert.match(casca, /@keyframes dt-palavra-do-ano\{/);
  assert.match(casca, /@media \(prefers-reduced-motion: reduce\)\{ \[data-dt~="palavra-do-ano"\]\{ animation: none; \} \}/);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
