# Verificar a 8.6.1 (iPhone e Windows)

**Não é obrigatória.** As notas mantêm `Minimum version: 8.0.0` (iPhone) e `7.8.0` (Windows). Sem Rust, sem Swift e sem SQL novos desde a 8.6.0. Antes de lançar: a suite inteira numa cópia dos ficheiros com CRLF.

## As duas

1. **O Smart Shuffle com a fila vazia** (`85babfb4`): com o Smart Shuffle ligado e o Radio desligado, tocar uma música sozinha (da pesquisa, da Home ou do Discover). Ao fim de uns 2 s, o Up next tem sugestões, em vez de "Queue is empty". Uma lista comprida, ou o shuffle normal, não muda nada.
2. **A foto do canal antes da capa** (`0d3c5503`): o Isak (o da "Calipo De Cerveja") com a foto dele na página do artista, e não a capa de uma música. No iPhone fica também na grelha dos Artists e na Home; no PC a grelha continua com a capa. Um artista com foto no catálogo fica igual.

## Windows (desde a 8.6.0)

1. **A margem da Library** (`56fbfbde`): nos Artists, as abas "All · Favourites" alinhadas com o título, as fichas e a pesquisa. Nos Albums, a grelha alinhada e a rolar com muitos álbuns.
2. **Sem a sombra cortada** (`83f80ca8`): o título do topo da Home (o Palco) e o do layout Cinema do Now Playing, com um título comprido como "Wild Ones (feat. Sia)", sem o retângulo escuro à volta.
