/** A linha tocada vê-se escolhida antes de o leitor abrir (24/12, state/linhaEscolhida.ts). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACENDER_MS, SELECAO_MS, escolherLinha, papelDaLinha, useLinhaEscolhida } from '../src/state/linhaEscolhida.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const leitor = ler('src/components/PlayerRoot.tsx');
const linha = ler('src/components/TrackRow.tsx');

// Curta (o João: "quero 50 ms de espera"), mas com a linha toda acesa durante metade dela.
assert.ok(SELECAO_MS <= 50 && ACENDER_MS * 2 <= SELECAO_MS);
// E a rede (250 ms) é rede: na 9.3.0 era ela a arrancar a folha, sempre aos 273-275 ms.
// E dentro da rede das molas e do teto da espera da música.
const rede = Number(/const ESPERA_MAXIMA_DA_PREVIA_MS = (\d+);/.exec(leitor)![1]);
const teto = Number(/const TETO_DA_FOLHA_MS = (\d+);/.exec(ler('src/state/aberturaNoToque.ts'))![1]);
assert.ok(SELECAO_MS < rede && rede < teto);

// Só mudam a tocada e a que tocava: as outras nem redesenham.
assert.equal(papelDaLinha('a', 'a', false), 1);
assert.equal(papelDaLinha('a', 'b', true), -1);
assert.equal(papelDaLinha('a', 'c', false), 0);
assert.equal(papelDaLinha(null, 'b', true), 0);

escolherLinha({ source: 'youtube', sourceId: 'x' });
assert.equal(useLinhaEscolhida.getState().chave, 'youtube:x');

// No toque: só com uma linha, acende primeiro, e a prévia vem um fotograma depois.
const toque = leitor.slice(leitor.indexOf('abrirNoToqueRef.current = (faixa: Track) => {'), leitor.indexOf('const arrancarNaPrevia = () => {'));
assert.match(toque, /if \(linha\) escolherLinha\(faixa\);/);
assert.ok(toque.indexOf('escolherLinha(faixa)') < toque.indexOf('setPrevia(faixa)'));
assert.match(toque, /if \(linha\) previaDepoisDaLinha\.current = logoASeguir\(/);
assert.match(toque, /if \(!offline\) aquecerAoTocar\(faixa\);/);
// As molas esperam só o que falta, com um relógio que `largarEsperasDoToque` larga.
assert.match(leitor, /if \(falta > 4\) \{ redeDaPrevia\.current = setTimeout\(arrancarNaPrevia, falta\); return; \}/);
// O fundo é só do instante do toque: a que toca continua sem ele (3/10).
assert.match(linha, /\{papel === 1 \? <LuzDaEscolha \/> : null\}/);
console.log('A linha escolhida vê-se antes de o leitor abrir.');
process.exit(0);
