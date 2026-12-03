# Verificar a 7.9.0 (iPhone e Windows)

**A mínima fica 7.8.0.** Sem módulo nativo novo. O único SQL novo é o alarme (`supabase/alarme-da-extracao.sql`): a app não o chama, por isso pode correr antes ou depois da build.

- `30861a7b` e `86ece514`: importar uma playlist partilhada da Lyra (`listen.lyramusic.app/playlist/…`). No PC vai pela casca (`lyra_partilha`). **Nunca foi provada com uma playlist real:** montada a partir do código do leitor web da Lyra.
- `a4ab66e2`: a receita remota do resolvedor (`joaoafonso.vercel.app/ota/resolvedor.json`). O ficheiro publicado tem os valores de sempre, por isso nada muda até se editar um valor.
- `e12ac976`: o Smart Shuffle numa lista curta e com repeat. `8c1402d1`: o AutoMix com a fila mexida.
- `670dc8b1`: o Your 2026 (as fotos que chegam tarde, o Top genre e a idade musical).
- `f159166f` (só iPhone): segurar uma pasta ou um amigo levanta-o; a página do artista em cascata.
- `0f37eb4a` (só Windows): a saída do ecrã ambiente sem piscar.
- `a510759e`: o aviso no Discord das releases (sem o secret `DISCORD_WEBHOOK_URL` não faz nada).

## iPhone e Windows

1. **A Lyra**: Import → colar o link de uma playlist partilhada da Lyra. Deve ler o nome e as músicas; as que a Lyra toca do YouTube entram direto, sem pesquisa. Se falhar com "Couldn't read that playlist", mandar o link para eu ver o que a API respondeu.
2. **A receita**: tocar umas músicas e abrir o relatório. O cliente aparece como `VISIONOS+vd@<revisao>` (a receita remota) ou sem o `@` (a de origem). As duas tocam igual.
3. **Smart Shuffle**: numa playlist curta com o Smart Shuffle e o repeat ligados, cada volta traz sugestões novas e não começa pelas que acabaram de tocar.
4. **AutoMix**: com o AutoMix ligado, tirar a música seguinte da fila. A passagem para a que ficou a seguir continua a ser misturada.

## Só iPhone

1. **Segurar uma pasta** nas Playlists ou **um amigo** no Social: levanta por cima do desfoque e o menu abre ancorado a ele.
2. **A página do artista**: ao abrir pelo quadrado, as secções por baixo da foto entram uma a uma.

## Só Windows

1. **O ecrã ambiente**: entrar e sair. Ao sair, a app aparece sem piscar e dissolve-se devagar.

Testes: typecheck, `cargo test`, `cargo clippy -D warnings` e a suite inteira no commit da 7.9.0, numa cópia com CRLF. Nada visto num iPhone a sério nem na app instalada.
