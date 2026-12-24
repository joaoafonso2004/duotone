-- ===========================================================================
-- UMA JAM EM QUE NINGUÉM ENTROU DEIXA DE APARECER AOS AMIGOS (24/12).
--
-- POR CORRER À MÃO, depois do fechar-jams-abandonadas.sql. Sem isto nada parte:
-- a Jam aparece aos amigos enquanto o anfitrião a tiver aberta.
--
-- Porque existe: um amigo abriu uma Jam sem querer e continuou a ouvir música.
-- Cada música nova é um sinal, por isso ela nunca era "abandonada", e o cartão
-- ficou horas no Social de toda a gente. Trinta minutos sozinho já não é estar
-- à espera de alguém.
--
-- Não a FECHA: o anfitrião está a ouvir por ela, e fechá-la aqui podia calar a
-- música dele. A app nova sai dela sozinha; o convite na conversa continua a
-- servir para entrar.
-- ===========================================================================

create or replace function public.jam_sem_ninguem(s public.listening_sessions)
returns boolean
language sql stable security definer set search_path = public as $$
  select s.created_at < clock_timestamp() - interval '30 minutes'
    and not exists (
      select 1 from public.listening_members m
      where m.session_id = s.id and m.user_id <> s.host_id
    );
$$;

revoke all on function public.jam_sem_ninguem(public.listening_sessions) from public, anon, authenticated;

-- A do fechar-jams-abandonadas.sql, com mais esta condição.
create or replace function public.sessoes_dos_amigos()
returns table(amigo uuid, sessao uuid)
language sql stable security definer set search_path = public as $$
  select s.host_id, s.id
  from public.listening_sessions s
  where s.ended_at is null
    and not public.jam_abandonada(s)
    and not public.jam_sem_ninguem(s)
    and s.host_id <> auth.uid()
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and f.user_id_1 = least(auth.uid(), s.host_id)
        and f.user_id_2 = greatest(auth.uid(), s.host_id)
    )
  order by s.host_id, s.created_at desc;
$$;

revoke all on function public.sessoes_dos_amigos() from public;
grant execute on function public.sessoes_dos_amigos() to authenticated;
