/**
 * O que se diz quando o login falha, e o que conta como tentativa (23/12).
 * Com o servidor em baixo dizia "Invalid credentials", a vermelho, e contava para
 * o bloqueio: lib/mensagemDoLogin.ts.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-mensagem-do-login.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEMASIADAS_TENTATIVAS, EMAIL_POR_CONFIRMAR, falhaDoLogin, LOGIN_ERRADO, LOGIN_FALHOU, naoEDoCampo } from '../src/lib/mensagemDoLogin.ts';
import { FRASES } from '../src/lib/mensagemDeErro.ts';

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

caso('credenciais erradas: a frase de sempre, conta e pinta o campo', () => {
  const erradas = { frase: LOGIN_ERRADO, dasCredenciais: true };
  assert.deepEqual(falhaDoLogin(null), erradas, 'a RPC respondeu e não reconhece o username');
  assert.deepEqual(falhaDoLogin({ message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 }), erradas);
  assert.deepEqual(falhaDoLogin({ message: 'Invalid login credentials', status: 400 }), erradas, 'um servidor sem o código');
  assert.equal(naoEDoCampo(LOGIN_ERRADO), false);
});

caso('sem rede ou com o servidor em baixo: di-lo, e não conta', () => {
  for (const [erro, frase] of [
    [{ message: 'Network request failed', status: 0 }, FRASES.semRede],
    [{ message: 'TypeError: Failed to fetch', name: 'AuthRetryableFetchError', status: 0 }, FRASES.semRede],
    [{ message: 'Service Unavailable', status: 503 }, FRASES.servidor],
    [{ message: '{}', name: 'AuthRetryableFetchError', status: 502 }, FRASES.servidor],
  ] as const) {
    const f = falhaDoLogin(erro);
    assert.equal(f.frase, frase, JSON.stringify(erro));
    assert.equal(f.dasCredenciais, false);
    assert.ok(naoEDoCampo(f.frase), 'o campo da password não fica a vermelho');
  }
});

caso('pedidos a mais, email por confirmar, e o que não se conhece', () => {
  assert.equal(falhaDoLogin({ message: 'Request rate limit reached', status: 429 }).frase, DEMASIADAS_TENTATIVAS);
  assert.equal(falhaDoLogin({ message: 'Email not confirmed', code: 'email_not_confirmed', status: 400 }).frase, EMAIL_POR_CONFIRMAR);
  // Um 401 aqui é a chave da app, não uma sessão que expirou.
  assert.deepEqual(falhaDoLogin({ message: 'Invalid API key', status: 401 }), { frase: LOGIN_FALHOU, dasCredenciais: false });
  assert.deepEqual(falhaDoLogin({ message: 'algo estranho', status: 418 }), { frase: LOGIN_FALHOU, dasCredenciais: false });
});

caso('o login só conta a tentativa quando a falha é das credenciais', () => {
  const auth = ler('src/state/auth.ts');
  const signIn = auth.slice(auth.indexOf('signIn: async'), auth.indexOf('signOut: async'));
  const chamadas = signIn.match(/await handleFailedLoginAttempt\(\)/g) ?? [];
  const guardadas = signIn.match(/if \(falha\.dasCredenciais\) await handleFailedLoginAttempt\(\)/g) ?? [];
  assert.equal(chamadas.length, 2);
  assert.equal(guardadas.length, 2);
  assert.match(ler('src/screens/AuthScreen.tsx'), /error && !naoEDoCampo\(error\) \? styles\.inputError/);
});

if (falhas > 0) { console.error(`\n${falhas} caso(s) falharam`); process.exit(1); }
