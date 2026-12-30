import { StyleSheet } from 'react-native';
import { LADO_DO_PLAY, RAIO_DA_CAPA } from '../lib/medidasDoLeitor';
import { MUSICA_NO_VIDRO } from '../lib/vidroDaBase';
import { colors, MINI_PLAYER_HEIGHT, radii, spacing, type } from '../theme';
import { TOQUE_DA_BARRA } from './ProgressBar';

/** As medidas e os estilos do leitor do iPhone. Saíram do `PlayerRoot.tsx` a 30/12. */
export const HEADER_H = 44;
/** O cinzento claro do que se lê por cima da capa desfocada (o `textSecondary` perdia-se numa capa clara). */
export const COR_SOBRE_A_CAPA = '#D3D5DC';
/** O espaçamento entre as letras da marca. Ver o `brandName`. */
export const ESPACO_DA_MARCA = 2.6;
/**
 * O −15/+15 de um episódio (e de uma música, com a opção): a seta redonda (o `refresh` do Ionicons) e o número dentro.
 *
 * O círculo do `refresh` não está ao meio do desenho: a seta ocupa o topo, e o centro
 * do círculo fica 38/512 do lado abaixo do centro da caixa (medido na fonte). O número,
 * centrado na caixa, ficava 2,5 pt acima do centro do círculo e tocava na ponta da
 * seta (17/12, feedback com um print: "these icons seem to be out of alignment").
 * Desce até ao centro do círculo e mais 1 pt: a ponta da seta entra 4,2 pt acima do
 * centro, e assim ficam 1,5 pt por cima dos algarismos e 1,2 pt nos cantos de baixo.
 */
export const LADO_DO_SALTO = 34;
export const DESCIDA_DO_NUMERO_DO_SALTO = LADO_DO_SALTO * (38 / 512) + 1;

export const styles = StyleSheet.create({
  // O leitor sem música (1/12): montado, mas não se vê (`ultimaRef`).
  parado: { opacity: 0 },
  bodyScroll: { flex: 1 },
  staticBody: {
    /**
     * O corpo ocupa o que sobra e reparte-o.
     *
     * O `flexGrow` perdeu-se num refactor, e sem ele os espaçadores não têm o
     * que repartir: a capa, o título, os controlos e o Queue/EQ ficavam
     * colados uns aos outros com um terço do ecrã vazio por baixo. Num `ScrollView` é o `contentContainerStyle` que precisa do
     * `flexGrow: 1` -- o `flex: 1` aqui não faz nada, porque o contentor de
     * conteúdo não tem altura própria para dividir.
     */
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
  },
  /**
   * Os três espaços do corpo: por cima do título, entre o artista e a barra, e
   * entre o play e o Queue/EQ. Crescem por igual; o mínimo é o que impede um
   * ecrã pequeno (ou o texto aumentado) de os colar.
   */
  sombraDoTopo: { position: 'absolute', left: 0, right: 0 },
  folga: {
    flexGrow: 1,
    minHeight: spacing.lg,
  },
  // Os pontos do cubo trazem 7 de margem por baixo. Descontam-se, e mais um,
  // para o espaço que se VÊ entre os pontos e o título ser igual aos outros.
  folgaDeCima: {
    marginTop: -8,
  },
  // O espaço que se vê começa na pista, não nos 12 de toque invisível por cima.
  folgaAntesDaBarra: {
    marginBottom: -TOQUE_DA_BARRA,
  },
  bottomGroup: {
    width: '100%',
    alignItems: 'center',
    // Sem `marginTop`: a separação do transporte vem do espaçador de baixo
    // (`folga`). Somar-lhe uma margem era pedir duas vezes o mesmo espaço.
  },
  // 15/11: a largura vem do rótulo (48 no mínimo), numa linha só: em francês
  // "File d'attente" e "Égaliseur" partiam-se em duas, desalinhadas do ícone.
  utilityIconBtn: {
    minWidth: 48,
    paddingHorizontal: 2,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 5,
  },
  utilityIconLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COR_SOBRE_A_CAPA,
  },
  full: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
  topTint: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 320,
  },
  fullHeader: {
    height: HEADER_H,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  headerCenter: {
    // Empilhada: símbolo em cima, nome por baixo. Era um override inline no
    // JSX; ao passar para aqui tem de trazer o `column` atrás, senão a marca
    // volta a deitar-se ao lado do símbolo.
    flexDirection: 'column',
    alignItems: 'center',
    gap: 1,
  },
  brandName: {
    ...type.micro,
    fontSize: 11,
    letterSpacing: ESPACO_DA_MARCA,
    fontWeight: '600',
    /**
     * O acerto que faz a marca ficar mesmo ao centro.
     *
     * O `letterSpacing` acrescenta espaço depois de CADA letra, incluindo a
     * última. A caixa do texto fica com esse espaço à direita sem nada lá
     * dentro, e ao centrá-la as letras assentam meio espaço à esquerda do
     * centro -- o que se vê como o símbolo desviado para a direita, porque
     * esse está bem centrado.
     *
     * Um `padding` igual do lado esquerdo devolve a simetria: as letras
     * passam a ter o mesmo vazio dos dois lados, e o centro da caixa volta a
     * ser o centro do que se lê. Tem de ser o MESMO valor do espaçamento, e é
     * por isso que os dois saem da mesma constante em vez de serem dois
     * números escritos à mão que podem divergir.
     */
    paddingLeft: ESPACO_DA_MARCA,
  },
  /**
   * A área de toque dos botões de transporte -- anterior, seguinte, repetir.
   *
   * A escala visual pode mudar sem reduzir os alvos de toque de 48 pt.
   */
  // Os ±15 s de uma música (20/12), por baixo do transporte.
  saltosDaMusica: { flexDirection: 'row', alignSelf: 'center', gap: spacing.xl, marginBottom: spacing.sm },
  // O −15/+15 (9/12): o número dentro da seta redonda, a 11 pt, no centro do círculo e
  // não da caixa (ver o DESCIDA_DO_NUMERO_DO_SALTO). A cor vem do `DesenhoDoSalto`.
  numeroDoSalto: {
    position: 'absolute', fontSize: 11, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'],
    transform: [{ translateY: DESCIDA_DO_NUMERO_DO_SALTO }],
  },
  velocidadeDoEpisodio: { fontSize: 15, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  transportButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /**
   * Ligeira, e ligeira a serio.
   *
   * O que se quer e a capa parecer pousada, nao recortada: um halo curto por
   * baixo e quase nada aos lados. Dai o deslocamento so na vertical, a
   * opacidade a menos de metade, e um raio largo -- uma sombra apertada
   * desenha um contorno, e um contorno le-se como uma moldura.
   *
   * O `elevation` e para o Android; o resto e o iOS, que e onde isto se ve.
   */
  sombraDaCapa: {
    borderRadius: RAIO_DA_CAPA,
    backgroundColor: '#000',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  artworkWrap: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  bigArtwork: {
    borderRadius: 16, // o raio de antes da escala de 20/12: o leitor não muda sem o João pedir
    backgroundColor: colors.surfaceHigh,
  },
  artFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
  },
  fullBody: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: 56,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  // O lugar dos pontos que saíram (8/12): a mesma altura, para nada se mexer.
  pontosDoCubo: {
    flexDirection: 'row',
    justifyContent: 'center',
    height: 6,
    // Sete e não dez: isto é a terceira de quatro margens entre a capa e o
    // título, e somadas davam um vazio que não era decisão de ninguém.
    marginBottom: 7,
  },
  // O botão do relatório, no lugar dos pontos. Absoluto para não mexer no espaço
  // entre a capa e o título quando aparece.
  botaoDoRelatorio: {
    position: 'absolute',
    top: -9,
    height: 24,
    paddingHorizontal: 11,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  textoDoRelatorio: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '600' },
  // O coração e as reticências: o mesmo alvo dos dois lados, sem círculo.
  ladoDoTitulo: {
    width: 44,
    height: 44,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textosDoTitulo: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  artistaDoTitulo: {
    marginTop: 4,
    alignSelf: 'center',
    maxWidth: '100%',
  },
  // Os vários artistas (1/12): ao centro como o título, ou à esquerda com ele.
  variosArtistas: { textAlign: 'center', lineHeight: 22 },
  variosAEsquerda: { alignSelf: 'flex-start', textAlign: 'left' },
  actionsBtnActive: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderColor: colors.border,
  },
  trackTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.6,
  },
  // Ao centro, entre dois botões e numa linha só, um título grande enchia a caixa e
  // desvanecia quase sempre.
  trackTitleAoCentro: { fontSize: 22, letterSpacing: -0.4 },
  trackArtist: {
    fontSize: 17,
    fontWeight: '500',
    color: COR_SOBRE_A_CAPA,
  },
  controls: {
    width: '100%',
    // Da pista aos tempos e dos tempos à fila de botões. O ar por cima vem do
    // espaçador, que tem mínimo -- já não é preciso uma margem aqui.
    gap: 20,
  },
  repeatOneBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    minWidth: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  repeatOneText: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.bg,
  },
  playBtn: {
    // Um pouco maior do que os 54 que eram: e o alvo principal do ecra e o
    // unico que se carrega sem olhar.
    width: LADO_DO_PLAY,
    height: LADO_DO_PLAY,
    borderRadius: LADO_DO_PLAY / 2,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // O botão play em anel ou só o ícone (10/10, personalização).
  playAnel: { backgroundColor: 'transparent', borderWidth: 2 },
  playIcone: { backgroundColor: 'transparent' },
  // O metal (23/11): quem pinta é o disco (components/DiscoDeMetal.tsx).
  playMetal: { backgroundColor: 'transparent' },
  // "Playing from" no topo (o G1).
  origemDoTopo: { alignItems: 'center', maxWidth: 240 },
  textoDoOlho: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: COR_SOBRE_A_CAPA },
  nomeDaOrigem: { fontSize: 17, lineHeight: 22, fontWeight: '600', color: colors.text, maxWidth: 240 },
  textosAEsquerda: { alignItems: 'flex-start' },
  dimmed: {
    opacity: 0.3,
  },
  sourceNote: {
    ...type.caption,
    fontSize: 11,
    textAlign: 'center',
    marginTop: spacing.lg,
    color: colors.textTertiary,
  },
  upNextCard: {
    marginTop: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: 16, // o raio de antes da escala de 20/12: o leitor não muda sem o João pedir
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
  },
  upNextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
  },
  upNextArt: {
    width: 36,
    height: 36,
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: colors.surfaceHigh,
  },
  // A linha da música na cápsula de vidro dela (o Liquid Glass, `lib/vidroDaBase.ts`):
  // as margens da cápsula, e o arredondado corta a barra de progresso nas pontas.
  miniNoVidro: { left: MUSICA_NO_VIDRO.margem, right: MUSICA_NO_VIDRO.margem, height: MUSICA_NO_VIDRO.altura, borderRadius: MUSICA_NO_VIDRO.altura / 2, borderCurve: 'continuous' },
  miniInnerNoVidro: { paddingLeft: MUSICA_NO_VIDRO.dentro, paddingRight: 8 },
  miniTrackNoVidro: { left: MUSICA_NO_VIDRO.progressoEsquerda, right: MUSICA_NO_VIDRO.progressoDireita, bottom: MUSICA_NO_VIDRO.progressoFundo },
  // A capa do mini no vidro (28/11): mais pequena e de cantos redondos, como a cápsula.
  miniArtNoVidro: { width: MUSICA_NO_VIDRO.capa, height: MUSICA_NO_VIDRO.capa, borderRadius: MUSICA_NO_VIDRO.raioDaCapa },
  // A capa do mini dentro da moldura (28/11): recorta-se a si própria, porque na
  // aterragem a moldura ainda não corta (o leitor está aberto). A mesma curva da
  // moldura, para não mudar nada quando ela passa a cortar.
  capaDoMiniNaMoldura: { overflow: 'hidden', backgroundColor: '#000' },
  // Sem fundo nem moldura (3/10): o vidro é da base (components/Doca.tsx), e a
  // linha está por cima dele. Era um cartão opaco pousado na barra.
  mini: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: MINI_PLAYER_HEIGHT,
    overflow: 'hidden',
  },
  miniInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
    paddingRight: 10,
  },
  miniVideoSlot: {
    width: 48,
    height: 48,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  miniArt: {
    width: 48,
    height: 48,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  miniBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniTrack: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 0,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  miniTrackFill: {
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.text,
  },
  accaoDoErro: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  toast: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.surfaceHigh,
    borderColor: colors.borderStrong,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  toastText: {
    ...type.caption,
    color: colors.text,
    flex: 1,
  },
});
