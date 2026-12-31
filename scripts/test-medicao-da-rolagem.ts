/** O scroll das listas grandes, medido (26/12) -- src/lib/medicaoDaRolagem.ts. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { linhaDaRolagem, rolagemLenta } from '../src/lib/medicaoDaRolagem.ts';
import { medirTrabalho, tarefasMedidas } from '../src/lib/trabalhoLocal.ts';
import { registarNaRolagem, relatorio } from '../src/lib/playbackDiagnostics.ts';

const boa = { quadros: 178, perdidos: 1, maiorMs: 17, periodoMs: 8.3 };
assert.equal(rolagemLenta(boa), false);
assert.equal(rolagemLenta({ ...boa, maiorMs: 60 }), true);
assert.equal(rolagemLenta({ ...boa, perdidos: 5 }), true);
assert.equal(rolagemLenta({ ...boa, quadros: 0, maiorMs: 900 }), false, 'sem fotogramas não se julga');
assert.equal(linhaDaRolagem('Songs', boa), 'scroll Songs: 178 frames, 1 dropped, worst 17 ms');
assert.equal(linhaDaRolagem('Home', { ...boa, perdidos: 9, quem: 'x' }), 'SLOW scroll Home: 178 frames, 9 dropped, worst 17 ms · stuck in x');
assert.equal(linhaDaRolagem('Home', null), null, 'um binário sem o medidor não diz nada');
console.log('  ok - o que é lento, e a linha do relatório');

const ctx = { gerado: 'x', versao: '1', build: '1', plataforma: 'ios' } as Parameters<typeof relatorio>[0];
assert.doesNotMatch(relatorio(ctx), /list scrolling/);
registarNaRolagem('scroll Songs: 178 frames');
assert.match(relatorio(ctx), /list scrolling \(first 1\.5 s of a drag\)[\s\S]*scroll Songs: 178 frames/);
console.log('  ok - a secção só aparece quando houve scroll');

const ocupar = (ms: number) => { const t = performance.now(); while (performance.now() - t < ms); };
const desde = Date.now();
medirTrabalho('a.pequena', () => ocupar(10)); medirTrabalho('b.grande', () => ocupar(40)); medirTrabalho('a.pequena', () => ocupar(12));
assert.match(tarefasMedidas(desde, Date.now()), /^b\.grande \d+, a\.pequena 2\d$/);
assert.equal(tarefasMedidas(desde - 5000, desde - 1), '');
console.log('  ok - um travão diz o nome das tarefas, a mais pesada primeiro');

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
for (const [f, l] of [['SongsScreen', 'Songs'], ['ArtistsScreen', 'Artists'], ['PlaylistDetailScreen', 'Playlist'], ['SearchScreen', 'Home']]) {
  const s = ler(`src/screens/${f}.tsx`);
  const nome = new RegExp(`const (\\w+) = \\(\\) => medirRolagem\\('${l}'\\);`).exec(s)?.[1];
  assert.ok(nome && s.includes(`onScrollBeginDrag={${nome}}`), f);
}
assert.match(ler('src/state/medicaoDaRolagem.ts'), /if \(interrompida \|\| aMedirAAbertura\(\) \|\| aMedirOSkip\(\)\) return;/, 'a abertura do leitor e o skip ficam com o medidor');
console.log('  ok - as quatro listas medem-se, e a abertura do leitor passa à frente\n\n  Todos os casos passaram.');
