-- ===========================================================================
-- O catálogo de faixas passa a guardar o ID DO ARTISTA (15/12).
--
-- POR CORRER À MÃO. Sem isto o resto continua a funcionar: o cliente desliga a
-- coluna à primeira recusa e o artista de uma música abre pelo nome, como antes.
--
-- ---------------------------------------------------------------------------
-- Porquê
--
-- Um nome não é um artista. "Isak" é o rapper português da biblioteca do João
-- e é outro Isak, de "Goodbye To A Lover Again", que um amigo ouvia: os dois
-- abriam a mesma página, a do primeiro. A solução de sempre (Jellyfin,
-- Navidrome) é deixar de usar o nome como identidade e guardar o ID do
-- catálogo. A pesquisa do Deezer que resolve cada faixa já devolve o
-- `artist.id` ao lado do `album.id`; era deitado fora.
--
-- ---------------------------------------------------------------------------
-- O que muda
--
-- Uma coluna opcional. As linhas antigas ficam com NULL (não se sabe) e
-- completam-se aos poucos, à medida que as listas aparecem, por uma função:
-- a tabela continua sem UPDATE para os clientes, e a função só preenche um id
-- que ainda esteja VAZIO, e só na linha com o mesmo nome de artista que o
-- cliente diz. Uma resposta já dada nunca é trocada (a regra da tabela).
-- ===========================================================================

alter table public.track_catalog add column if not exists artista_id bigint;

alter table public.track_catalog drop constraint if exists track_catalog_artista_id_positivo;
alter table public.track_catalog add constraint track_catalog_artista_id_positivo
  check (artista_id is null or artista_id > 0);

-- Completar as linhas de antes da coluna. `linhas` é uma lista JSON de
-- {source, source_id, artist, artista_id}, no máximo 100 (o lote do cliente).
create or replace function public.completar_artistas_do_catalogo(linhas jsonb)
returns integer
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  feitas integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if jsonb_typeof(linhas) <> 'array' or jsonb_array_length(linhas) > 100 then
    raise exception 'At most 100 rows at a time.' using errcode = '22023';
  end if;

  update public.track_catalog t
     set artista_id = (l->>'artista_id')::bigint
    from jsonb_array_elements(linhas) l
   where t.artista_id is null
     and t.source = l->>'source'
     and t.source_id = l->>'source_id'
     and t.artist is not null
     and t.artist = l->>'artist'
     and (l->>'artista_id') ~ '^[1-9][0-9]{0,15}$';
  get diagnostics feitas = row_count;
  return feitas;
end;
$$;

revoke all on function public.completar_artistas_do_catalogo(jsonb) from public, anon;
grant execute on function public.completar_artistas_do_catalogo(jsonb) to authenticated;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Como confirmar que pegou
--
--   select column_name from information_schema.columns
--    where table_schema='public' and table_name='track_catalog'
--      and column_name='artista_id';
--
-- Deve aparecer uma linha. A partir daí o cliente escreve e completa o id.
-- ---------------------------------------------------------------------------
