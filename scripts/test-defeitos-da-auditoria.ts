/**
 * Os defeitos que a auditoria de 1/1/2027 encontrou e que não tinham teste. O SQL corre
 * a sério (PGlite); o resto lê-se como texto. O do EQ no carro está no
 * test-eq-padrao-por-plataforma.ts.
 *
 * Correr: node --experimental-strip-types scripts/test-defeitos-da-auditoria.ts
 */
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
async function caso(nome: string, fn: () => void | Promise<void>): Promise<void> {
  try { await fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}

const EU = '00000000-0000-0000-0000-000000000001';
const OUTRO = '00000000-0000-0000-0000-000000000002';
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth; create schema storage;
  create function auth.uid() returns uuid language sql stable as $$ select '${EU}'::uuid $$;
  create table storage.objects (bucket_id text, name text);
  create table public.profiles (id uuid primary key, name text, username text);
  create table public.profile_appearance (user_id uuid primary key, avatar_path text, legacy_avatar_url text, cover_path text,
    cover_position real, emoji text, gradient_index int, bio text, accent text, version bigint, updated_at timestamptz);
  insert into public.profiles values ('${EU}', 'X', 'eu'), ('${OUTRO}', 'Outra pessoa', 'outro');
  insert into storage.objects values ('profile-avatars', '${EU}/a.jpg'), ('profile-avatars', '${OUTRO}/b.jpg');
`);
await db.exec(ler('supabase/podcasts.sql'));
for (let i = 0; i < 2; i++) await db.exec(ler('supabase/perfil-validado-e-teto-dos-podcasts.sql'));
const versao = async () => Number((await db.query<{ v: string }>('select coalesce(max(version),0) v from public.profile_appearance')).rows[0].v);
const guardar = async (valor: object, nome: string | null) =>
  db.query('select public.save_profile_appearance($1,$2,$3)', [valor, await versao(), nome]);

console.log('\no perfil');
await caso('um nome curto que já lá estava não impede de editar o resto', async () => { await guardar({ bio: 'Olá' }, 'X'); });
await caso('mudar para um nome vazio, curto ou enorme é recusado', async () => {
  for (const n of ['', ' ', null, 'Y', 'n'.repeat(41)]) await assert.rejects(guardar({}, n), /entre 2 e 40/);
  await guardar({}, 'Nome novo');
});
await caso('a fotografia e a capa têm de ser da própria conta, e de existir', async () => {
  await assert.rejects(guardar({ avatar_path: `${OUTRO}/b.jpg` }, 'Nome novo'), /Fotografia inválida/);
  await assert.rejects(guardar({ avatar_path: `${EU}/nao-existe.jpg` }, 'Nome novo'), /Fotografia inválida/);
  await assert.rejects(guardar({ cover_path: `${OUTRO}/b.jpg` }, 'Nome novo'), /Capa inválida/);
  await guardar({ avatar_path: `${EU}/a.jpg` }, 'Nome novo');
});

console.log('\nos tetos dos podcasts');
await caso('guardar a posição de um episódio com a conta cheia não apaga nenhum', async () => {
  await db.exec(`insert into public.podcast_episodios (user_id, episodio_id, podcast_id, titulo, url, atualizado_em)
    select '${EU}', lpad(n::text, 11, '0'), '1', 't', 'https://x.test', now() - (3000 - n) * interval '1 minute' from generate_series(1, 2000) n`);
  const quantos = async () => Number((await db.query<{ n: string }>('select count(*) n from public.podcast_episodios')).rows[0].n);
  const por = (id: string) => db.query(`insert into public.podcast_episodios (user_id, episodio_id, podcast_id, titulo, url, posicao_s)
    values ($1, $2, '1', 't', 'https://x.test', 90) on conflict (user_id, episodio_id) do update set posicao_s = excluded.posicao_s`, [EU, id]);
  await por('00000002000');
  assert.equal(await quantos(), 2000);
  await por('novoepisodi');
  assert.equal(await quantos(), 2000, 'um episódio NOVO continua a tirar o mais antigo');
});
await caso('seguir outra vez um podcast com os 500 cheios não dá erro; um novo dá', async () => {
  await db.exec(`insert into public.podcast_seguidos (user_id, podcast_id, titulo, feed_url) select '${EU}', n::text, 't', 'https://x.test' from generate_series(1, 500) n`);
  const seguir = (id: string) => db.query(`insert into public.podcast_seguidos (user_id, podcast_id, titulo, feed_url)
    values ($1, $2, 't', 'https://x.test') on conflict (user_id, podcast_id) do update set visto_em = now()`, [EU, id]);
  await seguir('7');
  await assert.rejects(seguir('501'), /up to 500/);
});
await caso('os ficheiros de origem têm as mesmas funções, para correr esses não desfazer isto', () => {
  const novo = ler('supabase/perfil-validado-e-teto-dos-podcasts.sql');
  for (const [f, nome] of [['username-fixo-e-ordem-das-conversas', 'save_profile_appearance('], ['podcasts', 'podcast_seguidos_teto('], ['podcasts', 'podcast_episodios_teto(']]) {
    const corpo = (s: string) => { const i = s.indexOf(`create or replace function public.${nome}`); return s.slice(i, s.indexOf('$$;', i)); };
    assert.ok(corpo(novo).length > 100);
    assert.equal(corpo(ler(`supabase/${f}.sql`)), corpo(novo), nome);
  }
});

console.log('\na interface');
await caso('a Library do PC larga logo a playlist apagada e o nome antigo', () => {
  const pagina = ler('src/desktop/paginas/PlaylistPages.web.tsx');
  assert.match(pagina, /await deletePlaylist\(id\);[\s\S]{0,500}aplicar\(\(l\) => l\.filter\(\(x\) => x\.id !== id\)\)/);
  assert.match(pagina, /await renamePlaylist\(id, trimmed\);[\s\S]{0,500}x\.id === id \? \{ \.\.\.x, name: trimmed \}/);
  assert.match(ler('src/state/playlists.ts'), /addEventListener\('duotone:refresh-playlists', \(\) => usePlaylists\.setState\(\{ carregadoEm: 0 \}\)\)/);
});
await caso('a ordem acabada de guardar leva as posições novas', () => {
  assert.match(ler('src/screens/PlaylistDetailScreen.tsx'), /setTracks\(rascunho\.faixas\.map\(\(t, position\) => \(\{ \.\.\.t, position \}\)\)\)/);
});
await caso('um episódio de podcast não tem coração no PC, nem pelo Ctrl+L', () => {
  const nav = ler('src/navigation/RootNavigator.web.tsx');
  const i = nav.indexOf('const toggleSaveCurrent');
  assert.match(nav.slice(i, nav.indexOf('markSaved', i)), /source === 'podcast'\) \{ avisarInfo\([^\n]*return; \}/);
  assert.equal(ler('src/desktop/paginas/NowPlayingPage.web.tsx').match(/\{eEpisodio \? null : <>/g)?.length, 2);
});
await caso('a revisão da importação fica com as setas antes dos atalhos da janela', () => {
  const r = ler('src/desktop/SpotifyReview.web.tsx');
  assert.match(r, /return tomarTeclasDaJanela\(aoTeclar\)/);
  assert.doesNotMatch(r, /addEventListener\('keydown'/);
});
await caso('partilhar sem rede diz que falhou e deixa tentar outra vez', () => {
  const s = ler('src/components/ShareFriendSheet.web.tsx');
  assert.match(s, /a\.status === 'rejected' && g\.status === 'rejected'\) \{ setFalhou\(true\); return; \}/);
  assert.match(s, /\[visible, tentativa\]/);
});
await caso('trocar de conta esquece o Radio "Mix", e um disco traz as durações', () => {
  assert.match(ler('App.tsx'), /usePlaylists\.getState\(\)\.limpar\(\);\n(?:\s*\/\/[^\n]*\n)*\s*esquecerMix\(\);/);
  assert.match(ler('src/state/acoesDoDisco.ts'), /durationSeconds: i\.durationSeconds \?\? null/);
});
await caso('diz-se "song", nunca "track"', () => {
  for (const f of ['PlaylistPages', 'AlbumPage', 'BibliotecaPages', 'RetrospetivaPage']) {
    assert.doesNotMatch(ler(`src/desktop/paginas/${f}.web.tsx`), /\} tracks[.<`]|TRACK OF/, f);
  }
  assert.doesNotMatch(ler('src/desktop/SpotifyImportPage.web.tsx'), /\} tracks to review/);
  assert.doesNotMatch(ler('src/screens/RetrospetivaScreen.tsx'), /TRACK OF/);
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  Todos os casos passaram.\n');
