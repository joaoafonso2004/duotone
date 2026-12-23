/**
 * O que todos os textos e botões do iPhone levam sem ninguém o pedir (23/12,
 * auditoria A6 e M8), no mesmo sítio onde se traduz (`jsx-runtime.ts`):
 *
 *  - um `<Text>` e um `<TextInput>` acompanham o "Tamanho do texto" do iOS até
 *    `ESCALA_MAXIMA.texto`. Só 28 ficheiros o tinham, e o resto crescia sem
 *    limite dentro de caixas de altura fixa. Quem precisa de menos diz-o
 *    (`maxFontSizeMultiplier`), e essa ganha;
 *  - um `<Pressable>` que faz alguma coisa é um botão para o VoiceOver, se não
 *    disser outra coisa.
 *
 * Sem imports: testado em Node puro (`scripts/test-acessibilidade.ts`).
 */
export type PecasDoRn = { Text: unknown; TextoAnimado: unknown; TextInput: unknown; Pressable: unknown };

export function porOmissao(tipo: unknown, props: any, c: PecasDoRn, limite: number): any {
  if (!props || typeof props !== 'object') return props;
  if (tipo === c.Text || (c.TextoAnimado && tipo === c.TextoAnimado) || tipo === c.TextInput) {
    return props.maxFontSizeMultiplier === undefined && props.allowFontScaling !== false
      ? { ...props, maxFontSizeMultiplier: limite } : props;
  }
  if (tipo === c.Pressable && (props.onPress || props.onLongPress)
    && props.accessibilityRole === undefined && props.role === undefined && props.accessible !== false) {
    return { ...props, accessibilityRole: 'button' };
  }
  return props;
}
