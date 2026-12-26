/**
 * A leaderboard (supabase/leaderboard.sql), ensaiada numa base de dados a sério (PGlite).
 * O que se prende aqui: quem aparece em cada lista (e quem se escondeu não aparece), a
 * semana, o teto de uma escuta, os empates, os artistas com nomes escritos de maneiras
 * diferentes, e que sem sessão não se recebe nada.
 *
 * Correr: node scripts/test-leaderboard-sql.mjs
 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const ler = (f) => fs.readFileSync(new URL(`../supabase/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const db = new PGlite();
const q = (t, a = []) => db.query(t, a);
const uid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to authenticated, anon;
  create table public.profiles (id uuid primary key, name text, username text, avatar_url text, estatisticas_publicas boolean not null default true);
  create table public.friendships (user_id_1 uuid, user_id_2 uuid, status text);
  create table public.tracks (id uuid primary key, source text, source_id text, artist text, duration_seconds integer);
  create table public.plays (user_id uuid, track_id uuid, played_at timestamptz);
  create table public.track_catalog (source text, source_id text, artist text, prova text, primary key (source, source_id));
  create table public.artistas_dos_videos (video_id text primary key, artistas text[]);
  create function public.get_public_profiles(p_ids uuid[] default null, p_query text default null)
    returns table(id uuid, name text, username text, avatar_url text) language sql stable security definer as $$
    select p.id, p.name, p.username, p.avatar_url from public.profiles p where auth.uid() is not null and p.id = any(p_ids) $$;
  alter table public.plays enable row level security;
`);
const chave = ler('lugares-do-ano.sql').match(/create or replace function public\.chave_do_artista[\s\S]*?\$\$;/)[0];
await db.exec(chave);
// Como está hoje na base de dados: a coluna existe, desligada para toda a gente (25/12).
await db.exec(`alter table public.profiles add column leaderboard_todos boolean not null default false`);
await q(`insert into public.profiles (id, name, username) values ($1, 'antiga', 'antiga')`, [uid(90)]);
await q(`insert into public.profiles (id, name, username, estatisticas_publicas) values ($1, 'discreta', 'discreta', false)`, [uid(91)]);
await db.exec(ler('leaderboard.sql'));
const emTodos = async (n) => (await q('select leaderboard_todos t from public.profiles where id = $1', [uid(n)])).rows[0].t;
assert.equal(await emTodos(90), true, 'quem já cá estava entra');
assert.equal(await emTodos(91), false, 'quem escondeu os números do perfil fica de fora');
await q('update public.profiles set leaderboard_todos = false where id = $1', [uid(90)]);
await db.exec(ler('leaderboard.sql')); // correr outra vez não estraga
assert.equal(await emTodos(90), false, 'quem saiu não volta a entrar por o SQL correr outra vez');

const gente = { eu: 1, ana: 2, rui: 3, escondida: 4, pendente: 5, estranho: 6, calada: 7 };
for (const [nome, n] of Object.entries(gente)) await q('insert into public.profiles (id, name, username) values ($1, $2, $2)', [uid(n), nome]);
const amigos = (a, b, status = 'accepted') => q('insert into public.friendships values ($1, $2, $3)', [uid(Math.min(a, b)), uid(Math.max(a, b)), status]);
await amigos(1, 2); await amigos(1, 3); await amigos(1, 4); await amigos(1, 5, 'pending'); await amigos(1, 7); await amigos(2, 6);
await q('update public.profiles set leaderboard_amigos = false where id = $1', [uid(4)]);

const faixa = (n, artist, seg) => q(`insert into public.tracks values ($1, 'youtube', $2, $3, $4)`, [uid(n), `v${n}`, artist, seg]);
await faixa(101, 'A$AP Rocky - Topic', 180); await faixa(102, 'Um canal', 240); await faixa(103, 'Mistura', 36000); await faixa(104, 'Sem duração', null);
await q(`insert into public.track_catalog values ('youtube', 'v102', 'ASAP Rocky', 'artista')`);
const ouvir = (quem, qual, vezes, em = 'now()') => q(`insert into public.plays select $1, $2, ${em} from generate_series(1, $3)`, [uid(quem), uid(qual), vezes]);
const ANTES = `now() - interval '40 days'`;
await ouvir(1, 101, 20);              // 60 min
await ouvir(2, 101, 10); await ouvir(2, 102, 10); // 30 + 40 = 70
await ouvir(3, 101, 20);              // 60, empatado comigo
await ouvir(3, 101, 100, ANTES);      // não é desta semana nem deste mês
await ouvir(4, 101, 500); await ouvir(5, 101, 500);
await ouvir(6, 103, 1);               // dez horas valem 20 minutos
await ouvir(7, 104, 9);               // sem duração não há minutos

/** A conta de toda a gente fica guardada: aqui envelhece-se. */
const refazer = async () => { await db.exec('reset role'); await db.exec(`update public.leaderboard_de_todos set em = em - interval '2 hours'`); };
const como = async (n) => { await db.exec('reset role'); await q(`select set_config('request.jwt.claim.sub', $1, false)`, [n ? uid(n) : '']); await db.exec('set role authenticated'); };
const pedir = async (n, vista, periodo = 'week') => { await como(n); return (await q('select public.leaderboard($1, $2) as r', [vista, periodo])).rows[0].r; };
const escolher = async (n, a, t) => { await como(n); return (await q('select public.escolha_na_leaderboard($1, $2) as r', [a, t])).rows[0].r; };
const resumo = (r) => r.linhas.map((l) => [l.lugar, l.nome, l.minutos]);

const daSemana = await pedir(1, 'friends');
assert.deepEqual(resumo(daSemana), [[1, 'ana', 70], [2, 'eu', 60], [2, 'rui', 60]], 'os amigos, sem a escondida, a pendente nem quem não tem minutos');
assert.equal(daSemana.entrei, true, 'uma conta nova já vem em Everyone');
assert.deepEqual(resumo(await pedir(1, 'friends', 'all')), [[1, 'rui', 360], [2, 'ana', 70], [3, 'eu', 60]]);
assert.deepEqual(resumo(await pedir(4, 'friends')), [[1, 'escondida', 1500], [2, 'eu', 60]], 'quem se escondeu continua a ver-se a si');
assert.deepEqual(resumo(await pedir(5, 'friends')), [[1, 'pendente', 1500]], 'um pedido por aceitar não é amizade');

const artistas = (await pedir(1, 'artists')).linhas;
assert.equal(artistas.length, 1, 'A$AP Rocky e ASAP Rocky são o mesmo');
assert.equal(artistas[0].minutos, 190);
assert.equal(artistas[0].nome, 'A$AP Rocky', 'o nome mais ouvido, sem o "- Topic"');
assert.equal(artistas[0].mais.nome, 'ana');

const todos = await pedir(1, 'everyone');
assert.deepEqual(resumo(todos), [[1, 'escondida', 1500], [1, 'pendente', 1500], [3, 'ana', 70], [4, 'eu', 60], [4, 'rui', 60], [6, 'estranho', 20]],
  'toda a gente, também quem se escondeu só dos amigos; uma mistura de dez horas vale vinte minutos');
assert.equal(todos.entrei, true);
assert.deepEqual(await escolher(1, null, null), { amigos: true, todos: true }, 'sem nada, só responde');
// Sair vale já, com a conta guardada, e voltar também.
await escolher(5, null, false);
assert.ok(!resumo(await pedir(1, 'everyone')).some((l) => l[1] === 'pendente'));
assert.equal((await pedir(5, 'everyone')).entrei, false);
await escolher(5, null, true);
assert.ok(resumo(await pedir(1, 'everyone')).some((l) => l[1] === 'pendente'));
await escolher(5, null, false); await escolher(4, null, false);
// Esconder os números do perfil tira de Everyone; mostrá-los não volta a pôr.
await db.exec('reset role');
await q('update public.profiles set estatisticas_publicas = false where id = $1', [uid(3)]);
await q('update public.profiles set estatisticas_publicas = true where id = $1', [uid(3)]);
assert.equal(await emTodos(3), false);
// A conta é a guardada até envelhecer, e uma semana nova não a aproveita.
await ouvir(6, 101, 10);
assert.equal(resumo(await pedir(1, 'everyone')).at(-1)[2], 20, 'a cópia de há segundos');
await refazer();
assert.equal(resumo(await pedir(1, 'everyone')).find((l) => l[1] === 'estranho')[2], 50);
await db.exec('reset role');
await db.exec(`update public.leaderboard_de_todos set desde = desde - interval '7 days', contas = '{}', segundos = '{}'`);
assert.equal(resumo(await pedir(1, 'everyone')).length, 3, 'a cópia da semana passada não serve');
// Um email no lugar do nome não se mostra inteiro.
await db.exec('reset role');
await q(`update public.profiles set name = 'alguem@exemplo.pt' where id = $1`, [uid(6)]);
assert.ok(resumo(await pedir(1, 'everyone')).some((l) => l[1] === 'alguem'));
await db.exec('reset role');
await q(`update public.profiles set name = 'estranho' where id = $1`, [uid(6)]);
await como(1);
await assert.rejects(q('select * from public.leaderboard_de_todos'), /permission denied/, 'a conta de todos não se lê de fora');
await escolher(1, false, false);
assert.deepEqual(resumo(await pedir(2, 'friends')).map((l) => l[1]), ['ana', 'estranho'], 'escondi-me: a ana já não me vê');
assert.deepEqual(resumo(await pedir(2, 'everyone')).map((l) => l[1]), ['ana', 'estranho']);

// Mais de cinquenta: os cinquenta primeiros e a própria pessoa.
await db.exec('reset role');
for (let i = 0; i < 60; i++) { await q('insert into public.profiles (id, name, username, leaderboard_todos) values ($1, $2, $2, true)', [uid(200 + i), `p${i}`]); await ouvir(200 + i, 101, 60 - i); }
await refazer();
const longe = await pedir(259, 'everyone');
assert.equal(longe.linhas.length, 51);
assert.equal(longe.linhas.at(-1).nome, 'p59');

await assert.rejects(pedir(1, 'tudo'), /inválido/);
await assert.rejects(pedir(1, 'friends', 'ano'), /inválido/);
await assert.rejects(pedir(null, 'friends'), /Sessão/);
await db.exec('reset role'); await db.exec('set role anon');
await assert.rejects(q(`select public.leaderboard('friends', 'week')`), /permission denied/);
console.log('A leaderboard: só aparece quem deve, e a conta é a mesma para todos.');
process.exit(0);
