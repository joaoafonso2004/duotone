/**
 * As pesquisas recentes guardam o que se confirmou, e não os pedaços (20/12).
 *
 * Até 20/12 a Home do iPhone guardava cada pausa ao escrever ("sacrifi",
 * "sacrificio", "sacrificio n", "sacrificio ni"), e cada uma era um upsert na
 * `search_history`. Agora grava-se no Enter ou num resultado tocado, e a lista
 * esconde os restos (`lib/pesquisasRecentes.ts`).
 *
 * Correr: node --experimental-strip-types scripts/test-pesquisas-recentes.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agruparPesquisas, eParecida, semPedacos } from '../src/lib/pesquisasRecentes.ts';

// A lista chega da mais recente para a mais antiga.
assert.deepEqual(
  semPedacos(['sacrificio ni', 'sacrificio n', 'sacrificio', 'sacrifi', 'dont worry child']),
  ['sacrificio ni', 'dont worry child'],
  'os princípios de uma pesquisa mais recente saem',
);
assert.deepEqual(semPedacos(['Isak', 'isak', ' ISAK ']), ['Isak'], 'as repetidas saem, sem olhar a maiúsculas');
assert.deepEqual(semPedacos(['isak duplex', 'isak']), ['isak duplex'], 'a mais curta e mais antiga é um pedaço da mais nova');
assert.deepEqual(semPedacos(['isak', 'isak duplex']), ['isak', 'isak duplex'], 'uma pesquisa mais longa e mais ANTIGA fica');
assert.deepEqual(semPedacos(['', '  ', 'i got u']), ['i got u'], 'as vazias saem');

// As parecidas juntam-se numa, a mais recente (22/12), e sabe-se o que cada uma esconde.
assert.deepEqual(agruparPesquisas(['hello kitty', 'hello kity', 'akon', 'hello kitt', 'hello']), [
  { mostrada: 'hello kitty', escondidas: ['hello kity', 'hello kitt', 'hello'] },
  { mostrada: 'akon', escondidas: [] },
]);
assert.ok(eParecida('hello lity', 'hello kity'), 'uma letra trocada');
assert.ok(eParecida('hello lity', 'hello kity nga'), 'a mais antiga pode ter ficado a meio');
assert.ok(!eParecida('akon', 'akin') && !eParecida('metro', 'retro'), 'nas curtas não se adivinha');
assert.ok(!eParecida('batman theme', 'catman theme'), 'outra primeira letra é outra pesquisa');
assert.ok(!eParecida('top hits 2010', 'top hits 2020'), 'outros números são outra pesquisa');

const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const home = ler('src/screens/SearchScreen.tsx');
assert.match(home, /useMusicSearch\(query, \(\) => \{\}\)/, 'a pesquisa da Home já não grava ao encontrar');
assert.equal(home.match(/addSearchHistoryEntry\(/g)?.length, 2, 'só o gravarPesquisa e o "Undo" de tirar uma gravam');
assert.match(home, /onSubmitEditing=\{\(\) => \{ pesquisarAgora\(\); gravarPesquisa\(\);/, 'o Enter grava');
assert.ok((home.match(/gravarPesquisa\(\);/g)?.length ?? 0) >= 4, 'os resultados tocados gravam (as músicas pelo tocarDaPesquisa, o artista e o Mix dele)');

const conta = ler('src/api/searchHistory.ts');
assert.match(conta, /agruparPesquisas\(/, 'a lista da conta sai sem pedaços');
const local = ler('src/lib/prefs.ts');
assert.match(local, /semPedacos\(arr\.filter/, 'a lista do aparelho também (o PC lê esta)');

console.log('  ok - as pesquisas recentes sem pedaços');
