# Verificar a 9.3.2 (iPhone e Windows)

Não é obrigatória: a mínima continua a ser a 9.3.1, com o prazo que ela já tinha (25/12, ~10:20). Sem Swift nem Rust novos. O `supabase/jam-nao-para.sql` está por correr: sem ele a Jam fica como estava quando a app do anfitrião morre, e as escolhidas não passam à frente das automáticas.

1. **Smart shuffle** numa playlist grande: há sempre 3 a 6 sugestões no Up next, também passadas dez músicas. Saltar uma cedo tira esse artista do que aí vem.
2. Desligar o Smart shuffle: as sugestões por tocar saem da fila, e o shuffle normal só toca músicas da playlist.
3. **Radio**: ligá-lo e saltar várias músicas seguidas. A fila volta a encher-se e a música não para.
4. **Autoplay**: deixar chegar ao fim de uma playlist curta. Continua com parecidas.
5. **Jam** a dois: a fila enche-se antes de acabar, e fechar uma das apps não acaba a sala.
6. **Listen along**: o amigo muda de música e de rede, e quem segue continua.
7. **iPhone, sem rede**: abrir a app em modo de avião e ligar a rede. A Home, a Daily mix e a pesquisa enchem-se sozinhas.
8. **iPhone, Wi-Fi**: com o "Download Liked Songs" ligado, os que faltam começam ao abrir.
9. **iPhone**: abrir o leitor. Os botões do topo já sobem em vidro, sem trocar no fim.
