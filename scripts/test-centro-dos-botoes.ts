/**
 * Os símbolos ficam no centro dos botões (22/12, o João: "parecem bué mal centrados os
 * textos dentro dos botões ... os botões do iPhone também não estão centrados no centro").
 * As folgas da tabela têm de ser as da própria letra dos ícones, e ninguém volta a acertar
 * o triângulo à mão.
 *
 * Correr: node --experimental-strip-types scripts/test-centro-dos-botoes.ts
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { centroDoSimbolo, folgaDoSimbolo, simboloMedido } from '../src/lib/centroDoSimbolo.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const PASTA = 'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/';

/** A caixa do desenho de um glifo, em partes da largura dele. */
function caixaDoGlifo(nome: string): { esquerda: number; direita: number } {
  const d = readFileSync(`${PASTA}Fonts/Ionicons.ttf`);
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const t: Record<string, number> = {};
  for (let i = 0; i < v.getUint16(4); i++) t[d.toString('latin1', 12 + 16 * i, 16 + 16 * i)] = v.getUint32(20 + 16 * i);
  const codigo = JSON.parse(ler(`${PASTA}glyphmaps/Ionicons.json`))[nome] as number;
  let glifo = 0;
  for (let i = 0; i < v.getUint16(t.cmap + 2) && !glifo; i++) {
    const s = t.cmap + v.getUint32(t.cmap + 8 + 8 * i);
    if (v.getUint16(s) !== 4) continue;
    const n = v.getUint16(s + 6);
    for (let k = 0; k < n; k += 2) {
      const fim = v.getUint16(s + 14 + k), inicio = v.getUint16(s + 16 + n + k);
      if (codigo < inicio || codigo > fim) continue;
      const delta = v.getInt16(s + 16 + 2 * n + k), onde = s + 16 + 3 * n + k, salto = v.getUint16(onde);
      glifo = salto ? v.getUint16(onde + salto + 2 * (codigo - inicio)) : codigo;
      glifo = (glifo + delta) & 0xffff;
      break;
    }
  }
  assert.ok(glifo, `${nome} não está na letra`);
  const curto = v.getInt16(t.head + 50) === 0;
  const g = t.glyf + (curto ? 2 * v.getUint16(t.loca + 2 * glifo) : v.getUint32(t.loca + 4 * glifo));
  const larguras = v.getUint16(t.hhea + 34);
  const largura = v.getUint16(t.hmtx + 4 * Math.min(glifo, larguras - 1));
  return { esquerda: v.getInt16(g + 2) / largura, direita: 1 - v.getInt16(g + 6) / largura };
}

const ecras = ['src/components', 'src/screens', 'src/desktop', 'src/desktop/paginas']
  .flatMap((p) => readdirSync(p).filter((f) => f.endsWith('.tsx')).map((f) => `${p}/${f}`));

caso('as folgas da tabela são as da letra dos ícones', () => {
  for (const nome of ['play', 'pause', 'shuffle', 'radio-outline', 'phone-portrait-outline']) {
    const c = caixaDoGlifo(nome);
    assert.ok(simboloMedido(nome), nome);
    assert.ok(Math.abs(c.esquerda - folgaDoSimbolo(nome)) < 0.01, `${nome}: ${c.esquerda.toFixed(3)} à esquerda`);
    assert.ok(Math.abs(c.direita - folgaDoSimbolo(nome)) < 0.01, `${nome}: ${c.direita.toFixed(3)} à direita`);
  }
});
caso('só o triângulo se puxa: os outros já estão ao centro', () => {
  assert.equal(centroDoSimbolo('play'), 0.082);
  assert.equal(centroDoSimbolo('pause'), 0);
  assert.equal(centroDoSimbolo('shuffle'), 0);
});
caso('um símbolo numa pílula está medido', () => {
  for (const f of ecras) for (const m of ler(f).matchAll(/<Pilula(?:DeMetal|DeVidro)\b[^>]*?\bicone=(?:"([^"]+)"|\{([^}]+)\})/g)) {
    for (const nome of m[1] ? [m[1]] : [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1])) assert.ok(simboloMedido(nome), `${f}: ${nome}`);
  }
});
caso('ninguém acerta o play à mão', () => {
  for (const f of ecras) {
    const c = ler(f);
    assert.doesNotMatch(c, /<Ionicons[^>]*'?"?play'?"?[^>]*marginLeft/, f);
    assert.doesNotMatch(c, /0\.104/, f);
  }
});
caso('o voltar e o título de uma página ao mesmo meio', () => {
  const c = ler('src/components/Screen.tsx');
  // Uma linha de 44 para todos (23/12, B5): também quem tem subtítulo ou não tem voltar.
  assert.match(c, /linhaDeCima: \{ minHeight: 44, justifyContent: 'center' \}/);
  assert.equal(c.match(/styles\.linhaDeCima/g)?.length, 7, 'o voltar, o título e a direita, nos dois cabeçalhos, e o antes');
});
caso('o texto das pílulas é o da app, com a linha numa altura par', () => {
  assert.match(ler('src/components/PlayDeMetal.web.tsx'), /rotulo: \{[^}]*fontFamily: FONT\.body[^}]*lineHeight: 20/);
  assert.match(ler('src/components/PlayDeMetal.tsx'), /rotulo: \{[^}]*lineHeight: 20/);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
