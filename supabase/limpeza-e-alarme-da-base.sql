-- ===========================================================================
-- A limpeza e o alarme do tamanho da base (27/12)
--
-- O plano grátis dá 0,5 GB de base de dados, pela média diária do ciclo. A 27/12
-- iam 0,254, a crescer ~2,9 MB por dia. Este teto não recomeça todos os meses, e
-- passá-lo faz o servidor recusar todos os pedidos (402).
--
-- Corre-se UMA vez no SQL Editor (pode repetir-se sem estragar nada). Faz três
-- coisas:
--
--   1. LIMPA, já e todas as noites às 4:43 UTC:
--      - as sessões de presença caducadas há mais de 7 dias (13 mil linhas a
--        27/12, e só ~300 com menos de um dia);
--      - as listas do dia com mais de 7 dias (a app só as lê durante 2);
--      - o "já mostrado" que a app já não lê (60 dias nas descobertas, 30 nas
--        misturas). O do Smart Shuffle e a aprendizagem ficam SEMPRE.
--
--   2. COMPACTA uma vez por semana, por volta das 9:00 UTC (a hora com menos
--      aberturas). Apagar linhas não devolve o espaço: os índices incham (um
--      tinha 4,3 MB para 2500 linhas). A primeira vez é no dia seguinte a
--      correres isto, ou no próprio dia se forem menos de 9:00 UTC.
--      `reindex ... concurrently` não pára as leituras nem as escritas. O
--      `vacuum full` pára a tabela dele um instante, e só vai nas duas pequenas.
--      Vai pelo pg_cron, um comando de cada vez, porque nenhum dos dois pode
--      correr dentro de uma transação (e o SQL Editor abre uma).
--
--   3. AVISA no Discord, pelo webhook do alarme da extração
--      (`duotone_alarme_webhook`, no Vault), aos 350, 400 e 450 MB. Vê uma vez por
--      dia, às 9:51 UTC, e guarda o tamanho de cada dia em `tamanho_da_base`.
--      Repete o aviso ao fim de 30 dias, ou de 3 acima dos 450 MB.
--
-- Depois de correr:
--   select public.vigiar_a_base(true);     -- manda uma mensagem de teste
--   select * from public.tamanho_da_base order by dia desc;
--
-- Para desligar:
--   select cron.unschedule(jobname) from cron.job
--   where jobname in ('limpar-a-base', 'vigiar-a-base') or jobname like 'compactar-%';
--
-- Quanto custa: 11 execuções do pg_cron por semana na compactação e 2 por dia no
-- resto. Nenhum pedido à API e nenhum egress para os aparelhos.
-- ===========================================================================

-- ------------------------------------------------------------ 1. limpar --

create or replace function public.limpar_a_base()
returns table (presencas bigint, listas bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  p bigint;
  l bigint;
begin
  -- A `publish_social_presence` só olha para a sessão do próprio arranque da app:
  -- uma caducada há uma semana já não volta.
  delete from public.social_presence_sessions
  where valid_until < now() - interval '7 days';
  get diagnostics p = row_count;

  -- As chaves `:mostradas` são a memória de cada conta: só saem depois da validade
  -- com que a app as lê (`api/descoberta.ts`). O `smart-shuffle:` e o
  -- `recomendacoes:` não entram aqui.
  delete from public.yt_cache
  where (cache_key ~ '^(descobertas:dia|descobertas:semana|mistura-do-dia):v[0-9]+$'
         and fetched_at < now() - interval '7 days')
     or (cache_key ~ '^descobertas:mostradas(:|$)' and fetched_at < now() - interval '61 days')
     or (cache_key ~ '^mistura-do-dia:mostradas(:|$)' and fetched_at < now() - interval '31 days');
  get diagnostics l = row_count;

  return query select p, l;
end;
$$;

revoke all on function public.limpar_a_base() from public, anon, authenticated;

-- ------------------------------------------------------------ 3. avisar --

-- O tamanho de cada dia. Só o servidor lhe mexe.
create table if not exists public.tamanho_da_base (
  dia           date primary key,
  bytes         bigint not null,
  avisado_nivel smallint,       -- o degrau do último aviso mandado nesse dia
  avisado_em    timestamptz
);

alter table public.tamanho_da_base enable row level security;
revoke all on public.tamanho_da_base from anon, authenticated;

-- O que o painel conta: todas as bases do servidor (a da app e os modelos do
-- Postgres, ~15 MB), e não só a da app.
create or replace function public.bytes_da_base()
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select sum(pg_database_size(d.oid))::bigint
  from pg_database d
  where has_database_privilege(d.oid, 'CONNECT');
$$;

revoke all on function public.bytes_da_base() from public, anon, authenticated;

create or replace function public.vigiar_a_base(testar boolean default false)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  -- O teto do plano grátis, em bytes (0,5 GB, como o painel os conta).
  teto    constant numeric := 500000000;
  v_bytes bigint := public.bytes_da_base();
  v_hoje  date := (now() at time zone 'utc')::date;
  v_nivel smallint;
  v_antes public.tamanho_da_base;
  v_ritmo numeric;
  v_conta text;
  v_msg   text;
  v_url   text;
begin
  v_nivel := case when v_bytes >= 450000000 then 3
                  when v_bytes >= 400000000 then 2
                  when v_bytes >= 350000000 then 1
                  else 0 end;

  insert into public.tamanho_da_base (dia, bytes) values (v_hoje, v_bytes)
  on conflict (dia) do update set bytes = excluded.bytes;

  v_conta := format('A base de dados vai em %s MB de 500 (%s%%).',
    round(v_bytes / 1000000.0), round(v_bytes / teto * 100));

  -- O ritmo: contra o dia mais antigo do último mês, com pelo menos uma semana.
  select * into v_antes from public.tamanho_da_base
  where dia between v_hoje - 30 and v_hoje - 7
  order by dia limit 1;
  if v_antes.dia is not null then
    v_ritmo := (v_bytes - v_antes.bytes)::numeric / (v_hoje - v_antes.dia);
    if v_ritmo > 50000 and v_bytes < teto then
      v_conta := v_conta || format(' Cresce ~%s MB por dia: chega ao limite daqui a uns %s dias.',
        replace(round(v_ritmo / 1000000, 1)::text, '.', ','), ceil((teto - v_bytes) / v_ritmo));
    end if;
  end if;

  if testar then
    v_msg := 'Duotone: teste do alarme da base. ' || v_conta;
  elsif v_nivel > 0 and not exists (
    select 1 from public.tamanho_da_base
    where avisado_nivel >= v_nivel
      and avisado_em > now() - case when v_nivel = 3 then interval '3 days' else interval '30 days' end
  ) then
    v_msg := 'Duotone: ' || v_conta || ' Acima do limite, o Supabase pode recusar todos os pedidos da app.';
  end if;

  if v_msg is null then
    return 'ok: ' || v_conta;
  end if;

  select decrypted_secret into v_url
  from vault.decrypted_secrets
  where name = 'duotone_alarme_webhook'
  limit 1;
  if v_url is null then
    return 'sem webhook (ver supabase/alarme-da-extracao.sql): ' || v_msg;
  end if;

  -- Os mesmos destinos do alarme da extração: Discord, ntfy ou outro.
  if v_url ~ '^https://(discord|discordapp)\.com/api/webhooks/' then
    perform net.http_post(url := v_url, body := jsonb_build_object('content', v_msg));
  elsif v_url ~ '^https://[^/]+/[A-Za-z0-9_-]+$' then
    perform net.http_post(
      url := regexp_replace(v_url, '/[^/]+$', ''),
      body := jsonb_build_object('topic', regexp_replace(v_url, '^.*/', ''), 'title', 'Duotone', 'message', v_msg)
    );
  else
    perform net.http_post(url := v_url, body := jsonb_build_object('text', v_msg));
  end if;

  if not testar then
    update public.tamanho_da_base set avisado_em = now(), avisado_nivel = v_nivel where dia = v_hoje;
  end if;
  return v_msg;
end;
$$;

-- Ninguém de fora o chama: seria uma forma de mandar mensagens ao telemóvel do João.
revoke all on function public.vigiar_a_base(boolean) from public, anon, authenticated;

-- ---------------------------------------------- 2. compactar, e os horários --

do $$
declare
  -- O dia da semana (0 = domingo) da próxima vez que forem 9:00 UTC.
  dia_da_semana int := extract(dow from (now() at time zone 'utc') + interval '15 hours');
  tabela text;
  minuto int := 0;
begin
  if to_regprocedure('cron.schedule(text,text,text)') is null then
    raise notice 'Sem o pg_cron, nada fica marcado.';
    return;
  end if;

  perform cron.schedule('limpar-a-base', '43 4 * * *', 'select public.limpar_a_base()');
  perform cron.schedule('vigiar-a-base', '51 9 * * *', 'select public.vigiar_a_base()');

  -- Uma de cada vez, de 4 em 4 minutos, das 9:00 às 9:40.
  foreach tabela in array array['playlist_tracks', 'tracks', 'plays', 'faixas_comecadas', 'user_play_counts',
    'user_play_count_changes', 'user_playlist_changes', 'app_events', 'library_tracks'] loop
    perform cron.schedule('compactar-' || tabela, format('%s 9 * * %s', minuto, dia_da_semana),
      format('reindex table concurrently public.%I', tabela));
    minuto := minuto + 4;
  end loop;
  foreach tabela in array array['yt_cache', 'social_presence_sessions'] loop
    perform cron.schedule('compactar-' || tabela, format('%s 9 * * %s', minuto, dia_da_semana),
      format('vacuum (full, analyze) public.%I', tabela));
    minuto := minuto + 4;
  end loop;
end;
$$;

-- Uma vez já, para não esperar pela noite. O que devolve é quantas linhas saíram.
select * from public.limpar_a_base();
