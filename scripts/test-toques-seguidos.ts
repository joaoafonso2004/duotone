// Muitos toques seguidos no play/pausa (25/12): o símbolo obedece a cada um, o motor à vontade final.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarToquesNoPlay, DEPOIS_DO_DESENHO_MS, SOSSEGO_MS } from '../src/lib/toquesSeguidos.ts';

let falhas = 0;
async function caso(nome: string, fn: () => void | Promise<void>) {
  try { await fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

/** Um relógio à mão, e um motor que só muda quando lhe mandam. */
function mundo(aTocar = true, alternar?: (m: { aTocar: boolean }) => Promise<void>) {
  const m = { aTocar, musica: 'a' as string | null, agora: 0, ordens: 0, visto: null as boolean | null, vistos: [] as (boolean | null)[] };
  let fila: { em: number; r: () => void }[] = [];
  const tocar = criarToquesNoPlay({
    ler: () => m.aTocar,
    alternar: async () => { m.ordens++; if (alternar) await alternar(m); else m.aTocar = !m.aTocar; },
    mostrar: (v) => { m.visto = v; m.vistos.push(v); },
    musica: () => m.musica,
    esperar: (ms) => new Promise((r) => { fila.push({ em: m.agora + ms, r }); }),
    agora: () => m.agora,
  });
  const andar = async (ms: number) => {
    const ate = m.agora + ms;
    for (;;) {
      for (let i = 0; i < 8; i++) await Promise.resolve();
      const proximo = fila.sort((a, b) => a.em - b.em)[0];
      if (!proximo || proximo.em > ate) break;
      fila = fila.slice(1); m.agora = Math.max(m.agora, proximo.em); proximo.r();
    }
    m.agora = ate;
  };
  return { m, tocar, andar, noBotao: () => m.visto ?? m.aTocar, porCorrer: () => fila.length };
}

await caso('um toque: o símbolo muda já, e o motor um fotograma depois', async () => {
  const { m, tocar, andar, noBotao, porCorrer } = mundo();
  tocar();
  assert.deepEqual([noBotao(), m.ordens], [false, 0]);
  await andar(DEPOIS_DO_DESENHO_MS);
  assert.deepEqual([m.aTocar, m.ordens], [false, 1]);
  await andar(1000);
  assert.deepEqual([m.visto, noBotao(), m.ordens, porCorrer()], [null, false, 1, 0], 'nada fica a correr');
});
await caso('dez toques rápidos: o símbolo troca dez vezes, o motor recebe duas ordens no máximo', async () => {
  for (const toques of [2, 3, 9, 10]) {
    const { m, tocar, andar, noBotao } = mundo();
    let esperado = true;
    for (let i = 0; i < toques; i++) { tocar(); esperado = !esperado; assert.equal(noBotao(), esperado, `toque ${i + 1}`); await andar(80); assert.equal(noBotao(), esperado); }
    await andar(1000);
    assert.equal(m.aTocar, esperado, `${toques} toques acabam onde o dedo pediu`);
    assert.equal(noBotao(), esperado);
    assert.ok(m.ordens <= 2, `${m.ordens} ordens`);
  }
});
await caso('toques com calma: cada um chega ao motor', async () => {
  const { m, tocar, andar } = mundo();
  for (let i = 0; i < 4; i++) { tocar(); await andar(SOSSEGO_MS + 200); }
  assert.deepEqual([m.ordens, m.aTocar], [4, true]);
});
await caso('mudou de música a meio: o toque não vale para a nova', async () => {
  const { m, tocar, andar } = mundo();
  tocar(); await andar(50); tocar(); await andar(10); tocar();
  m.musica = 'b'; m.aTocar = true;
  await andar(1000);
  assert.deepEqual([m.aTocar, m.ordens, m.visto], [true, 1, null]);
});
await caso('uma ordem que falha (a rede, numa Jam) mostra a verdade e não insiste', async () => {
  const { m, tocar, andar, noBotao } = mundo(true, async () => { throw new Error('rede'); });
  tocar(); await andar(2000);
  assert.deepEqual([m.ordens, noBotao(), m.visto], [1, true, null]);
  tocar(); assert.equal(noBotao(), false, 'e o toque seguinte volta a valer');
});
await caso('sem música não acontece nada', () => {
  const { m, tocar } = mundo(); m.musica = null; tocar(); assert.deepEqual(m.vistos, []);
});
await caso('o leitor, o mini e o carro passam por aqui, e só o botão se redesenha', () => {
  const r = ler('src/components/PlayerRoot.tsx');
  assert.equal(r.match(/onPress=\{tocarOuPausar\}/g)?.length, 2);
  assert.doesNotMatch(r, /onPress=\{togglePlay\}/);
  assert.equal(r.match(/usePlayVisto\(/g)?.length, 1, 'o leitor inteiro não ouve os toques');
  assert.match(ler('src/components/ModoCarro.tsx'), /tocarOuPausar\(\)/);
});
await caso('toques seguidos trocam o símbolo inteiro, sem misturar os dois', () => {
  assert.match(ler('src/components/StateIcon.tsx'), /seguida=trocar&&agora-ultimaTroca\.current<TROCAS_SEGUIDAS_MS;[\s\S]{0,80}if\(reduced\|\|seguida\)\{setOutgoing\(null\);progress\.setValue\(1\);return;\}/);
});
await caso('play e logo pausa: a app não julga que o play veio do ecrã bloqueado', () => {
  const v = ler('src/components/YouTubePlayerView.tsx');
  assert.equal(v.match(/ordensRef\.current\+\+;/g)?.length, 2);
  assert.match(v, /if \(ordens !== ordensRef\.current\) return;/);
});
if (falhas) process.exit(1);
console.log('\ntest-toques-seguidos: tudo certo');
