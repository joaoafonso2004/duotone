# Verificar a 9.1.0 (iPhone e Windows)

**Obrigatória nas duas daqui a 10 h**: `Minimum version: 9.1.0 in 10 hours`. Até lá, o aviso tem "Not now" e a contagem; depois, "Update required". As versões até à 8.8.0 não leem o prazo: os jobs `obrigar-no-prazo` e `obrigar-no-prazo-2` (no iPhone e, pela primeira vez, no Windows) esperam 5 h 30 cada e reescrevem a linha sem o prazo ao fim das 10 h. Sem SQL novo. Sem Rust mexido desde a 9.0.2 (sem clippy). Suite inteira e cópia dos ficheiros com CRLF antes das tags.

## iPhone: a música arranca com o ecrã bloqueado a meio do download (`72017d91`)
A 9.0.2 não chegou: a app ficava acordada, o download acabava, mas o iOS não a deixava começar a tocar escondida. Agora, do toque até a música soar, a app toca silêncio.
1. Abrir a app de fresco (sem nada a tocar), carregar numa música que não esteja no telemóvel e bloquear logo. Deve começar a tocar em ~1-4 s, sem desbloquear.
2. O mesmo com outra música a tocar antes.
3. Com a música a tocar no ecrã bloqueado, a passagem para uma seguinte que não estava descarregada também arranca.
4. Nos `app_events`, o `primeira_nota` dessas fica nos ~1-4 s. Se aparecer um `trocou_para_ficheiro`, traz agora `app` (o estado da app) e `motor` (o estado do leitor): é isso que diz onde ficou.
5. Outras apps de som (por exemplo um podcast noutra app) param no toque, como ao tocar uma música normal.

## As duas: o artista certo (`72017d91`)
1. A "Duplex" (do canal Isak - Topic) mostra Isak na lista, na barra e no leitor, e não Yung Wizze.

## Windows
1. **A Seda ouve mais** (`5c4819a7`): com música, a fita treme fino com os pratos, alarga nas partes altas e assenta nas calmas, avança aos passos com o andamento e levanta-se quando entra a voz. Sem música, a de sempre; com "Still", parada.
2. **A batida em todas as músicas** (`2c6b29b6`): trocar de música várias vezes; a capa do Now Playing e a Seda continuam a bater.
3. **A batida segue o bombo** (`80d11aab`): numa música com voz forte e poucos bombos, a Seda não bate com a voz; baixar o volume da app não enfraquece o efeito.
4. **O ecrã inteiro automático** (`87b51f53`): deixar a app sem uso até entrar o ecrã inteiro; entra e sai sem piscar.
5. **A risca das abas da Home**: com o "Your 2026" à vista, escolher Mixes e New; a risca fica por baixo da escolhida (ficava uma atrás).
6. **O "Your 2026"**: as cores andam devagar pela palavra; com o Reduce Motion do Windows ficam paradas.
7. **Save e Lyrics no palco da Home**: maiores (44 px), com letra de 14 e um vidro claro, centrados.

## A contagem
1. Numa versão 9.0.x: o aviso da 9.1.0 aparece com "Not now" e "Required in 9:59:…".
2. Ao fim das 10 h, os dois jobs `obrigar-no-prazo` de cada release acabam em success, e as notas no GitHub ficam com `Minimum version: 9.1.0`.
