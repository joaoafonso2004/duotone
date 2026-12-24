-- ===========================================================================
-- A JAM NÃO PARA, E O QUE AS PESSOAS ESCOLHEM PASSA À FRENTE (24/12).
--
-- POR CORRER À MÃO, depois do limpar-fila-do-jam.sql, do passa-o-aux.sql e do
-- jam-passa-o-anfitriao.sql. Sem isto nada parte: a app nova pergunta pela
-- função, vê que não existe, e a Jam fica como estava.
--
-- 1) Só o anfitrião avançava a fila no fim de uma música. Com a app dele morta
--    (sem rede, sem bateria, fechada pelo iPhone) a sala ficava calada até ele
--    voltar. Agora qualquer pessoa da sala pode pedir para seguir, e quem
--    decide é o servidor: só se a música JÁ ACABOU pela hora dele há 8 s, e só
--    para a primeira da fila. Dois pedidos ao mesmo tempo dão um avanço.
-- 2) As músicas que a app junta sozinha entram marcadas (`automatica`) e ficam
--    sempre depois das que alguém escolheu. Escolher uma música numa Jam com o
--    Radio ligado punha-a atrás de doze que ninguém pediu.
-- 3) Pôr uma lista na fila respeita o aux, como uma música só já respeitava.
-- ===========================================================================

begin;

alter table public.listening_queue
  add column if not exists automatica boolean not null default false;

-- ---------------------------------------------------------------------------
-- Pôr na fila (interna: quem a chama já verificou a licença e trancou a sessão)
-- ---------------------------------------------------------------------------
create or replace function public.por_na_fila_da_sessao(
  p_session uuid, p_tracks jsonb, p_automatica boolean, p_quem uuid
)
returns integer language plpgsql security definer set search_path = public as $$
declare base bigint; primeira_auto bigint; quantas integer; n integer;
begin
  if jsonb_typeof(p_tracks) is distinct from 'array' then return 0; end if;

  if p_automatica then
    -- Com folga, para as das pessoas caberem antes sem mexer em linha nenhuma
    -- (cada linha mexida é um aviso a cada pessoa da sala).
    select coalesce(max(posicao), 0)
      + case when exists (select 1 from public.listening_queue
          where session_id = p_session and automatica) then 0 else 1000 end
      into base from public.listening_queue where session_id = p_session;
  else
    -- Alguém escolheu uma que a app já lá tinha: fica a da pessoa.
    delete from public.listening_queue q
      where q.session_id = p_session and q.automatica
        and exists (select 1 from jsonb_array_elements(p_tracks) t(valor)
          where t.valor->>'source' = q.track->>'source'
            and t.valor->>'sourceId' = q.track->>'sourceId');
    select min(posicao) into primeira_auto from public.listening_queue
      where session_id = p_session and automatica;
    select max(posicao) into base from public.listening_queue
      where session_id = p_session and not automatica
        and (primeira_auto is null or posicao < primeira_auto);
    base := coalesce(base, primeira_auto - 1000, 0);
    quantas := least(jsonb_array_length(p_tracks), 100);
    if primeira_auto is not null and base + quantas >= primeira_auto then
      update public.listening_queue
        set posicao = posicao + (base + quantas - primeira_auto + 1000)
        where session_id = p_session and posicao >= primeira_auto;
    end if;
  end if;

  with candidatas as (
    select t.valor, t.ordem from jsonb_array_elements(p_tracks) with ordinality as t(valor, ordem)
      where jsonb_typeof(t.valor) = 'object'
        and coalesce(t.valor->>'source','') in ('youtube','spotify')
        and coalesce(length(t.valor->>'sourceId'),0) between 1 and 300
        and coalesce(length(t.valor->>'title'),0) between 1 and 1000
      order by t.ordem limit 100
  ) insert into public.listening_queue (session_id, posicao, track, added_by, automatica)
    select p_session, base + row_number() over (order by ordem),
      public.faixa_valida(valor), p_quem, p_automatica from candidatas;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.por_na_fila_da_sessao(uuid,jsonb,boolean,uuid) from public, anon, authenticated;

-- Uma música: a do passa-o-aux.sql, com o lugar de cima.
create or replace function public.juntar_a_fila(
  p_session uuid, p_track jsonb, p_a_seguir boolean default false
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  nova uuid;
  s public.listening_sessions;
begin
  if uid is null then raise exception 'Sessão necessária' using errcode = '42501'; end if;
  select * into s from public.listening_sessions
    where id = p_session and ended_at is null for update;
  if not found then raise exception 'Essa sessão já acabou'; end if;
  if not public.e_membro_da_sessao(p_session) then
    raise exception 'Não estás nesta sessão' using errcode = '42501';
  end if;
  if s.aux_de is not null and s.aux_de <> uid then
    raise exception 'Não é a tua vez no aux' using errcode = '42501';
  end if;

  if p_a_seguir then
    delete from public.listening_queue q
      where q.session_id = p_session and q.automatica
        and q.track->>'source' = p_track->>'source' and q.track->>'sourceId' = p_track->>'sourceId';
    insert into public.listening_queue (session_id, posicao, track, added_by)
    select p_session, coalesce(min(posicao), 0) - 1, public.faixa_valida(p_track), uid
      from public.listening_queue where session_id = p_session
    returning id into nova;
    return nova;
  end if;

  perform public.faixa_valida(p_track); -- uma faixa inválida diz-se, não se cala
  perform public.por_na_fila_da_sessao(p_session, jsonb_build_array(p_track), false, uid);
  select id into nova from public.listening_queue
    where session_id = p_session and not automatica and added_by = uid
      and track->>'sourceId' = p_track->>'sourceId'
    order by added_at desc, posicao desc limit 1;
  return nova;
end;
$$;
revoke all on function public.juntar_a_fila(uuid, jsonb, boolean) from public, anon;
grant execute on function public.juntar_a_fila(uuid, jsonb, boolean) to authenticated;

create or replace function public.juntar_muitas_a_fila(p_session uuid, p_tracks jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s public.listening_sessions;
begin
  if uid is null then raise exception 'Sessão necessária' using errcode = '42501'; end if;
  select * into s from public.listening_sessions where id = p_session and ended_at is null for update;
  if not found then raise exception 'Essa sessão já acabou'; end if;
  if not public.e_membro_da_sessao(p_session) then
    raise exception 'Não estás nesta sessão' using errcode = '42501';
  end if;
  if s.aux_de is not null and s.aux_de <> uid then
    raise exception 'Não é a tua vez no aux' using errcode = '42501';
  end if;
  if s.queue_autofill_paused then return 0; end if;
  return public.por_na_fila_da_sessao(p_session, p_tracks, false, uid);
end;
$$;
revoke all on function public.juntar_muitas_a_fila(uuid,jsonb) from public, anon;
grant execute on function public.juntar_muitas_a_fila(uuid,jsonb) to authenticated;

create or replace function public.juntar_automaticas_a_fila(p_session uuid, p_tracks jsonb, p_versao bigint)
returns integer language plpgsql security definer set search_path = public as $$
declare s public.listening_sessions;
begin
  s := public.exigir_controlo(p_session);
  if s.host_id <> auth.uid() then
    raise exception 'Só o anfitrião enche a fila automaticamente' using errcode = '42501';
  end if;
  if s.queue_revision is distinct from p_versao or s.queue_autofill_paused then return 0; end if;
  return public.por_na_fila_da_sessao(p_session, p_tracks, true, auth.uid());
end;
$$;
revoke all on function public.juntar_automaticas_a_fila(uuid,jsonb,bigint) from public, anon;
grant execute on function public.juntar_automaticas_a_fila(uuid,jsonb,bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- A música acabou e ninguém avançou
-- ---------------------------------------------------------------------------
-- 'avancou': a primeira da fila está a tocar.
-- 'anfitriao': a fila está vazia e o anfitrião não dá sinal há 10 min: a Jam
--   passa para quem pediu, que é quem a pode encher.
-- 'nada': ainda não acabou, está em pausa, ou outra pessoa chegou primeiro.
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
  if duracao <= 0 or clock_timestamp() < s.started_at + make_interval(secs => duracao::double precision + 8) then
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
revoke all on function public.continuar_sessao_parada(uuid,uuid) from public, anon;
grant execute on function public.continuar_sessao_parada(uuid,uuid) to authenticated;

commit;
