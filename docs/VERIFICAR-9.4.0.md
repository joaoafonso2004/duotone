# Verificar a 9.4.0 (iPhone e Windows)

Não é obrigatória: a mínima continua a ser a 9.3.1. Sem Swift nem Rust novos. O `supabase/falhas-caladas.sql` está por correr: sem ele as falhas caladas dos amigos não chegam (as do João chegam).

1. **iPhone, play e pausa**: carregar muitas vezes seguidas no leitor, no mini e no modo carro. O símbolo troca logo em cada toque, inteiro, e a música acaba como o último toque pediu.
2. **iPhone**: play e logo a seguir pausa. Fica em pausa.
3. **iPhone, "End of song"**: com o repetir uma, com crossfade e com AutoMix. A música para no fim.
4. **iPhone, modo carro**: a "Next" é a que toca a seguir, também com shuffle.
5. **iPhone, mensagens**: escrever a um amigo em modo de avião e ligar a rede. A mensagem segue sozinha, uma vez só.
6. **Jam** com o repetir uma ligado no anfitrião: a sala avança.
7. **Discover** (os dois): puxar para atualizar. O "No new songs right now" só sai se não houver mesmo nada.
8. **Relatório**: depois de uma falha, a secção "app health" diz "silent failure".
