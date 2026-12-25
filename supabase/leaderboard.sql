-- ============================================================
-- Duotone — a leaderboard do Social (25/12/2026, a B de docs/leaderboard-maquete.html)
-- Correr UMA VEZ no SQL Editor do Supabase, depois do lugares-do-ano.sql (usa a
-- `chave_do_artista`) e do social-profiles.sql. Pode correr-se outra vez.
--
-- PORQUÊ: o João pediu "um hub que mostrasse os users com mais minutos ouvidos, e top de
-- artistas". As escutas dos outros não se leem no aparelho (a RLS do `plays` não deixa,
-- e bem): a conta faz-se aqui, e daqui só saem minutos, nomes e fotografias de perfil.
--
-- QUEM APARECE:
--   'friends'  a pessoa e os amigos dela que não se tenham escondido (leaderboard_amigos).
--   'artists'  os artistas dessas mesmas pessoas, e quem os ouve mais.
--   'everyone' só quem escolheu entrar (leaderboard_todos, desligado de origem).
--   Quem se escondeu dos amigos continua a ver-se a si própria.
--
-- COMO SE CONTA: a duração das músicas que contaram como ouvidas (metade, ou quatro
-- minutos). Uma escuta vale no máximo 20 minutos: uma mistura de dez horas conta aos quatro
-- minutos, e sozinha dava o primeiro lugar. A semana começa à segunda e o mês no dia 1, em
-- UTC, para toda a gente ver a mesma lista.
--
-- CUSTO: uma linha de log e 1 a 5 KB por pedido. O aparelho guarda cada lista 10 minutos
-- (api/leaderboard.ts) e só pergunta com o Social ou a página à frente.
--
-- Sem isto, a faixa não aparece no Social e o resto fica igual.
-- ============================================================

begin;

alter table public.profiles add column if not exists leaderboard_amigos boolean not null default true;
alter table public.profiles add column if not exists leaderboard_todos boolean not null default false;

-- Mudar a própria escolha (null deixa como está), e saber qual é.
create or replace function public.escolha_na_leaderboard(p_amigos boolean default null, p_todos boolean default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if auth.uid() is null then raise exception 'Sessão necessária' using errcode = '42501'; end if;
  if p_amigos is not null or p_todos is not null then
    update public.profiles set leaderboard_amigos = coalesce(p_amigos, leaderboard_amigos),
      leaderboard_todos = coalesce(p_todos, leaderboard_todos)
    where id = auth.uid();
  end if;
  select jsonb_build_object('amigos', leaderboard_amigos, 'todos', leaderboard_todos) into r
  from public.profiles where id = auth.uid();
  return r;
end; $$;
revoke all on function public.escolha_na_leaderboard(boolean, boolean) from public, anon;
grant execute on function public.escolha_na_leaderboard(boolean, boolean) to authenticated;

create or replace function public.leaderboard(p_vista text, p_periodo text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare
  eu uuid := auth.uid();
  desde timestamptz;
  quem uuid[];
  linhas jsonb;
  entrei boolean;
begin
  if eu is null then raise exception 'Sessão necessária' using errcode = '42501'; end if;
  if p_vista not in ('friends', 'artists', 'everyone') or p_periodo not in ('week', 'month', 'all') then
    raise exception 'Pedido inválido' using errcode = '22023';
  end if;
  desde := case p_periodo when 'all' then '-infinity'::timestamptz
    else date_trunc(p_periodo, now() at time zone 'UTC') at time zone 'UTC' end;
  select pr.leaderboard_todos into entrei from public.profiles pr where pr.id = eu;

  if p_vista = 'everyone' then
    select array_agg(pr.id) into quem from public.profiles pr where pr.leaderboard_todos;
  else
    select array_agg(pr.id) into quem from public.profiles pr
    where pr.id = eu or (pr.leaderboard_amigos and exists (
      select 1 from public.friendships f where f.status = 'accepted'
        and f.user_id_1 = least(eu, pr.id) and f.user_id_2 = greatest(eu, pr.id)));
  end if;

  if p_vista = 'artists' then
    with ouvidas as materialized (
      select p.user_id, p.track_id, count(*) * least(greatest(coalesce(t.duration_seconds, 0), 0), 1200) as seg
      from public.plays p join public.tracks t on t.id = p.track_id
      where p.user_id = any(quem) and p.played_at >= desde
      group by p.user_id, p.track_id, t.duration_seconds
    ),
    nomes as (
      select f.track_id, coalesce(case when c.prova = 'artista' then c.artist end, v.artistas[1], c.artist, t.artist) as nome
      from (select distinct o.track_id from ouvidas o) f
      join public.tracks t on t.id = f.track_id
      left join public.track_catalog c on c.source = t.source and c.source_id = t.source_id
      left join public.artistas_dos_videos v on v.video_id = t.source_id
    ),
    certos as materialized (
      select n.track_id, btrim(regexp_replace(n.nome, '\s+-\s+topic\s*$', '', 'i')) as nome, public.chave_do_artista(n.nome) as k
      from nomes n where n.nome is not null
    ),
    por_pessoa as materialized (
      select c.k, o.user_id, sum(o.seg) as seg from ouvidas o join certos c on c.track_id = o.track_id
      where c.k <> '' group by 1, 2
    ),
    -- O nome escrito da maneira mais ouvida.
    escritos as (
      select distinct on (x.k) x.k, x.nome from (
        select c.k, c.nome, sum(o.seg) as seg from ouvidas o join certos c on c.track_id = o.track_id group by 1, 2
      ) x order by x.k, x.seg desc, x.nome
    ),
    topo as (
      select x.k, sum(x.seg) as seg, (array_agg(x.user_id order by x.seg desc, x.user_id))[1] as quem_mais
      from por_pessoa x group by x.k having sum(x.seg) >= 60 order by 2 desc, 1 limit 20
    )
    select jsonb_agg(jsonb_build_object('nome', e.nome, 'minutos', round(topo.seg / 60.0)::int,
        'mais', jsonb_build_object('id', g.id, 'nome', coalesce(g.name, g.username), 'foto', g.avatar_url)) order by topo.seg desc, topo.k)
      into linhas
    from topo join escritos e on e.k = topo.k
    left join public.get_public_profiles((select array_agg(distinct t2.quem_mais) from topo t2)) g on g.id = topo.quem_mais;
  else
    with somas as (
      select p.user_id, sum(least(greatest(coalesce(t.duration_seconds, 0), 0), 1200)) as seg
      from public.plays p join public.tracks t on t.id = p.track_id
      where p.user_id = any(quem) and p.played_at >= desde
      group by p.user_id
    ),
    lugares as materialized (
      select s.user_id, round(s.seg / 60.0)::int as minutos, rank() over (order by round(s.seg / 60.0) desc)::int as lugar
      from somas s where s.seg >= 60
    ),
    -- Os cinquenta primeiros, e a própria pessoa mesmo que esteja mais abaixo.
    vistos as materialized (
      select * from lugares l where l.user_id = eu
      union
      select * from (select * from lugares l order by l.lugar, l.user_id limit 50) z
    )
    select jsonb_agg(jsonb_build_object('id', v.user_id, 'nome', coalesce(g.name, g.username), 'foto', g.avatar_url,
        'minutos', v.minutos, 'lugar', v.lugar) order by v.lugar, coalesce(g.name, g.username), v.user_id)
      into linhas
    from vistos v
    join public.get_public_profiles((select array_agg(v2.user_id) from vistos v2)) g on g.id = v.user_id;
  end if;

  return jsonb_build_object('linhas', coalesce(linhas, '[]'::jsonb), 'entrei', coalesce(entrei, false));
end; $$;
revoke all on function public.leaderboard(text, text) from public, anon;
grant execute on function public.leaderboard(text, text) to authenticated;

commit;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Como confirmar que pegou:
--   select proname from pg_proc where proname in ('leaderboard', 'escolha_na_leaderboard');
-- Dá duas linhas.
-- ---------------------------------------------------------------------------
