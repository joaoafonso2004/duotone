# Verificar a 8.8.0 (iPhone e Windows)

**Não é obrigatória.** As notas mantêm `Minimum version: 8.0.0` (iPhone) e `7.8.0` (Windows). Rust novo no Windows (o comando `yt_canal`, a foto do canal); sem Swift novo. Antes de lançar: a suite inteira numa cópia dos ficheiros com CRLF, e o clippy, o `cargo test` e o `test-ponte-tauri` da casca. Nenhum "Report a problem" novo desde os dois de 17/12 (já corrigidos na 8.7.0).

**SQL por correr:** `supabase/artista-do-catalogo.sql` (a 19/12 ainda não estava: a coluna `track_catalog.artista_id` e a função `completar_artistas_do_catalogo` não existem). Sem ele a app não parte: o ID do artista fica só no aparelho.

## As duas

1. **A foto do canal oficial** (`11b71b69`): a página do Isak mostra a foto do canal dele (o círculo), e não a capa do "HOE HOE HOE". Um artista com foto no catálogo continua com essa. No relatório de reprodução, no máximo um pedido "canal" por artista sem foto, e nenhum na segunda vez (fica 30 dias no aparelho).

2. **As abas da Library e da Home** (`1409f609`, `1f70ac63`; o João não gostava das pílulas e escolheu a A · Abas em texto de `docs/library-fichas-maquete.html`): Playlists · Artists · Albums · Podcasts e All · Your 2026 · Mixes · New em palavras, com a risca branca por baixo da escolhida, que desliza para a seguinte (no iPhone também ao trocar de secção na Library; no PC de uma página da Library para a outra). Tocar na escolhida da Home volta ao All. O "Your 2026" (na época) abre a story e vai nas cores dela, sem nunca ficar escolhido. No iPhone, com o Reduce Motion, a risca muda sem andar; a fila rola para o lado quando não cabe.

## iPhone

1. **A barra de scroll** (`67d986c8`): nas Liked Songs, segurar e arrastar a barra do lado direito já não acende a música por baixo, nem abre o menu, nem a toca. O "…" de cada linha continua a abrir o menu inteiro. Agarrar a barra mais para dentro (além de 14 pt da borda) ainda pode cair na linha.
2. **O About sem foto** (`11b71b69`): o About this song de um artista sem foto mostra a capa da música (como no PC), e não a silhueta. Depois de abrir a página do Isak uma vez, a grelha, a Home e o About mostram a foto do canal.

## Windows

1. **A Seda no fundo da Home** (`dc8e008c`): a fita de metal acetinado com as cores do que toca, sem manchas brancas. A tocar, uma onda atravessa-a a cada bombo, a crescer e a morrer devagar (nada pisca, nada salta). Em pausa não nasce nenhuma; com "Home background: Still" fica parada e sem ondas. O rato perto da seda torce-a. Ver também o peso (o shader a 60 fps com música, a 3/4 da resolução) e a janela inteira ("Now Playing colour: Whole window").
2. **A foto do canal** (`11b71b69`): no topo da página do Isak, a foto do canal. A grelha dos Artists fica como estava.
