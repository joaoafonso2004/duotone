// Os nomes das funções num relatório do iPhone (26/12):
//   node --experimental-strip-types scripts/test-traduzir-enderecos.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-ignore um script .mjs, sem tipos
import { lerMapa, nomeEm, traduzir } from './traduzir-enderecos.mjs';

let falhas = 0;
const caso = (nome: string, corre: () => void) => {
  try { corre(); console.log(`  ok     ${nome}`); } catch (e: any) { falhas++; console.error(`  FALHA  ${nome}\n    ${e.message}`); }
};

const mapa = lerMapa([
  '0000000100000000 T __mh_execute_header',
  '0000000100005490 T _main',
  '00000001000e4500 t DuotonePano.desenhar(em: CGContext)',
  '00000001000e4800 t DuotonePano.acertar()',
  '0000000100200000 d _nao_e_codigo',
].join('\r\n'));

caso('um endereço a meio de uma função leva o nome dela', () => {
  assert.equal(nomeEm(mapa, 0x54b4), '_main');
  assert.equal(nomeEm(mapa, 0xe4740), 'DuotonePano.desenhar(em: CGContext)');
  assert.equal(nomeEm(mapa, 0xe4800), 'DuotonePano.acertar()');
});
caso('antes da primeira função não inventa', () => assert.equal(nomeEm(mapa, 0x10), null));
caso('só mexe nos endereços da app, e guarda o número', () => {
  assert.equal(traduzir(mapa, '3 samples: UIKitCore+0x54b4 x1, Duotone+0xe4740 x7, objc_msgSend x1'),
    '3 samples: UIKitCore+0x54b4 x1, DuotonePano.desenhar(em: CGContext) [0xe4740] x7, objc_msgSend x1');
});
caso('no CI, os nomes nunca partem a build nem uma release', () => {
  const y = readFileSync('.github/workflows/build-ios.yml', 'utf8').replace(/\r\n/g, '\n');
  const passos = y.split('\n      - name: ').filter((p) => /simbolos/.test(p) && !/^Preparar|^Publicar \.ipa/.test(p));
  assert.equal(passos.length, 2);
  for (const p of passos) assert.match(p, /continue-on-error: true\n {8}timeout-minutes: 5/);
  assert.ok(y.indexOf('name: Publicar .ipa como artefacto') < y.indexOf('name: Guardar os nomes das funções'), 'depois do .ipa estar guardado');
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  Todos os casos passaram.\n');
