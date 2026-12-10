# Verificar a 8.2.2 (só Windows)

A 8.2.0 e a 8.2.1 do Windows não saíram: as duas builds pararam no `cargo clippy --release --all-targets --features producao -- -D warnings` do CI (o Rust 1.97), num `map_or(true, …)` do `desktop/src/discord.rs` e no tipo do `EPISODIOS` do `desktop/src/podcasts.rs` (`cd6c5517`). A 8.2.2 é o mesmo código da 8.2.1 do iPhone com essas duas correções, e leva tudo o que era da 8.2.0 e da 8.2.1. Quem usa o PC vem da 8.0.1. O iPhone fica na 8.2.1 (não há `ios-v8.2.2`).

**Não é obrigatória.** As notas mantêm `Minimum version: 7.8.0`. Sem SQL (o `supabase/podcasts.sql` já foi corrido pelo João a 10/12).

Testes: a suite inteira e a cópia com CRLF passaram na 8.2.1 (452), com o mesmo JavaScript; na 8.2.2, `test-versao-coerente`, o typecheck e, no Rust, o clippy, o `cargo test` (78) e o `test-ponte-tauri` com as flags do CI.

## Windows

1. **A atualização**: a app da 8.0.1 atualiza-se sozinha para a 8.2.2.
2. **Os passos Windows da 8.2.0** (`docs/VERIFICAR-8.2.0.md`): os podcasts (o episódio toca pela casca, e o About diz "This episode"), a pesquisa pela letra, as reproduções e a dobragem.
3. **Os passos Windows da 8.2.1** (`docs/VERIFICAR-8.2.1.md`): o podcast grande (o Joe Rogan carrega sem prender), o Discover calado com uma música a tocar, e o New to you e o Discover diferentes ao reabrir.
4. **O Discord**: com o Discord aberto, o perfil mostra o que estás a ouvir, e muda ao trocar de música.
