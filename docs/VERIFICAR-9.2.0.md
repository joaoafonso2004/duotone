# Verificar a 9.2.0 (iPhone e Windows)

Obrigatória 6 horas depois de sair, nas duas (`Minimum version: 9.2.0 in 6 hours`). Swift novo (o pano do perfil, o símbolo da ilha) e Rust mexido desde a 9.1.0 do Windows (o "Join" do Discord). Suite inteira na cópia dos ficheiros com CRLF antes das tags.

## iPhone
1. **O perfil em tecido** (perfil com fotografia de fundo): desenrola ao abrir; ao rolar, enrola com o dedo e fica preso em cima com a cara e o nome; ao puxar, vê-se a fotografia toda; ao tocar, ondula. Nada dá saltos. No relatório de reprodução, a linha `perfil em tecido: … fps de …`.
2. Perfil sem fotografia de fundo: igual ao de antes. O de um amigo: a cara fica ao lado do voltar.
3. O "26" no perfil abre o "Your 2026" e volta ao disco.
4. O play da música do perfil passa a pausa e continua de onde ficou.
5. Os interruptores ligados são cinzentos, com a bola branca à vista.
6. Abrir a app pela ilha com o leitor aberto numas Definições ou numa conversa: a capa 3D aparece. O símbolo da ilha é o do Duotone.
7. Uma música que passa do stream para o ficheiro (~20 s) não fica em pausa.
8. Os três metais e o "Buttons that are on" no Customise.

## Windows
1. A Seda por trás de todas as páginas menos do Social, só com o bombo, igual em qualquer volume e sem prender ao rolar.
2. Os botões de seda e os três metais em Appearance.
3. Num Jam, o "Join" no Discord de outra conta entra na sala.

## As duas
1. A janela "Enjoying Duotone?" aparece uma vez na Home, seis segundos depois de estar livre. "Leave a star" abre a página do Duotone; a estrela só lá está depois de o portfólio ser publicado, com `DUOTONE_SUPABASE_URL` e `DUOTONE_SUPABASE_ANON_KEY` na Vercel (o SQL já está corrido).
2. Numa 9.1.x: o aviso com a contagem de 6 horas; no fim, os dois jobs `obrigar-no-prazo` acabam em success e as notas ficam com `Minimum version: 9.2.0`.
