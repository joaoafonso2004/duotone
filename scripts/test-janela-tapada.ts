/**
 * O PC não desenha para ninguém (22/12, o João: "queria otimizar a app do windows"). Atrás de
 * um jogo em ecrã inteiro, a Seda gastava 77 % de um núcleo.
 *
 * Correr: node --experimental-strip-types scripts/test-janela-tapada.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
async function caso(nome: string, fn: () => void | Promise<void>) {
  try { await fn(); console.log(`  ok - ${nome}`); }
  catch (e: any) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.message}`); }
}

const doc: any = new EventTarget();
doc.hidden = false;
let marcada = false;
doc.documentElement = { toggleAttribute: (_: string, sim: boolean) => { marcada = sim; } };
(globalThis as any).document = doc;
const { ouvirAVista, semNinguemAVer } = await import('../src/desktop/aVista.web.ts');

await caso('tapada, escondida e as duas juntas: só desenha com a janela mesmo à vista', () => {
  let avisos = 0;
  const parar = ouvirAVista(() => { avisos++; });
  const tapar = (sim: boolean) => doc.dispatchEvent(new CustomEvent('duotone:tapada', { detail: sim }));
  const esconder = (sim: boolean) => { doc.hidden = sim; doc.dispatchEvent(new Event('visibilitychange')); };
  assert.equal(semNinguemAVer(), false);
  tapar(true); assert.equal(semNinguemAVer(), true); assert.equal(marcada, true);
  tapar(true); assert.equal(avisos, 1, 'dizer o mesmo outra vez não acorda ninguém');
  esconder(true); tapar(false); assert.equal(semNinguemAVer(), true, 'destapada mas minimizada');
  esconder(false); assert.equal(semNinguemAVer(), false); assert.equal(marcada, false);
  parar(); const antes = avisos; tapar(true); tapar(false); assert.equal(avisos, antes);
});

await caso('todos os desenhos sem fim param com a janela tapada', () => {
  for (const f of ['SalaDoPalco.web.tsx', 'sedaDosBotoes.web.ts', 'CartaoDoAno.web.tsx', 'glitch/GlitchArtwork.web.tsx']) {
    const s = ler(`src/desktop/${f}`);
    assert.match(s, /semNinguemAVer\(\)/, f);
    assert.doesNotMatch(s, /document\.hidden/, `${f}: a janela tapada não é "hidden"`);
  }
  const casca = ler('src/desktop/casca.web.tsx');
  assert.match(casca, /html\[data-sem-vista\] :is\([^\n]*animation|html\[data-sem-vista\][\s\S]{0,400}animation-play-state: paused !important/);
});

await caso('a casca avisa, e só o desenho lê o aviso (a presença, a música e a posição não)', () => {
  assert.match(ler('desktop/src/ponte.js'), /ouvir\('janela:tapada', \(sim\) => document\.dispatchEvent\(new CustomEvent\('duotone:tapada'/);
  const rust = ler('desktop/src/ambiente.rs'), main = ler('desktop/src/main.rs');
  assert.match(rust, /"janela:tapada"/);
  assert.match(main, /ambiente::vigiar_se_esta_tapada\(app\.handle\(\)\.clone\(\)\);/);
  assert.equal((main.match(/ambiente::destapada\(/g) ?? []).length, 2, 'ao ganhar o foco e numa página recarregada');
  for (const f of ['src/lib/presenceSync.ts', 'src/lib/appVisibility.ts', 'src/desktop/motorDeAudio.web.tsx']) {
    assert.doesNotMatch(ler(f), /aVista|semNinguemAVer/, f);
  }
});

await caso('a cor do "Your 2026" não repinta a janela a cada refresco do ecrã', () => {
  const abas = ler('src/desktop/FichasDaBiblioteca.web.tsx');
  assert.match(abas, /anima\?\.pause\(\)/);
  assert.match(abas, /const PASSO_DA_COR_MS = 1000 \/ 15;/);
});

if (falhas) { console.error(`\n  ${falhas} caso(s) a falhar.\n`); process.exit(1); }
console.log('\n  O PC só desenha com a janela à vista.\n');
