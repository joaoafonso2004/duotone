# Verificar a 8.5.1 (iPhone e Windows)

**Não é obrigatória.** As notas mantêm `Minimum version: 8.0.0` (iPhone) e `7.8.0` (Windows). Com Rust novo (`audio.rs`), sem Swift novo. O `supabase/inbox-num-pedido.sql` já está corrido (confirmado a 14/12).

## Windows (desde a 8.5.0)

1. **A música que parava a meio** (`4c484ebb`): é o primeiro a ver.
   - Com uma música que ainda não esteja guardada, desligar o Wi-Fi uns 20 s e voltar a ligar: continua sozinha, sem saltar.
   - A tocar, desligar os auscultadores (ou trocar a saída de som no Windows): o som volta na saída nova.
   - Uma música normal, do princípio ao fim, com o crossfade ou o AutoMix ligados: nada muda.
   - No Report a problem, uma paragem aparece como "sound stuck Ns at …" e um link recusado como "stream link refused …".
2. **"JWT expired" no Social** (`209d4df1`): com o relógio do PC atrasado, o Social e as mensagens continuam a abrir ao fim de uma hora.
3. **A Jam** (`1b9f98ee`): arranca com o relógio atrasado. Se falhar, o aviso diz o motivo. Com um episódio a tocar, diz que os podcasts não entram numa Jam.
4. **Tirar um podcast da Library** (`776615dc`): botão direito ou "…" num podcast seguido, Remove from library. A linha fecha-se, e o Undo repõe-na.
5. **Menos pedidos** (`43b7cc37`, `7b9f65ba`, `fd89c036`): o Social, as mensagens por ler e as músicas dos amigos na Home mostram o mesmo que antes.

## iPhone (desde a 8.5.0)

1. **Tirar um podcast da Library** (`776615dc`): segurar a linha, Remove from library, e o Undo.
2. **"JWT expired" no Social** (`209d4df1`): como no Windows.
3. **Menos pedidos** (`43b7cc37`, `7b9f65ba`, `fd89c036`): o Social e a Home mostram o mesmo que antes.
