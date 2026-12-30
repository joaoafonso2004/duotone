-- ---------------------------------------------------------------------------
-- A velocidade da Jam (30/12, o João: "era fixe na jam poder mudar a velocidade da
-- música e todos ouvirem igual").
--
-- Correr no SQL Editor DEPOIS do jam-nao-para.sql. Pode correr-se mais do que uma vez.
-- Quem voltar a correr o ouvir-juntos.sql, o jam-solido.sql ou o jam-nao-para.sql tem de
-- correr este a seguir: aqui refazem-se três funções deles.
--
-- A posição da sala era `agora - started_at`: tempo de relógio, certo só a 1x. Passa a ser
-- `(agora - started_at) * velocidade`. Mudar a velocidade a meio RECUA ou AVANÇA o
-- `started_at` para a música ficar no mesmo segundo, como o retomar já fazia.
-- A 1x as contas dão exatamente o que davam: as versões antigas da app não notam nada.
-- ---------------------------------------------------------------------------
begin;

do $$ begin
  if to_regprocedure('public.continuar_sessao_parada(uuid,uuid)') is null then
    raise exception 'Corre primeiro o supabase/jam-nao-para.sql';
  end if;
end $$;

alter table public.listening_sessions
  add column if not exists velocidade numeric(3,2) not null default 1,
  add column if not exists manter_tom boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint
    where conrelid = 'public.listening_sessions'::regclass and conname = 'jam_velocidade_valida') then
    alter table public.listening_sessions add constraint jam_velocidade_valida check (velocidade between 0.5 and 2);
  end if;
end $$;

/**
 * Muda a velocidade da sala, e o tom com que ela se ouve ("Keep original pitch").
 * Quem pode mandar na Jam: o dono, e os convidados com controlo (`exigir_controlo`,
 * que também tranca a linha: duas mudanças ao mesmo tempo fazem-se uma a seguir à outra).
 */
create or replace function public.mudar_velocidade_da_sessao(p_session uuid, p_velocidade numeric, p_manter_tom boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  s public.listening_sessions;
  nova numeric(3,2);
  agora timestamptz;
begin
  s := public.exigir_controlo(p_session);
  -- `not between` com null dá null: os dois casos escrevem-se à parte.
  if p_velocidade is null or p_velocidade not between 0.5 and 2 then
    raise exception 'Velocidade inválida' using errcode = '22023';
  end if;
  nova := round(p_velocidade, 2);
  if nova = s.velocidade and coalesce(p_manter_tom, s.manter_tom) = s.manter_tom then return; end if;
  agora := clock_timestamp();
  update public.listening_sessions set
    velocidade = nova,
    manter_tom = coalesce(p_manter_tom, s.manter_tom),
    started_at = case when s.is_playing and s.started_at is not null and nova <> s.velocidade then
      agora - make_interval(secs => greatest(0, extract(epoch from agora - s.started_at) * s.velocidade / nova)::double precision)
      else s.started_at end
    where id = p_session;
end;
$$;
revoke all on function public.mudar_velocidade_da_sessao(uuid,numeric,boolean) from public, anon;
grant execute on function public.mudar_velocidade_da_sessao(uuid,numeric,boolean) to authenticated;

-- Retomar (era do ouvir-juntos.sql): a música parada aos 42 s, a 1,5x, começou há 28.
create or replace function public.retomar_sessao(p_session uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare s public.listening_sessions;
begin
  s := public.exigir_controlo(p_session);
  update public.listening_sessions set
    is_playing = true,
    started_at = clock_timestamp() - make_interval(secs => (s.paused_position_ms / 1000.0 / s.velocidade)::double precision)
  where id = p_session;
end;
$$;

-- Andar na barra (era do jam-solido.sql).
create or replace function public.procurar_na_sessao(p_session uuid, p_posicao_ms integer)
returns void
language plpgsql security definer set search_path = public as $$
declare s public.listening_sessions; posicao integer;
begin
  perform 1 from public.listening_sessions where id = p_session for update;
  s := public.exigir_controlo(p_session);
  posicao := greatest(0, coalesce(p_posicao_ms, 0));
  update public.listening_sessions set
    paused_position_ms = posicao,
    started_at = case when s.is_playing then
      clock_timestamp() - make_interval(secs => (posicao / 1000.0 / s.velocidade)::double precision)
      else started_at end
    where id = p_session;
end;
$$;

-- A sala parada (era do jam-nao-para.sql): só muda quanto tempo a música dura no relógio.
create or replace function public.continuar_sessao_parada(p_session uuid, p_item uuid default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  s public.listening_sessions;
  primeira public.listening_queue;
  duracao numeric;
  sumido boolean;
begin
  if uid is null then raise exception 'Sessão necessária' using errcode = '42501'; end if;
  select * into s from public.listening_sessions
    where id = p_session and ended_at is null for update;
  if not found then return 'nada'; end if;
  if not public.e_membro_da_sessao(p_session) then
    raise exception 'Não estás nesta sessão' using errcode = '42501';
  end if;
  if not s.is_playing or s.started_at is null or s.track is null then return 'nada'; end if;
  duracao := case when jsonb_typeof(s.track->'durationSeconds') = 'number'
    then (s.track->>'durationSeconds')::numeric else 0 end;
  if duracao <= 0 or clock_timestamp() < s.started_at + make_interval(secs => (duracao / s.velocidade)::double precision + 8) then
    return 'nada';
  end if;

  select not exists (select 1 from public.listening_members m
    where m.session_id = p_session and m.user_id = s.host_id
      and m.last_seen > clock_timestamp() - interval '10 minutes') into sumido;
  if sumido and s.host_id <> uid then
    update public.listening_sessions set host_id = uid where id = p_session;
  end if;

  select * into primeira from public.listening_queue
    where session_id = p_session order by posicao, id limit 1 for update;
  if primeira.id is null then
    return case when sumido and s.host_id <> uid then 'anfitriao' else 'nada' end;
  end if;
  if primeira.id is distinct from p_item then return 'nada'; end if;

  update public.listening_sessions set
    track = primeira.track, started_at = clock_timestamp(), is_playing = true, paused_position_ms = 0,
    aux_de = case when aux_de is null then null else public.proximo_no_aux(p_session, aux_de) end
    where id = p_session;
  update public.listening_members set ready = false, download_pct = 0 where session_id = p_session;
  delete from public.listening_queue where id = primeira.id;
  return 'avancou';
end;
$$;

commit;

-- ---------------------------------------------------------------------------
-- Como confirmar que pegou (duas linhas):
--
--   select column_name from information_schema.columns
--    where table_schema='public' and table_name='listening_sessions'
--      and column_name in ('velocidade','manter_tom');
-- ---------------------------------------------------------------------------
