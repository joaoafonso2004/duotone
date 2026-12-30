# Cópia de segurança da base

O plano grátis do Supabase não faz cópias. `npm run copia` faz uma, neste PC.

## Uma vez

1. No Supabase: **Connect › Session pooler**. Copia o endereço (começa por `postgresql://`) e troca o `[YOUR-PASSWORD]` pela palavra-passe da base.
2. Guarda-o em `C:\Users\<tu>\.duotone\base.txt`. Só essa linha. Não o ponhas na pasta do projeto: o repositório é público.
3. O Docker Desktop tem de estar aberto (ou o PostgreSQL 17 instalado).

## Fazer uma cópia

```powershell
npm run copia
```

Fica em `Documentos\Duotone-copias`, e guardam-se as últimas 8. Uma por semana chega (60 a 80 MB cada). As fotografias e as capas próprias não vão na cópia.

Uma cópia tem emails e bibliotecas de toda a gente: não a mandes a ninguém nem a ponhas no GitHub.

## Repor

Nunca por cima da base que está a funcionar. Primeiro para uma base nova (um projeto Supabase novo, ou o Docker), e dali tira-se o que falta.

Ver o que há numa cópia:

```powershell
docker run --rm -v "$HOME\Documents\Duotone-copias:/copias" postgres:17-alpine pg_restore --list /copias/NOME.dump
```

Tirar só uma tabela para um ficheiro de texto, para escolher as linhas que faltam:

```powershell
docker run --rm -v "$HOME\Documents\Duotone-copias:/copias" postgres:17-alpine pg_restore --data-only --table=playlists --file=/copias/playlists.sql /copias/NOME.dump
```
