/**
 * Os PNG do metal do iPhone (22/12), desenhados pelo `src/lib/metal.ts`.
 *
 * Correr depois de mexer no metal (uns 20 s):
 *   node --experimental-strip-types scripts/gerar-metal.mjs
 *
 * Escreve em assets/metal: por metal, o disco em cada tamanho de `LADOS_DO_DISCO`, a
 * pílula e a barra, com a luz em cada um dos `PASSOS` do caminho, e o aro da cara dos perfis. Só @3x: é a resolução dos iPhone
 * com Face ID, e o RN encolhe-a nos outros. `test-metal.ts` confere que são estes.
 */
import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';
import { ARO_DO_IPHONE, LADOS_DO_DISCO, METAIS, PASSOS, PILULA_DO_IPHONE, pintarAro, pintarMetal, RAIO_DA_BARRA } from '../src/lib/metal.ts';

const ESCALA = 3;
function bloco(tipo, dados) {
  const b = Buffer.alloc(12 + dados.length);
  b.writeUInt32BE(dados.length, 0); b.write(tipo, 4, 'latin1'); dados.copy(b, 8);
  b.writeUInt32BE(crc32(b.subarray(4, 8 + dados.length)), 8 + dados.length);
  return b;
}
/** As linhas do PNG, sem comprimir: é isto que o teste compara (a compressão varia com o zlib). */
export function linhas(p) {
  const larg = p.largura * 4, fora = Buffer.alloc((larg + 1) * p.altura);
  for (let y = 0; y < p.altura; y++) {
    const o = y * (larg + 1);
    fora[o] = 2; // o filtro "Up": cada linha menos a de cima
    for (let x = 0; x < larg; x++) fora[o + 1 + x] = (p.dados[y * larg + x] - (y ? p.dados[(y - 1) * larg + x] : 0)) & 255;
  }
  return fora;
}
export function png(p) {
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(p.largura, 0); cab.writeUInt32BE(p.altura, 4); cab[8] = 8; cab[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', cab),
    bloco('IDAT', deflateSync(linhas(p), { level: 9 })), bloco('IEND', Buffer.alloc(0))]);
}
/** Cada ficheiro: o nome, e como se pinta (só quando se pede). */
export function imagensDoMetal() {
  const formas = [...LADOS_DO_DISCO.map((l) => [String(l), l, l]), ['pilula', PILULA_DO_IPHONE.largura, PILULA_DO_IPHONE.altura],
    ['barra', PILULA_DO_IPHONE.largura, PILULA_DO_IPHONE.altura, RAIO_DA_BARRA]];
  return [...METAIS.flatMap((m) => formas.flatMap(([f, l, a, raio]) => Array.from({ length: PASSOS }, (_, i) => (
    { nome: `${m}-${f}-${i}`, passo: i, pintar: () => pintarMetal(m, l, a, ESCALA, i / (PASSOS - 1), raio) })))),
    ...METAIS.map((m) => ({ nome: `${m}-aro`, passo: 0, pintar: () => pintarAro(m, ARO_DO_IPHONE.lado, ARO_DO_IPHONE.largura, ESCALA) }))];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pasta = new URL('../assets/metal/', import.meta.url);
  mkdirSync(pasta, { recursive: true });
  const imagens = imagensDoMetal(), nomes = new Set(imagens.map((i) => `${i.nome}@3x.png`));
  for (const f of readdirSync(pasta)) if (f.endsWith('@3x.png') && !nomes.has(f)) unlinkSync(new URL(f, pasta));
  let total = 0;
  for (const { nome, pintar } of imagens) {
    const b = png(pintar());
    writeFileSync(new URL(`${nome}@3x.png`, pasta), b);
    total += b.length;
  }
  console.log(`${imagens.length} imagens, ${Math.round(total / 1024)} KB`);
}
