# Verificar a 7.10.1 (só Windows)

**A mínima fica 7.8.0.** O iPhone fica na 7.10.0: o `99e3d959` (a capa da seguinte na Live Activity) é Swift e espera pela próxima build do iPhone.

Há Rust novo na casca: `desktop/src/audio.rs` (`42c6a21e`).

- `42c6a21e`: as músicas novas começam mais cedo. O motor entrega o 1.º bocado (256 KB) ao `<audio>` à medida que chega, em vez de esperar por ele inteiro. Um clique numa música com o adiantado do rato parado ainda a chegar segue esse em vez de pedir os mesmos 256 KB outra vez (espera até 3 s por mais bytes; se ele parar, o resto vai à rede).
- `67880327`: a pega das barras do volume e da música no centro da barra (estava meio píxel acima).

## Windows

1. **O arranque**: tocar músicas que nunca se tocaram (pesquisa, Radio, uma playlist pouco ouvida). As que demoravam 1 a 2 s a começar devem começar mais cedo. No log da casca (`%LOCALAPPDATA%\<identificador>\logs\duotone.log`), as linhas "áudio: 1.º bocado de N KB: cabeçalhos aos X ms, 1.º byte aos Y ms, inteiro aos Z ms" dizem onde ficou o tempo; o que sobrar é a espera pelos cabeçalhos do servidor do YouTube, que a app não controla.
2. **O rato parado**: parar o rato numa música da Home e clicar logo a seguir. No log aparece "1.º bocado adiantado ainda a chegar (… KB já cá): segue-se esse" ou "1.º bocado de … KB da memória (adiantado)", e não dois pedidos ao mesmo bocado.
3. **A seguinte**: a passagem automática para a música seguinte e o crossfade continuam sem corte.
4. **As barras**: a pega do volume e a da música ficam centradas na barra, também a risca do refrão.

Testes: typecheck e a suite inteira (435) numa cópia dos ficheiros com CRLF, no `8982e36e`; na casca, `cargo clippy --all-targets --features producao -- -D warnings` sem avisos e `cargo test --features producao` (69, um ignorado), com os quatro testes novos do motor (o 1.º bocado sai antes de chegar inteiro, contra um servidor local lento; o clique segue o adiantado a chegar; o adiantado parado desiste aos 3 s; os adiantados servem uma vez). Nada ouvido na app instalada nem contra o YouTube.
