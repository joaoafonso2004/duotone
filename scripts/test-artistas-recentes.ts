/**
 * O Discover com os artistas que se andam a ouvir (10/12, o João: "tenho ouvido mais
 * 2hollis e gunnr, e lil uzi vert, ainda não apareceu nenhum desses artistas, também
 * devia aparecer músicas que nunca ouvi dos artistas que eu gosto"): os mais ouvidos
 * agora são âncoras das descobertas todos os dias, e o For you ganha uma fonte com as
 * músicas deles que nunca se ouviram. O perfil que o Smart Shuffle lê não muda.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ancorasRecentes, artistasRecentes, DIAS_DOS_RECENTES, ESCUTAS_PARA_CONTAR, ineditasDoArtista, intercalar, RECENTES_DAS_ANCORAS,
} from '../src/lib/artistasRecentes.ts';

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU  ${nome}\n${(e as Error).message}`); }
}

const AGORA = Date.parse('2026-12-10T12:00:00Z');
const DIA = 86_400_000;
let n = 0;
const escuta = (artista: string | null, diasAtras: number, titulo = `t${n++}`) => ({
  playedAt: new Date(AGORA - diasAtras * DIA).toISOString(), source: 'youtube', sourceId: `v${n++}`, title: titulo,
  artist: artista ?? 'Canal', artworkUrl: null, durationSeconds: 180, artistaQueConta: artista,
});
const vezes = (k: number, artista: string | null, diasAtras: number) => Array.from({ length: k }, (_, i) => escuta(artista, diasAtras, `${artista} ${i}`));

console.log('os artistas do agora');
caso('contam só as escutas da janela, e por escutas (sem os pesos de meses)', () => {
  const rows = [
    ...vezes(300, 'Playboi Carti', 60), // muito, mas há dois meses
    ...vezes(12, 'Lil Uzi Vert', 2),
    ...vezes(9, 'Gunnr', 5),
    ...vezes(7, '2hollis', DIAS_DOS_RECENTES - 1),
    ...vezes(ESCUTAS_PARA_CONTAR - 1, 'Isak', 1), // abaixo do mínimo
    ...vezes(20, null, 1), // o canal de quem pôs o vídeo não conta
  ];
  const r = artistasRecentes(rows, AGORA, 10);
  assert.deepEqual(r.map((a) => [a.nome, a.escutas]), [['Lil Uzi Vert', 12], ['Gunnr', 9], ['2hollis', 7]]);
  assert.ok(r[0].amostra.length > 0 && r[0].amostra.length <= 8, 'umas músicas dele, para o catálogo provar quem é');
  assert.equal(artistasRecentes(rows, AGORA, 2).length, 2);
});
caso('o nome que fica é o mais escrito', () => {
  const rows = [...vezes(4, 'Lil Uzi Vert', 1), ...vezes(2, 'LIL UZI VERT', 1)];
  assert.deepEqual(artistasRecentes(rows, AGORA, 5).map((a) => a.nome), ['Lil Uzi Vert']);
});

console.log('\nas âncoras fixas do dia');
caso('os dois primeiros sempre, e um dos quatro seguintes a rodar com o dia', () => {
  const recentes = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  assert.equal(RECENTES_DAS_ANCORAS, 6);
  const terceiros = new Set<string>();
  for (let dia = 100; dia < 108; dia++) {
    const r = ancorasRecentes(recentes, dia, 3);
    assert.deepEqual(r.slice(0, 2), ['a', 'b']);
    assert.equal(r.length, 3);
    terceiros.add(r[2]);
  }
  assert.deepEqual([...terceiros].sort(), ['c', 'd', 'e', 'f'], 'o sétimo nunca entra; os quatro rodam');
  assert.deepEqual(ancorasRecentes(recentes, 5, 2), ['a', 'b']);
  assert.deepEqual(ancorasRecentes(['a'], 5, 3), ['a']);
  assert.deepEqual(ancorasRecentes(recentes, 5, 0), []);
});

console.log('\nas que nunca se ouviram');
caso('sai o que já se ouviu ou se tem, e as mostradas nos últimos dias vão para o fim', () => {
  const top = ['hit', 'ouvida', 'nova1', 'mostrada', 'nova2', 'nova3'];
  const r = ineditasDoArtista(top, (f) => [`k:${f}`], new Set(['k:hit', 'k:ouvida']), new Set(['k:mostrada']), 3);
  assert.deepEqual(r, ['nova1', 'nova2', 'nova3']);
  const so = ineditasDoArtista(['hit', 'mostrada', 'nova1'], (f) => [`k:${f}`], new Set(['k:hit']), new Set(['k:mostrada']), 3);
  assert.deepEqual(so, ['nova1', 'mostrada'], 'sem novas que cheguem, as mostradas voltam');
  assert.deepEqual(ineditasDoArtista(['x'], () => [], new Set(), new Set(), 3), [], 'sem chave não se sabe se se ouviu');
});
caso('uma de cada artista antes da segunda de qualquer um', () => {
  assert.deepEqual(intercalar([['a1', 'a2', 'a3'], ['b1'], ['c1', 'c2']]), ['a1', 'b1', 'c1', 'a2', 'c2', 'a3']);
});

console.log('\nonde entram');
caso('as âncoras fixas: só o Discover as passa, e fora de uma sessão', () => {
  const d = ler('src/api/descoberta.ts');
  assert.match(d, /const fixas = contextoDaSessao \? \[\] : \(fixos \?\? \[\]\)/);
  assert.match(d, /const sorteadas = \[\.\.\.eFixa, \.\.\.alvosDeProcura\(/);
  assert.match(d, /quantosAlvos - eFixa\.size,/);
  assert.match(d, /const fixos = await ancorasDoAgora\(Math\.min\(3, Math\.floor\(alvos \/ 2\)\)\);/);
  assert.match(d, /escutas, undefined, externos, false, undefined, fixos\)/);
  // O Smart Shuffle, o rádio e a Jam chamam sem as fixas.
  for (const f of ['src/state/player.ts', 'src/api/radio.ts', 'src/state/ouvirJuntos.ts']) {
    assert.doesNotMatch(ler(f), /artistasRecentes|ancorasDoAgora/, f);
  }
  // O perfil que o Smart Shuffle lê fica como estava.
  assert.doesNotMatch(ler('src/api/perfilDeRecomendacoes.ts'), /artistasRecentes/);
  assert.doesNotMatch(ler('src/lib/artistasDasEscutas.ts'), /artistasRecentes/);
});
caso('as que nunca ouviste: uma lista do dia no aparelho, poucas pesquisas, e só no For you', () => {
  const i = ler('src/api/ineditasDosTeus.ts');
  assert.match(i, /`duotone:ineditas:\$\{conta\}`/);
  assert.doesNotMatch(i, /cacheSet|cacheGet/, 'nada no yt_cache (uma tabela do Supabase)');
  assert.match(i, /const PROCURAS = 14;/);
  assert.match(i, /desejadas\.slice\(i, i \+ 2\)/, 'duas pesquisas de cada vez');
  assert.match(i, /if \(emRecuo\(\)\) break;/);
  assert.match(i, /guardado\?\.dia === dia && guardado\.faixas\.length\) return filterSuggestions\(guardado\.faixas\)/);
  const r = ler('src/state/recomendacoes.ts');
  assert.match(r, /ineditasDosTeus\(lib, forcar, jaVistas\)/);
  assert.doesNotMatch(r.match(/export const ORDEM_DAS_PRATELEIRAS = \[[\s\S]*?\] as const;/)![0], /dosTeus/, 'não é uma prateleira da Home');
  for (const f of ['src/screens/DescobrirScreen.tsx', 'src/desktop/paginas/DescobrirPage.web.tsx']) {
    const ecra = ler(f);
    // O PC junta lotes com outra semente a cada fim (10/12, o For you sem fim).
    assert.match(ecra, /dosTeus: fonteDaSessao\(dosTeus, vistas, (?:SEMENTE_DA_SESSAO|semente) \+ 3\)/, f);
    // Os ícones do motivo são só do PC desde 22/12 (o cartão do iPhone diz o motivo por palavras).
    if (f.endsWith('.web.tsx')) assert.match(ecra, /dosTeus: 'headset'/, f);
  }
  assert.match(ler('src/i18n/fr.ts'), /"Not heard yet · from your artists": "Pas encore écoutée · de vos artistes",/);
});

if (falhas) { console.error(`\n${falhas} falharam`); process.exit(1); }
console.log('\ntodos passaram');
