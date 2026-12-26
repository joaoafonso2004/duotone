// O nome e a foto na lateral do PC: guardados, e pedidos outra vez quando falham
// (26/12, lib/perfilDaLateral.ts).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ESPERAS_DO_PERFIL_MS, esquecerPerfilGuardado, guardarPerfil, lerPerfilGuardado, pedirPerfilComTentativas,
} from '../src/lib/perfilDaLateral.ts';

const eu = { id: 'u1', name: 'Rita', username: 'rita', avatar_url: 'https://x/y.png' };
const dormir = (ms: number) => new Promise((f) => setTimeout(f, ms));

// --- guardado ---
// Sem armazenamento (o iPhone) não rebenta nem inventa.
Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true, writable: true });
guardarPerfil(eu); esquecerPerfilGuardado();
assert.equal(lerPerfilGuardado('u1'), null);

const dados = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => dados.get(k) ?? null,
  setItem: (k: string, v: string) => { dados.set(k, v); },
  removeItem: (k: string) => { dados.delete(k); },
};
assert.equal(lerPerfilGuardado('u1'), null, 'da primeira vez não há nada');
guardarPerfil(eu);
assert.deepEqual(lerPerfilGuardado('u1'), eu);
assert.equal(lerPerfilGuardado('u2'), null, 'o de uma conta nunca aparece noutra');
assert.equal(lerPerfilGuardado(undefined), null);
const chave = [...dados.keys()][0];
for (const mau of ['{', 'null', '{"id":"u1"}', '{"id":"u1","name":""}', '{"id":"u1","name":3}']) {
  dados.set(chave, mau);
  assert.equal(lerPerfilGuardado('u1'), null, mau);
}
guardarPerfil(eu);
esquecerPerfilGuardado();
assert.equal(dados.size, 0, 'sair da conta apaga-o');

// --- as tentativas ---
{
  let pedidos = 0; const chegou: string[] = [];
  pedirPerfilComTentativas(async () => { pedidos++; return eu; }, (p) => chegou.push(p.name), [1, 1, 1]);
  await dormir(40);
  assert.equal(pedidos, 1, 'à primeira: um pedido, como antes');
  assert.deepEqual(chegou, ['Rita']);
}
{
  let pedidos = 0; const chegou: string[] = [];
  pedirPerfilComTentativas(async () => {
    pedidos++;
    if (pedidos === 1) throw new TypeError('Failed to fetch');
    return pedidos === 2 ? undefined : eu;
  }, (p) => chegou.push(p.name), [1, 1, 1]);
  await dormir(80);
  assert.equal(pedidos, 3, 'uma falha e uma resposta vazia: volta a pedir, e pára ao chegar');
  assert.deepEqual(chegou, ['Rita']);
}
{
  let pedidos = 0;
  pedirPerfilComTentativas(async () => { pedidos++; throw new Error('sem rede'); }, () => assert.fail(), [1, 1, 1]);
  await dormir(80);
  assert.equal(pedidos, 4, 'nunca sem fim');
}
{
  let pedidos = 0;
  const parar = pedirPerfilComTentativas(async () => { pedidos++; throw new Error('sem rede'); }, () => assert.fail(), [15, 15]);
  await dormir(2); parar(); await dormir(60);
  assert.equal(pedidos, 1, 'parado, não pede mais');
  // A resposta que chega depois de se sair da conta não se mostra nem se guarda.
  const pararJa = pedirPerfilComTentativas(async () => { await dormir(10); return eu; }, () => assert.fail('chegou depois de parado'), []);
  pararJa(); await dormir(40);
}
assert.ok(ESPERAS_DO_PERFIL_MS.length <= 4 && ESPERAS_DO_PERFIL_MS.every((ms) => ms >= 3000), 'poucas, por causa do plafond');

// --- ligado ---
const ler = (f: string) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const casca = ler('src/desktop/casca.web.tsx');
assert.match(casca, /useState\(\(\)=>lerPerfilGuardado\(session\?\.user\.id\)\)/, 'mostra o guardado no primeiro desenho');
assert.match(casca, /return pedirPerfilComTentativas\([^\n]*guardarPerfil\(p\);setPerfil\(p\);/);
assert.match(ler('src/state/perfisPublicos.ts'), /export function limparPerfisPublicos\(\): void \{[^}]*esquecerPerfilGuardado\(\);/);
assert.match(ler('App.tsx'), /limparPerfisPublicos\(\);\n    \};\n  \}, \[userId\]\);/, 'só ao sair da conta, e não ao perder a rede');

console.log('test-perfil-da-lateral: ok');
