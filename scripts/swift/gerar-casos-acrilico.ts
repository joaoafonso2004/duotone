/**
 * Os casos da capa em acrílico (30/12): o que a física de `src/lib/acrilico.ts` dá, imagem a imagem, a um
 * guião de gestos, trocas e avisos. O `teste-acrilico.swift` corre o mesmo guião na
 * `ios/Puro/FisicaDoAcrilico.swift` e tem de dar o mesmo.
 *   node --experimental-strip-types scripts/swift/gerar-casos-acrilico.ts <pasta>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { detalhe, FisicaDoAcrilico, malhaDaSeda, malhaDoBloco, ondeNaFace, valoresDoAcrilico, versoAVista, matrizDoAcrilico } from '../../src/lib/acrilico.ts';

type Gesto = { faz: string; n?: number[] };
const CORES = [0.7, 0.72, 0.76, 0.06, 0.065, 0.075, 0.5, 0.5, 0.54, 0.93, 0.94, 0.96];
/** Os gestos, por imagem. Tudo o que a vista chama passa por aqui. */
const GUIAO: Record<number, Gesto[]> = {
  0: [{ faz: 'nascer', n: [1] }],
  40: [{ faz: 'letra', n: [1, 1] }],
  45: [{ faz: 'virar', n: [1] }],
  150: [{ faz: 'agarrar', n: [0.4, 0.55] }],
  156: [{ faz: 'puxar', n: [0.4, 0.55, 0.6, 0.8] }],
  170: [{ faz: 'puxar', n: [0.4, 0.55, 0.4, 0.55] }],
  180: [{ faz: 'largar', n: [1] }],
  380: [{ faz: 'agarrar', n: [0.7, 0.3] }, { faz: 'lado', n: [-0.2] }],
  388: [{ faz: 'lado', n: [-0.45] }],
  396: [{ faz: 'soltar', n: [-0.45, -1.3] }, { faz: 'endireitar' }],
  470: [{ faz: 'trocar', n: [-1] }],
  520: [{ faz: 'assentar' }, { faz: 'letra', n: [0, 1] }],
  525: [{ faz: 'afundar', n: [1.4, -0.4, 1] }],
  560: [{ faz: 'endireitar' }],
  600: [{ faz: 'agarrar', n: [0.2, 0.2] }, { faz: 'lado', n: [0.12] }],
  606: [{ faz: 'soltar', n: [0.12, 0] }],
  660: [{ faz: 'agarrar', n: [0.2, 0.2] }, { faz: 'lado', n: [0.1] }],
  664: [{ faz: 'soltar', n: [0.25, 2.4] }],
  760: [{ faz: 'agarrar', n: [0.5, 0.5] }, { faz: 'largar', n: [0] }],
  800: [{ faz: 'reduzir', n: [1] }, { faz: 'virar', n: [0] }],
  810: [{ faz: 'trocar', n: [1] }],
  812: [{ faz: 'assentar' }],
  830: [{ faz: 'agarrar', n: [0.5, 0.5] }, { faz: 'lado', n: [0.6] }, { faz: 'soltar', n: [0.6, 0.2] }],
  840: [{ faz: 'letra', n: [1, 0] }],
  900: [{ faz: 'nascer', n: [0] }],
};

const f = new FisicaDoAcrilico();
let agora = 1;
const passos = Array.from({ length: 940 }, (_, i) => {
  const gestos = GUIAO[i] ?? [];
  const devolve: number[] = [];
  for (const { faz, n = [] } of gestos) {
    const [a = 0, b = 0, c = 0, d = 0] = n;
    if (faz === 'nascer') f.nasceAlvo = a;
    else if (faz === 'letra') f.mudarLetra(a === 1, b === 1, agora);
    else if (faz === 'virar') f.virarPara(a, agora);
    else if (faz === 'agarrar') f.agarrar([a, b]);
    else if (faz === 'puxar') f.puxar([a, b], [c, d]);
    else if (faz === 'largar') f.largar(a === 1);
    else if (faz === 'lado') f.arrastarParaOLado(a);
    else if (faz === 'soltar') devolve.push(f.largarAVolta(a, b, agora));
    else if (faz === 'endireitar') f.endireitar();
    else if (faz === 'afundar') f.afundar([a, b], c);
    else if (faz === 'trocar') f.trocar(a);
    else if (faz === 'assentar') f.troca = 0;
    else if (faz === 'reduzir') f.reduzido = a === 1;
    else throw new Error(faz);
  }
  // Tempos que não são redondos: a 1/60 certo, os limites do aviso (0,6 e 4,2 s) calhavam em cima de
  // uma imagem, e era o arredondamento de cada linguagem a decidir para que lado.
  const dt = [1 / 60, 1 / 59, 1 / 31, 0.0487][i % 4]!;
  agora += dt;
  const comLetra = f.lado === 1 && !f.semLetra;
  const assente = f.avancar(dt, agora, comLetra);
  const valores = valoresDoAcrilico(f, { pivoNaFrente: true, lod: 0.3, lodNova: 0.7 }, CORES);
  return {
    gestos, dt, agora,
    saida: [
      ...devolve, assente ? 1 : 0, f.lado, f.aVirar ? 1 : 0, f.noPano ? 1 : 0, f.acordarDaquiA(agora) ?? -1,
      versoAVista(matrizDoAcrilico(f).M) ? 1 : 0, ...ondeNaFace(0.21, -0.17, f, true), ...ondeNaFace(-0.3, 0.4, f, false),
    ],
    valores: [...valores],
  };
});
const malha = (m: { pontos: Float32Array; indices: Uint16Array }) => ({ pontos: [...m.pontos], indices: [...m.indices] });
const casos = {
  cores: CORES, passos, detalhes: [[1000, 1029], [1000, 300], [480, 1029]].map(([a, b]) => [a, b, detalhe(a!, b!)]),
  bloco: malha(malhaDoBloco()), seda: malha(malhaDaSeda(12)), sedaInteira: malhaDaSeda().indices.length,
};

const pasta = process.argv[2];
if (!pasta) throw new Error('uso: gerar-casos-acrilico <pasta>');
mkdirSync(pasta, { recursive: true });
writeFileSync(join(pasta, 'acrilico.json'), JSON.stringify(casos));
console.log(`${passos.length} imagens, ${casos.bloco.indices.length} índices do bloco.`);
