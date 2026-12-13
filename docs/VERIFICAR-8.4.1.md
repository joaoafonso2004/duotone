# Verificar a 8.4.1 (só Windows)

O iPhone fica na 8.4.0 (não há `ios-v8.4.1`): a correção da aba New do Discover também é dele e vai na próxima versão do iPhone.

**Não é obrigatória.** As notas mantêm `Minimum version: 7.8.0`. Sem SQL nem Swift. Há Rust novo (`desktop/src/desfoque.rs`, `vidro.rs`, `janela.rs`).

Testes: `npm test` inteiro, a suite numa cópia dos ficheiros com CRLF, e no Rust o clippy, o `cargo test` e o `test-ponte-tauri` com as flags do CI.

## Windows (desde a 8.4.0)

1. **O efeito da janela** (`d0470f93`, `b86b06b2`), com os "Efeitos de transparência" do Windows desligados: Definições › Window effect › Acrylic, "Restart now", e atrás da app vê-se o que lá está, desfocado (já não o logo). Com o Mica vê-se o papel de parede desfocado. O Window strength em Clear deixa ver mais. Trocar entre Mica e Acrylic é na hora.
2. **O mesmo com eles ligados**: fica o material do Windows. Ligar e desligar a definição com a app aberta: muda quando se volta à app.
3. **Arrastar e redimensionar com o Acrylic**: sem prender nem piscar. O texto pequeno lê-se com uma janela branca atrás.
4. **O sítio da janela** (`b86b06b2`): na primeira abertura, quem a deixou maximizada abre maximizada, e ao restaurar fica ao centro com o tamanho de origem (o de antes tinha-se perdido). Depois: mudar o tamanho e o sítio, sair pelo tabuleiro (Quit) e abrir: fica igual. Maximizar no segundo ecrã, sair, abrir: maximizada no mesmo ecrã, e restaurar volta ao tamanho de antes.
5. **Depois de uma atualização sozinha**, com a app minimizada: volta minimizada, e o clique na barra de tarefas trá-la maximizada, se estava.
6. **A aba New do Discover** (`d0470f93`): não aparece um single já guardado; de um álbum aparece uma música que ainda não se tem.
7. **O ecrã de entrada**: sem o meio círculo em cima, só um brilho que se desfaz (visto no browser).
