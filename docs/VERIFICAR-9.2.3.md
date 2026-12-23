# Verificar a 9.2.3 (iPhone e Windows)

Não é obrigatória: a mínima fica na 9.2.0. Rust e Swift mexidos. Suite inteira na cópia dos ficheiros com CRLF. O `supabase/ficheiros-locais.sql` é novo e pode esperar: a app ainda não o usa.

## iPhone
1. **O topo da Home a rolar**, devagar e depressa: tão fluido como as Liked Songs. A causa foi lida no código e não medida num iPhone. Se continuar lento, mandar "Report a problem".
2. A seda da Home sem falhas ao rolar, e a barra de cima sem um corte a direito.
3. A seda do mini leitor muda de cor e anda um passo quando a música muda.
4. AutoMix entre várias músicas: sem cortes na passagem.
5. As versões clean guardadas trocam-se sozinhas, devagar, no mesmo lugar da playlist, e o "Undo" volta atrás.

## Windows
1. A seda anda devagar e não reage à música; a capa do Now Playing continua a pulsar.
2. As versões clean, como no iPhone.
