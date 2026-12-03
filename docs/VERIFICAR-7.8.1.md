# Verificar a 7.8.1 (iPhone e Windows)

**A mínima fica 7.8.0** (a obrigatória do Your 2026). Sem SQL novo, sem módulo nativo novo (a inclinação é a gravidade do Reanimated, que já está no binário).

- `2593348f`: o cartão "Your 2026" da Home em WebGL (`docs/cartao-holografico-maquete.html`) e a passagem por eclipse para a story.
- `0555fdab` (só iPhone): com o ecrã bloqueado, uma faixa que só teria o embed salta em vez de parar a fila (o relatório do calito na 7.7.1).

Quem já viu a story na 7.8.0 não volta a ver a estreia (a marca de já vista é da conta): vê o cartão novo e a passagem ao tocar.

## iPhone

1. **O cartão na Home**: por cima da Daily mix, com as fitas holográficas nos cantos da direita e as duas luas no quadrado. Flutua sozinho devagar; ao inclinar o telemóvel, o cartão inclina e as cores das fitas mudam (verde-água ↔ rosa). Os textos e o play são os de antes, sem tremer.
2. **Abrir a story**: tocar no cartão. O cartão dá um clarão, um círculo escuro (com uma aura roxa à frente) nasce no centro dele e tapa o ecrã, e a story começa a seguir, com as fitas da abertura a entrar. Sem saltos nem um ecrã preto parado (no máximo o tempo de carregar).
3. **Fechar**: o ✕ da story. O escuro volta e encolhe para dentro do cartão, que dá um clarão ao pousar.
4. **A estreia** (só com uma conta que nunca viu a story, ou a apagar a marca): ao abrir a app, o cartão entra na Home (as fitas desenham-se, as luas juntam-se) e ~2 s depois a story sai dele.
5. **A bateria**: o cartão pára fora da Home, com o leitor aberto e com a app em segundo plano; ao fim de um minuto quieto deixa de mexer (volta ao inclinar ou tocar).
6. **O ecrã bloqueado**: com uma faixa que não carrega (raro), a fila salta para a seguinte; duas seguidas, pára com o aviso. No relatório, em "queue decisions": `app hidden, the fallback player can't play with the screen locked: skipped`.

## Windows

1. **O cartão na Home**: a toda a largura por cima do Continue e da Daily mix, em metal, com as fitas holográficas na metade da direita. Segue o rato quando ele anda por perto.
2. **Abrir pelo "Watch your 2026"**: o eclipse nasce no cartão (aura de metal, sem roxo) e a story aparece ao centro com as setas. **Fechar** com o ✕ ou com Esc: volta para dentro do cartão.

Testes: typecheck e a suite inteira no commit da 7.8.1, também numa cópia com CRLF (pelo `git archive`). No browser (com dados de exemplo, a Home pede login): a estreia, abrir pelo botão, fechar com Esc e com o ✕; a página do cartão do iPhone num iframe de 390, com a entrada e a inclinação simuladas. Nada visto num iPhone a sério.
