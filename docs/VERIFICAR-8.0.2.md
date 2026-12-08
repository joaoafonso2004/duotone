# Verificar a 8.0.2 (só iPhone)

**Não é obrigatória.** As notas mantêm `Minimum version: 8.0.0`. Sem SQL novo (`supabase/` e `lib/migracoes.ts` sem mudanças) e sem Swift novo. O Windows fica na 8.0.1: o `9f15bb40` (o Discord do PC) sai na próxima do Windows.

- O commit da própria 8.0.2: o Discover na A1 · Menos peças (`docs/discover-moldura-maquete.html`, escolhida pelo João a 8/12). A luz à volta do cartão sai; os 15 s passam para o Play.

Testes: `npm test` inteiro e a suite numa cópia dos ficheiros com CRLF (a do CI do Windows), as duas a passar.

## iPhone

1. **As abas**: For you · New · Friends ao centro, com o mesmo espaço entre elas; a risca por baixo da escolhida tem a largura da palavra e desliza ao trocar.
2. **O cartão**: a capa quadrada emoldurada, o nome (até duas linhas, com o "(feat. …)" apagado), o artista · de onde vem, a letra, os ícones e o Play branco. Num Pro Max sem espaço vazio a mais; num iPhone mais pequeno a capa encolhe e nada se sobrepõe.
3. **Os 15 s**: o Play enche-se da esquerda para a direita e a contagem desce lá dentro (nos ecrãs estreitos sem a contagem). Nada à volta do cartão.
4. **A letra**: a linha que se canta inteira, as seguintes por baixo a apagar, sem reticências; ao mudar de linha, a nova sobe. Sem letra, o nome fica ao meio, sem salto.
5. **Passar à seguinte**: o cartão de trás chega à frente já com a letra, sem se rearrumar.
6. **Os toques**: um toque na capa cala e volta, dois guardam; Save, Add to playlist, Add to queue e Share nos ícones; "Play song" toca a música inteira.
7. **Em francês** (Definições › Language): "Play song" e os rótulos traduzidos.
