# Verificar a 8.1.0 (iPhone e Windows)

**Não é obrigatória.** As notas mantêm `Minimum version: 8.0.0` no iPhone e `7.8.0` no Windows. Sem SQL novo (`supabase/` e `lib/migracoes.ts` sem mudanças) e sem Swift novo: o pulso da capa usa a análise de ritmo que os binários com o AutoMix já têm. No Windows há Rust novo (a presença do Discord, `desktop/src/discord.rs`), que só o CI compila.

O iPhone vem da 8.0.2 e o Windows da 8.0.1 (leva também o `9f15bb40`, o Discord, que ficou de fora da 8.0.2).

Testes: `npm test` inteiro e a suite numa cópia dos ficheiros com CRLF (a do CI do Windows), as duas a passar.

## iPhone

1. **A Home**: no topo o New to you (músicas por lançar dos teus artistas), depois o Jump back in, e o "Made for you" onde estavam os Rare finds. Já não há o "Made for you today" no topo.
2. **O New to you muda**: outro lote no dia seguinte e a cada puxar para atualizar. O lote novo acende no sítio do velho, sem salto, e a fila volta ao princípio.
3. **O puxar para atualizar** larga o spinner em pouco mais de um segundo.
4. **Aprender**: tocar uma música de uma prateleira da Home e guardá-la; nos dias seguintes, o artista dela aparece mais no New to you e nas descobertas.
5. **Discover, as abas**: For you · New · Friends só com a palavra, sem a risca; a escolhida branca, as outras apagadas e menores.
6. **Discover, o Play song de metal**: os 15 s enchem o botão de metal polido, com o fio de luz à frente, sem piscar e sem recortes no brilho nem nos cantos (`docs/metal-a-encher-e-home-nova-maquete.html`).
7. **Discover, a letra**: desliza de linha em linha, a que se canta branca e as seguintes a apagar; sem a caixa escura por baixo, mesmo com uma capa clara; no fim dos 15 s apaga-se (`docs/letra-do-discover-maquete.html`).
8. **O pulso da capa** (Customise › Beat pulse): a capa pulsa nos bombos ao longo da música toda, e entre eles fica parada e nítida.

## Windows

1. **O Discover** na lateral, entre as Liked Songs e a Library: uma música de cada vez, a capa à esquerda, o refrão a tocar e a letra a deslizar. Roda do rato e ↑ ↓ para mudar, Espaço cala, Enter toca a música inteira, L guarda, Q põe na fila.
2. **O Play song de metal** do Discover enche nos 15 s, sem piscar.
3. **A letra do Discover**: desliza de linha em linha, todas do mesmo tamanho; ao repetir a mesma pré-escuta, a primeira linha aparece logo no sítio.
4. **O Discord**: "A ouvir" com a música e a capa, sem o "Jogando Duotone ?". As Definições mostram o "Discord status".
5. **O topo da Home**: ao rolar, sem as sombras nem o texto das prateleiras a passar por baixo.
6. **O New to you** (era Rare finds) troca a cada dia e a cada refrescar.
7. **O play da linha de um amigo** (lateral e Social) centrado no círculo.
