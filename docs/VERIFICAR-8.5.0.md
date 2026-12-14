# Verificar a 8.5.0 (iPhone e Windows)

**Não é obrigatória.** As notas mantêm `Minimum version: 8.0.0` (iPhone) e `7.8.0` (Windows). Sem Swift nem Rust novos. O `supabase/partilhar-episodios.sql` já está corrido (confirmado a 14/12).

Testes: `npm test` inteiro (459 testes) e a suite numa cópia dos ficheiros com CRLF (a do CI do Windows), as duas a passar à primeira.

## iPhone (desde a 8.4.0)

1. **Os episódios tocam** (`53644fa5`): abrir um podcast e tocar um episódio. Começa a soar, em vez de ficar em 0:00. É o primeiro a ver: a correção de 10/12, na 8.4.0, estava errada.
2. **O ecrã bloqueado** (`53644fa5`): com um episódio, os botões saltam para trás e para a frente, em vez de anterior e seguinte. Com uma música voltam os de sempre.
3. **Onde ficou** (`ccec5382`): pausar a meio, fechar a app e voltar: retoma. Trocar de episódio antes de o som arrancar não apaga o sítio do outro. Pôr um episódio na fila e chegar a vez dele: retoma onde ia.
4. **A página de um podcast** (`ccec5382`): o último episódio no cartão com a cor dele e o Resume com o que falta; os outros em linhas, com o anel à volta do play. Filtros All, Unplayed e In progress. Segurar numa linha abre o menu. O Share abre a folha do sistema com a ligação.
5. **O leitor de um episódio** (`2b223b2c`): Share no lugar do coração, e Notes no do Lyrics (para quem tem o Lyrics em baixo). O mini leitor sem coração, e dois toques na capa não fazem nada. Com uma música fica tudo como estava.
6. **Mandar um episódio a um amigo** (`53644fa5`): chega à conversa como episódio e toca do outro lado. Numa app antiga chega só o texto. A folha diz "EPISODE" e não mostra "Listen together".
7. **A pesquisa normal** (`4eb98152`): com um podcast seguido ou um episódio ouvido, escrever "joe rogan" ou "andrew huberman" mostra o cartão do podcast por baixo do artista. Com "drake" ou "hello" não aparece nenhum. Numa conta sem podcasts não aparece nunca.
8. **A aba New do Discover** (`d0470f93`): não aparece um single já guardado.

## Windows (desde a 8.4.1)

1. **A página de um podcast** (`ccec5382`): como no iPhone, e também a pesquisa nos episódios, os meses por cima das linhas e o menu no botão direito. O Share copia a ligação. Com a janela estreita, a data passa para baixo do título.
2. **Onde ficou** (`ccec5382`): pausar, trocar e a fila, como no iPhone.
3. **Os botões de saltar** (`53644fa5`): com o 15 e o 30 escritos, e os tempos com horas.
4. **Mandar um episódio a um amigo** (`53644fa5`) e **a pesquisa normal** (`4eb98152`): como no iPhone.
