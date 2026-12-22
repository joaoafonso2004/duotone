-- ============================================================
-- Duotone — o teu lugar entre os ouvintes de cada artista (22/12/2026)
-- Correr UMA VEZ no SQL Editor do Supabase. Pode correr-se outra vez.
--
-- PORQUÊ: o João pediu na story do ano ("Your 2026") o top 5 dos artistas de cada
-- pessoa com o lugar dela e o "top 1%", contra toda a gente que usa a app. As
-- escutas dos outros não se leem no aparelho (a RLS do `plays` não deixa, e bem):
-- a conta faz-se aqui, e daqui só saem NÚMEROS. Nenhum nome, nenhuma conta.
--
-- COMO SE CONTA, por artista pedido:
--   pontos   = as escutas do ano na app + o peso do artista no gosto que a pessoa
--              trouxe do Spotify (0 a 20, a escala do lib/gostoDoSpotify.ts).
--   ouvintes = quem tem pontos nesse artista.
--   lugar    = 1 + quantos têm mais pontos do que quem pergunta.
--   pessoas  = toda a gente que ouviu música na app nesse ano, ou trouxe o gosto
--              do Spotify. A percentagem da story é lugar / pessoas.
-- O Spotify não publica quanto ouve cada pessoa: só conta quem ligou a conta dele.
--
-- O artista de uma música é o do catálogo, depois o do vídeo, depois o do canal.
--
-- CUSTO: ~0,5 s de base (medido com 56 mil escutas) e uma resposta de ~400 bytes.
-- O aparelho guarda-a 12 horas (api/lugaresDoAno.ts), e só pergunta na época.
--
-- Sem isto, a página não aparece na story e o resto fica igual.
-- ============================================================

begin;

-- A chave por que se agrupa: a mesma do chaveDeArtista (src/lib/artistName.ts).
create or replace function public.chave_do_artista(nome text)
returns text
language sql immutable parallel safe set search_path = public, pg_catalog as $$
  select btrim(regexp_replace(replace(lower(regexp_replace(
    normalize(regexp_replace(coalesce(nome, ''), '\s+-\s+topic\s*$', '', 'i'), NFD),
    '[\u0300-\u036f]', '', 'g')), '$', 's'), '[^a-z0-9]+', ' ', 'g'));
$$;

create or replace function public.lugares_do_ano(p_ano integer, p_artistas text[])
returns table (chave text, lugar integer, ouvintes integer, pessoas integer)
language sql stable security definer set search_path = public, pg_catalog as $$
  with pedidas as materialized (
    select distinct public.chave_do_artista(left(a, 200)) as k
    from unnest(p_artistas[1:12]) a
    where auth.uid() is not null and public.chave_do_artista(left(a, 200)) <> ''
  ),
  ouvidas as materialized (
    select p.user_id, p.track_id, count(*)::int as n
    from public.plays p
    where p.played_at >= make_timestamptz(p_ano, 1, 1, 0, 0, 0, 'UTC')
      and p.played_at < make_timestamptz(p_ano + 1, 1, 1, 0, 0, 0, 'UTC')
      and exists (select 1 from pedidas)
    group by 1, 2
  ),
  nomes as materialized (
    select f.track_id,
      coalesce(case when c.prova = 'artista' then c.artist end, v.artistas[1], c.artist, t.artist) as nome
    from (select distinct o.track_id from ouvidas o) f
    join public.tracks t on t.id = f.track_id
    left join public.track_catalog c on c.source = t.source and c.source_id = t.source_id
    left join public.artistas_dos_videos v on v.video_id = t.source_id
  ),
  -- A chave calcula-se uma vez por nome, e não por faixa: são três vezes menos.
  certos as materialized (
    select d.nome, public.chave_do_artista(d.nome) as k
    from (select distinct n.nome from nomes n where n.nome is not null) d
  ),
  na_app as (
    select o.user_id, c.k, sum(o.n)::int as n
    from ouvidas o
    join nomes n on n.track_id = o.track_id
    join certos c on c.nome = n.nome
    join pedidas p on p.k = c.k
    group by 1, 2
  ),
  -- O gosto do Spotify é um texto JSON escrito pelo aparelho: só entra se for o que se espera.
  do_spotify as materialized (
    select u.user_id, case when pg_input_is_valid(u.prefs->>'pref:gostoDoSpotify', 'jsonb')
      then (u.prefs->>'pref:gostoDoSpotify')::jsonb->'artistas' end as lista
    from public.user_prefs u
    where u.prefs ? 'pref:gostoDoSpotify' and exists (select 1 from pedidas)
  ),
  no_spotify as (
    select s.user_id, x.k, max(x.peso) as peso
    from do_spotify s
    cross join lateral (
      select public.chave_do_artista(left(a->>'name', 200)) as k,
        case when a->>'plays' ~ '^[0-9]{1,6}$' then least(20, greatest(1, (a->>'plays')::int)) else 1 end as peso
      from jsonb_array_elements(case when jsonb_typeof(s.lista) = 'array' then s.lista else '[]'::jsonb end) a
    ) x
    join pedidas p on p.k = x.k
    group by 1, 2
  ),
  pontos as materialized (
    select z.user_id, z.k, sum(z.n)::int as total
    from (select * from na_app union all select * from no_spotify) z
    group by 1, 2
  ),
  gente as (
    select count(*)::int as n
    from (select o.user_id from ouvidas o union select s.user_id from do_spotify s where jsonb_typeof(s.lista) = 'array') g
  )
  select eu.k,
    (1 + (select count(*) from pontos o where o.k = eu.k and o.total > eu.total))::int,
    (select count(*) from pontos o where o.k = eu.k)::int,
    (select g.n from gente g)
  from pontos eu
  where eu.user_id = auth.uid();
$$;

revoke all on function public.lugares_do_ano(integer, text[]) from public, anon;
grant execute on function public.lugares_do_ano(integer, text[]) to authenticated;

commit;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Como confirmar que pegou (no SQL Editor não há sessão, por isso dá 0 linhas sem erro):
--   select * from public.lugares_do_ano(2026, array['Drake']);
-- ---------------------------------------------------------------------------
