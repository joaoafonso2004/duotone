# Verificar a 8.9.1 (só Windows)

**O iPhone fica na 8.9.0** (com a contagem de 5 h a correr). No Windows não obriga: `Minimum version: 8.9.0`. Tem Rust novo (`desktop/src/atalhos.rs` e o `tauri-plugin-global-shortcut`): o clippy do CI e o `cargo test` passaram aqui antes de lançar. A suite inteira não correu (o João: "n precisas de fazer a suite inteira"); a da cópia com CRLF chegou aos 292 de 470 e parou no `test-escalas` (o raio das teclas, corrigido em `eb908182`).

**SQL por correr:** `supabase/artista-do-catalogo.sql` (vem da 8.8.0; a app aguenta-se sem ele).

## Windows

1. **A secção dos atalhos** (`18be9495`): Definições › Keyboard shortcuts aparece sempre, com os atalhos da janela (Space, Ctrl+F/Ctrl+K, Ctrl+L, as setas e Ctrl+setas) e as teclas à direita. A pesquisa das Definições encontra-a por "shortcut" ou "keys".
2. **Os atalhos globais** (`8726dea9`), no cartão "Global shortcuts":
   - "Set" numa ação e carregar, por exemplo, Ctrl+Alt+P: fica gravado. Com outra app à frente, Ctrl+Alt+P pausa e retoma.
   - Fechar a janela para o tabuleiro: o atalho continua a funcionar.
   - "Show / hide Duotone" esconde a janela quando está à frente e mostra-a quando não está. "Mini player" abre e fecha o mini. "Search" mostra a janela com a pesquisa aberta.
   - Uma tecla sozinha (P) ou só com Shift dá o aviso de que deixava de funcionar em todas as apps. Ctrl+Alt+7 grava, com o aviso do AltGr ("{").
   - A mesma tecla em duas ações: o aviso diz qual já a usa.
   - Uma tecla que outra app já tem (por exemplo a do Discord, se houver uma) dá "em uso noutra app".
   - Fechar e abrir a app: os atalhos continuam lá e a funcionar.
3. **Os do Electron:** quem tinha atalhos na versão Electron vê-os de volta na primeira abertura (o log da casca diz "atalhos: N vieram do Electron").
4. **A Preview** não tem o cartão "Global shortcuts", só os da janela.
5. **A ponta da Seda** (`eb908182`): numa janela larga (1920×1031 ou mais), a fita da Home e do Discover já não acaba à esquerda, em baixo: sai do ecrã. O resto da fita fica igual.
