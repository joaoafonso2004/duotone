/**
 * O metal dos plays (22/12, `lib/metal.ts`): três metais, com a luz calculada em cada
 * ponto. O iPhone leva as imagens feitas pelo `scripts/gerar-metal.mjs`, e este teste
 * confere que são as de hoje; o PC faz a mesma conta em WebGL, com os mesmos números.
 *
 * Correr: node --experimental-strip-types scripts/test-metal.ts
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import {
  ARO_DO_IPHONE, ARO_DO_PC, ladoDoDesenho, lerMetal, luzEm, METAIS, METAL_DE_ORIGEM, NOMES_DOS_METAIS, PASSOS, pintarAro, pintarMetal, RECEITAS, TINTA_DO_METAL, type Pixeis,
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
  const imagens = imagensDoMetal() as { nome: string; passo: number; pintar: () => Pixeis }[];
  const pasta = new URL('../assets/metal/', import.meta.url);
  assert.deepEqual(readdirSync(pasta).sort(), imagens.map((i) => `${i.nome}@3x.png`).sort());
  assert.equal(imagens.length, METAIS.length * 6 * PASSOS + METAIS.length, 'e um aro por metal');
  // Uma de cada forma e metal, com a luz num sítio diferente em cada uma: pintá-las todas leva 15 s.
  const provas = imagens.filter((im, i) => im.passo === (Math.floor(i / PASSOS) * 5) % PASSOS);
  assert.equal(provas.length, METAIS.length * 7);
  for (const { nome, pintar } of provas) {
    const feitas = linhasDoPng(readFileSync(new URL(`${nome}@3x.png`, pasta))), certas = Buffer.from(linhas(pintar()));
    assert.equal(feitas.length, certas.length, nome);
    // Um nível de folga: o `Math.exp`/`sin` pode arredondar de outra maneira noutra máquina.
    let pior = 0;
    for (let i = 0; i < certas.length; i++) { const d = Math.abs(feitas[i]! - certas[i]!); pior = Math.max(pior, Math.min(d, 256 - d)); }
    assert.ok(pior <= 2, `${nome}: ${pior}`);
  }
});
caso('o aro da cara dos perfis (24/12): um anel aberto ao meio, do metal do disco, nas duas plataformas', () => {
  for (const m of METAIS) {
    const { lado, largura } = ARO_DO_IPHONE, p = pintarAro(m, lado, largura, 3), n = p.largura, meio = n >> 1;
    const alfa = (x: number, y: number) => p.dados[(y * n + x) * 4 + 3]!;
    assert.equal(n, lado * 3);
    assert.equal(alfa(meio, meio), 0, `${m}: vê-se a fotografia`);
    assert.equal(alfa(meio, 7), 255, `${m}: a face é cheia`);
    assert.equal(alfa(0, 0), 0);
    // O leque de luz do botão: à volta do anel há claros e escuros, e não um cinzento só.
    const raio = (lado - largura) * 1.5;
    const volta = Array.from({ length: 72 }, (_, i) => {
      const x = Math.round(meio + raio * Math.cos((i * Math.PI) / 36)), y = Math.round(meio - raio * Math.sin((i * Math.PI) / 36));
      return p.dados[(y * n + x) * 4]!;
    });
    assert.ok(Math.max(...volta) - Math.min(...volta) > 30, `${m}: ${Math.min(...volta)}-${Math.max(...volta)}`);
  }
  const heroi = ler('src/components/ProfileHero.tsx'), pc = ler('src/components/ProfileHeroPc.web.tsx'), editor = ler('src/components/ProfileEditor.tsx');
  for (const [nome, f] of [['iPhone', heroi], ['PC', pc], ['Edit profile', editor]] as const) assert.match(f, /<AroDeMetal lado=/, nome);
  assert.match(heroi, /const AVATAR=Platform\.OS==='web'\?76:84;/);
  assert.equal(84 + 3 * 2, ARO_DO_IPHONE.lado, 'a imagem tem o tamanho da cara: não se escala');
  assert.ok(ARO_DO_IPHONE.largura > 3 && ARO_DO_PC.largura > 3, 'o aro assenta na fotografia, sem folga entre os dois');
  const gl = ler('src/desktop/metalGl.web.ts');
  assert.match(gl, /larg=aro\?uAro\*\.17:/); assert.match(ler('src/lib/metal.ts'), /larg = aro \? aro \* 0\.17 :/);
});
caso('cada tamanho do iPhone usa um desenho que quase não se escala', () => {
  for (const lado of [32, 34, 44, 48, 72, 92]) {
    const d = ladoDoDesenho(lado);
    assert.ok(d >= lado && d / lado < 1.15, `${lado} usa o de ${d}`);
  }
  assert.equal(ladoDoDesenho(120), 92);
});
caso('o disco é redondo, a pílula tem a altura do botão, e os dois são opacos por dentro', () => {
  for (const m of METAIS) for (const [l, a] of [[40, 40], [90, 40]] as const) {
    const p = pintarMetal(m, l, a, 2);
    const alfa = (x: number, y: number) => p.dados[(y * p.largura + x) * 4 + 3];
    assert.deepEqual([p.largura, p.altura], [l * 2, a * 2]);
    assert.equal(alfa(0, 0), 0);
    assert.equal(alfa(l, a), 255);
  }
});
caso('a luz muda mesmo o metal, sem um branco por cima: os dois sítios são diferentes e nenhum estoura', () => {
  for (const m of METAIS) {
    const [a, b] = [pintarMetal(m, 60, 60, 1, 0), pintarMetal(m, 60, 60, 1, 1)];
    let dif = 0, brancos = 0, n = 0;
    for (let i = 0; i < a.dados.length; i += 4) if (a.dados[i + 3] === 255) { n++; dif += Math.abs(a.dados[i]! - b.dados[i]!); if (a.dados[i]! > 250) brancos++; }
    assert.ok(dif / n > 9, `${m}: ${(dif / n).toFixed(1)}`);
    assert.ok(brancos / n < 0.02, `${m}: ${brancos}`);
    assert.notEqual(luzEm(m, 0, false).az, luzEm(m, 1, false).az);
  }
});
caso('o texto lê-se em cima do metal, com a luz em qualquer dos sítios e na parte já tocada', () => {
  const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = (c: number[]) => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
  const contraste = (a: number[], b: number[]) => (Math.max(L(a), L(b)) + 0.05) / (Math.min(L(a), L(b)) + 0.05);
  const cor = (s: string) => s.startsWith('#') ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : s.match(/[\d.]+/g)!.map(Number);
  const por = (b: number[], c: number[], a: number) => [0, 1, 2].map((i) => b[i]! * (1 - a) + c[i]! * a);
  for (const m of METAIS) for (const t of [0, 1]) for (const [largura, altura] of [[140, 40], [330, 52]] as const) {
    const p = pintarMetal(m, largura, altura, 1, t), tinta = cor(TINTA_DO_METAL[m].cor), polido = cor(TINTA_DO_METAL[m].polido[0]);
    // A média à volta de cada ponto do meio (uma letra apanha vários riscos).
    let pior = 99;
    for (let y = altura / 2 - 6; y <= altura / 2 + 6; y += 3) for (let x = Math.round(largura / 2) - 45; x < largura / 2 + 45; x += 5) {
      const s = [0, 0, 0];
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (let c = 0; c < 3; c++) s[c] += p.dados[((y + j) * p.largura + x + i) * 4 + c]! / 9;
      // O que já tocou só se pinta no "Play song", que é a larga.
      pior = Math.min(pior, contraste(s, tinta), largura > 200 ? contraste(por(s, polido, polido[3]!), tinta) : 99);
    }
    assert.ok(pior >= 4, `${m}, luz ${t}, ${largura}: ${pior.toFixed(1)}`);
  }
});
caso('o iPhone: a escolha no Customise, e o disco, a pílula e o leitor leem-na', () => {
  const p = ler('src/screens/PersonalizarScreen.tsx');
  assert.match(p, /metal: \{ rotulo: 'Metal', [^\n]*valores: METAIS \}/);
  assert.match(p, /\{ap\.play === 'metal' \? linha\('metal'\) : null\}/, 'só com o "Play button" em Metal');
  const d = ler('src/components/DiscoDeMetal.tsx');
  assert.match(d, /DISCOS\[useAparencia\(\(s\) => s\.metal\)\]/);
  assert.match(d, /imagens=\{\(barra \? BARRAS : PILULAS\)\[metal\]\} muda=\{toques\}/);
  assert.doesNotMatch(d, /mixBlendMode:/, 'compunha-se à parte a cada quadro');
  assert.match(d, /capInsets: \{ top: 0, bottom: 0, left: pontas, right: pontas \}/, 'as pontas não esticam');
  assert.match(d, /\(todas \? imagens : imagens\.slice\(0, 1\)\)/, 'um play que nunca muda leva uma imagem só');
  const img = ler('src/components/imagensDoMetal.ts');
  for (const { nome } of imagensDoMetal()) assert.ok(img.includes(`require('../../assets/metal/${nome}.png')`), nome);
  assert.match(ler('src/components/PlayDeMetal.tsx'), /<FundoDaPilulaDeMetal altura=\{altura\} toques=\{toques\} barra=\{barra\} \/>/);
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
caso('o PC: a mesma conta em WebGL, com os números de cada metal vindos daqui', () => {
  const gl = ler('src/desktop/metalGl.web.ts'), aqui = ler('src/lib/metal.ts');
  assert.match(gl, /m = RECEITAS\[p\.metal\]/);
  for (const campo of Object.keys(RECEITAS.aluminio).filter((c) => c !== 'altura')) assert.match(gl, new RegExp(`m\\.${campo}\\b`), campo);
  // Os números do perfil e do estúdio, que estão escritos nas duas contas.
  for (const n of ['.085,1.7,5', '.32', '1.98', '.016', '.013', '3.3', '26.', '1.05', '.62', '2.51', '4545']) assert.ok(gl.includes(n), `WebGL: ${n}`);
  for (const n of ['0.085, 1.7, 5', '0.32', '1.98', '0.016', '0.013', '3.3', 'DIRECOES = 26', '1.05', '0.62', '2.51', '0.4545']) assert.ok(aqui.includes(n), `TS: ${n}`);
});
caso('o PC: parado não há laço; as pílulas avisam que nasceram; o play da barra não muda a luz duas vezes', () => {
  const pc = ler('src/desktop/metalDoPc.web.ts'), css = ler('src/desktop/DiscoDeMetal.web.ts');
  assert.match(css, /animation: metal-nasce 1ms/);
  assert.match(pc, /e\.animationName === 'metal-nasce'/);
  assert.doesNotMatch(pc, /MutationObserver|setInterval/);
  assert.doesNotMatch(ler('src/desktop/casca.web.tsx'), /'metal-toque'/, 'o clique e o estado');
});
caso('o PC: nítido em qualquer escala, e cada disco com o seu tamanho (23/12)', () => {
  const pc = ler('src/desktop/metalDoPc.web.ts'), gl = ler('src/desktop/metalGl.web.ts'), css = ler('src/desktop/DiscoDeMetal.web.ts');
  assert.match(gl, /Math\.max\(1, window\.devicePixelRatio \|\| 1\)/, 'os píxeis exatos do ecrã');
  assert.doesNotMatch(gl, /Math\.max\(1\.5/);
  assert.match(gl, /\.62\/uPx/, 'os riscos à densidade do ecrã');
  assert.match(css, /\[data-dt~="disco-metal"\]::before\{[^}]*metal-nasce/);
  assert.match(pc, /else tamanhos\?\.observe\(e\.target\)/);
  assert.match(pc, /dppx/, 'ao mudar de ecrã pinta-se outra vez');
});
caso('os nomes dos metais têm francês ("Aluminium" é igual nas duas línguas)', () => {
  const fr = ler('src/i18n/fr.ts');
  for (const n of [...Object.values(NOMES_DOS_METAIS).filter((n) => n !== 'Aluminium'), 'Play button metal', 'The metal of every button that plays music.']) assert.ok(fr.includes(`"${n}": "`), n);
});

console.log(falhas ? `\n${falhas} falharam` : '\nO metal: três, o mesmo desenho nas duas plataformas, legível e à escolha.');
process.exit(falhas ? 1 : 0);
