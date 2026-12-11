# Verificar a 8.4.0 (iPhone e Windows)

**Não é obrigatória.** As notas mantêm `Minimum version: 8.0.0` (iPhone) e `7.8.0` (Windows). Sem SQL, Swift nem Rust novos.

Testes: `npm test` inteiro (455 testes) e a suite numa cópia dos ficheiros com CRLF (a do CI do Windows), as duas a passar à primeira.

## iPhone (desde a 8.3.0)

1. **Quem ouve contigo** (`ac4d204a`): com um amigo a fazer Listen along contigo, abrir o leitor. Ao lado da Queue aparece um botão com a cara dele e "1 with you"; os outros botões deslizam. Tocar: a folha "Listening with you", com "Listening along" e "Message" (abre a conversa e fecha o leitor). Ele sair: o botão some a deslizar. Numa Jam não aparece.
2. **O Up next no carro** (`74e1d09e`): com o crossfade ou o AutoMix, no CarPlay e no ecrã bloqueado, a contagem chega a 0:00 quando a seguinte começa a soar (não 10 s depois). A meio da passagem o cartão já mostra a de depois, sem contagem, e depois da troca volta a contar. Deixar tocar várias músicas seguidas sem mexer: não fica preso em 0:00.
3. **Podcasts longos** (`7ac0c9e1`): um episódio de 2 horas começa a tocar (antes ficava em 0:00).
4. **O artista dos canais oficiais** (`8f94d573`): o "Duplex" do "Isak - Topic" diz Isak, também no PC de um amigo.

## Windows (desde a 8.2.2)

1. **A Home com vida** (`69969a9c`, e a lógica da 8.3.0 do iPhone): o Made for you today com uma Daily mix por modo de escuta (a foto do artista, o número e a risca), o Discover daily com capa própria, NEW SINGLE/EP nos lançamentos; por baixo do New to you as secções da Home A, cada uma com a sua forma. A ordem aprende com o que se toca; o "Show more shelves" saiu.
2. **O Discover novo** (`e8115e44`): a capa grande ao centro, a letra por baixo dos botões, as abas em texto e as teclas nas dicas. Sem a 3D cover a capa é plana; o For you não acaba; o "Type Shit" do Metro Boomin aparece com o nome certo; voltar do Now Playing não deixa a sala preta; a carta seguinte entra depressa. As cartas "Not heard yet · from your artists" (`72a4f7a2`).
3. **Quem ouve junto** (`457e593f`): um amigo a ouvir com outro aparece por baixo dele na lateral, ligado por um fio de metal, com "Listening with <anfitrião>". Quem ouve contigo tem o anel e "Listening with you", e a tua foto o número e "N listening with you".
4. **O play de um amigo** (`3332981f`): o disco de metal com o triângulo ao centro, na lateral e no Social.
5. **O artista dos canais oficiais** (`8f94d573`): como no iPhone.
