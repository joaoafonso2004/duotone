import assert from 'node:assert/strict';
import { correspondeAPesquisa, normalizarPesquisa, prepararCampos, prepararTexto, textoContem } from '../src/lib/searchText.ts';
import { planearMerge } from '../src/lib/playlistMerge.ts';
import type { Track } from '../src/types.ts';

assert.equal(normalizarPesquisa('  Beyoncé  '), 'beyonce');
assert.equal(correspondeAPesquisa('joao', 'João Gilberto'), true);
assert.equal(correspondeAPesquisa('rosalia', 'ROSALÍA'), true);
assert.equal(correspondeAPesquisa('bjork', 'Beyoncé', 'Björk'), true);
assert.equal(correspondeAPesquisa('drake', 'Björk'), false);

// A pontuação não conta, dos dois lados (28/12, o João: "Don't" não aparecia com "dont").
for (const [escrito, titulo] of [
  ['dont', "Don't Start Now"], ['dont', 'Don’t Start Now'], ["don't", 'Dont Start Now'], ['don’t', "Don't"],
  ['jay z', 'JAY-Z'], ['jayz', 'JAY-Z'], ['jay-z', 'Jay Z'], ['acdc', 'AC/DC'], ['ac dc', 'AC/DC'],
  ['pimp', 'P.I.M.P.'], ['mr brightside', 'Mr. Brightside'], ['rock n roll', "Rock 'n' Roll"],
  ['asap rocky', 'A$AP Rocky'], ['a$ap', 'A$AP Rocky'], ['joey badass', 'Joey Bada$$'], ['kesha', 'Ke$ha'],
  ['whats going on', "What's Going On?"], ['hello goodbye', 'Hello, Goodbye'], ['mo', 'MØ'], ['dja vu', 'Djà... Vu!'],
  ['?', '?'], ['÷', '÷ (Deluxe)'], ['🔥', 'Lit 🔥'], ['が', 'ありがとう'], ['パ', 'パーティー'], ['하', '한강'],
] as const) assert.equal(correspondeAPesquisa(escrito, titulo), true, `"${escrito}" acha "${titulo}"`);
for (const [escrito, titulo] of [
  ['dont', 'Do Nothing'], ['?', 'Hello'], ['!!!', 'Hello'], ['か', 'ありがとう'], ['ハ', 'パーティー'], ['badass', 'Bad As Me'],
] as const) assert.equal(correspondeAPesquisa(escrito, titulo), false, `"${escrito}" não acha "${titulo}"`);
assert.equal(correspondeAPesquisa('  ', 'Hello'), true, 'sem nada escrito aparece tudo');
assert.equal(correspondeAPesquisa('hello world', 'Hello', 'World'), false, 'um campo não se cola ao outro');
{
  const t = prepararCampos('Hello', 'World');
  assert.equal(textoContem(t, prepararTexto('hello world')), false);
  assert.equal(textoContem(t, prepararTexto('world')), true);
}

const faixa = (sourceId: string): Track => ({
  source: 'youtube', sourceId, title: sourceId, artist: null,
  album: null, artworkUrl: null, durationSeconds: null,
});
const alvo = [faixa('a'), faixa('b')];
const origem = [faixa('b'), faixa('c'), faixa('c'), faixa('d')];
const plano = planearMerge(alvo, origem);
assert.deepEqual(plano.novas.map((t) => t.sourceId), ['c', 'd']);
assert.equal(plano.repetidas, 2);
assert.deepEqual(alvo.map((t) => t.sourceId), ['a', 'b'], 'o planeamento não altera o destino');
assert.deepEqual(origem.map((t) => t.sourceId), ['b', 'c', 'c', 'd'], 'o planeamento não altera a origem');

console.log('Pesquisa sem acentos e merge sem repetidos passaram.');
