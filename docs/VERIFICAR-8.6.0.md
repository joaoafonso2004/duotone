# Verificar a 8.6.0 (iPhone e Windows)

**Não é obrigatória.** As notas mantêm `Minimum version: 8.0.0` (iPhone) e `7.8.0` (Windows). Com Rust mexido (`rede.rs`), sem Swift novo e sem SQL novo. Antes de lançar: `npm test` inteiro, a suite numa cópia dos ficheiros com CRLF, e o clippy, o `cargo test` e o `test-ponte-tauri.mjs` como no CI.

## As duas

1. **O fim do Your 2026** (`e561b66c`): a última página é o cartão novo (a foto do n.º 1 a preto e branco, Top artists e Top songs, os minutos e o género) e mexe-se 8 s antes de parar.
   - iPhone: "Share image" abre a folha de partilha com a imagem de 1080 × 1920; "Share video" grava 8 s e abre a folha com o mp4. Se o vídeo não aparecer, o WKWebView não grava: fica só o "Share".
   - Windows: "Save image" e "Save video" descarregam o ficheiro, com o aviso "Image saved" / "Video saved".
   - Os títulos e os artistas das músicas saem limpos (sem "[Official Video]" nem "Artista - Título").
2. **Os Top artists do Your 2026** (`caf79797`): o n.º 1 tem a barra maior, e os números são "plays".
3. **As fotos dos artistas** (`ec913eb3`): o KoRn (e a Eve, os bôa, o Isak, os Release) com a foto certa no PC e no iPhone, nos Artists, na página do artista e no Your 2026. Um artista sem prova fica com a capa, não com a foto de outro.
4. **O Continue listening dos podcasts** (`97e1d22d`): no PC, o botão direito e o "…" num episódio a meio; no iPhone, segurar. "Go to podcast" abre a página; "Remove from Continue listening" tira-o (volta ao início, sem "Played") com o aviso e o Undo, que o põe onde estava. O que está a tocar só tem o "Go to podcast".
5. **As estatísticas** (`007886db`): ao abrir a versão nova, o histórico de escutas relê-se uma vez; as do João começam a 15/10.

## Windows (desde a 8.5.1)

1. **Abrir o Your 2026** (`a9e190c2`): o escuro tapa o ecrã e fica só o cartão, sem a Home a aparecer por trás; ao fechar, o mesmo ao contrário.
2. **A capa do topo da Home** (`2f277b1d`): parada com o rato.
3. **O play da barra** (`9e651ea4`): o símbolo mais pequeno (12 px), com as arestas nítidas, em play e em pausa.
4. **Os ícones** (`ce6997bb`): o traço mais grosso, sem os degraus, na lateral, nos botões e nos menus. Os da barra do leitor (shuffle, repeat, volume) iguais.
5. **O artista na barra do leitor** (`90879010`): clicar no nome abre a página dele (dois artistas, dois links), com o realce ao passar o rato; clicar no resto da linha continua a abrir o Now Playing. Num episódio, o autor é texto.
6. **A ficha Podcasts da Library** (`97e1d22d`): alinhada com o título e a rolar com muitos podcasts.
