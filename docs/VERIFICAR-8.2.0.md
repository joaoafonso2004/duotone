# Verificar a 8.2.0 (iPhone e Windows)

**Primeiro: correr o `supabase/podcasts.sql`** no SQL editor do Supabase (cria `podcast_seguidos` e `podcast_episodios`, com RLS). Sem ele, o Follow de um podcast falha e volta atrás, e a posição dos episódios fica só no aparelho.

**Não é obrigatória.** As notas mantêm `Minimum version: 8.0.0` no iPhone e `7.8.0` no Windows. Sem Swift novo (só um invólucro em JavaScript no `modules/duotone-audio`). No Windows há Rust novo (`desktop/src/podcasts.rs` e o `/audio/<id>` dos episódios em `audio.rs`), que só o CI compila; o `cargo test` passa (78).

A 8.1.0 não chegou a sair (as builds foram canceladas): a 8.2.0 leva-a. O iPhone vem da 8.0.2 e o Windows da 8.0.1. O que era da 8.1.0 verifica-se pelo `docs/VERIFICAR-8.1.0.md`.

Testes: `npm test` inteiro e a suite numa cópia dos ficheiros com CRLF (a do CI do Windows), as duas a passar.

## iPhone

1. **O arranque** (`32d88dfd`): uma música que não está no telemóvel começa em 1 a 2 s, sem esperar pelo ficheiro inteiro. Nos `app_events`: `primeira_nota` com `origem: 'stream'`.
2. **A dobragem** (`1e337594`): o "#2589 – Bobby Lee" do Joe Rogan (o vídeo) toca em inglês.
3. **As reproduções** (`d1904272`): "2.4M plays" ao lado do artista num álbum; o Newest de um artista com a data e as reproduções; o facto Plays no About.
4. **A pesquisa pela letra** (`7f6fe18f`): uma pergunta com um verso de 4 palavras ou mais mostra "From the lyrics" entre "In your library" e "More results", com o pedaço aceso. Por confirmar: que o YouTube Music encontra mesmo por um verso.
5. **Os podcasts** (`3cf1f80c`):
   - Search › Podcasts procura podcasts; a página do podcast tem o Follow, o episódio mais recente e os episódios.
   - Um episódio toca logo (o mp3 direto) e, ao voltar a ele, retoma onde ficou.
   - No leitor: a velocidade no lugar do shuffle, o −15 s e o +30 s no lugar do anterior e do seguinte; no mini leitor, o +30 s.
   - A Library › Podcasts com os seguidos, "N new episodes" e o Continue listening.
   - Depois do SQL: seguir no iPhone e ver o mesmo podcast seguido no PC.
6. **O menu de um episódio** (`50d82d72`): "About this episode", com a data, a duração, onde ficaste, o podcast e as notas; sem Liked Songs, playlist nem Radio. O nome do podcast no leitor abre a página dele.

## Windows

1. **Os podcasts**: os mesmos passos do iPhone. O episódio toca pela casca (sem o IFrame), e o About do Now Playing diz "This episode".
2. **A pesquisa pela letra**: a secção "From the lyrics" na Search, com a coluna Lyrics.
3. **As reproduções**: a coluna Plays na tabela de um álbum, o Newest e o About.
4. **A dobragem**: o mesmo episódio do Joe Rogan em inglês.
