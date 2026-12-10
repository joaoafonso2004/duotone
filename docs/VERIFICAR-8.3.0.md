# Verificar a 8.3.0 (só iPhone)

A Home com vida (10/12): o que o João escolheu em `docs/home-viva-maquete.html` (a Home A, as peças R2, M2 e S1 e o Made for you F3), e o Discover dos artistas que se andam a ouvir. O plano é `.claude/planos/PLANO-HOME-VIVA-2026-12-10.md`.

**O Windows fica na 8.2.2.** A Home nova do PC é a fase 6 do plano, por fazer.

**Não é obrigatória.** As notas mantêm `Minimum version: 8.0.0`. Sem SQL nem Swift novos.

Testes: `npm test` inteiro e a suite numa cópia dos ficheiros com CRLF (a do CI do Windows), as duas a passar. Pararam primeiro em dois testes que não seguiam a Home nova (o raio da etiqueta NEW, `25ae434c`, e a cópia v2 da Daily mix, `98f7d2c3`); depois de corrigidos, passou tudo.

## A Home

1. **Made for you**: com dois modos de escuta ou mais, aparecem até três Daily mix, cada uma com a foto do artista que mais pesa, o número em cima e a risca "Daily mix N". No João: Carti/Uzi/Future, Destroy Lonely/Yeat e Gunnr/Isak. Abrir uma: 20 músicas desses artistas e de parecidos. O Discover daily tem capa própria ("40 new today") e os lançamentos novos a etiqueta NEW SINGLE/EP.
2. **As capas**: os rádios são as caras do artista e de dois parecidos num quadrado de cor, com RADIO; o "Your mixes" junta os estilos, os géneros e as playlists de artista, cada um com uma capa e a risca do nome; os favoritos dos amigos são capas grandes com "Loved by <amigo>" por cima.
3. **As secções novas**: Picked for today (cada música com o porquê), More like <artista> (com a cara dele no título; o rádio dele não aparece), Start listening (páginas de três linhas), Albums with songs you like (abre a página do álbum) e Artists you might like (círculos; abre a página do artista). Uma secção sem que chegue não aparece.
4. **A ordem**: no primeiro dia é quase a da maquete. Tocar muito de uma secção e reabrir a app algumas vezes: ela sobe. Nunca ficam duas secções da mesma forma seguidas. Quem mexeu na ordem no Customise fica com a dele.
5. **Sem saltos**: as secções acendem no sítio quando chegam, e a ordem não muda enquanto se está na Home.

## O Discover

1. **Os artistas de agora**: os dois mais ouvidos nas últimas duas semanas aparecem todos os dias nas descobertas; no For you entram cartas "Not heard yet · from your artists".
2. **Passar de carta**: a cor de fundo muda com o dedo, e a música começa ao largar.
