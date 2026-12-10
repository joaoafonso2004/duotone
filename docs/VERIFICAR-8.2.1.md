# Verificar a 8.2.1 (iPhone e Windows)

As correções de 10/12, depois da 8.2.0 (`9ede9680`). Maquete do que ver: `docs/feedback-10-12-maquete.html`.

**O Windows vem da 8.0.1.** A build da 8.2.0 do Windows (e a primeira da 8.2.1) parou no `cargo clippy -D warnings` do CI: um `map_or(true, …)` no `desktop/src/discord.rs` e o tipo do `EPISODIOS` no `desktop/src/podcasts.rs`. A 8.2.1 do Windows leva a 8.2.0: verificar também a secção Windows do `docs/VERIFICAR-8.2.0.md`. O iPhone saiu bem.

**Não é obrigatória.** As notas mantêm `Minimum version: 8.0.0` no iPhone e `7.8.0` no Windows. Sem SQL nem Swift novos; no Rust, só as duas correções do clippy (o `supabase/podcasts.sql` já foi corrido pelo João a 10/12).

Testes: `npm test` inteiro e a suite numa cópia dos ficheiros com CRLF (a do CI do Windows), as duas a passar.

## iPhone

1. **O podcast grande**: abrir o Joe Rogan Experience. Os episódios aparecem em 1 a 3 s (os 300 mais recentes), e tudo responde aos toques enquanto carregam.
2. **O Discover com música**: dar Play song numa carta e deslizar. Só se ouve a música; tocar numa capa ouve o refrão por cima. Pausar a música e deslizar: o feed volta a tocar sozinho.
3. **Reabrir a app**: ver umas cartas no Discover, fechar a app (deslizar para cima no seletor) e abrir outra vez. O New to you tem outro lote, sem trocar à vista, e o Discover começa noutras cartas.
4. **A Home**: com um amigo a ouvir, a linha dele fica a 20 pt do New to you.

## Windows

1. **O podcast grande**: o mesmo do iPhone.
2. **O Discover com música**: o mesmo do iPhone, com a roda do rato.
3. **Reabrir a app**: fechar a app (não só minimizar) e abrir. O New to you e o Discover mudaram.
