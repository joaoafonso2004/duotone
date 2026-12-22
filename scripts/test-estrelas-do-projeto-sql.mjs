/**
 * A estrela da página do Duotone no portfólio (supabase/estrelas-do-projeto.sql), ensaiada
 * numa base de dados a sério (PGlite): começa em zero, uma por pessoa, tira-se, tem um teto
 * por ligação e por dia, e ninguém lê a tabela.
 *
 * Correr: node scripts/test-estrelas-do-projeto-sql.mjs
 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const sql = fs.readFileSync(new URL('../supabase/estrelas-do-projeto.sql', import.meta.url), 'utf8');
const db = new PGlite();
await db.exec('create role anon; create role authenticated;');
await db.exec(sql);
await db.exec(sql); // correr duas vezes não parte nada
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const contar = async () => (await db.query(`select public.contar_estrelas('duotone') as n`)).rows[0].n;
const marcar = async (n, dar = true, rede = 'a') =>
  (await db.query(`select public.marcar_estrela('duotone', $1, $2, $3) as n`, [id(n), rede, dar])).rows[0].n;

await db.exec('set role anon');
assert.equal(await contar(), 0, 'começa em zero: a conta é a verdadeira');
assert.equal(await marcar(1), 1);
assert.equal(await marcar(1), 1, 'a mesma pessoa conta uma vez');
assert.equal(await marcar(2), 2);
assert.equal(await marcar(1, false), 1, 'e tira a sua');
assert.equal(await marcar(9, false), 1, 'tirar uma que não deu não faz nada');
await assert.rejects(db.query(`select public.marcar_estrela('outro', $1, 'a', true)`, [id(3)]), /Invalid star/);
await assert.rejects(db.query('select * from public.estrelas_do_projeto'), /permission denied/);

for (let i = 10; i < 19; i++) await marcar(i);
await assert.rejects(marcar(30), /Too many stars/, 'dez por ligação');
assert.equal(await marcar(2), 10, 'quem já deu a sua não é recusado');
assert.equal(await marcar(31, true, 'b'), 11, 'outra ligação continua a poder');

// Um dia depois, a ligação já não se guarda e o teto recomeça.
await db.exec(`reset role; update public.estrelas_do_projeto set em = em - interval '2 days'; set role anon`);
assert.equal(await marcar(40), 12);
await db.exec('reset role');
assert.equal((await db.query('select count(*)::int as n from public.estrelas_do_projeto where ligacao is not null')).rows[0].n, 1);
await db.exec(`insert into public.estrelas_do_projeto (projeto, visitante) select 'duotone', gen_random_uuid() from generate_series(1, 300); set role anon`);
await assert.rejects(marcar(50, true, 'c'), /Too many stars/, 'e trezentas por dia ao todo');
console.log('A estrela do portfólio: passou.');
process.exit(0);
