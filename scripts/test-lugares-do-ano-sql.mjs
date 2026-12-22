/**
 * O lugar entre os ouvintes de cada artista (supabase/lugares-do-ano.sql), ensaiado numa
 * base de dados a sério (PGlite). O que se prende aqui: a conta (escutas + o gosto do
 * Spotify), os empates, o ano, o nome escrito de outra maneira, que só saem números, e que
 * quem não tem sessão não recebe nada.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-lugares-do-ano-sql.mjs
 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { chaveDeArtista } from '../src/lib/artistName.ts';

const sql = fs.readFileSync(new URL('../supabase/lugares-do-ano.sql', import.meta.url), 'utf8');
const db = new PGlite();
const q = (t, a = []) => db.query(t, a);
const uid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to authenticated, anon;
  create table public.tracks (id uuid primary key, source text, source_id text, artist text);
  create table public.plays (user_id uuid, track_id uuid, played_at timestamptz);
  create table public.track_catalog (source text, source_id text, artist text, prova text, primary key (source, source_id));
  create table public.artistas_dos_videos (video_id text primary key, artistas text[]);
  create table public.user_prefs (user_id uuid primary key, prefs jsonb);
  alter table public.plays enable row level security;
`);
await db.exec(sql);
await db.exec(sql); // correr outra vez não estraga

const faixa = (n, artist) => q(`insert into public.tracks values ($1, 'youtube', $2, $3)`, [uid(n), `v${n}`, artist]);
const ouvir = (quem, qual, vezes, em = '2026-05-01') => q(`insert into public.plays select $1, $2, $3::timestamptz from generate_series(1, $4)`, [uid(quem), uid(qual), em, vezes]);
const spotify = (quem, texto) => q(`insert into public.user_prefs values ($1, jsonb_build_object('pref:gostoDoSpotify', $2::text))`, [uid(quem), texto]);

await faixa(101, 'A$AP Rocky - Topic');          // o canal automático
await faixa(102, 'Letras de Rap');               // um canal qualquer: manda o catálogo
await q(`insert into public.track_catalog values ('youtube', 'v102', 'ASAP Rocky', 'artista')`);
await faixa(103, 'Beyonce');
await faixa(104, 'Uploads');                     // manda o artista do vídeo
await q(`insert into public.artistas_dos_videos values ('v104', array['Beyoncé', 'Outro'])`);
await ouvir(1, 101, 6); await ouvir(1, 102, 4);  // 10 de ASAP Rocky, em dois sítios
await ouvir(2, 101, 30);
await ouvir(3, 101, 10);                         // empatado com o 1
await ouvir(4, 101, 500, '2025-12-31T23:00:00Z'); // o ano passado não conta
await ouvir(1, 103, 1); await ouvir(5, 104, 3);
await spotify(6, JSON.stringify({ artistas: [{ name: 'A$AP Rocky', plays: 9999 }, { name: 'Beyoncé', plays: 'x' }], lidoEm: 1 }));
await spotify(7, 'isto não é JSON');
await spotify(8, JSON.stringify({ artistas: 'nem isto' }));

const como = async (n) => { await db.exec('reset role'); await q(`select set_config('request.jwt.claim.sub', $1, false)`, [n ? uid(n) : '']); await db.exec('set role authenticated'); };
const pedir = async (n, nomes, ano = 2026) => { await como(n); return (await q(`select * from public.lugares_do_ano($1, $2) order by chave`, [ano, nomes])).rows; };

// 2 tem 30, 6 tem 20 (o peso do Spotify tem teto), 1 e 3 têm 10: os dois são 3.º.
const de1 = await pedir(1, ['ASAP Rocky', 'Beyoncé', 'Ninguém']);
assert.deepEqual(de1, [
  { chave: 'asap rocky', lugar: 3, ouvintes: 4, pessoas: 5 },
  { chave: 'beyonce', lugar: 2, ouvintes: 3, pessoas: 5 },
], 'as escutas, o Spotify e o empate; 5 pessoas: 1, 2, 3, 5 e 6 (a 4 só ouviu em 2025)');
assert.deepEqual((await pedir(3, ['A$AP Rocky'])).map((l) => l.lugar), [3], 'um empate dá o mesmo lugar');
assert.deepEqual((await pedir(2, ['a$ap rocky'])).map((l) => l.lugar), [1]);
assert.deepEqual(Object.keys(de1[0]), ['chave', 'lugar', 'ouvintes', 'pessoas'], 'só saem números');
assert.deepEqual(await pedir(2, ['Beyoncé']), [], 'quem não o ouve não tem lugar');
assert.deepEqual(await pedir(1, [], 2026), []);
assert.equal((await pedir(4, ['ASAP Rocky'], 2025))[0].lugar, 1, 'o ano que se pede');
assert.equal((await pedir(1, [...Array(12).fill('x'), 'ASAP Rocky'])).length, 0, 'só os primeiros 12 nomes');
assert.deepEqual(await pedir(null, ['ASAP Rocky']), [], 'sem sessão, nada');
await assert.rejects(async () => { await db.exec('reset role'); await db.exec('set role anon'); await q(`select * from public.lugares_do_ano(2026, array['x'])`); }, /permission denied/);
await db.exec('reset role');

// A chave do servidor é a da app: se as duas se afastarem, os lugares deixam de aparecer.
for (const nome of ['A$AP Rocky', 'Beyoncé', 'Tyler, The Creator', 'JAŸ-Z', 'Florence + The Machine', 'Mötley Crüe', 'P!nk', 'Çelik Þór', '米津玄師']) {
  assert.equal((await q('select public.chave_do_artista($1) as k', [nome])).rows[0].k, chaveDeArtista(nome), nome);
}
await db.close();
console.log('ok - lugares do ano (SQL)');
