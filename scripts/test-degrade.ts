/**
 * Os degradês do iPhone são da placa gráfica (24/12, o encravar da abertura do leitor): o do
 * `expo-linear-gradient` pinta uma imagem do tamanho da caixa na thread das animações, a cada cor nova.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { degradeEmCss, type Ponto } from '../src/lib/degrade.ts';

const DOIS = ['#111', '#222'];
assert.equal(degradeEmCss(DOIS), 'linear-gradient(180deg, #111 0%, #222 100%)', 'por omissão, de cima para baixo');
assert.equal(degradeEmCss(['rgba(6,6,8,0)', 'rgba(6,6,8,0.75)', '#000'], [0.55, 0.78, 1]),
  'linear-gradient(180deg, rgba(6,6,8,0) 55%, rgba(6,6,8,0.75) 78%, #000 100%)');
assert.equal(degradeEmCss(DOIS, null, { x: 0, y: 0 }, { x: 1, y: 0 }), 'linear-gradient(90deg, #111 0%, #222 100%)');
assert.equal(degradeEmCss(DOIS, null, { x: 0.5, y: 1 }, { x: 0.5, y: 0 }), 'linear-gradient(0deg, #111 0%, #222 100%)');
assert.equal(degradeEmCss(DOIS, null, { x: 0, y: 0.25 }, { x: 0, y: 0.75 }), 'linear-gradient(180deg, #111 25%, #222 75%)');
assert.equal(degradeEmCss(DOIS, null, { x: 0, y: 0 }, { x: 1, y: 1 }), null, 'na diagonal depende da caixa: fica o do Expo');
assert.equal(degradeEmCss(['#111']), null);

// Na diagonal, com a caixa: a mesma cor nos mesmos pontos que o do Expo (que projeta na linha entre os dois pontos).
for (const [a, b] of [[{ x: 0, y: 0 }, { x: 1, y: 1 }], [{ x: 1, y: 0 }, { x: 0, y: 1 }], [{ x: 0.1, y: 0 }, { x: 0.9, y: 1 }]] as [Ponto & object, Ponto & object][]) {
  const L = 402, A = 874, p = a as { x: number; y: number }, q = b as { x: number; y: number };
  const m = /linear-gradient\(([\d.]+)deg, #111 (-?[\d.]+)%, #222 (-?[\d.]+)%\)/.exec(degradeEmCss(DOIS, null, p, q, { largura: L, altura: A })!)!;
  const g = (Number(m[1]) * Math.PI) / 180, ux = Math.sin(g), uy = -Math.cos(g), comp = Math.abs(ux) * L + Math.abs(uy) * A;
  for (const [x, y] of [[0, 0], [L, A], [L / 2, A / 2], [40, 700], [380, 90]] as const) {
    const css = ((((x - L / 2) * ux + (y - A / 2) * uy) / comp + 0.5) * 100 - Number(m[2])) / (Number(m[3]) - Number(m[2]));
    const dx = (q.x - p.x) * L, dy = (q.y - p.y) * A;
    const expo = ((x - p.x * L) * dx + (y - p.y * A) * dy) / (dx * dx + dy * dy);
    assert.ok(Math.abs(css - expo) < 1e-3, `${x},${y}: ${css} devia ser ${expo}`);
  }
}

// A regra: só o componente da app usa o do Expo.
const raiz = new URL('../src/', import.meta.url);
const maus = (readdirSync(raiz, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, '/'))
  .filter((f) => /\.tsx?$/.test(f) && !/^components\/LinearGradient(\.web)?\.tsx$/.test(f))
  .filter((f) => readFileSync(new URL(f, raiz), 'utf8').includes("'expo-linear-gradient'"));
assert.deepEqual(maus, [], 'usa o `components/LinearGradient`');
const fundo = readFileSync(new URL('components/FundoEmGradiente.tsx', raiz), 'utf8');
assert.equal(fundo.match(/tamanho=\{ecra\}/g)?.length, 2, 'os dois do tamanho do ecrã, na diagonal, dizem o tamanho');
console.log('Os degradês na placa gráfica: certo.');
