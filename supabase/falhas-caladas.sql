-- ===========================================================================
-- AS FALHAS CALADAS (25/12): a app passa a dizer quando falha sem dar erro (a música que
-- diz que toca e não anda, a fila que acaba com o Radio ligado, o Smart shuffle sem
-- sugestões, a Jam sem músicas).
--
-- POR CORRER À MÃO, depois do caber-no-plano-gratis.sql e do painel-de-saude.sql. Pode
-- correr-se outra vez. Sem isto só chegam as do João: o filtro deita fora as dos outros.
--
-- 1. O filtro dos eventos deixa entrar o `falha_calada`. O resto é igual ao que estava.
-- 2. O painel de saúde mostra-as na lista dos erros.
--
-- Custo: no máximo 10 linhas por abertura da app e uma por tipo de 10 em 10 minutos, no
-- lote dos outros eventos. Só números e etiquetas, sem títulos.
-- ===========================================================================

create or replace function public.filtrar_eventos_de_fora()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.administradores where user_id = new.user_id) then
    return new;
  end if;
  if new.nome = any (array[
    'app_aberta', 'arranque',
    'erro_js', 'crash', 'bloqueio',
    'faixa_falhou', 'desistiu_de_arrancar', 'extracao_bloqueada', 'fim_encravado',
    'entrega_falhada', 'caiu_no_embed', 'caiu_no_hls', 'opus_recusado',
    'jam_entrada_falhou', 'falha_calada'
  ]) then
    return new;
  end if;
  -- Devolver nada é não guardar esta linha; o resto do lote entra.
  return null;
end;
$$;

revoke all on function public.filtrar_eventos_de_fora() from public, anon, authenticated;

create or replace function public.painel_de_saude(p_dias integer default 7)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  dias integer := greatest(1, least(coalesce(p_dias, 7), 30));
  desde timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_dias, 7), 30)));
  r jsonb;
begin
  if not public.e_administrador() then
    raise exception 'Só para quem gere a app' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'dias', dias,
    'pessoas', (select count(distinct user_id) from public.app_events where em >= desde),
    'eventos', (select count(*) from public.app_events where em >= desde),
    'porDia', coalesce((
      select jsonb_agg(jsonb_build_object('dia', dia, 'pessoas', pessoas) order by dia)
      from (
        select to_char(date_trunc('day', em), 'YYYY-MM-DD') as dia, count(distinct user_id) as pessoas
        from public.app_events where em >= desde group by 1
      ) t), '[]'::jsonb),
    'versoes', coalesce((
      select jsonb_agg(jsonb_build_object('plataforma', plataforma, 'versao', versao, 'pessoas', pessoas,
        'crashes', crashes, 'erros', erros, 'bloqueios', bloqueios, 'falhas', falhas) order by pessoas desc, versao desc)
      from (
        select coalesce(plataforma, '?') as plataforma, coalesce(versao, '?') as versao,
          count(distinct user_id) as pessoas,
          count(*) filter (where nome = 'crash') as crashes,
          count(*) filter (where nome = 'erro_js') as erros,
          count(*) filter (where nome = 'bloqueio') as bloqueios,
          count(*) filter (where nome = 'faixa_falhou') as falhas
        from public.app_events where em >= desde group by 1, 2
      ) t), '[]'::jsonb),
    'falhas', coalesce((
      select jsonb_agg(jsonb_build_object('tipo', tipo, 'n', n) order by n desc)
      from (
        select coalesce(dados->>'tipo', '?') as tipo, count(*) as n
        from public.app_events where em >= desde and nome = 'faixa_falhou' group by 1
      ) t), '[]'::jsonb),
    'som', coalesce((
      select jsonb_agg(jsonb_build_object('origem', origem, 'n', n, 'mediana', mediana, 'p90', p90) order by n desc)
      from (
        select coalesce(dados->>'origem', '?') as origem, count(*) as n,
          round(percentile_cont(0.5) within group (order by (dados->>'ms')::numeric)::numeric) as mediana,
          round(percentile_cont(0.9) within group (order by (dados->>'ms')::numeric)::numeric) as p90
        from public.app_events
        where em >= desde and nome = 'primeira_nota' and (dados->>'ms') ~ '^[0-9]+(\.[0-9]+)?$'
        group by 1
      ) t), '[]'::jsonb),
    'erros', coalesce((
      select jsonb_agg(jsonb_build_object('nome', nome, 'tipo', tipo, 'mensagem', mensagem, 'n', n, 'pessoas', pessoas, 'versao', versao) order by n desc)
      from (
        select nome, coalesce(dados->>'tipo', '?') as tipo, left(coalesce(dados->>'mensagem', ''), 140) as mensagem,
          count(*) as n, count(distinct user_id) as pessoas, (array_agg(versao order by em desc))[1] as versao
        from public.app_events
        where em >= desde and nome in ('crash', 'erro_js', 'bloqueio', 'falha_calada')
        group by nome, coalesce(dados->>'assinatura', dados->>'tipo', '?'), 2, 3
        order by count(*) desc
        limit 15
      ) t), '[]'::jsonb),
    'aparelhos', coalesce((
      select jsonb_agg(jsonb_build_object('nome', nome, 'plataforma', plataforma, 'versao', versao, 'ultimo', ultimo,
        'crashes', crashes, 'falhas', falhas, 'cpuAtras', cpu_atras) order by ultimo desc)
      from (
        select coalesce(p.name, p.username, '?') as nome, coalesce(e.plataforma, '?') as plataforma,
          (array_agg(e.versao order by e.em desc))[1] as versao, max(e.em) as ultimo,
          count(*) filter (where e.nome in ('crash', 'bloqueio')) as crashes,
          count(*) filter (where e.nome = 'faixa_falhou') as falhas,
          round(avg((e.dados->>'cpu_pct')::numeric) filter (
            where e.nome = 'segundo_plano' and (e.dados->>'cpu_pct') ~ '^[0-9]+(\.[0-9]+)?$'), 2) as cpu_atras
        from public.app_events e left join public.profiles p on p.id = e.user_id
        where e.em >= desde
        group by e.user_id, p.name, p.username, e.plataforma
      ) t), '[]'::jsonb)
  ) into r;
  return r;
end;
$$;

revoke all on function public.painel_de_saude(integer) from public, anon;
grant execute on function public.painel_de_saude(integer) to authenticated;
