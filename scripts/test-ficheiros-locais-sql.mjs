/**
 * Os ficheiros de cada conta (supabase/ficheiros-locais.sql, 23/12), ensaiados numa base de
 * dados a sério (PGlite). O que se prende aqui: cada conta só vê, regista e apaga os seus;
 * a app não pode dizer onde um ficheiro ficou; o título de uma importada não se lê no
 * catálogo; o teto; e apagar leva as Liked Songs, as playlists e a fila do servidor.
 *
 * Correr: node scripts/test-ficheiros-locais-sql.mjs
 */
import { PGlite } from '@electric-sql/pglite';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const sql = fs.readFileSync(new URL('../supabase/ficheiros-locais.sql', import.meta.url), 'utf8');
const db = new PGlite();
const q = async (texto, args = []) => (await db.query(texto, args)).rows;
const uid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const sha = (t) => createHash('sha256').update(t).digest('hex');
const id = (n, s) => createHash('sha256').update(`${uid(n)}:${s}`).digest('base64url').slice(0, 11);

let falhas = 0;
async function caso(nome, fn) {
  try { await fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.message}`); }
  await db.exec('reset role');
}
// O que já existe no Supabase, reduzido ao que este ficheiro usa.
await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to authenticated, anon, service_role;
  create table public.profiles (id uuid primary key);
  create table public.tracks (id uuid primary key default gen_random_uuid(), source text not null check (source in ('youtube', 'spotify')),
    source_id text not null, title text not null, artist text, album text, artwork_url text, duration_seconds integer, unique (source, source_id));
  alter table public.tracks enable row level security;
  create policy "tracks: leitura autenticada" on public.tracks for select to authenticated using (true);
  create table public.library_tracks (user_id uuid, track_id uuid references public.tracks (id) on delete cascade, primary key (user_id, track_id));
  create table public.playlists (id uuid primary key, owner_id uuid not null, visible_on_profile boolean not null default false);
  create table public.playlist_tracks (playlist_id uuid, track_id uuid references public.tracks (id) on delete cascade);
  create table public.shared_items (sender_id uuid, recipient_id uuid, group_id uuid, playlist_id uuid);
  create table public.user_play_counts (user_id uuid, source text not null check (source in ('youtube', 'spotify')), source_id text, title text, artist text,
    artwork_url text, duration_seconds integer, play_count integer, last_played timestamptz, updated_at timestamptz, primary key (user_id, source, source_id));
  create table public.play_count_devices (user_id uuid, device_id text, last_sequence bigint not null default 0, updated_at timestamptz, primary key (user_id, device_id));
  create table public.user_track_adjustments (user_id uuid, source text not null, source_id text, rate real, gains real[]);
  alter table public.user_track_adjustments add constraint user_track_adjustments_source_check check (source in ('youtube', 'spotify', 'padrao', 'corte'));
  create table public.marcas (conta uuid, dominio text);
  create function public.marcar_mudanca(c uuid[], d text) returns void language sql security definer as $$ insert into public.marcas select unnest(c), d $$;
  create function public.colaboro_na_playlist(p uuid) returns boolean language sql stable as $$ select p = '${uid(902)}' and auth.uid() = '${uid(2)}' $$;
  create function public.social_can_view(u uuid) returns boolean language sql stable as $$ select auth.uid() = '${uid(3)}' $$;
  create function public.e_membro_do_grupo(g uuid) returns boolean language sql stable as $$ select false $$;
  grant select on all tables in schema public to authenticated;
  insert into public.profiles select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid from generate_series(1, 5) n;
  insert into public.tracks (source, source_id, title) values ('youtube', 'aaaaaaaaaaa', 'Do catálogo');
`);
await db.exec(sql);
await db.exec(sql); // pode correr-se outra vez

const como = async (n) => { await db.exec('reset role'); await q(`select set_config('request.jwt.claim.sub', $1, false)`, [n ? uid(n) : '']); await db.exec('set role authenticated'); };
const ficheiro = (nome, mais = {}) => ({ sha256: sha(nome), titulo: nome, artista: 'Alguém', album: '', duracao: 200, bytes: 5_000_000, extensao: 'mp3', capa: true, ...mais });
const registar = (...f) => q('select * from public.registar_ficheiros($1)', [JSON.stringify(f)]);
const enviar = async (n, nome, mensagem) => { await db.exec('reset role; set role service_role');
  await q(`update public.ficheiros_locais set tg_file_id = 'F', tg_message_id = $3, enviado_em = now() where user_id = $1 and id = $2`, [uid(n), id(n, sha(nome)), mensagem]); };
const catalogo = () => q(`select title from public.tracks where source = 'local' order by title`).then((l) => l.map((x) => x.title));
const recusa = (fn, porque) => assert.rejects(fn, porque);

await caso('registar: o id é o que a app calcula sozinha, e o mesmo ficheiro não entra duas vezes', async () => {
  await como(1);
  const r = await registar(ficheiro('Um'), ficheiro('Dois', { capa: false }), ficheiro('Um'));
  assert.deepEqual(r.map((x) => x.id).sort(), [id(1, sha('Um')), id(1, sha('Dois'))].sort());
  assert.ok(r.every((x) => x.enviado === false));
  assert.equal((await registar(ficheiro('Um', { titulo: 'Outro nome' }))).length, 1);
  assert.equal((await q('select 1 from public.ficheiros_locais')).length, 2);
  const [t] = await q(`select title, album, artwork_url, duration_seconds from public.tracks where source = 'local' and source_id = $1`, [id(1, sha('Um'))]);
  assert.deepEqual(t, { title: 'Um', album: null, artwork_url: `local:${id(1, sha('Um'))}`, duration_seconds: 200 });
  assert.equal((await q(`select artwork_url from public.tracks where title = 'Dois'`))[0].artwork_url, null);
});
await caso('o mesmo ficheiro noutra conta é outro, e ninguém vê os dos outros', async () => {
  await como(2);
  assert.deepEqual(await catalogo(), []);
  assert.equal((await q('select 1 from public.ficheiros_locais')).length, 0);
  assert.equal((await registar(ficheiro('Um')))[0].id, id(2, sha('Um')));
  assert.notEqual(id(1, sha('Um')), id(2, sha('Um')));
  assert.deepEqual(await catalogo(), ['Um']);
  assert.equal((await q(`select 1 from public.tracks where source = 'youtube'`)).length, 1, 'o resto do catálogo lê-se como sempre');
});
await caso('a app não escreve onde o ficheiro ficou, nem cria linhas à mão', async () => {
  await como(2);
  await recusa(() => q(`update public.ficheiros_locais set tg_file_id = 'do-outro'`), /permission denied/);
  await recusa(() => q(`insert into public.ficheiros_locais (user_id, id, sha256, titulo, bytes, extensao) values ($1, 'aaaaaaaaaaa', $2, 'x', 1, 'mp3')`, [uid(2), sha('x')]), /permission denied/);
  await recusa(() => q('delete from public.ficheiros_locais'), /permission denied/);
  await recusa(() => q('select * from public.ficheiros_a_apagar'), /permission denied/);
});
await caso('sem conta, e com dados maus: recusa', async () => {
  await como(null);
  await recusa(() => registar(ficheiro('x')), /Sign in/);
  await como(1);
  for (const mau of [{ bytes: 20_000_001 }, { bytes: 0 }, { extensao: 'exe' }, { sha256: 'curto' }, { titulo: ' ' }, { duracao: -1 }]) await recusa(() => registar(ficheiro('x', mau)));
  await recusa(() => registar(), /Invalid/);
  await recusa(() => registar(...Array.from({ length: 101 }, (_, i) => ficheiro(`m${i}`))), /Invalid/);
});
await caso('o teto são 1000, e o que já lá está não conta como novo', async () => {
  await como(4);
  for (let i = 0; i < 10; i++) await registar(...Array.from({ length: 100 }, (_, k) => ficheiro(`t${i * 100 + k}`)));
  await recusa(() => registar(ficheiro('a mais')), /1000 songs/);
  assert.equal((await registar(ficheiro('t5'))).length, 1);
});
await caso('Liked Songs e playlists: só o dono recebe o id, e o resto do lote passa', async () => {
  const lote = (n) => JSON.stringify([{ source: 'local', sourceId: id(1, sha('Um')), title: 'Um' }, { source: 'local', sourceId: 'inventado__', title: 'X' }, { source: 'youtube', sourceId: 'bbbbbbbbbb' + n, title: 'Nova' }]);
  await como(1);
  assert.deepEqual((await q('select source from public.upsert_catalog_tracks($1)', [lote(1)])).map((x) => x.source).sort(), ['local', 'youtube']);
  await como(2);
  assert.deepEqual((await q('select source from public.upsert_catalog_tracks($1)', [lote(2)])).map((x) => x.source), ['youtube']);
  await db.exec('reset role');
  assert.equal((await q(`select 1 from public.tracks where source_id = 'inventado__'`)).length, 0);
});
await caso('numa playlist, vê-a quem a pode abrir, e mais ninguém', async () => {
  const [{ id: t }] = await q(`select id from public.tracks where source = 'local' and source_id = $1`, [id(1, sha('Um'))]);
  await q(`insert into public.playlists values ($1, $2, true), ($3, $2, false), ($4, $2, false)`, [uid(901), uid(1), uid(902), uid(903)]);
  const vistas = async (n) => { await como(n); const r = (await q('select title from public.tracks where id = $1', [t])).length; await db.exec('reset role'); return r; };
  const por = async (p) => { await q('delete from public.playlist_tracks'); await q('insert into public.playlist_tracks values ($1, $2)', [p, t]); };
  await por(uid(901)); assert.deepEqual([await vistas(3), await vistas(5)], [1, 0], 'à vista no perfil: os amigos');
  await por(uid(902)); assert.deepEqual([await vistas(2), await vistas(3)], [1, 0], 'colaborativa: quem colabora');
  await por(uid(903)); assert.deepEqual([await vistas(2), await vistas(3), await vistas(5)], [0, 0, 0], 'privada: ninguém');
  await q('insert into public.shared_items values ($1, $2, null, $3)', [uid(1), uid(5), uid(903)]); assert.deepEqual([await vistas(5), await vistas(3)], [1, 0], 'mandada: quem a recebeu');
});
await caso('as contagens e os ajustes aceitam uma importada', async () => {
  await como(1);
  const e = { operationDevice: 'aparelho-1', operationSequence: 1, source: 'local', sourceId: id(1, sha('Um')), title: 'Um', count: 2, lastPlayed: 1e12 };
  await q('select public.apply_play_count_deltas($1)', [JSON.stringify([e])]);
  await db.exec('reset role');
  assert.equal((await q('select play_count from public.user_play_counts'))[0].play_count, 2);
  await q(`insert into public.user_track_adjustments values ($1, 'local', 'x', 1.2, null), ($1, 'corte', 'local:x', null, null)`, [uid(1)]);
  await recusa(() => q(`insert into public.user_track_adjustments values ($1, 'outra', 'x', 1, null)`, [uid(1)]));
});
await caso('enviado: o servidor escreve, o outro aparelho sabe, e não sobe outra vez', async () => {
  await q('delete from public.marcas');
  await enviar(1, 'Um', 42);
  await db.exec('reset role');
  assert.deepEqual(await q('select * from public.marcas'), [{ conta: uid(1), dominio: 'ficheiros' }]);
  await como(1);
  assert.equal((await registar(ficheiro('Um')))[0].enviado, true);
});
await caso('apagar: sai das Liked Songs e das playlists, e só o que foi enviado fica por apagar', async () => {
  const [{ id: t }] = await q(`select id from public.tracks where source_id = $1`, [id(1, sha('Um'))]);
  await q('insert into public.library_tracks values ($1, $2)', [uid(1), t]);
  await como(2);
  assert.equal((await q('select public.apagar_ficheiro($1) as r', [id(1, sha('Um'))]))[0].r, false, 'a de outra conta não');
  await como(1);
  assert.equal((await q('select public.apagar_ficheiro($1) as r', [id(1, sha('Um'))]))[0].r, true);
  assert.equal((await q('select public.apagar_ficheiro($1) as r', [id(1, sha('Dois'))]))[0].r, true);
  await db.exec('reset role');
  for (const tabela of ['library_tracks', 'playlist_tracks']) assert.equal((await q(`select 1 from public.${tabela} where track_id = $1`, [t])).length, 0, tabela);
  assert.deepEqual((await q('select tg_message_id from public.ficheiros_a_apagar')).map((x) => Number(x.tg_message_id)), [42]);
});
await caso('apagar a conta manda apagar os ficheiros dela', async () => {
  await enviar(2, 'Um', 77);
  await db.exec('reset role');
  await q('delete from public.profiles where id = $1', [uid(2)]);
  assert.deepEqual((await q('select tg_message_id from public.ficheiros_a_apagar order by 1')).map((x) => Number(x.tg_message_id)), [42, 77]);
  assert.equal((await q(`select 1 from public.tracks where source_id = $1`, [id(2, sha('Um'))])).length, 0);
});
if (falhas) process.exit(1);
console.log('\ntest-ficheiros-locais-sql: tudo certo');
