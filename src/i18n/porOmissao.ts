/**
 * O que todos os textos e botões do iPhone levam sem ninguém o pedir (23/12,
 * auditoria A6 e M8), no mesmo sítio onde se traduz (`jsx-runtime.ts`):
 *
 *  - um `<Text>` e um `<TextInput>` acompanham o "Tamanho do texto" do iOS até
 *    `ESCALA_MAXIMA.texto`. Só 28 ficheiros o tinham, e o resto crescia sem
 *    limite dentro de caixas de altura fixa. Quem precisa de menos diz-o
 *    (`maxFontSizeMultiplier`), e essa ganha;
 *  - um `<Pressable>` que faz alguma coisa é um botão para o VoiceOver, se não
 *    disser outra coisa;
 *  - e responde ao dedo (B8): sem resposta própria (um estilo em função, ou filhos em
 *    função), baixa a luz enquanto se carrega. Eram 124 botões mudos. Não responde
 *    quem não tem nada dentro (os fundos de fechar) nem quem enche tudo
 *    (`absoluteFill`: a capa do Discover); outro que não deva diz `style={() => …}`.
 *
 * Sem imports: testado em Node puro (`scripts/test-acessibilidade.ts`).
 */
export type PecasDoRn = { Text: unknown; TextoAnimado: unknown; TextInput: unknown; Pressable: unknown; /** `StyleSheet.absoluteFill`. */ cheio?: unknown };

export function porOmissao(tipo: unknown, props: any, c: PecasDoRn, limite: number): any {
  if (!props || typeof props !== 'object') return props;
  if (tipo === c.Text || (c.TextoAnimado && tipo === c.TextoAnimado) || tipo === c.TextInput) {
    return props.maxFontSizeMultiplier === undefined && props.allowFontScaling !== false
      ? { ...props, maxFontSizeMultiplier: limite } : props;
  }
  if (tipo === c.Pressable && (props.onPress || props.onLongPress) && props.accessible !== false) {
    const semPapel = props.accessibilityRole === undefined && props.role === undefined;
    const mudo = props.children != null && typeof props.children !== 'function'
      && typeof props.style !== 'function' && props.style !== c.cheio;
    if (!semPapel && !mudo) return props;
    const novas = { ...props };
    if (semPapel) novas.accessibilityRole = 'button';
    if (mudo) novas.style = comResposta(props.style);
    return novas;
  }
  return props;
}

/** Quanto baixa a luz de um botão carregado (a mais usada nos que já respondiam). */
export const LUZ_PREMIDA = 0.7;
const PREMIDO = { opacity: LUZ_PREMIDA };
/** A mesma função para o mesmo estilo: um botão que não mudou não se desenha outra vez por isto. */
const respostas = new WeakMap<object, (e: { pressed: boolean }) => unknown>();
const semEstilo = {};
function comResposta(estilo: any) {
  const chave = estilo && typeof estilo === 'object' ? estilo : semEstilo;
  let r = respostas.get(chave);
  if (!r) { r = ({ pressed }) => (pressed ? [estilo, PREMIDO] : estilo); respostas.set(chave, r); }
  return r;
}
