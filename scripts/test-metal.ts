/**
 * O metal dos plays (22/12, `lib/metal.ts`): três metais, a mesma função nas duas
 * plataformas. O PC pinta-o ao abrir; o iPhone leva as imagens feitas por ela
 * (`scripts/gerar-metal.mjs`), e este teste confere que são as de hoje.
 *
 * Correr: node --experimental-strip-types scripts/test-metal.ts
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import {
  CORRIDA_DA_PILULA, ladoDoDesenho, lerMetal, METAIS, METAL_DE_ORIGEM, NOMES_DOS_METAIS, pintarDisco, pintarFaceDaPilula, pintarLuzDaPilula,
  TINTA_DO_METAL, type Pixeis,
} from '../src/lib/metal.ts';
import { lerAparencia, PADRAO } from '../src/lib/aparencia.ts';
import { imagensDoMetal, linhas } from './gerar-metal.mjs';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/** Os bytes das linhas de um PNG, já descomprimidos (a compressão varia com a versão do zlib). */
function linhasDoPng(b: Buffer): Buffer {
  const partes: Buffer[] = [];
  for (let i = 8; i < b.length;) {
    const n = b.readUInt32BE(i);
    if (b.toString('latin1', i + 4, i + 8) === 'IDAT') partes.push(b.subarray(i + 8, i + 8 + n));
    i += 12 + n;
  }
  return inflateSync(Buffer.concat(partes));
}

caso('três metais, com o alumínio de origem, e um valor estragado volta a ele', () => {
  assert.deepEqual([...METAIS], ['aluminio', 'aco', 'titanio']);
  assert.equal(METAL_DE_ORIGEM, 'aluminio');
  assert.equal(lerMetal('titanio'), 'titanio');
  for (const v of [null, undefined, '', 'ouro', 3]) assert.equal(lerMetal(v), 'aluminio');
});
caso('no iPhone: a aparência tem a mesma lista e o mesmo de origem', () => {
  for (const m of METAIS) assert.equal(lerAparencia({ metal: m }).metal, m);
  assert.equal(PADRAO.metal, METAL_DE_ORIGEM);
  assert.equal(lerAparencia({}).metal, 'aluminio', 'quem já tinha a app fica com o alumínio');
  assert.equal(lerAparencia({ metal: 'ouro' }).metal, 'aluminio');
});
caso('as imagens do iPhone são as que a função desenha hoje (senão: node --experimental-strip-types scripts/gerar-metal.mjs)', () => {
  const imagens = imagensDoMetal() as { nome: string; p: Pixeis; tipo: number }[];
  const pasta = new URL('../assets/metal/', import.meta.url);
  assert.deepEqual(readdirSync(pasta).sort(), imagens.map((i) => `${i.nome}@3x.png`).sort());
  for (const { nome, p, tipo } of imagens) {
    const feitas = linhasDoPng(readFileSync(new URL(`${nome}@3x.png`, pasta))), certas = Buffer.from(linhas(p, tipo));
    assert.equal(feitas.length, certas.length, nome);
    // Um nível de folga: o `Math.exp`/`sin` pode arredondar de outra maneira noutra máquina.
    let pior = 0;
    for (let i = 0; i < certas.length; i++) { const d = Math.abs(feitas[i]! - certas[i]!); pior = Math.max(pior, Math.min(d, 256 - d)); }
    assert.ok(pior <= 2, `${nome}: ${pior}`);
  }
});
caso('cada tamanho do iPhone usa um desenho que quase não se escala', () => {
  for (const lado of [32, 34, 44, 48, 56, 58, 60, 62]) {
    const d = ladoDoDesenho(lado);
    assert.ok(d >= lado && d / lado < 1.15, `${lado} usa o de ${d}`);
  }
  assert.equal(ladoDoDesenho(90), 62);
});
caso('o desenho é redondo e opaco dentro, vazio fora; a luz da pílula tem o dobro da largura', () => {
  for (const m of METAIS) {
    const { corpo } = pintarDisco(m, 40, 2);
    const alfa = (x: number, y: number) => corpo.dados[(y * corpo.largura + x) * 4 + 3];
    assert.equal(corpo.largura, 80);
    assert.equal(alfa(0, 0), 0);
    assert.equal(alfa(40, 40), 255);
    assert.equal(pintarLuzDaPilula(m, 60, 40, 2).largura, 240);
  }
});
caso('o texto lê-se em cima do metal, com a luz em qualquer dos lados e na parte já tocada', () => {
  const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = (c: number[]) => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
  const contraste = (a: number[], b: number[]) => (Math.max(L(a), L(b)) + 0.05) / (Math.min(L(a), L(b)) + 0.05);
  const cor = (s: string) => s.startsWith('#') ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : s.match(/[\d.]+/g)!.map(Number);
  const por = (b: number[], c: number[], a: number) => [0, 1, 2].map((i) => b[i]! * (1 - a) + c[i]! * a);
  for (const m of METAIS) {
    const face = pintarFaceDaPilula(m, 200, 52, 1), luz = pintarLuzDaPilula(m, 200, 52, 1), t = TINTA_DO_METAL[m];
    const ponto = (p: Pixeis, x: number, y: number) => Array.from(p.dados.slice((y * p.largura + x) * 4, (y * p.largura + x) * 4 + 4));
    const tinta = cor(t.cor), polido = cor(t.polido[0]);
    let pior = 99;
    for (let y = 16; y < 36; y += 2) for (let x = 20; x < 180; x += 3) for (const d of [0, Math.round(200 * CORRIDA_DA_PILULA)]) {
      const q = ponto(luz, x + d, y), fundo = por(ponto(face, x, y), q, q[3]! / 255);
      pior = Math.min(pior, contraste(fundo, tinta), contraste(por(fundo, polido, polido[3]!), tinta));
    }
    assert.ok(pior >= 4, `${m}: ${pior.toFixed(1)}`);
  }
});
caso('o iPhone: a escolha no Customise, e o disco, a pílula e o leitor leem-na', () => {
  const p = ler('src/screens/PersonalizarScreen.tsx');
  assert.match(p, /metal: \{ rotulo: 'Metal', [^\n]*valores: METAIS \}/);
  assert.match(p, /\{ap\.play === 'metal' \? linha\('metal'\) : null\}/, 'só com o "Play button" em Metal');
  const d = ler('src/components/DiscoDeMetal.tsx');
  assert.match(d, /DISCOS\[useAparencia\(\(s\) => s\.metal\)\]/);
  assert.match(d, /const metal = useAparencia\(\(s\) => s\.metal\);\n\s+const \{ face, luz \} = PILULAS\[metal\];/);
  assert.doesNotMatch(d, /mixBlendMode:/, 'compunha-se à parte a cada quadro');
  assert.match(ler('src/components/PlayDeMetal.tsx'), /<FundoDaPilulaDeMetal altura=\{altura\} toques=\{toques\} \/>/);
  for (const f of ['PlayerRoot', 'LeitorDoOutroAparelho']) assert.match(ler(`src/components/${f}.tsx`), /tintaDoMetal\.cor/, f);
});
caso('o PC: a escolha nas Definições muda tudo ao vivo, e as duas janelas leem a mesma chave', () => {
  const pc = ler('src/desktop/metalDoPc.web.ts');
  const chave = /CHAVE_DO_METAL = '([^']+)'/.exec(pc)?.[1];
  assert.ok(chave && ler('src/lib/prefs.ts').includes(`KEY_METAL_DOS_BOTOES = '${chave}'`), 'a chave das Definições é a que se lê ao abrir');
  assert.match(ler('src/desktop/paginas/SettingsPage.web.tsx'), /setMetalState\(m\); aplicarMetal\(m\); void setMetalDosBotoes\(m\);/);
  assert.match(ler('src/desktop/casca.web.tsx'), /arrancarMetal\(\);/);
  assert.match(ler('src/janelaMini.web.tsx'), /arrancarMetal\(\);\n\s+return RaizDoMini;/);
  assert.match(pc, /addEventListener\('storage'/, 'o mini leitor aberto muda também');
  assert.match(ler('src/navigation/RootNavigator.web.tsx'), /aplicarMetal\(metalGuardado\(\)\);/, 'as preferências que chegam da conta');
});
caso('o PC: a luz corre numa pílula e roda num disco sem pausa; o da barra segue o estado', () => {
  const css = ler('src/desktop/DiscoDeMetal.web.ts');
  assert.match(css, /var\(--metal-luz-da-face, none\) var\(--corrida, 0%\) 0 \/ 200% 100%/);
  assert.match(css, /prefers-reduced-motion: reduce\)\{ \[data-dt~="pilula-metal"\]::before\{ transition: none; \}/);
  assert.doesNotMatch(ler('src/desktop/casca.web.tsx'), /'metal-toque'/, 'o play da barra não roda duas vezes');
});
caso('os nomes dos metais têm francês ("Aluminium" é igual nas duas línguas)', () => {
  const fr = ler('src/i18n/fr.ts');
  for (const n of [...Object.values(NOMES_DOS_METAIS).filter((n) => n !== 'Aluminium'), 'Play button metal', 'The metal of every button that plays music.']) assert.ok(fr.includes(`"${n}": "`), n);
});

console.log(falhas ? `\n${falhas} falharam` : '\nO metal: três, o mesmo desenho nas duas plataformas, legível e à escolha.');
process.exit(falhas ? 1 : 0);
