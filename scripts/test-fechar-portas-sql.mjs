/**
 * Ensaio em PGlite de supabase/fechar-portas.sql (30/12): com as duas políticas abertas
 * que a base tinha, um estranho lê as playlists de toda a gente; depois do ficheiro não lê
 * nada, e quem podia ler continua a poder. E o canal das passagens da Jam: só o dono
 * transmite, só quem está na sala ouve.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const ler = (n) => fs.readFileSync(new URL(`../supabase/${n}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const db = new PGlite();
const uid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const pid = (n) => `20000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const tid = uid(900), sala = uid(800);
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const como = async (n, topico = '', papel = 'authenticated') => {
  await db.exec(`reset role; set role ${papel}`);
  await q(`select set_config('request.jwt.claim.sub',$1,false), set_config('realtime.topic',$2,false)`, [n ? uid(n) : '', topico]);
};
const admin = () => db.exec('reset role');

await db.exec(`
  create role anon; create role authenticated;
  create schema auth; create schema realtime;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
  grant usage on schema auth, public, realtime to authenticated, anon;
  alter default privileges in schema public grant all on tables to authenticated;
`);
await db.exec(ler('schema.sql').replace('create extension if not exists "pgcrypto";', ''));
await db.exec(`
  alter table public.profiles add column if not exists username text, add column if not exists avatar_url text;
  alter table public.playlists add column if not exists visible_on_profile boolean not null default false;
  create table public.friendships (user_id_1 uuid, user_id_2 uuid, status text);
  create table public.shared_items (id serial, sender_id uuid, recipient_id uuid, group_id uuid, item_type text, playlist_id uuid);
  create function public.e_membro_do_grupo(g uuid) returns boolean language sql stable as $$ select false $$;
  create function public.social_can_view(u uuid) returns boolean language sql stable security definer set search_path = public as $$
    select u = auth.uid() or exists (select 1 from friendships where status = 'accepted' and auth.uid() in (user_id_1, user_id_2) and u in (user_id_1, user_id_2)) $$;
  create table public.listening_sessions (id uuid primary key, host_id uuid, ended_at timestamptz);
  create table public.listening_members (session_id uuid, user_id uuid);
  create function public.e_membro_da_sessao(s uuid) returns boolean language sql stable security definer set search_path = public as $$
    select exists (select 1 from listening_members where session_id = s and user_id = auth.uid()) $$;
  create table realtime.messages (topic text, extension text);
  alter table realtime.messages enable row level security;
  grant select, insert on realtime.messages to authenticated, anon;
  create function public.get_heavy_rotation(limit_val integer) returns integer language sql security definer as $$ select limit_val $$;
  grant all on all tables in schema public to authenticated;
`);
await db.exec(ler('playlists-colaborativas.sql'));
// As políticas verdadeiras, tiradas dos ficheiros que as criaram.
const politica = (ficheiro, nome) => {
  const t = ler(ficheiro), i = t.indexOf(`create policy "${nome}"`);
  assert.ok(i >= 0, `${ficheiro} tem a política ${nome}`);
  return t.slice(i, t.indexOf(';', i) + 1);
};
for (const [f, n] of [
  ['profile-playlists.sql', 'playlists: ler as visíveis de amigos'],
  ['profile-playlists.sql', 'playlist_tracks: ler das visíveis de amigos'],
  ['security-hardening.sql', 'playlists: ler partilhadas comigo'],
  ['security-hardening.sql', 'playlist_tracks: ler de playlists partilhadas comigo'],
]) await db.exec(politica(f, n));
// O que estava na base, e em nenhum ficheiro.
const abrir = () => db.exec(`
  create policy "playlists: leitura autenticada para todos" on public.playlists for select to authenticated using (true);
  create policy "playlist_tracks: leitura autenticada para todos" on public.playlist_tracks for select to authenticated using (true);`);
await abrir();

// 1 é o dono; 2 amigo; 3 colabora; 4 recebeu uma mensagem; 5 é um estranho.
for (const n of [1, 2, 3, 4, 5]) {
  await q('insert into auth.users (id) values ($1)', [uid(n)]);
  await q('insert into public.profiles (id, name) values ($1, $2) on conflict (id) do nothing', [uid(n), `P${n}`]);
}
await q(`insert into public.friendships values ($1, $2, 'accepted')`, [uid(1), uid(2)]);
await q(`insert into public.tracks (id, source, source_id, title) values ($1, 'youtube', 'v', 'X')`, [tid]);
const [ESCONDIDA, VISIVEL, COLABORADA, MANDADA] = [1, 2, 3, 4].map(pid);
for (const p of [ESCONDIDA, VISIVEL, COLABORADA, MANDADA]) {
  await q('insert into public.playlists (id, owner_id, name, visible_on_profile) values ($1, $2, \'P\', $3)', [p, uid(1), p === VISIVEL]);
  await q('insert into public.playlist_tracks (playlist_id, track_id, position) values ($1, $2, 0)', [p, tid]);
}
await q('insert into public.playlist_colaboradores (playlist_id, user_id, convidado_por) values ($1, $2, $3)', [COLABORADA, uid(3), uid(1)]);
await q(`insert into public.shared_items (sender_id, recipient_id, item_type, playlist_id) values ($1, $2, 'playlist', $3)`, [uid(1), uid(4), MANDADA]);

const vePlaylists = async () => (await q('select id from public.playlists order by id')).map((r) => r.id);
const veFaixas = async () => (await q('select playlist_id as id from public.playlist_tracks order by playlist_id')).map((r) => r.id);
await como(5);
assert.equal((await vePlaylists()).length, 4, 'antes: um estranho lia tudo');
assert.equal((await veFaixas()).length, 4);

const sql = ler('fechar-portas.sql');
await admin(); await db.exec(sql); await db.exec(sql);

for (const [quem, espera] of [[1, [ESCONDIDA, VISIVEL, COLABORADA, MANDADA]], [2, [VISIVEL]], [3, [COLABORADA]], [4, [MANDADA]], [5, []]]) {
  await como(quem);
  assert.deepEqual(await vePlaylists(), espera, `as playlists que a conta ${quem} lê`);
  assert.deepEqual(await veFaixas(), espera, `e as músicas delas (${quem})`);
}
// Uma política aberta com outro nome não passa despercebida, e nada muda a meio.
await admin();
await db.exec('create policy "outra" on public.playlists for select to authenticated using (true)');
await assert.rejects(() => db.exec(sql), /política aberta: playlists \/ outra/);
await db.exec('rollback; drop policy "outra" on public.playlists');

// As funções antigas.
const [f] = await q(`select proconfig, has_function_privilege('anon', oid, 'execute') as anon, has_function_privilege('authenticated', oid, 'execute') as conta from pg_proc where proname = 'get_heavy_rotation'`);
assert.deepEqual(f, { proconfig: ['search_path=public'], anon: false, conta: true });

// O canal das passagens.
await q('insert into public.listening_sessions values ($1, $2, null)', [sala, uid(1)]);
await q('insert into public.listening_members values ($1, $2), ($1, $3)', [sala, uid(1), uid(2)]);
const topico = `jampassa:${sala}:${uid(1)}`;
const mandar = (t, ext) => q('insert into realtime.messages values ($1, $2)', [t, ext]);
const ouve = async () => (await q('select * from realtime.messages')).length > 0;
const recusado = (fn, porque) => assert.rejects(fn, (e) => e.code === '42501', porque);
await como(1, topico); await mandar(topico, 'broadcast'); assert.ok(await ouve());
await como(2, topico); assert.ok(await ouve(), 'quem está na sala ouve');
await mandar(topico, 'presence');
await recusado(() => mandar(topico, 'broadcast'), 'mas não se faz passar pelo dono');
for (const [n, papel] of [[5, 'authenticated'], [null, 'authenticated'], [null, 'anon']]) {
  await como(n, topico, papel);
  assert.equal(await ouve(), false, 'de fora não se ouve');
  await recusado(() => mandar(topico, 'broadcast'));
  await recusado(() => mandar(topico, 'presence'));
}
for (const errado of [`jampassa:${sala}`, `${topico}:x`, `jampassa:${sala}:${uid(2)}`, `sessao:${sala}`, 'jampassa:a:b']) {
  await como(1, errado);
  await recusado(() => mandar(errado, 'broadcast'), errado);
}
await admin(); await q('update public.listening_sessions set host_id = $1', [uid(2)]);
await como(1, topico); await recusado(() => mandar(topico, 'broadcast'), 'o dono anterior deixa de mandar');
await admin(); await q('update public.listening_sessions set host_id = $1, ended_at = now()', [uid(1)]);
await como(1, topico); await recusado(() => mandar(topico, 'broadcast'), 'nem numa Jam acabada');

await db.close();
console.log('fechar-portas: OK');
