/**
 * A Jam que não pára (supabase/jam-nao-para.sql, 24/12), numa base a sério
 * (PGlite) com as funções de produção por baixo.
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
  'jam-passa-o-anfitriao.sql', 'radio-no-jam.sql', 'radio-tipo-no-jam.sql', 'limpar-fila-do-jam.sql',
  'jam-nao-para.sql', 'jam-nao-para.sql']) await db.exec(ler(n)); // duas vezes não parte nada
await db.exec('grant all on all tables in schema public to authenticated;');
for (let i = 1; i <= 4; i++) await q('insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,\'{}\')', [uid(i), `${i}@example.test`]);
for (const b of [2, 3]) await q("insert into public.friendships(user_id_1,user_id_2,status) values($1,$2,'accepted')", [uid(1), uid(b)]);

const sessao = async id => { await admin(); return (await q('select * from public.listening_sessions where id=$1', [id])).rows[0]; };
const fila = async id => { await admin(); return (await q('select * from public.listening_queue where session_id=$1 order by posicao,id', [id])).rows; };
const nomes = async id => (await fila(id)).map(i => i.track.sourceId);
async function abrir(convidados = [2]) {
  await como(1);
  const id = (await q('select public.criar_sessao_de_escuta($1::jsonb) as id', [JSON.stringify(track('a-tocar'))])).rows[0].id;
  await q('select public.definir_faixa_da_sessao($1,$2::jsonb)', [id, JSON.stringify(track('a-tocar'))]);
  for (const c of convidados) { await como(c); await q('select public.entrar_na_sessao($1)', [id]); }
  return id;
}
const pôr = async (quem, id, t, aSeguir = false) => { await como(quem); return (await q('select public.juntar_a_fila($1,$2::jsonb,$3) as id', [id, JSON.stringify(track(t)), aSeguir])).rows[0].id; };
const lista = async (quem, id, ts) => { const v = (await sessao(id)).queue_revision; await como(quem); return (await q('select public.juntar_lista_a_fila_da_sessao($1,$2::jsonb,$3) as n', [id, JSON.stringify(ts.map(t => track(t))), v])).rows[0].n; };
const auto = async (id, ts, quem = 1) => { const v = (await sessao(id)).queue_revision; await como(quem); return (await q('select public.juntar_automaticas_a_fila($1,$2::jsonb,$3) as n', [id, JSON.stringify(ts.map(t => track(t))), v])).rows[0].n; };
const continuar = async (quem, id, item = null) => { await como(quem); return (await q('select public.continuar_sessao_parada($1,$2) as r', [id, item])).rows[0].r; };
const comecouHa = async (id, s) => { await admin(); await q(`update public.listening_sessions set started_at = clock_timestamp() - make_interval(secs => $2) where id=$1`, [id, s]); };
const vistoHa = async (id, quem, min) => { await admin(); await q(`update public.listening_members set last_seen = clock_timestamp() - make_interval(mins => $3) where session_id=$1 and user_id=$2`, [id, uid(quem), min]); };

await caso('as das pessoas tocam antes das automáticas, pela ordem em que chegaram', async () => {
  const id = await abrir();
  assert.equal(await auto(id, ['r1', 'r2', 'r3']), 3);
  await pôr(2, id, 'p1'); await pôr(1, id, 'p2');
  assert.deepEqual(await nomes(id), ['p1', 'p2', 'r1', 'r2', 'r3']);
  assert.equal(await auto(id, ['r4']), 1);
  assert.equal(await lista(2, id, ['l1', 'l2']), 2);
  await pôr(2, id, 'ja', true);
  assert.deepEqual(await nomes(id), ['ja', 'p1', 'p2', 'l1', 'l2', 'r1', 'r2', 'r3', 'r4']);
  assert.deepEqual((await fila(id)).map(i => i.automatica), [false, false, false, false, false, true, true, true, true]);
});
await caso('escolher uma que a app já lá tinha passa-a para a frente, sem a repetir', async () => {
  const id = await abrir();
  await auto(id, ['r1', 'r2', 'r3']);
  await pôr(2, id, 'r2');
  assert.deepEqual(await nomes(id), ['r2', 'r1', 'r3']);
  await pôr(2, id, 'r3', true);
  assert.deepEqual(await nomes(id), ['r3', 'r2', 'r1']);
});
await caso('sem folga entre as duas, as automáticas afastam-se', async () => {
  const id = await abrir();
  await auto(id, ['r1', 'r2']);
  await pôr(1, id, 'p1');
  await admin(); await q('update public.listening_queue set posicao = posicao - 998 where session_id=$1 and automatica', [id]);
  const antes = await nomes(id);
  assert.deepEqual(antes, ['p1', 'r1', 'r2']);
  await lista(2, id, Array.from({ length: 100 }, (_, i) => `l${i}`));
  const depois = await nomes(id);
  assert.equal(depois.length, 103);
  assert.deepEqual([depois[0], depois[1], depois[100], depois[101], depois[102]], ['p1', 'l0', 'l99', 'r1', 'r2']);
});
await caso('uma lista não passa por cima do aux', async () => {
  const id = await abrir();
  await como(1); await q('select public.definir_aux($1,true)', [id]);
  await assert.rejects(() => lista(2, id, ['x']), e => e.code === '42501');
  assert.equal(await lista(1, id, ['x']), 1);
  await assert.rejects(() => pôr(2, id, 'y'), e => e.code === '42501');
  assert.equal(await auto(id, ['r']), 1, 'o anfitrião enche na mesma');
});
await caso('a música acabou e o anfitrião não avançou: um convidado sem controlo pede e a sala segue, uma vez só', async () => {
  const id = await abrir([2, 3]);
  await pôr(2, id, 'p1'); await pôr(2, id, 'p2');
  const [a, b] = await fila(id);
  await comecouHa(id, 100);
  assert.equal(await continuar(2, id, a.id), 'nada', 'a meio ninguém salta');
  await comecouHa(id, 185);
  assert.equal(await continuar(2, id, a.id), 'nada', 'nem mal acaba: é do anfitrião');
  await comecouHa(id, 190);
  assert.equal(await continuar(2, id, b.id), 'nada', 'só a primeira da fila');
  assert.equal(await continuar(2, id, a.id), 'avancou');
  assert.equal(await continuar(3, id, a.id), 'nada', 'o segundo pedido não salta outra');
  const s = await sessao(id);
  assert.equal(s.track.sourceId, 'p1'); assert.equal(s.is_playing, true);
  assert.equal(s.host_id, uid(1), 'com sinal recente, continua anfitrião');
  assert.deepEqual(await nomes(id), ['p2']);
});
await caso('anfitrião sem sinal há dez minutos e fila vazia: a Jam passa para quem pediu', async () => {
  const id = await abrir([2]);
  await comecouHa(id, 200);
  assert.equal(await continuar(2, id), 'nada', 'com sinal, espera por ele');
  await vistoHa(id, 1, 11);
  assert.equal(await continuar(2, id), 'anfitriao');
  assert.equal((await sessao(id)).host_id, uid(2));
  assert.equal(await auto(id, ['r1'], 2), 1, 'e já a pode encher');
  const [r] = await fila(id);
  assert.equal(await continuar(2, id, r.id), 'avancou');
});
await caso('em pausa, sem duração, ou de fora: nada', async () => {
  const id = await abrir([2]);
  await pôr(2, id, 'p1'); const [a] = await fila(id);
  await comecouHa(id, 900);
  await assert.rejects(() => continuar(4, id, a.id), e => e.code === '42501');
  await como(1); await q('select public.pausar_sessao($1,1000)', [id]);
  assert.equal(await continuar(2, id, a.id), 'nada');
  await admin(); await q(`update public.listening_sessions set is_playing=true, track = track - 'durationSeconds' where id=$1`, [id]);
  assert.equal(await continuar(2, id, a.id), 'nada');
});
await db.close();
if (falhas) { console.error(`${falhas} casos falharam`); process.exit(1); }
console.log('test-jam-nao-para-sql: tudo certo');
