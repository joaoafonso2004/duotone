-- A inbox do Social num pedido só (14/12, os logs do Supabase a 0,71 de 1 GB).
--
-- Cada atualização das mensagens fazia três pedidos à API: as recebidas
-- (`shared_items`), as marcas de leitura (`chat_reads`) e os resumos das conversas
-- (`conversation_summaries`). Cada pedido é uma linha de log. Esta função devolve
-- os três de uma vez, com os mesmos dados.
--
-- SECURITY INVOKER: corre com a RLS de quem chama, como os três pedidos de antes.
-- Não abre nada que já não estivesse aberto.
--
-- Sem este ficheiro a app faz os três pedidos, como antes. Correr à mão no SQL
-- Editor. A marca em src/lib/migracoes.ts é `fn:social_inbox`.

begin;

create or replace function public.social_inbox(p_desde timestamptz default null, p_resumos boolean default false)
returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    -- As recebidas por arquivar, as mais recentes primeiro. `p_desde`: só as que
    -- chegaram depois (a leitura às novas). O teto é o da API (1000 linhas).
    'itens', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select s.* from public.shared_items s
        where s.sender_id <> auth.uid() and s.archived_at is null
          and (p_desde is null or s.created_at > p_desde)
        order by s.created_at desc
        limit 1000
      ) r
    ), '[]'::jsonb),
    -- Até onde cada conversa foi lida, nesta conta.
    'vistos', coalesce((
      select jsonb_agg(jsonb_build_object('conversation', c.conversation, 'last_read_at', c.last_read_at))
      from public.chat_reads c
      where c.user_id = auth.uid()
    ), '[]'::jsonb),
    -- A última mensagem de cada conversa, só quando se pede (a lista do Social).
    'resumos', case when p_resumos then coalesce((
      select jsonb_agg(to_jsonb(v)) from public.conversation_summaries() v
    ), '[]'::jsonb) end
  );
$$;

revoke all on function public.social_inbox(timestamptz, boolean) from public;
revoke all on function public.social_inbox(timestamptz, boolean) from anon;
grant execute on function public.social_inbox(timestamptz, boolean) to authenticated;

commit;

-- A API passa a ver a função nova sem esperar.
notify pgrst, 'reload schema';
