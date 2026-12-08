// A linha da letra por baixo da capa do leitor do iPhone (8/12, a L1 "No chão"):
// lib/letraSobACapa.ts, e a forma no leitor, no Customise e na prévia.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  chaveDoEstado, estadoDaLetraSobACapa, INSTRUMENTAL_MS, LINHA_FICA_MS, linhaVazia, linhasGuardadas, SEM_LINHA,
} from '../src/lib/letraSobACapa.ts';
import { lerAparencia, PADRAO } from '../src/lib/aparencia.ts';

const ler = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}
const l = (s: number, text: string) => ({ timeMs: s * 1000, text });
// 0-10 s de intro, quatro versos seguidos, um instrumental de 20 s, a voz volta.
const letra = [l(10, 'Lights on the river'), l(13, 'You said the night'), l(16, ''), l(17, 'Hold on, hold on'), l(20, 'We keep on running'), l(40, 'The morning comes')];

console.log('que linha');
caso('entra com a primeira linha cantada, não antes', () => {
  assert.deepEqual(estadoDaLetraSobACapa(letra, 5000, 'uma'), SEM_LINHA, 'a intro');
  assert.equal(estadoDaLetraSobACapa(letra, 10_000, 'uma').indice, 0);
  assert.equal(estadoDaLetraSobACapa(letra, 14_000, 'uma').indice, 1);
});
caso('uma linha vazia (ou só ♪) é instrumental', () => {
  assert.deepEqual(estadoDaLetraSobACapa(letra, 16_500, 'uma'), SEM_LINHA);
  assert.equal(linhaVazia('♪ ♪'), true);
  assert.equal(linhaVazia('…'), true);
  assert.equal(linhaVazia('Oh'), false);
});
caso('apaga-se nos instrumentais de mais de 8 s e volta com a voz', () => {
  assert.equal(estadoDaLetraSobACapa(letra, 20_000 + LINHA_FICA_MS - 100, 'uma').indice, 4, 'ainda a cantar');
  assert.deepEqual(estadoDaLetraSobACapa(letra, 20_000 + LINHA_FICA_MS + 100, 'uma'), SEM_LINHA, 'o instrumental');
  assert.equal(estadoDaLetraSobACapa(letra, 40_000, 'uma').indice, 5, 'a voz volta');
  assert.deepEqual(estadoDaLetraSobACapa(letra, 40_000 + LINHA_FICA_MS + 100, 'uma'), SEM_LINHA, 'a última também se apaga');
  // Um intervalo de 8 s ou menos não apaga.
  const junta = [l(0, 'a'), l(INSTRUMENTAL_MS / 1000, 'b')];
  assert.equal(estadoDaLetraSobACapa(junta, 7900, 'uma').indice, 0);
});
caso('duas linhas: a seguinte, só se vier logo e tiver texto', () => {
  assert.deepEqual(estadoDaLetraSobACapa(letra, 10_000, 'duas'), { indice: 0, seguinte: 1 });
  assert.deepEqual(estadoDaLetraSobACapa(letra, 14_000, 'duas'), { indice: 1, seguinte: -1 }, 'a seguinte é vazia');
  assert.deepEqual(estadoDaLetraSobACapa(letra, 21_000, 'duas'), { indice: 4, seguinte: -1 }, 'a seguinte vem depois do instrumental');
  assert.deepEqual(estadoDaLetraSobACapa(letra, 10_000, 'uma'), { indice: 0, seguinte: -1 });
});
caso('desligada, ou sem letra, nada', () => {
  assert.deepEqual(estadoDaLetraSobACapa(letra, 14_000, 'nao'), SEM_LINHA);
  assert.deepEqual(estadoDaLetraSobACapa([], 14_000, 'uma'), SEM_LINHA);
});
caso('a chave só muda com a linha (o leitor não se redesenha a cada aviso do motor)', () => {
  assert.equal(chaveDoEstado(estadoDaLetraSobACapa(letra, 10_100, 'uma')), chaveDoEstado(estadoDaLetraSobACapa(letra, 12_900, 'uma')));
  assert.deepEqual([linhasGuardadas('nao'), linhasGuardadas('uma'), linhasGuardadas('duas')], [0, 1, 2]);
});

console.log('\na opção');
caso('desligada de origem (8/12); um valor estranho volta à de origem', () => {
  assert.equal(PADRAO.letraSobACapa, 'nao');
  assert.equal(lerAparencia({ letraSobACapa: 'duas' }).letraSobACapa, 'duas');
  assert.equal(lerAparencia({ letraSobACapa: 'tres' }).letraSobACapa, 'nao');
});
caso('o "uma" da 8.0.0 desliga-se uma vez; ligada depois, fica', () => {
  assert.equal(lerAparencia({ letraSobACapa: 'uma' }).letraSobACapa, 'nao', 'a de origem da 8.0.0');
  assert.equal(lerAparencia({ letraSobACapa: 'uma', letraDesligadaDeOrigem: true }).letraSobACapa, 'uma', 'escolhida depois');
  assert.equal(lerAparencia({ letraSobACapa: 'duas' }).letraSobACapa, 'duas', 'duas foi escolha');
  assert.equal(lerAparencia({}).letraDesligadaDeOrigem, true, 'guarda-se que já leu, ao guardar a seguir');
});
caso('no Customise, em Now Playing, sem o Poster, e em francês', () => {
  const c = ler('src/screens/PersonalizarScreen.tsx');
  assert.match(c, /letraSobACapa: \{ rotulo: 'Lyrics under artwork', icone: 'reorder-two-outline', nomes: \['Off', 'One line', 'Two lines'\], valores: \['nao', 'uma', 'duas'\] \}/);
  assert.match(c, /\{capa !== 'poster' \? linha\('letraSobACapa'\) : null\}/);
  assert.match(c, /<LinhaSobACapaNaPrevia faixa=\{faixa\} duas=\{nLinhas === 2\} top=\{topoDaLinha\} \/>/, 'a prévia mostra-a');
  const fr = ler('src/i18n/fr.ts');
  for (const k of ['Lyrics under artwork', 'One line', 'Two lines', 'When the song has synced lyrics, the line being sung shows under the artwork. Tap it to open the lyrics.'])
    assert.ok(fr.includes(`"${k}":`), `falta "${k}" no fr.ts`);
});

console.log('\no leitor');
caso('por baixo da capa (e do lugar dos pontos), antes do corpo; nunca no Poster; só no iPhone', () => {
  const p = ler('src/components/PlayerRoot.tsx');
  const i = p.indexOf('<LetraSobACapa'), pontos = p.indexOf('styles.pontosDoCubo, {'), corpo = p.indexOf('style={styles.bodyScroll}');
  assert.ok(pontos > 0 && i > pontos && corpo > i, 'a ordem: capa, lugar dos pontos, linha, corpo');
  assert.match(p, /\{Platform\.OS === 'ios' && ap\.letraSobACapa !== 'nao' && !capaPoster && faixaDoLeitor \? \(/);
  assert.match(p, /escondida=\{!aberto \|\| showLyrics \|\| filaAberta \|\| modoCarro\}/, 'some com o verso aberto, a fila e o carro');
  assert.match(p, /aoTocar=\{abrirAsLetrasPelaLinha\}/);
  assert.match(p, /const abrirAsLetrasPelaLinha = useCallback\(\(\) => \{ if \(!presaRef\.current\) setShowLyrics\(true\); \}, \[\]\);/);
});
caso('lê a posição por um seletor que só muda com a linha, e anima no nativo', () => {
  const c = ler('src/components/LetraSobACapa.tsx');
  assert.match(c, /return chaveDoEstado\(estadoDaLetraSobACapa\(lines, s\.positionMs, modo\)\);/);
  assert.match(c, /data && data\.timingAvailable && !data\.instrumental \? data\.parsedLines : SEM_LINHAS/, 'só com letra sincronizada');
  assert.doesNotMatch(c, /Animated\.parallel/);
  assert.equal(c.match(/pedirFluidez\(/g)?.length, 2, 'as duas animações pedem os 120 Hz');
  assert.match(c, /height: altura \+ AR \* 2/, 'o lugar guardado tem sempre a mesma altura');
});

console.log(falhas ? `\n${falhas} falharam` : '\ntudo bem');
process.exit(falhas ? 1 : 0);
