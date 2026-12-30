-- ============================================================
-- A ordem das Liked Songs, à mão (30/12/2026). Corre-se à mão no SQL Editor.
--
-- Pedido do João: arrumar as Liked Songs como quiser ("Custom", ao lado do
-- Recent e do A–Z). Vai numa linha por conta e não numa coluna da
-- `library_tracks`: arrastar uma música mudava a posição de centenas de linhas.
--
-- `chaves`: a ordem, de cima para baixo, em "fonte:id" ("youtube:dQw4w9WgXcQ").
-- É a chave que a app já usa para dizer se uma música está guardada, e não
-- depende do id do catálogo. Uma música guardada que não esteja na lista
-- mostra-se no topo (é nova), e uma chave de uma que já saiu não faz nada.
--
-- `updated_at` é do servidor: a app só pede a lista se ele mudou.
--
-- Marca: tab:ordem_das_gostadas (lib/migracoes.ts). Ensaiado no PGlite:
-- scripts/test-ordem-das-gostadas-sql.mjs.
-- ============================================================

create table if not exists public.ordem_das_gostadas (
  user_id    uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  chaves     text[] not null default '{}'
             check (cardinality(chaves) <= 20000 and pg_column_size(chaves) <= 2000000),
  updated_at timestamptz not null default clock_timestamp()
);

alter table public.ordem_das_gostadas enable row level security;
revoke all on public.ordem_das_gostadas from anon;
grant select, insert, update, delete on public.ordem_das_gostadas to authenticated;

drop policy if exists "ordem_das_gostadas: gerir a própria" on public.ordem_das_gostadas;
create policy "ordem_das_gostadas: gerir a própria" on public.ordem_das_gostadas
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.datar_ordem_das_gostadas()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists datar_ordem_das_gostadas on public.ordem_das_gostadas;
create trigger datar_ordem_das_gostadas before insert or update on public.ordem_das_gostadas
  for each row execute function public.datar_ordem_das_gostadas();

notify pgrst, 'reload schema';
