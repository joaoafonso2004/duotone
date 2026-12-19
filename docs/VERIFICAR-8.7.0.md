# Verificar a 8.7.0 (iPhone e Windows)

**Não é obrigatória.** As notas mantêm `Minimum version: 8.0.0` (iPhone) e `7.8.0` (Windows). Sem Rust nem Swift novos desde a 8.6.1. Antes de lançar: a suite inteira numa cópia dos ficheiros com CRLF. Nenhum "Report a problem" novo desde os dois de 17/12 (já corrigidos aqui).

**SQL por correr:** `supabase/artista-do-catalogo.sql` (a 19/12 ainda não estava: a coluna `track_catalog.artista_id` e a função `completar_artistas_do_catalogo` não existiam). Sem ele a app não parte: o ID do artista fica só no aparelho. Com ele, grava-se no catálogo e as linhas antigas completam-se aos poucos.

## As duas

1. **O artista pelo ID** (`d10350a1`): a "Goodbye To A Lover Again" (o outro Isak, de um amigo) abre a página desse Isak, com a foto e as músicas dele, e não a do Isak português da biblioteca. A "Calipo De Cerveja" continua a abrir a do português. Vale para a barra e o Now Playing, o menu de uma música, o About e o Discover.

## iPhone

1. **A pesquisa dos episódios** (`113b9dfb`): na página de um podcast, a lupa em cima à direita abre "Search episodes" presa em cima com o Cancel; o cabeçalho grande sai e ficam os filtros. O Cancel limpa e volta ao topo, a deslizar.
2. **O −15/+30** (`113b9dfb`): no leitor de um episódio, o número dentro do círculo da seta, sem tocar na ponta.
3. **Os números que rolam** (`d2c504f8`): com Ajustes › Ecrã e brilho › Tamanho do texto acima do normal, o tempo da A tua escuta ("≈ 213 h 7 min") e a contagem de uma playlist com os algarismos na mesma linha do resto do texto. Com o tamanho normal, igual a antes.

## Windows

1. **O 403 no 2.º bocado** (`23b520c5`): músicas novas seguidas sem pararem nem recomeçarem aos poucos segundos. No relatório de reprodução, um "stream link refused … renewed without stopping" no máximo uma vez por identidade, e não em quase todas as músicas.
2. **O coração** (`d2c504f8`): guardar uma música pelo coração da barra, passar à seguinte (por guardar): o coração da barra e o do Now Playing ficam vazios, e o menu diz "Add to Liked Songs". Ao contrário também: tirar uma, e a seguinte, guardada, mostra-se cheia.
3. **As contagens do PC** (`b74e1bee`): ao fim de várias músicas, as contagens do aparelho com todas elas, e não só a última; sem rajadas de `get_play_count_changes` no log do Supabase.
