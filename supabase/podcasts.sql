-- ============================================================
-- Os podcasts (9/12/2026). Corre-se à mão no SQL Editor.
--
-- Feedback de utilizadores ("adding podcast profiles and podcasts"), a A de
-- docs/feedback-9-12-maquete.html, escolhida pelo João: os podcasts de sempre,
-- pela lista pública do Apple Podcasts e pelo feed RSS de cada um. O áudio vem
-- de quem o publica; aqui guarda-se só o que tem de passar do iPhone para o PC:
--
-- * podcast_seguidos: os podcasts que se seguem (a ficha Podcasts da Library),
--   com o que a lista mostra sem ir a lado nenhum, o feed e quando se abriu a
--   página dele pela última vez (os "new episodes" contam-se a partir daí).
--   ~400 bytes cada, 500 no máximo por conta.
-- * podcast_episodios: onde ficou cada episódio começado (o "43 min left", o
--   "Played" e o Continue listening), com o mp3 e o título para o Continue
--   listening tocar sem ler o feed. ~500 bytes cada; ficam os 2000 mais
--   recentes por conta (um trigger apaga o mais antigo em vez de recusar: uma
--   posição que não se guarda não pode partir a reprodução).
--
-- Escrita: seguir e deixar de seguir, abrir a página de um podcast com
-- episódios novos, e a posição de um episódio a tocar (no máximo uma por
-- minuto, e ao pausar ou trocar). Leitura: as duas tabelas uma vez por
-- arranque, com conta.
--
-- Marca: tab:podcast_episodios (lib/migracoes.ts).
-- ============================================================

create table if not exists public.podcast_seguidos (
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  podcast_id text not null check (podcast_id ~ '^[0-9]{1,15}$'),
  titulo     text not null check (char_length(titulo) between 1 and 300),
  autor      text check (autor is null or char_length(autor) <= 300),
  capa       text check (capa is null or char_length(capa) <= 1000),
  feed_url   text not null check (char_length(feed_url) between 8 and 2000),
  visto_em   timestamptz not null default now(),
  seguido_em timestamptz not null default now(),
  primary key (user_id, podcast_id)
);

create table if not exists public.podcast_episodios (
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  episodio_id    text not null check (episodio_id ~ '^[A-Za-z0-9_-]{11}$'),
  podcast_id     text not null check (podcast_id ~ '^[0-9]{1,15}$'),
  podcast_titulo text check (podcast_titulo is null or char_length(podcast_titulo) <= 300),
  titulo         text not null check (char_length(titulo) between 1 and 500),
  url            text not null check (char_length(url) between 8 and 2000),
  capa           text check (capa is null or char_length(capa) <= 1000),
  publicado      timestamptz,
  duracao_s      integer check (duracao_s is null or duracao_s between 0 and 86400),
  posicao_s      integer not null default 0 check (posicao_s between 0 and 86400),
  acabado        boolean not null default false,
  atualizado_em  timestamptz not null default now(),
  primary key (user_id, episodio_id)
);

-- O Continue listening e a leitura do arranque: os mais recentes primeiro.
create index if not exists podcast_episodios_recentes_idx on public.podcast_episodios (user_id, atualizado_em desc);

alter table public.podcast_seguidos enable row level security;
alter table public.podcast_episodios enable row level security;
revoke all on public.podcast_seguidos from anon;
revoke all on public.podcast_episodios from anon;
grant select, insert, update, delete on public.podcast_seguidos to authenticated;
grant select, insert, update, delete on public.podcast_episodios to authenticated;

drop policy if exists "podcast_seguidos: ler os próprios" on public.podcast_seguidos;
create policy "podcast_seguidos: ler os próprios" on public.podcast_seguidos
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "podcast_seguidos: seguir" on public.podcast_seguidos;
create policy "podcast_seguidos: seguir" on public.podcast_seguidos
  for insert to authenticated with check ((select auth.uid()) = user_id);
-- O upsert (seguir outra vez) e o visto_em passam por UPDATE: sem esta política davam 0 linhas, sem erro.
drop policy if exists "podcast_seguidos: atualizar os próprios" on public.podcast_seguidos;
create policy "podcast_seguidos: atualizar os próprios" on public.podcast_seguidos
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "podcast_seguidos: deixar de seguir" on public.podcast_seguidos;
create policy "podcast_seguidos: deixar de seguir" on public.podcast_seguidos
  for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "podcast_episodios: ler os próprios" on public.podcast_episodios;
create policy "podcast_episodios: ler os próprios" on public.podcast_episodios
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "podcast_episodios: guardar os próprios" on public.podcast_episodios;
create policy "podcast_episodios: guardar os próprios" on public.podcast_episodios
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "podcast_episodios: atualizar os próprios" on public.podcast_episodios;
create policy "podcast_episodios: atualizar os próprios" on public.podcast_episodios
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "podcast_episodios: tirar os próprios" on public.podcast_episodios;
create policy "podcast_episodios: tirar os próprios" on public.podcast_episodios
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Os tetos. Contam pelo índice da chave (user_id à cabeça): baratos.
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

drop trigger if exists podcast_seguidos_teto on public.podcast_seguidos;
create trigger podcast_seguidos_teto before insert on public.podcast_seguidos
  for each row execute function public.podcast_seguidos_teto();

-- Nos episódios, o mais antigo sai para entrar o novo.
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

drop trigger if exists podcast_episodios_teto on public.podcast_episodios;
create trigger podcast_episodios_teto before insert on public.podcast_episodios
  for each row execute function public.podcast_episodios_teto();

notify pgrst, 'reload schema';
