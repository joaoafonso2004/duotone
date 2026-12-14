// A inbox do Social num pedido só (14/12, os logs do Supabase): o
// supabase/inbox-num-pedido.sql num Postgres a sério (PGlite), com a RLS.
// Devolve o mesmo que os três pedidos de antes, e nada que eles não mostrassem.
//
// Correr: node scripts/test-inbox-num-pedido.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const uid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const iso = (min) => new Date(Date.parse('2026-12-14T10:00:00Z') + min * 60_000).toISOString();

async function main() {
  const db = new PGlite();
  const como = (n) => db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub','${uid(n)}',false);`);
  try {
    await db.exec(`create role authenticated; create role anon; create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth,public to authenticated,anon;
      alter default privileges in schema public grant execute on functions to anon;
      create table shared_items(id uuid primary key, sender_id uuid, recipient_id uuid, group_id uuid, item_type text, message text,
        track_data jsonb, created_at timestamptz, archived_at timestamptz, reply_to_id uuid);
      create table chat_group_members(group_id uuid, user_id uuid);
      create table chat_reads(user_id uuid not null, conversation text not null, last_read_at timestamptz not null, primary key (user_id, conversation));
      alter table shared_items enable row level security;
      alter table chat_group_members enable row level security;
      alter table chat_reads enable row level security;
      create policy membros on chat_group_members for select to authenticated using (user_id = auth.uid());
      create policy mensagens on shared_items for select to authenticated using (auth.uid() in (sender_id, recipient_id)
        or exists (select 1 from chat_group_members m where m.group_id = shared_items.group_id and m.user_id = auth.uid()));
      create policy vistos on chat_reads for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
      grant select on shared_items, chat_group_members, chat_reads to authenticated;
      insert into chat_group_members values ('${uid(50)}','${uid(1)}'), ('${uid(50)}','${uid(2)}');
      insert into chat_reads values ('${uid(1)}','${uid(2)}','${iso(1)}'), ('${uid(3)}','${uid(4)}','${iso(1)}');`);
    // [id, quem manda, para quem, grupo, minuto, arquivada]
    for (const [id, de, para, grupo, min, arquivada] of [
      [100, 2, 1, null, 1, false], [101, 1, 2, null, 2, false], [102, 2, null, 50, 3, false],
      [103, 3, 4, null, 4, false], [104, 2, 1, null, 5, true], [105, 3, 1, null, 6, false],
    ]) {
      await db.query('insert into shared_items values ($1,$2,$3,$4,$5,$6,$7,$8,$9,null)',
        [uid(id), uid(de), para && uid(para), grupo && uid(grupo), 'track', `m${id}`, { title: 'Song', artist: 'Artist' }, iso(min), arquivada ? iso(7) : null]);
    }
    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/social-conversation-summaries.sql'), 'utf8'));
    const sql = fs.readFileSync(path.join(__dirname, '../supabase/inbox-num-pedido.sql'), 'utf8');
    await db.exec(sql); await db.exec(sql);
    const inbox = async (desde, resumos) =>
      (await db.query('select social_inbox($1, $2) as r', [desde, resumos])).rows[0].r;

    await como(1);
    let r = await inbox(null, false);
    // O que a app pedia: as que não mandei, por arquivar, e que a RLS me deixa ver.
    assert.deepEqual(r.itens.map((i) => i.message), ['m105', 'm102', 'm100'], 'as recebidas, as mais recentes primeiro, sem as minhas nem as arquivadas');
    assert.equal(r.itens[0].sender_id, uid(3));
    assert.ok('archived_at' in r.itens[0] && 'reply_to_id' in r.itens[0] && 'track_data' in r.itens[0], 'as colunas todas, como o select *');
    assert.equal(Date.parse(r.itens[0].created_at), Date.parse(iso(6)), 'a data lê-se como antes');
    assert.deepEqual(r.vistos.map((v) => v.conversation), [uid(2)], 'só as marcas de leitura desta conta');
    assert.equal(r.resumos, null, 'os resumos só quando se pedem');

    r = await inbox(iso(3), true);
    assert.deepEqual(r.itens.map((i) => i.message), ['m105'], 'p_desde: só as que chegaram depois');
    assert.equal(r.resumos.length, 3, 'os resumos: a conversa com o 2, a com o 3 e o grupo');
    assert.ok(r.resumos.some((x) => x.is_group && x.outro === uid(50)));
    assert.ok(r.resumos.every((x) => 'ultima' in x && 'sender_id' in x && !('track_data' in x)), 'as colunas do conversation_summaries');

    await como(4);
    r = await inbox(null, true);
    assert.deepEqual(r.itens.map((i) => i.message), ['m103'], 'a RLS esconde as conversas dos outros');
    assert.deepEqual(r.vistos, [], 'e as marcas dos outros');
    assert.equal(r.resumos.length, 1);

    await db.exec('reset role; set role anon;');
    await assert.rejects(db.query('select social_inbox(null, false)'), /permission denied/, 'sem sessão, nada');
  } finally { await db.close(); }
  console.log('Inbox num pedido: as mesmas recebidas, marcas e resumos, com a RLS de quem pede.');
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
