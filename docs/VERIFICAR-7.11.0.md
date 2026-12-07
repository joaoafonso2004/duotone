# Verificar a 7.11.0 (iPhone e Windows)

**A mínima fica 7.8.0.** Não há SQL novo para correr. O iPhone vem da 7.10.0 e traz também o `99e3d959` (a capa da seguinte na Live Activity), que esperava por esta build. O Windows vem da 7.10.1. Não há Rust novo na casca.

Há Swift novo: o módulo `duotone-escuta` (o microfone do "What's playing?", com a frase da permissão no `app.json`), o `formaDaOnda` no `DuotoneAudioModule`, a Live Activity (a contagem, o botão e a capa da seguinte) e os intents da Siri. Só o CI o compilou.

- `004683d4`: no carro, o Smart Cache adianta quatro músicas, mesmo com a app escondida e em dados móveis.
- `4750799d`: a Live Activity conta quanto falta para a seguinte e tem um botão para a tirar da fila; a Siri toca sem abrir a app.
- `99e3d959`: a Live Activity mostra a capa da seguinte.
- `e5c65381`: as partes que não são música (intros faladas, finais dos videoclipes) saltam-se sozinhas, iPhone e PC; interruptor nas Definições, ligado de origem.
- `a7d4e822`: "What's playing?" (iPhone): o ouvido ao lado da pesquisa reconhece a música que toca à volta.
- `d1bdfece`: as descobertas com pesos por género (~70 % dos dois géneros mais ouvidos, ~20 % dos outros artistas, ~10 % de fora).
- `b08fe469`: ordenar uma playlist por álbum; uma música lida como artista já não tem cartão; quem só entra como convidado sai dos Artists (a não ser que seja favorito).
- `77f1a1b6` e `960ebff3`: a capa respira com a batida e a barra em onda (iPhone, desligadas de origem).
- `eed484f4`: as escolhas da maquete de 7/12: o Beat pulse em Faint, Subtle e Stronger; a risca de onde se está na onda; "All · Favourites" em texto por cima de tudo nos Artists (iPhone e PC).

## iPhone

1. **What's playing?**: tocar no ouvido ao lado da pesquisa com música a tocar perto (de outro aparelho). A primeira vez pede o microfone; ao fim de ~12 s diz a música e deixa tocá-la ou pô-la nas Liked Songs. A música do Duotone pausa enquanto ouve e volta ao fechar.
2. **Beat pulse**: Customise › Now Playing › Beat pulse em Subtle. No leitor aberto, com a capa à frente, a capa cresce um nada em cada batida (mais no tempo forte), no início e no fim da música e, se o andamento não muda, também no meio. Ver se cai NA batida (é o que está por ver). Com a 3D, a caixa e as sombras. Faint quase não se vê; Stronger vê-se bem. Com Reduzir movimento, parada.
3. **A barra em onda**: Customise › Progress bar › Waveform. Ao abrir o leitor numa música já descarregada, ao fim de ~2 s a linha passa a onda (58 barrinhas), a parte tocada acesa, uma risca fina onde se está, e o refrão na cor do tema se "Chorus on the progress bar" estiver ligada. Arrastar na onda continua a procurar. O leitor não muda de sítio.
4. **O carro**: a Live Activity com a contagem para a seguinte, a capa dela e o botão de a tirar da fila (fora de uma Jam). "Tocar no Duotone" à Siri com a app fechada.
5. **Os Artists**: "All · Favourites" em grande, com o fio, por cima do "On repeat"; a ordem pequena por baixo, à direita. Os convidados ("feat.") não aparecem, a não ser os favoritos.
6. **As partes sem música**: uma música com intro falada começa depois dela; a folha Start and end mostra o corte.

## Windows

1. **Os Artists**: "All" e "Favourites" em abas de texto entre o título e a pesquisa, com a linha de aço por baixo da escolhida; a ordem continua nas cápsulas.
2. **Ordenar uma playlist por álbum**, e as partes sem música a saltar (Definições).

Testes: typecheck e a suite inteira (440) numa cópia dos ficheiros com CRLF. Partiram dois testes que liam a caixa da capa do leitor como texto (`test-transicao-do-leitor.ts` e `test-vidro-da-base.ts`): a escala da batida do item 10 entrou nessa caixa; as regex aceitam-na agora. Nada visto na app instalada nem no iPhone.
