# Verificar a 9.1.1 (só iPhone)

Só iPhone: o Windows não tem nada de novo desde a 9.1.0 (o `useFotoDoHeroiDoArtista` mudou de pasta, igual por dentro). **O prazo da 9.1.0 não recomeça**: a linha é `Minimum version: 9.1.0 in 9.2 hours`, as horas que faltavam às ~16:52 UTC quando a 9.1.1 saiu. Swift mexido (o tom): pede esta build. Sem SQL novo. Suite inteira na cópia com CRLF antes da tag.

## O "Keep original pitch" (`885514c8`)
1. Definições com o "Keep original pitch" desligado (o de origem). Numa música, pôr 1.25x: o tom sobe.
2. Ligar o interruptor a meio da música: o tom volta ao normal logo, sem esperar pela seguinte. Desligar: sobe outra vez.
3. Tocar um episódio de podcast e depois uma música: a escolha mantém-se.
4. No relatório de reprodução, a linha da velocidade traz `tom=Spectral` (ligado) ou `tom=Varispeed` (desligado).

## A capa 3D monta-se até ao som (`a0e0d868`)
1. Tocar uma música que não está no telemóvel: a aresta da esquerda encaixa quando o download começa, a de baixo com o primeiro bocado, e a face bate quando o som entra. A animação já não para a meio.
2. Uma música já descarregada: monta-se de seguida, sem pausas.

## O Mix na página do artista (`a932a040`)
1. Página de um artista: Play, Shuffle e uma pílula de vidro "Mix" juntos à esquerda. O Mix toca e mostra a roda enquanto abre.

## Uma imagem só na página do artista (`d9b96729`)
1. Numa música (por exemplo "Wild Ones"), menu › View artist: o topo fica vazio (sem a silhueta) e a foto entra uma vez, num fundido. Já não passam a capa da música nem a imagem do canal antes.
2. Abrir pelo cartão dos Artists: a imagem do cartão fica e passa uma vez para a foto, se for outra.
3. Voltar a abrir o mesmo artista: a foto aparece logo.
4. Um artista sem foto nenhuma: ao fim de ~1,5 s entra a melhor que houver (uma capa); a silhueta só quando não há imagem nenhuma.

## A contagem
1. Numa 9.0.x: o aviso mostra a mesma hora de fim que a 9.1.0 (~16:52 UTC), e não 10 h de novo.
2. No fim, os dois jobs `obrigar-no-prazo` da ios-v9.1.1 acabam em success e as notas ficam com `Minimum version: 9.1.0`.
