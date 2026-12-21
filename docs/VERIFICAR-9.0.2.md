# Verificar a 9.0.2 (iPhone e Windows)

**Não é obrigatória** nas duas: `Minimum version: 8.9.0`. Sem SQL novo. Sem Rust mexido desde a 8.9.3 (sem clippy). Suite inteira e cópia dos ficheiros com CRLF antes das tags.

## iPhone: a música arranca com o ecrã bloqueado logo a seguir ao toque
1. Carregar numa música que não esteja no telemóvel e bloquear logo. Deve começar a tocar em ~1-3 s, sem abrir a app.
2. Nos `app_events`, o `primeira_nota` dessas não passa dos ~3 s, e não há `trocou_para_ficheiro` sem `motivo` a seguir (era o watchdog, ao voltar a abrir, na 9.0.1).
3. Com a música a tocar no ecrã bloqueado, a passagem para uma seguinte que não estava descarregada também deve arrancar.
4. Um binário anterior (9.0.1) não tem as funções: nada muda nele.

## Windows (tudo o que ficou desde a 8.9.3)
1. **Keep original pitch** (`8637f0b4`): ligada, a 0,5× e a 1,5× o tom fica.
2. **15-second skip** (`4a046909`): com a opção, o leitor mostra −15 e +15.
3. **A Seda com a batida** (`d3664ddb`): o fundo da Home e do Discover bate com o bombo.
4. **A batida depois de uma pausa** (`6e5c2f1d`): pausar, retomar e voltar do Now Playing; a Seda continua a bater.
5. **O ícone cheio** (`69a6d228`): o ícone da página aberta, na lateral, fica preenchido.
