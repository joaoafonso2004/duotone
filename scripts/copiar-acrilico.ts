/**
 * Leva o desenho da capa em acrílico (`src/lib/shaderDoAcrilico.ts`) para o iPhone: o corpo é o mesmo
 * texto no WebGL e no Metal. Corre-se depois de mexer nele; o `test-acrilico.ts` acusa se faltar.
 *   node --experimental-strip-types scripts/copiar-acrilico.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { CORPO_DO_ACRILICO } from '../src/lib/shaderDoAcrilico.ts';

const onde = new URL('../modules/duotone-pano/ios/ShaderDoAcrilico.swift', import.meta.url);
const antes = readFileSync(onde, 'utf8').replace(/\r\n/g, '\n');
const depois = antes.replace(/(let CORPO_DO_ACRILICO = #"""\n)[\s\S]*?("""#)/, (_, a: string, b: string) => `${a}${CORPO_DO_ACRILICO}\n${b}`);
if (!depois.includes(CORPO_DO_ACRILICO)) throw new Error('não achei o corpo no ShaderDoAcrilico.swift');
writeFileSync(onde, depois);
console.log(antes === depois ? 'O corpo já estava igual.' : 'O corpo passou para o ShaderDoAcrilico.swift.');
