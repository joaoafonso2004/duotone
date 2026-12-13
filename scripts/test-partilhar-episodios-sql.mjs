/**
 * Mandar um episódio de podcast a um amigo (supabase/partilhar-episodios.sql,
 * 13/12), ensaiado numa base de dados a sério (PGlite), por cima do
 * partilhar-albuns.sql e do partilhar-presets.sql.
 *
 * O que se prende aqui: um episódio bem formado passa, e sem o ficheiro não passava;
 * um mal formado fica de fora; as músicas, o texto e o resto continuam como estavam;
 * mandar em nome de outro não passa.
 *
 * Correr: node scripts/test-partilhar-episodios-sql.mjs
 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const ler = (f) => fs.readFileSync(new URL(`../supabase/${f}`, import.meta.url), 'utf8');
const sql = ler('partilhar-episodios.sql');
const db = new PGlite();
const q = (texto, args = []) => db.query(texto, args);
const uid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

let falhas = 0;
async function caso(nome, fn) {
  try { await fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.message}`); }
}

// O que já existe no Supabase antes deste ficheiro, reduzido ao que a política usa.
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to authenticated, anon;
  create table public.profiles (id uuid primary key);
  create table public.playlists (id uuid primary key, owner_id uuid not null);
  create table public.shared_items (
    id uuid primary key default gen_random_uuid(),
    sender_id uuid not null references public.profiles (id),
    recipient_id uuid references public.profiles (id),
    group_id uuid,
    item_type text not null,
    playlist_id uuid references public.playlists (id),
    session_id uuid,
    track_data jsonb,
    message text,
    reply_to_id uuid,
    created_at timestamptz not null default now()
  );
  alter table public.shared_items add constraint shared_items_item_type_check
    check (item_type in ('playlist', 'track', 'sessao'));
  alter table public.shared_items enable row level security;
  create policy "shared_items: ler" on public.shared_items for select to authenticated using (true);
  grant select, insert on public.shared_items to authenticated;
  grant select on public.playlists to authenticated;
  create function public.e_membro_do_grupo(g uuid) returns boolean language sql stable as $$ select false $$;
  create function public.resposta_valida(r uuid, d uuid, g uuid) returns boolean language sql stable as $$ select r is null $$;
`);
// O `shared_track_valid` a sério, tal como está no group-chats.sql.
const grupo = ler('group-chats.sql').replace(/\r\n/g, '\n');
const de = grupo.indexOf('create or replace function public.shared_track_valid(value jsonb)');
assert.ok(de >= 0, 'o group-chats.sql define o shared_track_valid');
await db.exec(grupo.slice(de, grupo.indexOf('$$;', de) + 3));
await q(`insert into public.profiles (id) values ($1), ($2)`, [uid(1), uid(2)]);
await db.exec(ler('partilhar-albuns.sql'));
await db.exec(ler('partilhar-presets.sql'));

const como = async (n) => {
  await q(`select set_config('request.jwt.claim.sub', $1, false)`, [uid(n)]);
  await db.exec('set role authenticated');
};
const comoDono = () => db.exec('reset role');
const mandar = (dados, { de: quem = uid(1), texto = null, tipo = 'track' } = {}) => q(
  `insert into public.shared_items (sender_id, recipient_id, item_type, track_data, message) values ($1, $2, $3, $4, $5)`,
  [quem, uid(2), tipo, dados == null ? null : JSON.stringify(dados), texto]);
const falha = async (fn, porque) => {
  try { await fn(); } catch { return; }
  assert.fail(porque ?? 'devia ter falhado');
};
const EPISODIO = {
  source: 'podcast', sourceId: '3c5aNxOgNH8', title: 'Slow rooms', artist: 'Slow Signals', artworkUrl: 'https://img.example/a.jpg',
  durationSeconds: 2710, podcastId: '1234567', url: 'https://cdn.example/141.mp3', feed: 'https://feeds.example/slow',
};

await caso('sem o ficheiro o servidor recusa o episódio, e o texto sozinho passa (o recurso da app)', async () => {
  await como(1);
  await falha(() => mandar(EPISODIO, { texto: 'Podcast episode: Slow rooms · Slow Signals' }));
  await mandar(null, { texto: 'Podcast episode: Slow rooms · Slow Signals' });
  await comoDono();
});

await db.exec(sql);

await caso('um episódio vai como "track", com o que falta para o tocar', async () => {
  await como(1);
  await mandar(EPISODIO, { texto: 'Podcast episode: Slow rooms · Slow Signals' });
  await mandar({ ...EPISODIO, feed: null, artist: null, artworkUrl: null });
  const r = await q(`select track_data->>'url' as url, track_data->>'podcastId' as podcast from public.shared_items where track_data is not null limit 1`);
  assert.deepEqual(r.rows, [{ url: EPISODIO.url, podcast: '1234567' }]);
  await comoDono();
});

await caso('um episódio mal formado fica de fora', async () => {
  await como(1);
  for (const [nome, mau] of Object.entries({
    'id curto': { sourceId: 'curto' },
    'sem endereço': { url: undefined },
    'endereço de um ficheiro': { url: 'file:///c:/x.mp3' },
    'endereço enorme': { url: `https://x.example/${'a'.repeat(2000)}` },
    'podcast que não é um número': { podcastId: 'abc' },
    'podcast em número': { podcastId: 1234567 },
    'feed que não é um endereço': { feed: 'javascript:alert(1)' },
    'sem título': { title: '   ' },
    'lixo grande': { lixo: 'x'.repeat(9000) },
  })) await falha(() => mandar({ ...EPISODIO, ...mau }), nome);
  await comoDono();
});

await caso('as músicas continuam como estavam', async () => {
  await como(1);
  await mandar({ source: 'youtube', sourceId: 'abc', title: 'T', artist: null });
  await mandar({ source: 'spotify', sourceId: 'abc', title: 'T' });
  await falha(() => mandar({ source: 'outro', sourceId: 'abc', title: 'T' }));
  await falha(() => mandar({ source: 'youtube', sourceId: 'abc', title: '' }));
  await comoDono();
});

await caso('mandar em nome de outro não passa', async () => {
  await como(2);
  await falha(() => mandar(EPISODIO, { de: uid(1) }));
  await comoDono();
});

await caso('correr o ficheiro outra vez não parte nada', async () => {
  await db.exec(sql);
  await como(1);
  await mandar(EPISODIO);
  await comoDono();
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam.`); process.exit(1); }
console.log('\ntest-partilhar-episodios-sql: tudo certo');
