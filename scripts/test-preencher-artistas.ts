/**
 * O preenchimento dos artistas do passado (3/12, `lib/preencherArtistas.ts`): o que se
 * pergunta ao YouTube Music, por que ordem, e o teto por dia.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-preencher-artistas.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { diaDe, gastar, POR_DIA, restamHoje, videosAResolver, INTERVALO_MS } from '../src/lib/preencherArtistas.ts';
import type { PlayRow } from '../src/lib/listeningStats.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

const id = (n: number) => `vid${String(n).padStart(8, '0')}`;
const escuta = (n: number, title: string, canal: string, source = 'youtube'): PlayRow =>
  ({ source, sourceId: id(n), title, artist: canal, canal, playedAt: '2026-12-01T10:00:00Z', durationSeconds: 180 } as PlayRow);

const rows: PlayRow[] = [
  // Um canal de uploads sem artista no título: não conta, vai à frente.
  escuta(1, 'Attachments', '999music'),
  // Muito ouvida e só com o título como prova: entra, depois das que não contam.
  ...Array.from({ length: 5 }, () => escuta(2, 'Juice WRLD - Orlando', 'leakz light')),
  escuta(3, 'Juice WRLD - Gucci Purse', 'leakz light'),
  // Um canal oficial (Topic): já tem prova, não se pergunta.
  escuta(4, 'Doing It Wrong', 'Drake - Topic'),
  // Fora do YouTube: não se pergunta.
  escuta(5, 'Something', 'Some Artist', 'spotify'),
  // Já conhecido e já visto: não se pergunta.
  escuta(6, 'Takeoff V2', '!Dav1d'),
  escuta(7, 'Challenger', 'ThaJuicePlug'),
];

caso('pergunta primeiro o que não conta, depois o mais ouvido', () => {
  const fila = videosAResolver(rows, { conhecidos: new Map([[id(6), 'X']]), vistos: new Set([id(7)]) });
  assert.deepEqual(fila, [id(1), id(2), id(3)]);
});

caso('o limite corta a fila', () => {
  assert.equal(videosAResolver(rows, { conhecidos: new Map(), vistos: new Set(), limite: 2 }).length, 2);
});

caso('o teto por dia: 120, e recomeça no dia seguinte', () => {
  const agora = new Date(2026, 11, 3, 15, 0).getTime();
  assert.equal(POR_DIA, 120);
  assert.equal(INTERVALO_MS, 15_000);
  assert.equal(restamHoje(null, agora), 120);
  let o = gastar(null, 100, agora);
  assert.deepEqual(o, { dia: diaDe(agora), usados: 100 });
  o = gastar(o, 30, agora);
  assert.equal(restamHoje(o, agora), 0);
  const amanha = new Date(2026, 11, 4, 0, 5).getTime();
  assert.equal(restamHoje(o, amanha), 120);
  assert.deepEqual(gastar(o, 1, amanha), { dia: diaDe(amanha), usados: 1 });
});

caso('quem corre: só com a app à vista, com rede, fora do recuo; uma falha para a volta', () => {
  const s = ler('src/state/preencherArtistas.ts');
  assert.match(s, /AppState\.currentState === 'active' && !useConnectivity\.getState\(\)\.offline && !emRecuo\(\)/);
  assert.match(s, /if \(nomes === null\) break;/);
  assert.match(s, /await esperar\(INTERVALO_MS\);\n\s*if \(!podeAgora\(\) \|\| restamHoje\(orcamento, Date\.now\(\)\) <= 0\) break;/);
  assert.match(ler('App.tsx'), /carregarArtistasDosVideos\(\)\.then\(ligarPreenchimentoDosArtistas\)/);
});

caso('a tabela partilhada: só acrescentar, e a marca da migração', () => {
  const sql = ler('supabase/artistas-dos-videos.sql');
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke update, delete on public\.artistas_dos_videos from authenticated/);
  assert.match(ler('src/lib/migracoes.ts'), /artistas-dos-videos\.sql', marca: 'tab:artistas_dos_videos'/);
  assert.match(ler('src/api/artistasDosVideos.ts'), /ignoreDuplicates: true/);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
