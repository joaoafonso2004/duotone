/**
 * A velocidade da Jam (supabase/velocidade-do-jam.sql, 30/12), numa base a sério (PGlite)
 * com as funções de produção por baixo: a música fica sempre no mesmo segundo.
 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite();
const ler = n => fs.readFileSync(new URL(`../supabase/${n}`, import.meta.url), 'utf8');
const uid = n => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const q = (sql, args = []) => db.query(sql, args);
const como = n => db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub','${n ? uid(n) : ''}',false);`);
const admin = () => db.exec('reset role;');
const track = (id, durationSeconds = 180) => ({ source: 'youtube', sourceId: id, title: id, artist: 'Duotone', durationSeconds });
let falhas = 0;
async function caso(nome, fn) {
  try { await admin(); await fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.stack}`); }
}
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to authenticated, anon;
`);
await db.exec(ler('schema.sql').replace('create extension if not exists "pgcrypto";', ''));
for (const n of ['social-setup.sql', 'ouvir-juntos.sql', 'jam-solido.sql', 'tocar-a-seguir-no-jam.sql', 'passa-o-aux.sql',
  'jam-passa-o-anfitriao.sql', 'radio-no-jam.sql', 'radio-tipo-no-jam.sql', 'limpar-fila-do-jam.sql']) await db.exec(ler(n));
await caso('sem o jam-nao-para.sql diz o que falta, e não deixa nada a meio', async () => {
  await assert.rejects(() => db.exec(ler('velocidade-do-jam.sql')), /jam-nao-para\.sql/);
  await db.exec('rollback;');
  assert.equal((await q("select 1 from information_schema.columns where table_name='listening_sessions' and column_name='velocidade'")).rows.length, 0);
});
for (const n of ['jam-nao-para.sql', 'velocidade-do-jam.sql', 'velocidade-do-jam.sql']) await db.exec(ler(n)); // duas vezes não parte nada
await db.exec('grant select on all tables in schema public to authenticated;');
for (let i = 1; i <= 3; i++) await q('insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,\'{}\')', [uid(i), `${i}@example.test`]);
await q("insert into public.friendships(user_id_1,user_id_2,status) values($1,$2,'accepted')", [uid(1), uid(2)]);

const sala = async id => {
  await admin();
  return (await q(`select *, velocidade::float8 as v, extract(epoch from clock_timestamp() - started_at)::float8 * velocidade::float8 as onde
    from public.listening_sessions where id=$1`, [id])).rows[0];
};
const perto = (a, b, folga = 0.4) => assert.ok(Math.abs(a - b) < folga, `${a} devia ser ~${b}`);
const rpc = async (quem, sql, args) => { await como(quem); return q(`select public.${sql}`, args); };
const mudar = (quem, id, v, tom = null) => rpc(quem, 'mudar_velocidade_da_sessao($1,$2,$3)', [id, v, tom]);
const comecouHa = async (id, s) => { await admin(); await q('update public.listening_sessions set started_at = clock_timestamp() - make_interval(secs => $2) where id=$1', [id, s]); };
async function abrir() {
  await como(1);
  const id = (await q('select public.criar_sessao_de_escuta($1::jsonb) as id', [JSON.stringify(track('a'))])).rows[0].id;
  await q('select public.definir_faixa_da_sessao($1,$2::jsonb)', [id, JSON.stringify(track('a'))]);
  await rpc(2, 'entrar_na_sessao($1)', [id]);
  return id;
}
await caso('uma Jam nova anda a 1x, com o tom a acompanhar', async () => {
  const s = await sala(await abrir());
  assert.deepEqual([s.v, s.manter_tom], [1, false]);
});
await caso('mudar a velocidade não tira a música do segundo em que vai', async () => {
  const id = await abrir(); await comecouHa(id, 60);
  await mudar(1, id, 1.5, true);
  let s = await sala(id); assert.deepEqual([s.v, s.manter_tom], [1.5, true]); perto(s.onde, 60);
  await mudar(1, id, 0.5); s = await sala(id);
  assert.deepEqual([s.v, s.manter_tom], [0.5, true], 'sem dizer o tom, fica o que estava'); perto(s.onde, 60);
  await mudar(1, id, 1); perto((await sala(id)).onde, 60);
});
await caso('andar na barra e retomar contam com a velocidade', async () => {
  const id = await abrir(); await mudar(1, id, 1.25);
  await rpc(1, 'procurar_na_sessao($1,$2)', [id, 90_000]); perto((await sala(id)).onde, 90);
  await rpc(1, 'pausar_sessao($1,$2)', [id, 42_000]);
  await mudar(1, id, 2);
  let s = await sala(id); assert.deepEqual([s.is_playing, s.paused_position_ms, s.v], [false, 42_000, 2], 'em pausa só muda a velocidade');
  await rpc(1, 'retomar_sessao($1)', [id]); perto((await sala(id)).onde, 42);
});
await caso('a música seguinte começa do zero, à velocidade da sala', async () => {
  const id = await abrir(); await mudar(1, id, 1.25);
  await rpc(1, 'definir_faixa_da_sessao($1,$2::jsonb)', [id, JSON.stringify(track('b'))]);
  const s = await sala(id); assert.equal(s.v, 1.25); perto(s.onde, 0);
});
await caso('só quem manda na Jam a muda, e só entre 0,5 e 2', async () => {
  const id = await abrir();
  for (const n of [2, 3, null]) await assert.rejects(() => mudar(n, id, 1.5), e => e.code === '42501');
  await rpc(1, 'permitir_controlo_aos_convidados($1,true)', [id]);
  await mudar(2, id, 1.1); assert.equal((await sala(id)).v, 1.1, 'um convidado com controlo pode');
  await assert.rejects(() => mudar(3, id, 1.5), e => e.code === '42501', 'quem não está na Jam nunca');
  for (const v of [0.4, 2.1, 0, -1, 'NaN', null]) await assert.rejects(() => mudar(1, id, v), e => e.code === '22023', `${v}`);
  await como(1); await assert.rejects(() => q('update public.listening_sessions set velocidade=2 where id=$1', [id]), e => e.code === '42501');
});
await caso('a sala parada sabe que a 2x a música acaba a meio do tempo', async () => {
  const id = await abrir(); await mudar(1, id, 2);
  const item = (await rpc(1, 'juntar_a_fila($1,$2::jsonb,false) as id', [id, JSON.stringify(track('b'))])).rows[0].id;
  const continuar = async () => (await rpc(2, 'continuar_sessao_parada($1,$2) as r', [id, item])).rows[0].r;
  await comecouHa(id, 95); assert.equal(await continuar(), 'nada', '180 s a 2x são 90 s, e mais 8 de folga');
  await comecouHa(id, 100); assert.equal(await continuar(), 'avancou');
  assert.equal((await sala(id)).track.sourceId, 'b');
});
if (falhas) { console.error(`${falhas} casos falharam`); process.exit(1); }
console.log('ok - a velocidade da Jam');
