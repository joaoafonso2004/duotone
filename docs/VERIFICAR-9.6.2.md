# Verificar a 9.6.2 (iPhone e Windows)

Não é obrigatória (a mínima fica na 9.4.1 no iPhone e na 9.4.2 no Windows). Sem Swift e sem Rust novos. O `supabase/limpeza-e-alarme-da-base.sql` corre-se à mão; a app não depende dele.

1. **A lupa de uma playlist (os dois)**: procurar uma música que só dê um resultado e tocá-la. O Up next mostra o resto da playlist a partir dela, e a música seguinte entra sozinha.
2. **O mesmo nas Liked Songs e nos Your files (os dois)**, também com outra ordem escolhida e com o shuffle ligado.
3. **Sem rede (iPhone)**: numa playlist, a fila são só as que estão no iPhone.
4. **A primeira música (iPhone)**: fechar a app de todo, abrir e tocar logo numa. O leitor abre tão depressa como nas seguintes.
5. **Abertura (os dois)**: dura cerca de 1 segundo e não fica com o logo parado no fim.
6. **Procurar sem pontuação (os dois)**: "dont" acha "Don't" nas Liked Songs, numa playlist, na pesquisa geral (In your library) e, no PC, no Ctrl F. Escrever depressa com a biblioteca toda não prende.
7. **O teclado (iPhone)**: numa conversa, com o teclado aberto, tocar numa música. O leitor sobe e o teclado desce ao mesmo tempo; fechar o leitor mostra a conversa inteira, com a caixa em baixo.
8. **O calor (iPhone)**: ouvir uns 15 minutos com o leitor aberto e saltar algumas músicas, sem gravar o ecrã e com a bateria acima de 20%; mandar o relatório de reprodução. Com "Follow the cover": a cor muda suave no leitor, e ao fechá-lo a Home, o mini e os botões já estão na cor da música que toca.
