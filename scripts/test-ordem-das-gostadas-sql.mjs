/**
 * A ordem das Liked Songs (supabase/ordem-das-gostadas.sql), ensaiada no PGlite: cada um
 * só vê e muda a sua, guardar outra vez muda a data (é por ela que o outro aparelho sabe
 * que há ordem nova), há um teto, e o ficheiro pode correr duas vezes.
 *
 * Correr: node scripts/test-ordem-das-gostadas-sql.mjs
 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const sql = fs.readFileSync(new URL('../supabase/ordem-das-gostadas.sql', import.meta.url), 'utf8');
const db = new PGlite();
const q = (texto, args = []) => db.query(texto, args);
const uid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
let falhas = 0;
async function caso(nome, fn) {
  try { await fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.message}`); }
  await db.exec('reset role');
}

await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to authenticated, anon;
  create table public.profiles (id uuid primary key);
`);
await q('insert into public.profiles (id) values ($1), ($2)', [uid(1), uid(2)]);
await db.exec(sql);

const como = async (n) => {
  await q(`select set_config('request.jwt.claim.sub', $1, false)`, [uid(n)]);
  await db.exec('set role authenticated');
};
// O upsert da app (api/ordemDasGostadas.ts).
const guardar = (dono, chaves) => q(
  `insert into public.ordem_das_gostadas (user_id, chaves) values ($1, $2)
   on conflict (user_id) do update set chaves = excluded.chaves returning updated_at::text as em`, [uid(dono), chaves]);

await caso('guarda, volta a guardar, e a data muda', async () => {
  await como(1);
  const a = (await guardar(1, ['youtube:a', 'youtube:b'])).rows[0].em;
  const b = (await guardar(1, ['youtube:b', 'youtube:a'])).rows[0].em;
  assert.notEqual(a, b);
  const r = await q('select chaves from public.ordem_das_gostadas');
  assert.deepEqual(r.rows, [{ chaves: ['youtube:b', 'youtube:a'] }]);
  // Com a data que já se tem, não vem nada (o pedido barato).
  assert.equal((await q('select 1 from public.ordem_das_gostadas where updated_at <> $1::timestamptz', [b])).rows.length, 0);
});
await caso('cada um só vê e muda a sua', async () => {
  await como(2);
  assert.equal((await q('select 1 from public.ordem_das_gostadas')).rows.length, 0);
  await assert.rejects(guardar(1, ['youtube:x']), /row-level security/);
  await guardar(2, ['youtube:c']);
  assert.equal((await q('select 1 from public.ordem_das_gostadas')).rows.length, 1);
});
await caso('sem conta não se lê', async () => {
  await db.exec('set role anon');
  await assert.rejects(q('select 1 from public.ordem_das_gostadas'), /permission denied/);
});
await caso('milhares cabem; acima do teto não', async () => {
  await como(1);
  await guardar(1, Array.from({ length: 6000 }, (_, i) => `youtube:${String(i).padStart(11, '0')}`));
  await assert.rejects(guardar(1, Array.from({ length: 20001 }, (_, i) => `y:${i}`)), /check constraint/);
});
await caso('correr o ficheiro outra vez não estraga nada', async () => {
  await db.exec(sql);
  assert.equal((await q('select 1 from public.ordem_das_gostadas')).rows.length, 2);
});
await caso('apagar a conta leva a ordem', async () => {
  await q('delete from public.profiles where id = $1', [uid(2)]);
  assert.equal((await q('select 1 from public.ordem_das_gostadas')).rows.length, 1);
});
if (falhas) process.exit(1);
console.log('Ordem das gostadas (SQL): tudo certo.');
