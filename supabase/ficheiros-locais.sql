-- ============================================================
-- Os ficheiros de cada conta ("Your files", 23/12/2026). Corre-se à mão no SQL
-- Editor, inteiro. Pode correr-se outra vez.
--
-- Uma música importada num aparelho ouve-se no outro. O áudio NÃO passa por
-- aqui: vai pelo servidor dos ficheiros (`servidor/ficheiros/`). Nesta base fica
-- só a lista: uma linha por ficheiro, ~400 bytes, 1000 por conta no máximo
-- (decisão do João, 19/12). Custo: um pedido por importação (até 100 ficheiros de
-- cada vez), dois por ficheiro enviado (feitos pelo servidor) e a leitura da lista.
--
-- * O `id` sai da conta e do sha256 do ficheiro: a app sabe-o antes de ter rede, o
--   mesmo ficheiro não entra duas vezes, e o id de uma conta nada diz do da outra.
--   Tem 11 letras do alfabeto dos vídeos, porque é o que a cache e o leitor aceitam.
-- * Só a função `registar_ficheiros` cria linhas, e só o servidor (service_role)
--   escreve onde o ficheiro ficou: se fosse a app, uma conta apontava para o
--   ficheiro de outra e descarregava-o.
-- * Cada ficheiro tem a sua linha em `tracks` (source 'local'), para entrar nas
--   Liked Songs e nas playlists. Essa linha só a vê o dono e quem vê uma playlist
--   onde ela está (aparece como "Not available"). As outras músicas do catálogo
--   continuam à vista de todos, como até aqui.
-- * Apagar (`apagar_ficheiro`) tira a música da conta, das Liked Songs e das
--   playlists, e deixa na fila `ficheiros_a_apagar` o que o servidor tem de apagar.
--   Apagar a conta faz o mesmo, pela mesma porta.
--
-- Marca: tab:ficheiros_locais (lib/migracoes.ts).
-- ============================================================

begin;

create or replace function public.id_do_ficheiro(p_conta uuid, p_sha256 text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select left(translate(encode(sha256(convert_to(p_conta::text || ':' || p_sha256, 'UTF8')), 'base64'), '+/', '-_'), 11);
$$;
revoke all on function public.id_do_ficheiro(uuid, text) from public;

create table if not exists public.ficheiros_locais (
  user_id       uuid not null references public.profiles (id) on delete cascade,
  id            text not null check (id ~ '^[A-Za-z0-9_-]{11}$'),
  sha256        text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  titulo        text not null check (char_length(titulo) between 1 and 500),
  artista       text check (artista is null or char_length(artista) <= 500),
  album         text check (album is null or char_length(album) <= 500),
  duracao_s     integer check (duracao_s is null or duracao_s between 0 and 86400),
  -- 20 MB: o que o servidor consegue devolver.
  bytes         integer not null check (bytes between 1 and 20000000),
  extensao      text not null check (extensao in ('mp3', 'm4a', 'aac', 'flac', 'wav', 'ogg', 'opus')),
  tem_capa      boolean not null default false,
  criado_em     timestamptz not null default now(),
  -- Onde ficou. Vazio até o servidor confirmar: até lá só o aparelho que importou a tem.
  enviado_em    timestamptz,
  tg_file_id    text,
  tg_capa_id    text,
  tg_message_id bigint,
  primary key (user_id, id),
  check ((enviado_em is null) = (tg_file_id is null)),
  check ((enviado_em is null) = (tg_message_id is null))
);
-- Quem é o dono de uma linha `local` do catálogo.
create unique index if not exists ficheiros_locais_id_idx on public.ficheiros_locais (id);

alter table public.ficheiros_locais enable row level security;
revoke all on public.ficheiros_locais from anon, authenticated;
grant select on public.ficheiros_locais to authenticated;
grant select, update on public.ficheiros_locais to service_role;

drop policy if exists "ficheiros_locais: ler os próprios" on public.ficheiros_locais;
create policy "ficheiros_locais: ler os próprios" on public.ficheiros_locais
  for select to authenticated using ((select auth.uid()) = user_id);

-- O que o servidor ainda tem de apagar. Sem políticas: só ele a lê.
create table if not exists public.ficheiros_a_apagar (
  tg_message_id bigint primary key,
  pedido_em     timestamptz not null default now()
);
alter table public.ficheiros_a_apagar enable row level security;
revoke all on public.ficheiros_a_apagar from anon, authenticated;
grant select, insert, delete on public.ficheiros_a_apagar to service_role;

-- ------------------------------------------------------------
-- O catálogo aceita 'local'.
alter table public.tracks drop constraint if exists tracks_source_check;
alter table public.tracks add constraint tracks_source_check check (source in ('youtube', 'spotify', 'local'));
alter table public.user_play_counts drop constraint if exists user_play_counts_source_check;
alter table public.user_play_counts add constraint user_play_counts_source_check
  check (source in ('youtube', 'spotify', 'local'));
-- O EQ, a velocidade e o corte de cada música.
alter table public.user_track_adjustments drop constraint if exists user_track_adjustments_source_check;
alter table public.user_track_adjustments add constraint user_track_adjustments_source_check
  check (source in ('youtube', 'spotify', 'local', 'padrao', 'corte'));
alter table public.user_track_adjustments drop constraint if exists user_track_adjustments_corte_da_faixa;
alter table public.user_track_adjustments add constraint user_track_adjustments_corte_da_faixa
  check (source <> 'corte' or (source_id ~ '^(youtube|spotify|local):.+' and rate is null and gains is null));

-- Vejo esta música importada? A minha, ou a de uma playlist que posso abrir. À parte,
-- e com as regras de cada playlist escritas aqui, porque a leitura das playlists é
-- aberta a todas as contas.
create or replace function public.vejo_o_ficheiro(p_track uuid, p_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.ficheiros_locais f where f.id = p_id and f.user_id = auth.uid())
    or exists (
      select 1 from public.playlist_tracks pt join public.playlists p on p.id = pt.playlist_id
      where pt.track_id = p_track and (
        p.owner_id = auth.uid()
        or public.colaboro_na_playlist(p.id)
        or (p.visible_on_profile and public.social_can_view(p.owner_id))
        or exists (
          select 1 from public.shared_items si
          where si.playlist_id = p.id and si.sender_id = p.owner_id
            and (si.recipient_id = auth.uid() or (si.group_id is not null and public.e_membro_do_grupo(si.group_id)))
        )
      )
    );
$$;
revoke all on function public.vejo_o_ficheiro(uuid, text) from public;
grant execute on function public.vejo_o_ficheiro(uuid, text) to authenticated;

-- O `case` garante que a função só corre para as importadas: o resto do catálogo lê-se ao mesmo custo.
drop policy if exists "tracks: leitura autenticada" on public.tracks;
create policy "tracks: leitura autenticada" on public.tracks
  for select to authenticated
  using (case when source = 'local' then public.vejo_o_ficheiro(id, source_id) else true end);

-- ------------------------------------------------------------
-- Importar: até 100 de cada vez. Devolve o id de cada um e se já foi enviado (o mesmo
-- ficheiro importado outra vez, ou no outro aparelho, não sobe de novo).
create or replace function public.registar_ficheiros(p_ficheiros jsonb)
returns table (sha256 text, id text, enviado boolean)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_conta uuid := auth.uid();
  v_novos integer;
begin
  if v_conta is null then raise exception 'Sign in to add files.' using errcode = '28000'; end if;
  if jsonb_typeof(p_ficheiros) <> 'array' or jsonb_array_length(p_ficheiros) not between 1 and 100 then
    raise exception 'Invalid file list' using errcode = '22023';
  end if;
  -- Duas importações ao mesmo tempo não passam as duas o teto.
  perform pg_advisory_xact_lock(hashtextextended('ficheiros:' || v_conta::text, 0));

  select count(distinct e ->> 'sha256') into v_novos from jsonb_array_elements(p_ficheiros) e
   where not exists (select 1 from public.ficheiros_locais f where f.user_id = v_conta and f.sha256 = e ->> 'sha256');
  if v_novos > 0 and v_novos + (select count(*) from public.ficheiros_locais f where f.user_id = v_conta) > 1000 then
    raise exception 'You''ve reached 1000 songs. Delete some to add more.' using errcode = 'P0001';
  end if;

  insert into public.ficheiros_locais (user_id, id, sha256, titulo, artista, album, duracao_s, bytes, extensao, tem_capa)
  select distinct on (e ->> 'sha256')
    v_conta, public.id_do_ficheiro(v_conta, e ->> 'sha256'), e ->> 'sha256', trim(e ->> 'titulo'),
    nullif(trim(e ->> 'artista'), ''), nullif(trim(e ->> 'album'), ''), (e ->> 'duracao')::integer,
    (e ->> 'bytes')::integer, e ->> 'extensao', coalesce((e ->> 'capa')::boolean, false)
  from jsonb_array_elements(p_ficheiros) e
  on conflict (user_id, id) do nothing;

  -- A linha do catálogo. A capa é um nome que cada aparelho troca pela imagem que tem.
  insert into public.tracks (source, source_id, title, artist, album, artwork_url, duration_seconds)
  select 'local', f.id, f.titulo, f.artista, f.album, case when f.tem_capa then 'local:' || f.id end, f.duracao_s
  from public.ficheiros_locais f
  where f.user_id = v_conta and f.sha256 in (select e ->> 'sha256' from jsonb_array_elements(p_ficheiros) e)
  on conflict (source, source_id) do nothing;

  return query
    select f.sha256, f.id, f.enviado_em is not null from public.ficheiros_locais f
    where f.user_id = v_conta and f.sha256 in (select e ->> 'sha256' from jsonb_array_elements(p_ficheiros) e);
end;
$$;
revoke all on function public.registar_ficheiros(jsonb) from public, anon;
grant execute on function public.registar_ficheiros(jsonb) to authenticated;

-- Apagar de todos os aparelhos. Diz se havia o que apagar.
create or replace function public.apagar_ficheiro(p_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  delete from public.ficheiros_locais where user_id = auth.uid() and id = p_id;
  return found;
end;
$$;
revoke all on function public.apagar_ficheiro(text) from public, anon;
grant execute on function public.apagar_ficheiro(text) to authenticated;

create or replace function public.ficheiro_apagado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.tg_message_id is not null then
    insert into public.ficheiros_a_apagar (tg_message_id) values (old.tg_message_id) on conflict do nothing;
  end if;
  -- Leva com ela as Liked Songs e as playlists (on delete cascade).
  delete from public.tracks where source = 'local' and source_id = old.id;
  return null;
end;
$$;
revoke all on function public.ficheiro_apagado() from public, anon, authenticated;
drop trigger if exists ficheiro_apagado on public.ficheiros_locais;
create trigger ficheiro_apagado after delete on public.ficheiros_locais
  for each row execute function public.ficheiro_apagado();

-- O outro aparelho sabe que há uma música nova (ou uma a menos) pelo `o_que_mudou`,
-- que já se pede ao voltar à app: sem pedidos a mais. Só conta depois de enviada.
create or replace function public.marcar_mudanca_do_ficheiro()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.marcar_mudanca(array[old.user_id], 'ficheiros');
  return null;
exception when others then
  return null;
end;
$$;
revoke all on function public.marcar_mudanca_do_ficheiro() from public, anon, authenticated;
drop trigger if exists marcar_mudanca on public.ficheiros_locais;
create trigger marcar_mudanca after update of enviado_em or delete on public.ficheiros_locais
  for each row execute function public.marcar_mudanca_do_ficheiro();

-- ------------------------------------------------------------
-- As duas funções de sempre, com 'local'.
-- No catálogo, uma importada nunca se cria por aqui (é o `registar_ficheiros`), e só o
-- dono recebe o id dela: a de outra conta fica de fora, sem partir o resto do lote.
create or replace function public.upsert_catalog_tracks(entries jsonb)
returns table(id uuid, source text, source_id text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if auth.uid() is null then raise exception 'Sessão necessária'; end if;
  if jsonb_typeof(entries)<>'array' or jsonb_array_length(entries)>500 then
    raise exception 'Lote de músicas inválido';
  end if;
  if exists(select 1 from jsonb_array_elements(entries) e where
    jsonb_typeof(e)<>'object'
    or jsonb_typeof(e->'source')<>'string' or e->>'source' not in ('youtube','spotify','local')
    or jsonb_typeof(e->'sourceId')<>'string' or length(e->>'sourceId') not between 1 and 300
    or jsonb_typeof(e->'title')<>'string' or length(trim(e->>'title')) not between 1 and 500
    or (e ? 'artist' and jsonb_typeof(e->'artist') not in ('string','null'))
    or length(coalesce(e->>'artist',''))>500
    or (e ? 'album' and jsonb_typeof(e->'album') not in ('string','null'))
    or length(coalesce(e->>'album',''))>500
    or (e ? 'artworkUrl' and jsonb_typeof(e->'artworkUrl') not in ('string','null'))
    or length(coalesce(e->>'artworkUrl',''))>2048
    or (e ? 'durationSeconds' and jsonb_typeof(e->'durationSeconds') not in ('number','null'))
    or coalesce((e->>'durationSeconds')::numeric,0) not between 0 and 86400
  ) then raise exception 'Metadados de música inválidos'; end if;

  insert into public.tracks(source,source_id,title,artist,album,artwork_url,duration_seconds)
  select e->>'source',e->>'sourceId',trim(e->>'title'),nullif(e->>'artist',''),
    nullif(e->>'album',''),nullif(e->>'artworkUrl',''),(e->>'durationSeconds')::integer
  from jsonb_array_elements(entries) e
  where e->>'source' <> 'local'
  on conflict(source,source_id) do nothing;

  return query
  select t.id,t.source,t.source_id from public.tracks t
  join jsonb_array_elements(entries) e
    on t.source=e->>'source' and t.source_id=e->>'sourceId'
  where t.source <> 'local'
     or exists(select 1 from public.ficheiros_locais f where f.id=t.source_id and f.user_id=auth.uid());
end $$;
revoke all on function public.upsert_catalog_tracks(jsonb) from public;
grant execute on function public.upsert_catalog_tracks(jsonb) to authenticated;

create or replace function public.apply_play_count_deltas(entries jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare item jsonb; last_seen bigint; sequence bigint; device text;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if jsonb_typeof(entries)<>'array' or jsonb_array_length(entries)>500 then raise exception 'Invalid play-count batch'; end if;
  for item in select value from jsonb_array_elements(entries) order by (value->>'operationSequence')::bigint loop
    device:=item->>'operationDevice'; sequence:=(item->>'operationSequence')::bigint;
    if device is null or length(device) not between 8 and 200 or sequence<1
      or item->>'source' not in ('youtube','spotify','local') or length(coalesce(item->>'sourceId','')) not between 1 and 300
      or length(coalesce(item->>'title','')) not between 1 and 500
      or coalesce((item->>'count')::integer,0) not between 0 and 100000 then raise exception 'Invalid play-count entry'; end if;
    insert into public.play_count_devices(user_id,device_id) values(auth.uid(),device) on conflict do nothing;
    select last_sequence into last_seen from public.play_count_devices
      where user_id=auth.uid() and device_id=device for update;
    if sequence<=last_seen then continue; end if;
    insert into public.user_play_counts as existing(user_id,source,source_id,title,artist,artwork_url,duration_seconds,play_count,last_played,updated_at)
    values(auth.uid(),item->>'source',item->>'sourceId',item->>'title',nullif(item->>'artist',''),nullif(item->>'artworkUrl',''),
      nullif(item->>'durationSeconds','')::integer,(item->>'count')::integer,
      to_timestamp((item->>'lastPlayed')::double precision/1000.0),now())
    on conflict(user_id,source,source_id) do update set play_count=existing.play_count+excluded.play_count,
      title=excluded.title,artist=excluded.artist,artwork_url=excluded.artwork_url,
      duration_seconds=coalesce(excluded.duration_seconds,existing.duration_seconds),
      last_played=greatest(existing.last_played,excluded.last_played),updated_at=now();
    update public.play_count_devices set last_sequence=sequence,updated_at=now()
      where user_id=auth.uid() and device_id=device;
  end loop;
end;
$$;
revoke all on function public.apply_play_count_deltas(jsonb) from public;
grant execute on function public.apply_play_count_deltas(jsonb) to authenticated;

commit;

notify pgrst, 'reload schema';
