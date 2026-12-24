# Verificar a 9.3.0 (iPhone e Windows)

Não é obrigatória: a mínima fica na 9.2.0. Swift e Rust mexidos. Suite inteira na cópia dos ficheiros com CRLF, `cargo test` e clippy. Os ficheiros locais ("Your files") vão no código, mas a aba só aparece com o endereço do servidor escrito nos dois sítios (`SERVIDOR_DOS_FICHEIROS` e `SERVIDOR` do Rust). Sem ele, as notas não falam nisso.

## iPhone
1. **Tocar numa música de uma lista**: a linha acende, vê-se por um instante (80 ms) e a capa sai dela, sem desaparecer nem saltar. O som não chega mais tarde.
2. Enquanto carrega, a aresta corre à volta da capa 3D; o som fecha-a. Uma música descarregada chega já inteira.
3. O coração: nítido, com faíscas, e a vibração no instante do toque.
4. Os botões de vidro no topo das páginas e do leitor, sem piscarem ao abrir e ao fechar.
5. O Discover em seda, com o videoclipe quando existe.
6. Select nas Liked Songs e numa playlist (menu › Select songs), com Undo.
7. Fechar a música tira a cor dela do fundo das páginas.
8. Social: o × tira a Jam de um amigo. Os auscultadores no topo de uma conversa convidam com Undo, que fecha a Jam. Correr antes o `supabase/jams-sozinhas.sql`.
9. Downloads: a lupa abre a pesquisa, e procura também nas músicas da cache.
10. Se algo encravar, "Report a problem".

## Your files (só com o servidor ligado)
As linhas para as notas, nas duas: "New: Your files. Import your own music and play it on your iPhone and your PC." Antes de sair: o SQL corrido, a página de privacidade mudada e com a data.
1. PC, Library › Your files › Add files: um mp3 com capa entra logo, sobe com a percentagem e toca.
2. No iPhone aparece com uma nuvem; ao tocar, descarrega e começa. O ecrã bloqueado mostra a capa.
3. Largar ficheiros em cima de qualquer página do PC importa-os.
4. Guardar uma nas Liked Songs e numa playlist: toca lá, nos dois.
5. Sem rede: uma que já está no aparelho toca; outra diz porquê e passa à seguinte.
6. Delete from all devices: sai dos dois lados; o ficheiro de origem fica.

## Windows
1. Gostar de uma música: ficam as faíscas, sem círculo à volta.
