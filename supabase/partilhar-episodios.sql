-- ============================================================
-- Mandar um episódio de podcast a um amigo ou a um grupo (13/12/2026). Corre-se à
-- mão no SQL Editor, DEPOIS do partilhar-presets.sql. Pode correr-se outra vez.
--
-- O relato: "When I click on the + next to the chat and try to send it it says
-- couldn't share this item". O envio passa pelo `shared_track_valid`, que só
-- aceitava músicas (`source` youtube ou spotify). Um episódio leva a mais o id do
-- podcast, o mp3 e o feed, para quem recebe o poder tocar. A política de envio não
-- muda: continua a perguntar ao `shared_track_valid`.
--
-- O security-hardening.sql e o group-chats.sql também definem o
-- `shared_track_valid`: se algum dia se correrem outra vez, corre-se este a seguir.
--
-- Sem este ficheiro a app manda o episódio só em texto (lib/episodioPartilhado.ts).
--
-- Marca: fn:shared_episode_valid (lib/migracoes.ts). Ensaiado no PGlite:
-- scripts/test-partilhar-episodios-sql.mjs.
-- ============================================================

-- 1) O que um episódio partilhado pode levar, com limites.
create or replace function public.shared_episode_valid(value jsonb)
returns boolean language sql immutable set search_path=public as $$
  select coalesce(
    jsonb_typeof(value)='object'
    and value->>'source'='podcast'
    and jsonb_typeof(value->'sourceId')='string' and value->>'sourceId' ~ '^[A-Za-z0-9_-]{11}$'
    and jsonb_typeof(value->'title')='string' and length(trim(value->>'title')) between 1 and 500
    and (not (value ? 'artist') or jsonb_typeof(value->'artist') in ('string','null'))
    and length(coalesce(value->>'artist',''))<=500
    and (not (value ? 'artworkUrl') or jsonb_typeof(value->'artworkUrl') in ('string','null'))
    and length(coalesce(value->>'artworkUrl',''))<=2048
    and jsonb_typeof(value->'podcastId')='string' and value->>'podcastId' ~ '^[0-9]{1,15}$'
    and jsonb_typeof(value->'url')='string' and value->>'url' ~* '^https?://' and length(value->>'url')<=2000
    and (not (value ? 'feed') or jsonb_typeof(value->'feed')='null'
      or (jsonb_typeof(value->'feed')='string' and value->>'feed' ~* '^https?://' and length(value->>'feed')<=2000))
    and length(value::text)<=9000,
  false);
$$;

-- 2) O de sempre, e agora também um episódio.
create or replace function public.shared_track_valid(value jsonb)
returns boolean language sql immutable set search_path=public as $$
  select coalesce(
    jsonb_typeof(value)='object'
    and jsonb_typeof(value->'source')='string' and value->>'source' in ('youtube','spotify')
    and jsonb_typeof(value->'sourceId')='string' and length(value->>'sourceId') between 1 and 300
    and jsonb_typeof(value->'title')='string' and length(trim(value->>'title')) between 1 and 500
    and (not (value ? 'artist') or jsonb_typeof(value->'artist') in ('string','null'))
    and length(coalesce(value->>'artist',''))<=500
    and (not (value ? 'artworkUrl') or jsonb_typeof(value->'artworkUrl') in ('string','null'))
    and length(coalesce(value->>'artworkUrl',''))<=2048,
  false) or public.shared_episode_valid(value);
$$;
