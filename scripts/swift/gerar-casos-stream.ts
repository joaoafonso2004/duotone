/**
 * Os casos do `teste-stream.swift`, tirados do JavaScript: a conta dos pedaços
 * da sessão do stream (`modules/duotone-stream/ios/Puro/PedacosNoDisco.swift`)
 * tem de dar o mesmo que `src/lib/pedacosNoDisco.ts`. O Windows não compila
 * Swift; quem corre isto é o CI (`.github/workflows/swift-puro.yml`).
 *
 * Cada caso é uma sequência de operações (`cresceu`, `chegou`, `concluir`) e,
 * depois de cada uma, o estado e o `prontoDesde` de uma mão-cheia de posições.
 * Os do costume (o início e o fim, o fim que chega antes do início, o início que
 * chega ao fim, pedaços que se tocam ou se sobrepõem, limites fora do ficheiro)
 * e outros ao acaso.
 *
 * Correr: node --experimental-strip-types scripts/swift/gerar-casos-stream.ts <pasta>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chegou, concluir, criarPedacos, cresceu, numSolto, prontoDesde } from '../../src/lib/pedacosNoDisco.ts';

const pasta = process.argv[2];
if (!pasta) throw new Error('falta a pasta de saída');
mkdirSync(pasta, { recursive: true });

let semente = 11;
const acaso = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
const inteiro = (n: number) => Math.floor(acaso() * n);

type Operacao = ['cresceu', number] | ['chegou', number, number] | ['concluir'];
type Passo = { op: Operacao; seguidos: number; soltos: Array<[number, number]>; sondas: Array<[number, number, boolean]> };
type Caso = { nome: string; total: number; passos: Passo[] };

function caso(nome: string, total: number, ops: Operacao[]): Caso {
  const p = criarPedacos(total);
  const passos: Passo[] = [];
  for (const op of ops) {
    if (op[0] === 'cresceu') cresceu(p, op[1]);
    else if (op[0] === 'chegou') chegou(p, op[1], op[2]);
    else concluir(p);
    const posicoes = new Set<number>([0, 1, total - 1, total, p.seguidos, Math.max(0, p.seguidos - 1)]);
    for (const [a, b] of p.soltos) { posicoes.add(a); posicoes.add(b - 1); posicoes.add(b); posicoes.add(Math.max(0, a - 1)); }
    for (let i = 0; i < 4; i++) posicoes.add(inteiro(total + 1));
    const sondas = [...posicoes].filter((x) => x >= 0).sort((a, b) => a - b)
      .map((x): [number, number, boolean] => [x, prontoDesde(p, x), numSolto(p, x)]);
    passos.push({ op, seguidos: p.seguidos, soltos: p.soltos.map(([a, b]) => [a, b]), sondas });
  }
  return { nome, total, passos };
}

const T = 3_400_000;
const CAUDA = 65_536;
const casos: Caso[] = [
  caso('o fim chega antes do início, e o início chega ao fim', T, [
    ['chegou', T - CAUDA, T], ['cresceu', 262_144], ['cresceu', 1_262_144], ['cresceu', 2_262_144],
    ['cresceu', T - CAUDA], ['concluir'],
  ]),
  caso('o início primeiro, o fim depois', T, [['cresceu', 262_144], ['chegou', T - CAUDA, T], ['cresceu', T - CAUDA]]),
  caso('pedaços que se tocam e se sobrepõem', 1000, [
    ['chegou', 500, 600], ['chegou', 600, 700], ['chegou', 650, 900], ['chegou', 100, 200], ['cresceu', 100], ['cresceu', 450],
    ['chegou', 440, 510],
  ]),
  caso('limites fora do ficheiro e pedaços vazios', 1000, [
    ['chegou', -50, 10], ['chegou', 990, 5000], ['chegou', 300, 300], ['chegou', 400, 350], ['cresceu', 5000],
  ]),
  caso('o início nunca anda para trás', 1000, [['cresceu', 400], ['cresceu', 100], ['chegou', 0, 50], ['cresceu', 401]]),
  caso('concluir sem nada', 777, [['concluir'], ['cresceu', 10], ['chegou', 5, 9]]),
];
for (let n = 0; n < 60; n++) {
  const total = 1 + inteiro(5_000_000);
  const ops: Operacao[] = [];
  const quantas = 1 + inteiro(14);
  for (let i = 0; i < quantas; i++) {
    const r = acaso();
    if (r < 0.45) ops.push(['cresceu', inteiro(total + 1000)]);
    else if (r < 0.95) { const a = inteiro(total + 10) - 5; ops.push(['chegou', a, a + inteiro(total / 3 + 2)]); }
    else ops.push(['concluir']);
  }
  casos.push(caso(`ao acaso ${n + 1}`, total, ops));
}

writeFileSync(path.join(pasta, 'stream.json'), JSON.stringify(casos));
console.log(`${casos.length} casos em ${path.join(pasta, 'stream.json')}`);
