/**
 * A limpeza e o alarme do tamanho da base (supabase/limpeza-e-alarme-da-base.sql,
 * 27/12), ensaiados numa base de dados a sério (PGlite), com o pg_cron, o Vault e
 * o pg_net a fingir.
 *
 * O que se prende aqui:
 * - só saem presenças caducadas há mais de 7 dias e listas do dia que a app já
 *   não lê; a memória de cada conta (o já mostrado, o Smart Shuffle, a
 *   aprendizagem) fica;
 * - as validades batem com as da app (`api/descoberta.ts`);
 * - a compactação vai pelo pg_cron, um comando por trabalho, sem horas repetidas,
 *   e a primeira vez é nas próximas 24 h;
 * - o aviso sai uma vez por degrau e não todos os dias, e volta a lembrar.
 *
 * Correr: node scripts/test-limpeza-e-alarme-da-base-sql.mjs
 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const ler = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const sql = ler('supabase/limpeza-e-alarme-da-base.sql');
const db = new PGlite();
const q = async (texto, args = []) => (await db.query(texto, args)).rows;
const uid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

let falhas = 0;
async function caso(nome, fn) {
  try { await fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.message}`); }
}

await db.exec(`
  create role anon; create role authenticated;
  create schema cron; create schema vault; create schema net;
  create table cron.job (jobname text primary key, schedule text, command text);
  create function cron.schedule(text, text, text) returns bigint language sql as $$
    insert into cron.job values ($1, $2, $3) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command;
    select 1::bigint; $$;
  create table vault.decrypted_secrets (name text, decrypted_secret text);
  create table net.enviados (url text, body jsonb);
  create function net.http_post(url text, body jsonb) returns bigint language sql as $$
    insert into net.enviados values (url, body); select 1::bigint; $$;
  create table public.social_presence_sessions (user_id uuid, device_id text, session_id uuid, valid_until timestamptz, closed_at timestamptz, primary key (user_id, device_id, session_id));
  create table public.yt_cache (user_id uuid not null, cache_key text not null, payload jsonb not null default '{}', fetched_at timestamptz not null default now(), primary key (user_id, cache_key));
  ${['playlist_tracks', 'tracks', 'plays', 'faixas_comecadas', 'user_play_counts', 'user_play_count_changes', 'user_playlist_changes', 'app_events', 'library_tracks']
    .map((t) => `create table public.${t} (id int primary key);`).join('\n')}
`);

// [sessão, caducou há quantas horas, fechada?, deve sair?]
const presencas = [[1, -0.2, false, false], [2, 24 * 6, true, false], [3, 24 * 8, true, true], [4, 24 * 40, false, true]];
for (const [n, horas, fechada] of presencas) {
  await q(`insert into public.social_presence_sessions values ($1, 'a', $2, now() - $3::float8 * interval '1 hour', case when $4 then now() end)`, [uid(9), uid(n), horas, fechada]);
}
// [chave, idade em dias, deve sair?]
const cache = [
  ['descobertas:dia:v2', 6, false], ['descobertas:semana:v1', 8, true], ['mistura-do-dia:v4', 1, false],
  ['mistura-do-dia:v3', 8, true], ['mistura-do-dia:v2', 80, true],
  ['descobertas:mostradas:v2', 59, false], ['mistura-do-dia:mostradas:v1', 29, false],
  ['smart-shuffle:historico:v1', 85, false], ['recomendacoes:aprendizagem:v2', 85, false], ['search:v2:mistura-do-dia:v3', 7.5, false],
];
for (const [chave, dias] of cache) {
  await q(`insert into public.yt_cache (user_id, cache_key, fetched_at) values ($1, $2, now() - $3::float8 * interval '1 day')`, [uid(9), chave, dias]);
}
// Outra conta, com o já mostrado fora da validade com que a app o lê.
await q(`insert into public.yt_cache (user_id, cache_key, fetched_at) values ($1, 'descobertas:mostradas:v2', now() - interval '62 days'), ($1, 'mistura-do-dia:mostradas:v1', now() - interval '32 days')`, [uid(8)]);

let primeira;
await caso('o ficheiro corre inteiro e limpa logo uma vez', async () => {
  const r = await db.exec(sql);
  primeira = r.find((x) => x.fields?.some((f) => f.name === 'presencas'))?.rows?.[0];
  assert.ok(primeira);
  assert.equal(Number(primeira.presencas), 2);
  assert.equal(Number(primeira.listas), cache.filter((c) => c[2]).length + 2);
});
await caso('das presenças só saem as caducadas há mais de 7 dias', async () => {
  const ficaram = (await q(`select session_id from public.social_presence_sessions order by 1`)).map((r) => r.session_id);
  assert.deepEqual(ficaram, presencas.filter((p) => !p[3]).map((p) => uid(p[0])));
});
await caso('das listas saem as velhas, e a memória de cada conta fica', async () => {
  const ficaram = new Set((await q(`select cache_key from public.yt_cache where user_id = $1`, [uid(9)])).map((r) => r.cache_key));
  for (const [chave, , sai] of cache) assert.equal(ficaram.has(chave), !sai, chave);
  assert.equal((await q(`select 1 from public.yt_cache where user_id = $1`, [uid(8)])).length, 0);
});
await caso('as validades são as da app, com folga', () => {
  const app = ler('src/api/descoberta.ts');
  assert.match(app, /cacheGet<[^(]*>\(CHAVE_DO_DIA, 2 \* DIA_MS\)/);
  assert.match(app, /cacheGet<[^(]*>\(CHAVE_DA_MISTURA_DO_DIA, 2 \* DIA_MS\)/);
  assert.match(app, /cacheGet<[^(]*>\(CHAVE_DAS_MOSTRADAS, 60 \* DIA_MS\)/);
  assert.match(app, /cacheGet<[^(]*>\(CHAVE_DAS_MIXES_MOSTRADAS, 30 \* DIA_MS\)/);
});

await caso('a compactação: um comando por trabalho, sem horas repetidas, nas próximas 24 h', async () => {
  const jobs = await q(`select * from cron.job where jobname like 'compactar-%'`);
  assert.equal(jobs.length, 11);
  assert.equal(new Set(jobs.map((j) => j.schedule)).size, 11);
  for (const j of jobs) {
    assert.match(j.command, /^(reindex table concurrently|vacuum \(full, analyze\)) public\.[a-z_]+$/);
    const [minuto, hora, , , dow] = j.schedule.split(' ').map(Number);
    assert.equal(hora, 9);
    const agora = new Date();
    const proxima = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate(), 9, minuto));
    while (proxima.getUTCDay() !== dow || proxima.getTime() < agora.getTime() - 41 * 60_000) proxima.setUTCDate(proxima.getUTCDate() + 1);
    assert.ok(proxima - agora <= 25 * 3600_000, `${j.jobname} só daqui a ${(proxima - agora) / 3600_000} h`);
  }
  const cheios = jobs.filter((j) => j.command.startsWith('vacuum')).map((j) => j.jobname).sort();
  assert.deepEqual(cheios, ['compactar-social_presence_sessions', 'compactar-yt_cache'], 'só as pequenas param');
});
await caso('os comandos de compactar correm sozinhos, fora de uma transação', async () => {
  for (const { command } of await q(`select command from cron.job where jobname like 'compactar-%'`)) await q(command);
});
await caso('correr o ficheiro outra vez não duplica nada', async () => {
  await db.exec(sql);
  assert.equal((await q(`select 1 from cron.job`)).length, 13);
});

// O alarme, com o tamanho a fingir.
const tamanho = (mb) => db.exec(`create or replace function public.bytes_da_base() returns bigint language sql stable security definer set search_path = public as $$ select ${mb * 1e6}::bigint $$`);
const vigiar = async (testar = false) => (await q(`select public.vigiar_a_base($1) as r`, [testar]))[0].r;
const enviados = async () => (await q(`select * from net.enviados`));
const passar = (dias) => q(`update public.tamanho_da_base set dia = dia - $1::int, avisado_em = avisado_em - $1::int * interval '1 day'`, [dias]);

await caso('o tamanho a sério soma as bases do servidor, como o painel', async () => {
  const [r] = await q(`select public.bytes_da_base() as todas, pg_database_size(current_database()) as minha`);
  assert.ok(Number(r.todas) >= Number(r.minha) && Number(r.minha) > 0);
});
await caso('abaixo dos 350 MB guarda o dia e cala-se', async () => {
  await tamanho(254);
  assert.match(await vigiar(), /^ok: A base de dados vai em 254 MB de 500 \(51%\)\.$/);
  assert.equal((await enviados()).length, 0);
  assert.equal((await q(`select 1 from public.tamanho_da_base`)).length, 1);
});
await caso('sem webhook diz que falta, e não dá o aviso por mandado', async () => {
  await tamanho(355);
  assert.match(await vigiar(), /^sem webhook/);
  assert.equal((await q(`select 1 from public.tamanho_da_base where avisado_em is not null`)).length, 0);
});
await q(`insert into vault.decrypted_secrets values ('duotone_alarme_webhook', 'https://discord.com/api/webhooks/1/x')`);
await caso('o teste manda uma mensagem e não gasta o aviso a sério', async () => {
  assert.match(await vigiar(true), /teste do alarme da base/);
  assert.equal((await enviados()).length, 1);
  await vigiar();
  assert.equal((await enviados()).length, 2);
});
await caso('um aviso por degrau, com o ritmo e os dias que faltam', async () => {
  await vigiar();
  assert.equal((await enviados()).length, 2, 'no mesmo dia não repete');
  await passar(10); await tamanho(384);
  await vigiar();
  assert.equal((await enviados()).length, 2, 'o mesmo degrau não repete');
  await passar(10); await tamanho(413);
  const msg = await vigiar();
  assert.equal((await enviados()).length, 3, 'o degrau seguinte avisa');
  assert.match(msg, /413 MB de 500 \(83%\)\. Cresce ~2,9 MB por dia: chega ao limite daqui a uns 30 dias\./);
});
await caso('descer um degrau não avisa; ao fim de 30 dias volta a lembrar', async () => {
  await passar(1); await tamanho(380); await vigiar();
  assert.equal((await enviados()).length, 3);
  await passar(31); await vigiar();
  assert.equal((await enviados()).length, 4);
});
await caso('acima dos 450 MB lembra de 3 em 3 dias', async () => {
  await tamanho(460); await vigiar();
  assert.equal((await enviados()).length, 5);
  await passar(2); await vigiar();
  assert.equal((await enviados()).length, 5);
  await passar(2); await vigiar();
  assert.equal((await enviados()).length, 6);
});
await caso('passado o teto não inventa dias que faltam', async () => {
  await passar(4); await tamanho(520);
  assert.doesNotMatch(await vigiar(), /daqui a uns/);
});

await caso('ninguém de fora lhes chega, e o webhook não está no ficheiro', async () => {
  for (const f of ['limpar_a_base()', 'vigiar_a_base(boolean)']) {
    for (const papel of ['anon', 'authenticated']) {
      const [r] = await q(`select has_function_privilege($1, $2, 'execute') as pode`, [papel, `public.${f}`]);
      assert.equal(r.pode, false, `${papel} ${f}`);
    }
  }
  const [t] = await q(`select has_table_privilege('authenticated', 'public.tamanho_da_base', 'select') as le, (select relrowsecurity from pg_class where relname = 'tamanho_da_base') as rls`);
  assert.deepEqual([t.le, t.rls], [false, true]);
  assert.doesNotMatch(sql, /discord(app)?\.com\/api\/webhooks\/\d/);
});

if (falhas) { console.error(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntest-limpeza-e-alarme-da-base-sql: tudo certo');
