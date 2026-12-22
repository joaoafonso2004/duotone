-- ============================================================
-- A estrela da página do Duotone no portfólio (22/12/2026). Corre-se à mão no SQL Editor.
--
-- O João: "uma estrela no topo da pagina do portfolio que mostre quantas pessoas deram
-- favorito nesse projeto". A conta é a verdadeira e começa do zero: uma linha por pessoa.
-- Quem dá a estrela não precisa de conta: o browser guarda um número ao acaso (`visitante`),
-- e é com ele que a mesma pessoa a tira.
--
-- Só a função do portfólio (`src/pages/api/estrelas.ts`) chama isto, e a leitura fica cinco
-- minutos na cache da Vercel: no máximo 288 pedidos por dia, por muitas visitas que haja.
--
-- Contra quem queira encher a conta: 10 estrelas por ligação e 300 por dia ao todo. A ligação
-- vem já baralhada do portfólio (nunca o IP), e apaga-se ao fim de um dia.
--
-- Marca: fn:marcar_estrela (lib/migracoes.ts). Ensaiado no PGlite:
-- scripts/test-estrelas-do-projeto-sql.mjs.
-- ============================================================

create table if not exists public.estrelas_do_projeto (
  projeto   text not null check (projeto in ('duotone')),
  visitante uuid not null,
  ligacao   text,
  em        timestamptz not null default now(),
  primary key (projeto, visitante)
);

-- Ninguém lê nem escreve a tabela: só as duas funções.
alter table public.estrelas_do_projeto enable row level security;
revoke all on public.estrelas_do_projeto from anon, authenticated;

create or replace function public.contar_estrelas(p_projeto text)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int from public.estrelas_do_projeto where projeto = p_projeto;
$$;

create or replace function public.marcar_estrela(p_projeto text, p_visitante uuid, p_ligacao text, p_dar boolean)
returns int
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_visitante is null or p_dar is null or coalesce(p_projeto, '') <> 'duotone' then
    raise exception 'Invalid star.' using errcode = '22023';
  end if;

  if not p_dar then
    delete from public.estrelas_do_projeto where projeto = p_projeto and visitante = p_visitante;
    return public.contar_estrelas(p_projeto);
  end if;

  update public.estrelas_do_projeto set ligacao = null
  where ligacao is not null and em < now() - interval '1 day';

  if not exists (select 1 from public.estrelas_do_projeto where projeto = p_projeto and visitante = p_visitante) then
    if (select count(*) from public.estrelas_do_projeto where em > now() - interval '1 day') >= 300
       or (select count(*) from public.estrelas_do_projeto where ligacao = left(p_ligacao, 64)) >= 10 then
      raise exception 'Too many stars for today.' using errcode = 'P0001';
    end if;
    insert into public.estrelas_do_projeto (projeto, visitante, ligacao)
    values (p_projeto, p_visitante, left(p_ligacao, 64))
    on conflict do nothing;
  end if;
  return public.contar_estrelas(p_projeto);
end;
$$;

revoke all on function public.contar_estrelas(text) from public;
revoke all on function public.marcar_estrela(text, uuid, text, boolean) from public;
grant execute on function public.contar_estrelas(text) to anon;
grant execute on function public.marcar_estrela(text, uuid, text, boolean) to anon;
