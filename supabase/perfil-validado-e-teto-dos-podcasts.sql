-- ===========================================================================
-- O PERFIL VALIDADO E O TETO DOS PODCASTS (1/1/2027, a auditoria).
--
-- POR CORRER À MÃO, uma vez, no SQL Editor. Repetível. Não apaga nada.
--
-- 1) save_profile_appearance: voltam o nome de 2 a 40 letras e a fotografia ter de
--    ser da própria conta, que o username-fixo-e-ordem-das-conversas.sql tirou.
-- 2) Os tetos dos podcasts deixam de contar quem já lá está.
-- As mesmas funções ficaram nos ficheiros de origem, para correr esses outra vez
-- não desfazer isto.
-- ===========================================================================

begin;

create or replace function public.save_profile_appearance(p_value jsonb, p_version bigint, p_name text)
returns void language plpgsql security definer set search_path=public as $$
declare
  uid uuid:=auth.uid(); atual public.profile_appearance;
  avatar text:=nullif(p_value->>'avatar_path',''); capa text:=nullif(p_value->>'cover_path','');
  novo text; actual_username text;
begin
  if uid is null then raise exception 'Sessão necessária'; end if;
  select * into atual from public.profile_appearance where user_id=uid for update;
  if atual.version is not null and atual.version<>p_version then
    raise exception 'O perfil foi alterado noutro dispositivo' using errcode='40001';
  end if;
  -- As validações do profile-media.sql, que esta redefinição tinha perdido (1/1). Só no que
  -- MUDA: uma conta antiga com um nome fora da medida continua a poder editar o resto.
  if trim(coalesce(p_name,'')) is distinct from (select trim(name) from public.profiles where id=uid)
    and length(trim(coalesce(p_name,''))) not between 2 and 40 then
    raise exception 'O nome deve ter entre 2 e 40 caracteres';
  end if;
  if avatar is not null and avatar is distinct from atual.avatar_path and (split_part(avatar,'/',1)<>uid::text
    or not exists(select 1 from storage.objects where bucket_id='profile-avatars' and name=avatar)) then raise exception 'Fotografia inválida'; end if;
  if capa is not null and capa is distinct from atual.cover_path and (split_part(capa,'/',1)<>uid::text
    or not exists(select 1 from storage.objects where bucket_id='profile-covers' and name=capa)) then raise exception 'Capa inválida'; end if;

  insert into public.profile_appearance(user_id,avatar_path,legacy_avatar_url,cover_path,cover_position,emoji,gradient_index,bio,accent,version)
  values(uid,avatar,nullif(p_value->>'legacy_avatar_url',''),capa,coalesce((p_value->>'cover_position')::real,0.5),
    coalesce(nullif(p_value->>'emoji',''),'🎧'),coalesce((p_value->>'gradient_index')::int,0),
    coalesce(p_value->>'bio',''),coalesce(p_value->>'accent','#A78BFA'),coalesce(atual.version,0)+1)
  on conflict(user_id) do update set avatar_path=excluded.avatar_path,legacy_avatar_url=excluded.legacy_avatar_url,
    cover_path=excluded.cover_path,cover_position=excluded.cover_position,emoji=excluded.emoji,
    gradient_index=excluded.gradient_index,bio=excluded.bio,accent=excluded.accent,version=excluded.version,updated_at=now();

  if p_value ? 'username' then
    novo:=lower(trim(p_value->>'username'));
    select lower(username) into actual_username from public.profiles where id=uid;
    if actual_username is not null and novo<>actual_username then
      raise exception 'O username não pode ser alterado';
    end if;
    if actual_username is null then
      if novo !~ '^[a-z0-9_]{3,30}$' then raise exception 'O username precisa de 3–30 letras, números ou underscores'; end if;
      if exists(select 1 from public.profiles where lower(username)=novo and id<>uid) then raise exception 'Este username já está em uso'; end if;
      update public.profiles set username=novo where id=uid;
    end if;
  end if;

  update public.profiles set name=trim(p_name) where id=uid;
end; $$;
revoke all on function public.save_profile_appearance(jsonb,bigint,text) from public;
grant execute on function public.save_profile_appearance(jsonb,bigint,text) to authenticated;

create or replace function public.podcast_seguidos_teto()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Seguir outra vez um que já se segue é um UPDATE: não conta para o teto (1/1).
  if exists (select 1 from public.podcast_seguidos where user_id = new.user_id and podcast_id = new.podcast_id) then
    return new;
  end if;
  if (select count(*) from public.podcast_seguidos where user_id = new.user_id) >= 500 then
    raise exception 'You can follow up to 500 podcasts. Unfollow some to follow more.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function public.podcast_episodios_teto()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Um episódio que já existe só muda a posição (1/1): o BEFORE INSERT corre também no
  -- upsert, e com a conta cheia cada gravação apagava o mais antigo sem entrar nenhum.
  if exists (select 1 from public.podcast_episodios where user_id = new.user_id and episodio_id = new.episodio_id) then
    return new;
  end if;
  if (select count(*) from public.podcast_episodios where user_id = new.user_id) >= 2000 then
    delete from public.podcast_episodios
     where user_id = new.user_id
       and episodio_id = (select episodio_id from public.podcast_episodios
                           where user_id = new.user_id order by atualizado_em asc limit 1);
  end if;
  return new;
end;
$$;

commit;
