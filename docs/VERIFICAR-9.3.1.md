# Verificar a 9.3.1 (iPhone e Windows)

Obrigatória 15 horas depois de sair (três jobs de espera de até 5 h 30 cada). Sem Swift nem Rust novos. No Windows só mudam os pontos 6 e 7.

1. **Tocar numa música de uma lista**: a linha acende e o leitor arranca logo a seguir. No relatório, `springs` deve ficar perto de `preview` (na 9.3.0 eram sempre 273-275 ms, a rede de segurança), e a folha tem de subir desde baixo, sem aparecer a meio.
2. O mesmo com o mini fechado antes (deslizar para o lado) e logo ao abrir a app.
3. Uma música nunca tocada: a aresta desce pela esquerda durante a espera toda, e fecha sem pressa quando o som entra.
4. Fechar a arrastar para baixo: a capa chega ao mini sem se ver a lista através dela.
5. Abrir: os dois botões do topo passam a vidro sem ficarem sem fundo.
6. **Nas duas**: fechar a app sem nada por ler e voltar a abrir. O número das mensagens não aparece. Com uma por ler, aparece logo o número certo.
7. **Nas duas**: o aro da fotografia num perfil é de metal, do escolhido no Customise (iPhone) ou nas Definições (PC), e muda com ele. No iPhone, ver também a cara a encolher para a barra ao rolar, e o Edit profile (o aro sai ao ajustar a fotografia e volta).
