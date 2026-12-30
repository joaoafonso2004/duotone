-- ===========================================================================
-- FECHAR PORTAS (30/12, a auditoria): três acertos de segurança num ficheiro só.
--
-- POR CORRER À MÃO, depois do 20261103040216_eq_do_jam.sql e do playlists-colaborativas.sql.
-- Corre inteiro ou não corre nada, e pode correr-se outra vez.
--
-- 1. As playlists. A base tinha duas políticas feitas à mão no painel ("leitura
--    autenticada para todos", `using (true)`) que nenhum ficheiro daqui criou: qualquer
--    conta lia as playlists de toda a gente, por fora da app. Saem. Quem pode ler
--    continua a poder, pelas políticas certas: o dono, quem colabora, os amigos (as que
--    estão no perfil) e quem as recebeu numa mensagem.
-- 2. As passagens do AutoMix numa Jam passam a ter um canal privado,
--    `jampassa:<sala>:<dono>`: só o dono transmite, e só quem está na sala ouve. Iam pelo
--    canal aberto da sala. Sem isto as Jams tocam na mesma, mas sem as transições.
-- 3. As funções antigas com a permissão do dono da base levam o `search_path` fixo, e
--    deixam de se poder chamar sem conta.
--
-- Marca: pol:realtime.messages:jam: transmitir a passagem (a última coisa a criar-se).
-- Ensaiado no PGlite: scripts/test-fechar-portas-sql.mjs.
-- ===========================================================================
begin;

do $$ begin
  if to_regprocedure('public.colaboro_na_playlist(uuid)') is null then
    raise exception 'Corre primeiro o supabase/playlists-colaborativas.sql';
  end if;
end $$;

drop policy if exists "playlists: leitura autenticada para todos" on public.playlists;
drop policy if exists "playlist_tracks: leitura autenticada para todos" on public.playlist_tracks;

-- Uma política aberta com outro nome fazia o mesmo buraco: pára aqui, e diz qual é.
do $$
declare aberta text;
begin
  select tablename || ' / ' || policyname into aberta from pg_policies
    where schemaname = 'public' and tablename in ('playlists', 'playlist_tracks')
      and permissive = 'PERMISSIVE' and cmd in ('SELECT', 'ALL') and btrim(qual, '() ') = 'true' limit 1;
  if aberta is not null then raise exception 'Ainda há uma política aberta: %', aberta; end if;
end $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as assinatura from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.proname in ('delete_user_account', 'get_flow_mix',
      'get_forgotten_favorites', 'get_heavy_rotation', 'get_profile_play_stats', 'get_profile_recently_played')
  loop
    execute format('alter function %s set search_path = public', f.assinatura);
    execute format('revoke all on function %s from public, anon', f.assinatura);
    execute format('grant execute on function %s to authenticated', f.assinatura);
  end loop;
end $$;

-- O dono vai no nome do canal: quando a sala muda de dono, o canal do anterior deixa de servir.
create or replace function public.canal_da_passagem(p_topico text, p_so_o_dono boolean)
returns boolean language sql stable security definer set search_path = public as $$
  select case when p_topico ~* '^jampassa:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then exists (select 1 from public.listening_sessions s
      where s.id = split_part(p_topico, ':', 2)::uuid and s.host_id = split_part(p_topico, ':', 3)::uuid
        and s.ended_at is null
        and (s.host_id = auth.uid() or (not p_so_o_dono and public.e_membro_da_sessao(s.id))))
    else false end;
$$;
revoke all on function public.canal_da_passagem(text, boolean) from public, anon;
grant execute on function public.canal_da_passagem(text, boolean) to authenticated;

drop policy if exists "jam: ouvir a passagem" on realtime.messages;
create policy "jam: ouvir a passagem" on realtime.messages for select to authenticated using (
  topic = (select realtime.topic()) and extension in ('broadcast', 'presence')
  and public.canal_da_passagem((select realtime.topic()), false)
);
-- Quem ouve só diz que está cá (`presence`): é assim que o dono sabe que alguém entrou.
drop policy if exists "jam: transmitir a passagem" on realtime.messages;
create policy "jam: transmitir a passagem" on realtime.messages for insert to authenticated with check (
  topic = (select realtime.topic()) and extension in ('broadcast', 'presence')
  and public.canal_da_passagem((select realtime.topic()), extension = 'broadcast')
);

notify pgrst, 'reload schema';
commit;

-- Para confirmar (tem de dar 0):
--   select count(*) from pg_policies where tablename in ('playlists', 'playlist_tracks') and qual = 'true';
