/**
 * Cada prateleira da Home do iPhone só se redesenha quando muda (28/12, auditoria): cada uma no
 * seu componente `memo`, com listas que se mantêm as mesmas e nada escrito na chamada.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { manterSeIgual } from '../src/lib/mesmaLista.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const a = { id: 'a' }, b = { id: 'b' }, antes = [a, b];
assert.equal(manterSeIgual(antes, [a, b]), antes, 'as mesmas pela mesma ordem: a lista de antes');
assert.deepEqual(manterSeIgual(antes, [b, a]), [b, a], 'outra ordem é outra lista');
const corrigida = [a, { id: 'b' }];
assert.equal(manterSeIgual(antes, corrigida), corrigida, 'uma música corrigida também');
assert.deepEqual(manterSeIgual(antes, [a]), [a]);
assert.deepEqual(manterSeIgual(undefined, [a]), [a]);
assert.match(ler('src/state/recomendacoes.ts'), /return \[nome,manterSeIgual\(useRecomendacoes\.getState\(\)\[nome\],/);

const pecas = ler('src/components/PrateleirasDaHome.tsx'), home = ler('src/screens/SearchScreen.tsx');
const nomes = [...pecas.matchAll(/export const (Prateleira\w+) = memo\(function \1\(/g)].map((m) => m[1]);
assert.deepEqual(nomes.sort(), ['PrateleiraDeAlbuns', 'PrateleiraDeArtistas', 'PrateleiraDeFaixas', 'PrateleiraDeMisturas', 'PrateleiraParaVoltar']);
assert.doesNotMatch(pecas, /export function Prateleira/, 'nenhuma fora do memo');
for (const n of nomes) {
  const usos = home.match(new RegExp(`<${n} [^\\n]*?/>`, 'g')) ?? [];
  assert.ok(usos.length > 0, `${n} usa-se na Home`);
  // Uma função, um objeto ou um elemento novo a cada desenho desfazia o memo.
  for (const u of usos) assert.doesNotMatch(u, /=>|=\{\{|=\{\[|=\{</, `${n}: nada criado na chamada`);
}
assert.match(ler('src/components/FeitoParaHoje.tsx'), /export const FeitoParaHoje = React\.memo\(/);
assert.match(ler('src/components/NovosLancamentos.tsx'), /export const NovosLancamentos = React\.memo\(/);
console.log('Prateleiras da Home: só se redesenha a que mudou.');
