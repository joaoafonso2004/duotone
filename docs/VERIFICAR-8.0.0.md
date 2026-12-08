# Verificar a 8.0.0 (iPhone)

**Obrigatória no iPhone: a mínima passa a 8.0.0** (a linha `Minimum version: 8.0.0` nas notas da `ios-v8.0.0`). Quem estiver abaixo vê "Update required", sem "Not now". O corte do servidor (`versao-minima.sql`) não mexe: não há SQL novo para correr. Só sai o iPhone; o Windows fica na 7.11.0 (a pausa gradual do `2fd037f7` também é do PC e espera pela próxima do Windows).

Há Swift novo: o tap do equalizador monta-se com as faixas do asset carregadas em assíncrono (`DuotoneAudioModule.swift`, `226f07d5`). Só o CI o compilou.

- `226f07d5`: o push nativo do iOS nas páginas; o toque num separador troca logo; uma playlist minha abre com a cópia do iPhone; a música nova entra no toque; o EQ em assíncrono (Swift); tocar enquanto descarrega ligado outra vez.
- `36132e3b`: largar na fila sem a ordem antiga a piscar (e na edição de uma playlist); o Daily mix no aparelho, ao abrir e sem rede.
- `8f54d5f8`: a capa do leitor abre já em HD; a capa que voa como opção (Customise › App › Flying artwork, desligada).
- `088e720d`: a Home A (fichas e Made for you today), o Discover no lugar dos Artists, e a Library (Playlists, Artists, Albums).
- `2fd037f7`: a pausa gradual; a Library volta à ficha onde se estava; fechar o leitor escreve a sessão logo; o For you do Discover mais variado.
- `a53e8084`: a linha da letra por baixo da capa (Customise › Now Playing › Lyrics under artwork).
- `00d31631`: os amigos na Home (H1, "A cara na capa").
- `9183d68f`: os separadores escondidos já não montam a meio de um toque ou da abertura do leitor (o `InteractionManager` do RN 0.86 não espera por nada); o `js_lento` diz o que corria em cada travão.

## iPhone

1. **O aviso obrigatório**: num iPhone ainda na 7.11.0, ao voltar à app, "Update required" sem "Not now". Depois de instalar a 8.0.0, nada.
2. **Tocar uma música já no iPhone**: o som tem de chegar logo (na 7.11.0 eram 1,1-2,1 s), e a abertura do leitor não pode encravar a meio (era o EQ na main). É o que está por ver do T4 e do T5.
3. **Páginas e separadores**: abrir uma playlist desliza como no iOS, e já cheia; tocar num separador troca sem deslizar.
4. **A Home, o Discover e a Library**: as fichas e o Made for you today; o Discover a tocar do refrão e a passar sozinho aos 15 s; a Library a voltar à ficha onde se estava, também depois de fechar a app.
5. **Os amigos na Home**: com um amigo a ouvir, a linha roda de 5 em 5 s; tocar abre a folha dele, os auscultadores seguem-no.
6. **A letra por baixo da capa**: numa música com letra sincronizada, a linha que se canta por baixo da capa; some com a letra aberta e a fila.
7. **A fila**: segurar e largar uma música; a lista não mostra a ordem antiga.
8. **A pausa**: pausar desce o som em vez de cortar; retomar sobe.
9. **O arranque**: abrir a app e tocar logo numa música, nos primeiros segundos. Num relatório ou nos `js_lento` dessa build, os travões dizem o que corria (`em_separador`, `em_tocar`...). Se aparecer `em_tocar` com o `abertura_lenta` encravado a meio da mola, o commit da música nova pesa por si (ver `armadilhas.md`).

Testes: typecheck e a suite inteira (444) aqui e numa cópia dos ficheiros com CRLF, as duas verdes. Nada visto na app instalada nem no iPhone.
