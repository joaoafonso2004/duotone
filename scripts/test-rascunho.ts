// O que sobra no campo depois de a mensagem seguir (`sobraNoCampo`, lib/porEnviar.ts).
//
// O campo limpa-se no toque (23/12), e o corretor do iOS ainda lhe devolve o texto a
// seguir: um espaço a mais, a palavra fechada ou trocada.
import assert from 'node:assert/strict';
import { ECO_DO_CAMPO_MS, sobraNoCampo } from '../src/lib/porEnviar.ts';

let falhas = 0;
function verificar(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}

verificar('o texto que seguiu não volta ao campo', () => {
  assert.equal(sobraNoCampo('olá', 'olá', 50), '');
  assert.equal(sobraNoCampo('olá ', 'olá', 50), '');
  assert.equal(sobraNoCampo('olá\n', 'olá', 50), '');
  assert.equal(sobraNoCampo('ok ', 'ok', 50), '');
});
verificar('a palavra que o corretor trocou também não', () => {
  assert.equal(sobraNoCampo('não ', 'nao', 50), '');
  assert.equal(sobraNoCampo('vamos amanhã', 'vamos amanha', 50), '');
});
verificar('o que se escreve logo a seguir fica', () => {
  assert.equal(sobraNoCampo('olá e mais', 'olá', 50), 'e mais');
  assert.equal(sobraNoCampo('b', 'olá', 50), 'b');
  assert.equal(sobraNoCampo('outra coisa', 'olá', 50), 'outra coisa');
});
verificar('passado o eco, escrever o mesmo é escrever', () => {
  assert.equal(sobraNoCampo('olá', 'olá', ECO_DO_CAMPO_MS + 1), 'olá');
  assert.equal(sobraNoCampo('olá', '', 0), 'olá');
});

if (falhas > 0) { console.error(`\n${falhas} teste(s) falharam`); process.exit(1); }
console.log('\nRascunho: sai o que seguiu, fica o que não seguiu.');
