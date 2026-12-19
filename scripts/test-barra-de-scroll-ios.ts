/**
 * A barra de scroll do iOS por cima das linhas de música (19/12). O João, com
 * dois prints das Liked Songs: "quando tento arrastar a barra de scroll do lado
 * direito, seleciona a música". Segurar e arrastar o indicador é um gesto do
 * UIScrollView que não cancela o toque do JS: a linha por baixo acendia,
 * aquecia a música e, aos 350 ms, abria o menu. Uma faixa à direita da linha
 * fica com o toque, sem tapar o "…".
 *
 * Correr: node --experimental-strip-types scripts/test-barra-de-scroll-ios.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const linha = ler('src/components/TrackRow.tsx');
const tema = ler('src/theme/index.ts');

console.log('\na faixa da barra de scroll na linha de uma música');
caso('existe, só no iOS, e fica com o toque', () => {
  assert.match(linha, /Platform\.OS === 'ios' \? \(\s*<View style=\{styles\.faixaDoIndicador\} onStartShouldSetResponder=\{ficaComOToque\}/);
  assert.match(linha, /const ficaComOToque = \(\) => true;/);
});
caso('está por cima da linha: depois do Toque dela, dentro da mesma vista', () => {
  const fimDoToque = linha.lastIndexOf('</Toque>');
  const faixa = linha.indexOf('<View style={styles.faixaDoIndicador}');
  const fimDaVista = linha.indexOf('</View>\n  );\n}');
  assert.ok(fimDoToque > 0 && faixa > fimDoToque, 'a faixa vem depois do Toque da linha (por cima, na ordem de desenho)');
  assert.ok(fimDaVista > faixa, 'e antes de fechar a vista da linha');
});
caso('encostada à direita, com a altura toda da linha', () => {
  const estilo = linha.match(/faixaDoIndicador: \{([^}]*)\}/)?.[1] ?? '';
  assert.match(estilo, /position: 'absolute'/);
  assert.match(estilo, /top: 0/);
  assert.match(estilo, /bottom: 0/);
  assert.match(estilo, /right: 0/);
  assert.match(estilo, /width: LARGURA_DA_FAIXA_DO_INDICADOR/);
});
caso('não tapa o "…": cabe na margem da linha menos a folga do botão', () => {
  const largura = Number(linha.match(/export const LARGURA_DA_FAIXA_DO_INDICADOR = (\d+);/)?.[1]);
  const margem = linha.match(/row: \{[^}]*paddingHorizontal: spacing\.(\w+)/)?.[1];
  assert.ok(margem, 'a margem da linha vem do tema');
  const valor = Number(tema.match(new RegExp(`export const spacing = \\{[^}]*\\b${margem}: (\\d+)`))?.[1]);
  const folga = Number(linha.match(/onPress=\{\(\) => onAction\(track\)\}\s*hitSlop=\{(\d+)\}/)?.[1]);
  assert.ok(largura > 0 && valor > 0 && folga > 0, `largura ${largura}, margem ${valor}, folga ${folga}`);
  assert.ok(largura <= valor - folga, `a faixa (${largura}) passa da folga do "…" (${valor} - ${folga})`);
  // E chega ao indicador, que fica a ~3-8 pt da borda.
  assert.ok(largura >= 12, `a faixa (${largura}) é estreita demais para o dedo no indicador`);
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam`); process.exit(1); }
console.log('\ntudo certo');
