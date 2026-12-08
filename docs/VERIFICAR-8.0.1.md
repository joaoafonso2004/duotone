# Verificar a 8.0.1 (iPhone e Windows)

**Nenhuma das duas é obrigatória.** As notas mantêm as mínimas da última de cada uma: `Minimum version: 8.0.0` no iPhone e `Minimum version: 7.8.0` no Windows. Não há SQL novo para correr (`supabase/` e `lib/migracoes.ts` sem mudanças desde a 7.11.0), e a casca do Tauri (`desktop/`) também não mudou.

O Windows salta da 7.11.0 para a 8.0.1 (a 8.0.0 foi só do iPhone), por isso leva também o que da 8.0.0 era das duas: a pausa gradual (`2fd037f7`).

Há Swift novo: a Live Activity abre pelo `duotone://controlo/leitor` (`AtividadeDoDuotone.swift`, `76872733`), e o "What's playing?" recusa em vez de rebentar sem a frase do microfone (`DuotoneEscutaModule.swift`, `5d7f4399`; o `app.json` volta a escrever o `NSMicrophoneUsageDescription`). Só o CI o compila.

- `52838559`: os botões do topo da Home do iPhone alinhados (a caixa de 44 pt, a lupa de contorno).
- `9d953d50`: saem os pontos por baixo da capa; a linha da letra por baixo da capa passa a vir desligada.
- `697279e6`, `36e8bef0`, `a46c19cc`, `4f52c453`: o Discover em cartão (variante C), a seguinte já preparada, o Friends com o que os amigos tocaram, as capas em HD, o refresh, o Save no toque; o Discover só toca parado à frente; os vazios com o símbolo da Duotone (as duas).
- `f91bb1d1`: a capa plana sem orla (iPhone e PC).
- `5474b25e`: as fotos dos artistas no Your 2026 (as duas).
- `76872733`: tocar na ilha (ou na Live Activity) abre o leitor.
- `5d7f4399`: o "What's playing?" já não fecha a app.
- `2dff9d53`, `f3eab588`: a Home do PC é o Palco (a sala em WebGL, o palco, as fichas, o refrão no rato), a Library na lateral, e "Home background: Moving / Still".
- `b05e7764`: a música já não pára ao passar à seguinte com o ecrã bloqueado (uma música que começa fora do 0).
- `00d19e2f`: a Home abre já pronta com a cópia do aparelho; os Rare finds do dia (as duas).
- `73e7d25a`: a Home do iPhone com 32 pt entre as secções.
- `c18b158d`: o botão direito na paleta do Ctrl+F; enviar a amigos no PC fecha logo, com o aviso.
- `43669a46`, `c0e6873b`: os amigos e as prateleiras chegam e vão sem saltar (as duas).
- `7e1a5c18`: enviar a amigos no iPhone vira um visto e fecha com o aviso.

## iPhone

1. **O ecrã bloqueado**: com o ecrã bloqueado, deixar passar várias músicas seguidas, incluindo uma com o início marcado à mão ou com a intro saltada. Nenhuma pode ficar em pausa ao passar.
2. **O "What's playing?"**: tocar no ouvido da Home. Tem de pedir o microfone (a primeira vez) e ouvir, sem fechar a app.
3. **A ilha**: com uma música a tocar, ir para outra app e tocar na ilha (e na Live Activity do ecrã bloqueado). A app abre com o leitor aberto; pelo Centro de Controlo ou em pausa, não.
4. **O Discover**: os cartões a deslizar para cima e para baixo, a luz à volta durante os 15 s, um toque na capa a calar e dois a guardar; puxar o primeiro para baixo refresca. Passar pelo Discover a deslizar entre separadores não pode abafar a música.
5. **Enviar a amigos**: escolher dois amigos e enviar. O Send encolhe num círculo verde com o visto, as marcas ficam verdes uma a uma, a folha fecha em menos de 1 s e o aviso de baixo diz a quem foi. Com Reduce Motion, o visto de imediato. Arrastar a folha para baixo a meio: o aviso sai na mesma, uma vez.
6. **A Home**: abre já com as prateleiras (também sem rede), com ar entre as secções; prateleiras, amigos e avisos acendem e apagam sem saltar.
7. **O Your 2026**: as fotos do n.º 1, dos novos artistas e a capa da música do ano.

## Windows

1. **A atualização**: a 7.11.0 instalada tem de oferecer a 8.0.1 e atualizar-se.
2. **A Home**: a sala anda devagar com as cores da música, sem piscar; o rato numa capa pinta-a e, parado, toca o refrão; ao rolar o palco apaga-se e a sala escurece; "Home background: Still" deixa-a quieta.
3. **A Library**: sem Artists na lateral; Library abre as fichas Playlists · Artists · Albums.
4. **A paleta do Ctrl+F**: o botão direito numa música, num artista e numa playlist abre o menu certo.
5. **Enviar a amigos**: fecha logo, e o aviso de baixo diz a quem foi.
6. **A pausa**: pausar desce o som em vez de cortar; retomar sobe.

Testes: typecheck e a suite inteira (446) aqui e numa cópia dos ficheiros com CRLF, as duas verdes. Nada visto na app instalada nem no iPhone.
