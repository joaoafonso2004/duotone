/** O skip leve e medido (31/12). Correr: node --experimental-strip-types --import ./scripts/registar-duplos.mjs scripts/test-medicao-do-skip.ts */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dadosDoSkip, linhaDoSkip, skipLento, type MedicaoDoSkip } from '../src/lib/medicaoDoSkip.ts';
import { usePlayer } from '../src/state/player.ts';

const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const bom: MedicaoDoSkip = { direcao: 1, onde: 'leitor', acrilico: true, faixa: 40, som: 210, jsMaiorMs: 38, jsPassos: '',
  ui: { quadros: 118, perdidos: 0, maiorMs: 9, primeiroMs: 4, periodoMs: 8.3 } };
assert.equal(skipLento(bom), false);
assert.equal(skipLento({ ...bom, jsMaiorMs: 140 }), true);
assert.equal(skipLento({ ...bom, faixa: 200 }), true);
assert.equal(skipLento({ ...bom, ui: { ...bom.ui!, perdidos: 3 } }), true);
assert.equal(skipLento({ ...bom, ui: { ...bom.ui!, maiorMs: 60 } }), true);
assert.equal(linhaDoSkip(bom), 'skip next (player, acrylic): song 40 ms · sound 210 ms · JS worst gap 38 ms · UI 118 frames, 0 dropped, worst 9 ms');
assert.deepEqual(dadosDoSkip({ ...bom, ui: null, som: null }), { lento: false, direcao: 1, onde: 'leitor', acrilico: true, js_maior_ms: 38, faixa_ms: 40 });

// Um skip com 1700 músicas não faz outra fila nem outra ordem: era o que se regravava e redesenhava.
await new Promise<void>((r) => setImmediate(r));
const fila = Array.from({ length: 1700 }, (_, i) => ({ source: 'youtube' as const, sourceId: `id${i}`, title: `Song ${i}`, artist: `A${i % 90}`, durationSeconds: 200 }));
usePlayer.setState({ current: fila[0] as any, queue: fila as any, queueIndex: 0, shuffle: true, shuffleOrder: [], shuffleInteligente: false, isPlaying: true });
await usePlayer.getState().next(false);
const antes = usePlayer.getState();
let outras = 0;
const largar = usePlayer.subscribe((s, p) => { if (s.queue !== p.queue || s.shuffleOrder !== p.shuffleOrder) outras++; });
const tocadas = [antes.current!.sourceId];
for (let i = 0; i < 40; i++) {
  const prevista = usePlayer.getState().proximaFaixa()!.sourceId;
  await usePlayer.getState().next(false);
  assert.equal(usePlayer.getState().current!.sourceId, prevista, 'a capa que se preparou é a que entra');
  tocadas.push(prevista);
}
assert.equal(outras, 0);
assert.equal(new Set(tocadas).size, 41);
// O anterior previsto é o que o botão toca.
const anterior = usePlayer.getState().faixaAnterior()!.sourceId;
assert.equal(anterior, tocadas.at(-2));
usePlayer.setState({ positionMs: 0 });
await usePlayer.getState().prev();
assert.equal(usePlayer.getState().current!.sourceId, anterior);
// Uma música a mais na fila entra na ordem, como sempre.
largar();
usePlayer.getState().addToQueue({ source: 'youtube', sourceId: 'nova', title: 'Nova', artist: 'N', durationSeconds: 100 } as any);
await usePlayer.getState().next(false);
assert.ok(usePlayer.getState().shuffleOrder.some((k) => k.includes('nova')));
assert.equal(usePlayer.getState().shuffleOrder.length, usePlayer.getState().queue.length);

const leitor = ler('src/components/PlayerRoot.tsx');
assert.match(leitor, /usePlayer\(\(s\) => \(s\.error \? s\.maquina : null\)\)/, 'as fases do motor não redesenham o leitor');
assert.match(leitor, /if \(s\.expanded\) pedirFluidez\(900\);\n\s+comecarMedicaoDoSkip\(/);
for (const f of ['src/components/CapaAcrilico.tsx', 'src/components/ArtworkLyricsCube.tsx']) {
  assert.match(ler(f), /espera ?= ?depoisDoMovimento\(\(\) ?=> ?setLetras\(/, `${f}: as letras não caem em cima da passagem`);
}
assert.match(ler('src/components/ModoCarro.tsx'), /return p\.visivel \|\| montado \? <ModoCarroAberto/, 'fechado não trabalha');
assert.match(ler('src/state/medicaoDoSkip.ts'), /medidos >= MAXIMO_POR_SESSAO/);
console.log('O skip: a mesma fila, a mesma ordem, as capas certas, e medido.');
process.exit(0);
