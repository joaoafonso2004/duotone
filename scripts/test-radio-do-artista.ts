/**
 * O Radio só de um artista (30/12, o João: "só deste artista, e vai buscar as do mesmo estilo da que tá
 * a tocar"): a ordem por estilo, nunca outro artista, e os pedidos contados.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-radio-do-artista.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eOutraVersao, loteDoEstilo, porEstilo, type SinaisDoEstilo } from '../src/lib/radioDoArtista.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
type F = { id: string; de: string; titulo: string; ano: number | null; n: number | null; k?: string };
const f = (id: string, ano: number | null = null, n: number | null = null, titulo = id, de = 'ele'): F => ({ id, de, titulo, ano, n });
const outro = (id: string) => f(id, null, null, id, 'outro');
const sinais = (radios: F[][], outras: F[]): SinaisDoEstilo<F> => ({
  radios, outras, identidade: (t) => [t.k ?? t.id], eDele: (t) => t.de === 'ele', titulo: (t) => t.titulo, ano: (t) => t.ano, reproducoes: (t) => t.n,
});
const ids = (l: readonly { faixa: F }[]) => l.map((x) => x.faixa.id);
const semente = f('semente', 2020);

console.log('O Radio só do artista:');

caso('primeiro as dele que estão no rádio desta música, pela ordem de lá; nunca outro artista, nem ela própria', () => {
  const r = porEstilo(semente, sinais([[semente, outro('x'), f('perto'), outro('y'), f('menos')]], [f('exito', null, 2e9), f('perto')]));
  assert.deepEqual(ids(r), ['perto', 'menos', 'exito']);
  assert.deepEqual(r.map((x) => x.provada), [true, true, false]);
});

caso('uma do rádio desta vale mais do que uma do rádio de outra, e estar nos dois soma', () => {
  const r = porEstilo(semente, sinais([[semente, f('a'), f('b')], [f('c'), f('b'), f('d')]], []));
  assert.equal(ids(r)[0], 'b');
  assert.deepEqual(ids(r).slice(1), ['a', 'c', 'd']);
});

caso('sem prova, os anos mais perto primeiro; as reproduções só desempatam', () => {
  const r = porEstilo(semente, sinais([[]], [f('velha', 2005, 3e9), f('do-lado', 2021, 1e4), f('do-ano', 2020, 1e4), f('do-ano-e-exito', 2020, 1e8), f('sem-ano', null, 1e9)]));
  assert.deepEqual(ids(r).slice(0, 3), ['do-ano-e-exito', 'do-ano', 'do-lado']);
  assert.ok(ids(r).indexOf('velha') > 2);
});

caso('ao vivo e aceleradas vão para o fim, a não ser que a que toca também o seja', () => {
  for (const t of ['Song (Live at Wembley)', 'Song - Acoustic', 'Song (sped up)', 'Song [Remix]', 'Tema (Ao Vivo)']) assert.ok(eOutraVersao(t), t);
  for (const t of ['Live Forever', 'Alive', 'Acoustic', 'Song (feat. Olive)', 'Remix to Ignition']) assert.ok(!eOutraVersao(t), t);
  const lista = [f('vivo', 2020, 1e9, 'A (Live)'), f('normal', 2012, 1e3, 'B')];
  assert.deepEqual(ids(porEstilo(semente, sinais([[]], lista))), ['normal', 'vivo']);
  assert.deepEqual(ids(porEstilo(f('s', 2020, null, 'S (Live)'), sinais([[]], lista))), ['vivo', 'normal']);
});

caso('a mesma música noutro upload é uma só', () => {
  const a = { ...f('a'), k: 'm' }, b = { ...f('b'), k: 'm' };
  assert.deepEqual(ids(porEstilo(semente, sinais([[a]], [b]))), ['a']);
});

caso('as que passaram há pouco só entram a faltar, as de há mais tempo primeiro', () => {
  const l = ['a', 'b', 'c', 'd'].map((id) => ({ faixa: f(id), nota: 0, provada: true }));
  const quando: Record<string, number> = { a: 50, c: 10 };
  const lote = (n: number) => loteDoEstilo(l, (t) => t.id in quando, (t) => quando[t.id] ?? 0, n).map((t) => t.id);
  assert.deepEqual(lote(2), ['b', 'd']);
  assert.deepEqual(lote(4), ['b', 'd', 'c', 'a']);
});

caso('os pedidos: até três rádios a quem carrega, dois a encher, um em recuo, e nada de polling', () => {
  const a = ler('src/api/radioDoArtista.ts');
  assert.match(a, /let restam = aMao \? 3 : 2;/);
  assert.match(a, /const lido = radioJaLido\(daqui\);\n\s+if \(lido\) return lido;/, 'um rádio já lido não se volta a pedir');
  assert.match(a, /if \(emRecuo\(\)\) restam = aMao \? Math\.min\(restam, 1\) : 0;/);
  assert.match(a, /emRecuo\(\) \? null : paginaDoArtista/);
  assert.doesNotMatch(a, /setInterval|supabase|fetchRadioTracks/);
});

caso('as duas plataformas têm a opção, e uma Jam não', () => {
  const pc = ler('src/desktop/RadioEmTresEstados.web.tsx'), hook = ler('src/components/RadioQueueControl.tsx');
  assert.match(pc, /\{ id: 'artista', rotulo: 'Artist', descricao: 'Only this artist, in the style of this song' \}/);
  assert.match(pc, /PEDIDO\.filter\(\(o\) => o\.id !== 'artista' \|\| !!radio\.artista \|\| escolhido === 'artista'\)/);
  assert.match(hook, /const artista=emJam\?null:artistaDoRadio\(current\);/);
  assert.match(hook, /ligarRadio\(true,qual==='mix'\?'mix':'musica'\)/);
  assert.match(ler('src/components/MenuDoRadio.tsx'), /o\.tipo === 'artista' \? <CaraDoArtista/);
});

if (falhas) { console.error(`\n${falhas} a falhar`); process.exit(1); }
