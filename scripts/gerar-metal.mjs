/**
 * Os PNG do metal do iPhone (22/12), desenhados pelo `src/lib/metal.ts`.
 *
 * Correr depois de mexer no metal:
 *   node --experimental-strip-types scripts/gerar-metal.mjs
 *
 * Escreve em assets/metal: por metal, o disco (corpo e luz) em cada tamanho de
 * `LADOS_DO_DISCO`, e a pílula (a face e as bandas de luz). Só @3x: é a resolução dos
 * iPhone com Face ID, e o RN encolhe-a nos outros. `test-metal.ts` confere que são estes.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';
import { LADOS_DO_DISCO, METAIS, PILULA_DO_IPHONE, pintarDisco, pintarFaceDaPilula, pintarLuzDaPilula } from '../src/lib/metal.ts';

const ESCALA = 3;
function bloco(tipo, dados) {
  const b = Buffer.alloc(12 + dados.length);
  b.writeUInt32BE(dados.length, 0); b.write(tipo, 4, 'latin1'); dados.copy(b, 8);
  b.writeUInt32BE(crc32(b.subarray(4, 8 + dados.length)), 8 + dados.length);
  return b;
}
/** Os canais que o PNG guarda: cinzento e alfa (a luz), cor (a face da pílula) ou cor e alfa. */
const CANAIS = { luz: [4, [0, 3]], face: [2, [0, 1, 2]], corpo: [6, [0, 1, 2, 3]] };
/** As linhas do PNG, sem comprimir: é isto que o teste compara (a compressão varia com o zlib). */
export function linhas(p, tipo) {
  const canais = CANAIS[tipo][1], passo = canais.length, larg = p.largura * passo;
  const fora = Buffer.alloc((larg + 1) * p.altura);
  for (let y = 0; y < p.altura; y++) {
    const o = y * (larg + 1);
    fora[o] = 2; // o filtro "Up": cada linha menos a de cima
    for (let x = 0; x < p.largura; x++) for (let c = 0; c < passo; c++) {
      const v = (yy) => (yy < 0 ? 0 : p.dados[(yy * p.largura + x) * 4 + canais[c]]);
      fora[o + 1 + x * passo + c] = (v(y) - v(y - 1)) & 255;
    }
  }
  return fora;
}
function png(p, tipo) {
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(p.largura, 0); cab.writeUInt32BE(p.altura, 4); cab[8] = 8; cab[9] = CANAIS[tipo][0];
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', cab),
    bloco('IDAT', deflateSync(linhas(p, tipo), { level: 9 })), bloco('IEND', Buffer.alloc(0))]);
}
/** Cada ficheiro, com o que leva. */
export function imagensDoMetal() {
  const { largura, altura } = PILULA_DO_IPHONE;
  return METAIS.flatMap((m) => [
    ...LADOS_DO_DISCO.flatMap((l) => {
      const { corpo, luz } = pintarDisco(m, l, ESCALA);
      return [{ nome: `${m}-${l}`, p: corpo, tipo: 'corpo' }, { nome: `${m}-${l}-luz`, p: luz, tipo: 'luz' }];
    }),
    { nome: `${m}-pilula`, p: pintarFaceDaPilula(m, largura, altura, ESCALA), tipo: 'face' },
    { nome: `${m}-pilula-luz`, p: pintarLuzDaPilula(m, largura, altura, ESCALA), tipo: 'luz' },
  ]);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pasta = new URL('../assets/metal/', import.meta.url);
  mkdirSync(pasta, { recursive: true });
  let total = 0;
  for (const { nome, p, tipo } of imagensDoMetal()) {
    const b = png(p, tipo);
    writeFileSync(new URL(`${nome}@3x.png`, pasta), b);
    total += b.length;
  }
  console.log(`${imagensDoMetal().length} imagens, ${Math.round(total / 1024)} KB`);
}
