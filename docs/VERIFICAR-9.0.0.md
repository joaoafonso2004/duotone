# Verificar a 9.0.0 (só iPhone)

**É obrigatória** (o João, 20/12): `Minimum version: 9.0.0 in 5 hours`. Durante 5 h quem tem a 8.9.0 vê o aviso com a contagem; no fim o job `obrigar-no-prazo` tira o prazo e obriga a todas. O Windows fica na 8.9.3 (sem `win-v9.0.0`). Sem SQL novo.

## A contagem
1. No GitHub Actions, o run da `ios-v9.0.0` tem o job `obrigar-no-prazo`, à espera ~5 h. No fim a release fica com `Minimum version: 9.0.0` e o log diz "Portfólio avisado".
2. Um iPhone na 8.9.0, ao abrir: o aviso de versão nova com a contagem do que falta. Depois do prazo: "Update required", que não se fecha.

## O que mudou no iPhone
1. **Começar mais cedo** (`9594a8f0`): uma música por descarregar começa com ~3 s carregados, sem esperar pelo ficheiro inteiro. Nos `app_events`, o `primeira_nota` de um stream deve descer dos ~4 s.
2. **Saltos de 15 s** (`4a046909`): num episódio −15/+15, também no ecrã bloqueado (antes ±10). Numa música, só com a opção "15-second skip".
3. **Keep original pitch** (`8637f0b4`): ligada, a 0,5× e a 1,5× o tom fica; ouvir se distorce a 0,5×, e o AutoMix com a opção ligada.
4. **O leitor do PC no iPhone** (`2c128998`, `1499a9d2`): com o PC a tocar e nada aqui, o mini mostra o disco com o anel e "PC"; abre o leitor do PC com a capa a dois tons. A capa e o título iguais aos do PC.
5. **O cartão "Playing on PC"** (`9c74080a`): recolhe sozinho ao fim de 4 s, a descer para a lingueta (com música aqui) ou para o mini. Tocar no cartão recomeça a conta. A lingueta volta a abri-lo. Ver se a animação está suave.
6. **A pesquisa** (`4f151b37`, `af4315d9`): a lupa abre o campo na linha do título; o "Searched" em cima, sem o cartão do What's playing.
7. **As escalas e o metal** (`0e30d3f2`…`d64b153e`, `3137adc3`): percorrer a Home, a Library, o Social, as folhas e as Definições à procura de letra cortada ou desalinhada. Os plays de metal (Play here, Mix, Shuffle do álbum, Downloads) dão o toque háptico.
8. **O perfil de um amigo** (`9c74080a`): Message em contorno, sem o Stats no canto, o Recently played com os nomes; o "Friends" do Social do tamanho do "Chats".
