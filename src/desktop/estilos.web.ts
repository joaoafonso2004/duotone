/**
 * Estilos partilhados do desktop.
 *
 * Vieram do `RootNavigator.web.tsx`, que tinha 2118 linhas com as doze paginas,
 * a casca e esta folha toda dentro. Era esta folha que prendia tudo junto: cada
 * pagina lia `styles`, por isso nenhuma podia sair do ficheiro sem ela sair
 * primeiro.
 *
 * Os valores saem de `tokens.web.ts`. Estilos NOVOS de uma pagina so devem
 * vir para aqui se forem MESMO partilhados; caso contrario ficam junto da
 * pagina que os usa, senao isto volta a crescer ate ao que era.
 */
import { StyleSheet } from 'react-native';
import { COR, ESP, ESTADO, FONT, RAIO, TIPO } from './tokens.web';

/**
 * A faixa de cima da janela, onde se arrasta e vivem os botões da janela. A
 * página do artista sobe para debaixo dela (15/11): a foto vai até ao limite.
 */
export const ALTURA_DA_BARRA_DA_JANELA = 38;

export const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COR.fundo, color: COR.texto } as any,
  // Fundo fotografico original da app, restaurado a pedido. Sangra alguns
  // pixels para o blur nao criar uma moldura nas extremidades da janela.
  backgroundImage: {
    position: 'absolute', top: -20, left: -20, right: -20, bottom: -20,
    width: 'calc(100% + 40px)' as any, height: 'calc(100% + 40px)' as any,
    resizeMode: 'cover', zIndex: 0, pointerEvents: 'none',
    filter: 'blur(16px) brightness(45%)',
  } as any,
  // Barra de título sem cor nem linha (9/11, o João: "detestamos estas barras"):
  // na app é só a faixa por cima da página onde se arrasta a janela, com a fila
  // e os botões da janela. A marca passou para o topo da lateral.
  titleBar: { height: ALTURA_DA_BARRA_DA_JANELA, backgroundColor: 'transparent', flexDirection: 'row', alignItems: 'stretch', zIndex: 20, WebkitAppRegion: 'drag' } as any,
  titleBrand: { width: 224, flexDirection: 'row', alignItems: 'center', paddingLeft: 15, gap: 9 }, titleText: { fontFamily: FONT.body, color: COR.textoMedio, fontSize: 12, fontWeight: '600' }, dragRegion: { flex: 1 }, windowButtons: { flexDirection: 'row', WebkitAppRegion: 'no-drag' } as any, windowButton: { width: 46, height: 37, alignItems: 'center', justifyContent: 'center' }, windowButtonHover: { backgroundColor: COR.hover }, closeHover: { backgroundColor: '#C42B3B' },
  // UMA superfície sem moldura (9/11, maquete `docs/barras-da-janela-maquete.html`,
  // opção A): a lateral, a página e o leitor encostam às bordas da janela e não há
  // fio entre eles. Era uma caixa de cantos redondos com contorno, recuada 8 px da
  // janela, e cada zona separada por um fio. O fundo (`panelOpacity`) vai na
  // `superficie`, que leva também o leitor: com ele de fora, a junção era um degrau.
  superficie: { flex: 1, minHeight: 0 },
  main: { flex: 1, flexDirection: 'row', minHeight: 0, backgroundColor: 'transparent', overflow: 'hidden' } as any,
  // A coluna da página: a faixa onde se arrasta a janela e, por baixo, a página e a fila.
  colunaDaPagina: { flex: 1, minWidth: 0, minHeight: 0 },
  // A marca da janela, no topo da lateral: arrasta a janela como a barra de título.
  marcaDaJanela: { height: 38, flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 22, WebkitAppRegion: 'drag' } as any,
  // A barra lateral vive na mesma superfície, sem fio: separa-a o espaço. A pega
  // de largura (`SeparadorDaLateral`) só se acende com o rato na junção.
  // A largura vem da variável `--dt-lateral` (31/10, `estadoDasBarras.web.ts`): a lateral é ajustável.
  sidebar: { width: 'var(--dt-lateral, 232px)' } as any, sidebarContent: { padding: ESP.md, paddingTop: ESP.xl }, navLabel: { ...TIPO.micro, color: COR.textoFraco, marginHorizontal: ESP.md, marginBottom: ESP.sm, marginTop: ESP.md }, navItem: { height: 38, paddingHorizontal: ESP.md, borderRadius: RAIO.cartao, flexDirection: 'row', alignItems: 'center', gap: ESP.md, marginBottom: 1 },
  // Realces de baixo contraste: com o `hover` e o `accentSoft` cheios, cada
  // linha lia-se como um cartãozinho independente.
  navHover: { backgroundColor: 'rgba(233,234,238,0.04)' },
  /** O realce que atravessa entre os separadores da barra lateral. Absoluto,
   * para o texto não se mexer enquanto ele anda. */
  navRealce: { position: 'absolute', left: ESP.md, right: ESP.md, top: 0, borderRadius: RAIO.cartao } as any, navText: { ...TIPO.corpo, color: COR.textoMedio, fontWeight: '500' as any, flex: 1 }, navTextActive: { color: COR.texto, fontWeight: '650' as any },
  account: { minHeight: 67, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 10 },
  accountPerfil: { flex: 1, minWidth: 0, borderTopWidth: 0, borderRadius: 8, marginLeft: 4, paddingHorizontal: 10 },
  accountDefinicoes: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, avatar: { width: 31, height: 31, borderRadius: RAIO.cartao, backgroundColor: COR.metalEscuro, alignItems: 'center', justifyContent: 'center' }, accountName: { fontFamily: FONT.body, color: COR.texto, fontSize: 12, fontWeight: '650' as any }, accountEmail: { fontFamily: FONT.mono, color: COR.textoFraco, fontSize: 10, marginTop: 2 }, ouvemComigo: { position: 'absolute', right: -6, top: -5, minWidth: 15, height: 15, paddingHorizontal: 3, borderRadius: 8, backgroundColor: '#C4C7CE', borderWidth: 2, borderColor: COR.painel, alignItems: 'center', justifyContent: 'center' }, ouvemComigoTexto: { fontFamily: FONT.body, color: '#060608', fontSize: 9, fontWeight: '800', lineHeight: 11 }, content: { flex: 1, minWidth: 0, minHeight: 0 } as any,
  auth: { flex: 1, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  // Um brilho que se desfaz (13/12): era um disco de cor lisa, e via-se meio círculo com a borda a direito.
  authGlow: { position: 'absolute', width: 1400, height: 1000, backgroundImage: 'radial-gradient(closest-side, rgba(233,234,238,.085), rgba(233,234,238,.03) 55%, transparent)', top: -560 } as any,
  authCard: { width: 440, maxWidth: 'calc(100vw - 48px)' as any, padding: ESP.xxl, borderRadius: RAIO.superficie, backgroundColor: COR.painel, borderWidth: 1, borderColor: COR.linha, boxShadow: '0 30px 100px rgba(0,0,0,.55)' } as any, authLogo: { flexDirection: 'row', gap: 5, marginBottom: 25 }, authTitle: { ...TIPO.titulo, color: COR.texto, fontSize: 28, fontWeight: '700' as any }, authBody: { ...TIPO.corpo, color: COR.textoMedio, lineHeight: 21, marginTop: ESP.sm, marginBottom: ESP.xl }, segment: { height: 38, padding: 3, borderRadius: 8, backgroundColor: COR.fundo, flexDirection: 'row', marginBottom: 18 }, segmentItem: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO.ctrl }, segmentActive: ESTADO.escolhido, segmentText: { fontFamily: FONT.body, color: COR.texto, fontSize: 12, fontWeight: '600' }, error: { fontFamily: FONT.body, color: '#FF858A', fontSize: 12, lineHeight: 17 }, authFoot: { fontFamily: FONT.mono, color: COR.textoFraco, fontSize: 10, marginTop: 20 }, authLegal: { fontFamily: FONT.body, color: COR.textoFraco, fontSize: 12, lineHeight: 17, textAlign: 'center' }, authLink: { color: COR.textoMedio, textDecorationLine: 'underline' },
  history: { paddingHorizontal: ESP.xxxl, marginBottom: 20 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 }, sectionTitle: { fontFamily: FONT.display, color: COR.texto, fontSize: 14, fontWeight: '700', flex: 1 }, textAction: { fontFamily: FONT.body, color: COR.metalClaro, fontSize: 12 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { height: 31, borderRadius: 16, paddingHorizontal: 11, borderWidth: 1, borderColor: COR.linha, flexDirection: 'row', alignItems: 'center', gap: 6 }, chipHover: { backgroundColor: COR.hover }, chipText: { fontFamily: FONT.body, color: COR.textoMedio, fontSize: 11 },
  songsToolbar: { paddingHorizontal: ESP.xxxl, paddingBottom: ESP.lg, flexDirection: 'row', alignItems: 'center', gap: ESP.md }, songsSearch: { width: 390, maxWidth: '55%' as any }, songsResultCount: { ...TIPO.numero, color: COR.textoFraco, marginLeft: 'auto' as any },
  cardTitle: { fontFamily: FONT.display, color: COR.texto, fontSize: 13, fontWeight: '650' as any, marginTop: 11 },
  playlistGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: ESP.xxl, rowGap: ESP.xxl },
  // `isolation`: a aura da cor (zIndex -1) fica atrás do mosaico mas dentro do cartão (8/11).
  playlistCard: { width: 200, isolation: 'isolate' } as any,
  // O mosaico do cartão leva o brilho de metal que segue o rato (o raio é o do mosaico).
  retratoDoCartao: { borderRadius: 14 },
  playlistArt: { width: 200, height: 200, borderRadius: 14, backgroundColor: COR.elevado, borderWidth: 1, borderColor: COR.linhaSuave, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: '0 15px 36px rgba(0,0,0,.22)' } as any,
  // A estrela dos favoritos, no canto da capa do artista. Fundo escuro porque
  // ela pousa em cima da capa, que pode ser clara.
  coracaoDoArtista: { position: 'absolute', top: 8, right: 8, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(6,6,8,0.66)' } as any,
  coracaoDoArtistaHover: { backgroundColor: 'rgba(6,6,8,0.88)' },
  // Um lançamento novo que ainda não se foi ver (10/10, state/novosLancamentos.ts).
  pontoNovo: { position: 'absolute', top: 10, left: 10, width: 12, height: 12, borderRadius: 6, backgroundColor: COR.metalClaro, borderWidth: 2, borderColor: 'rgba(6,6,8,0.8)' },
  playlistArtCell: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: COR.elevado, overflow: 'hidden' },
  // O mosaico (8/11, a maquete de 30/10): os quadros com uma linha escura de 2 px entre eles.
  playlistArtMosaico: { gap: 2, backgroundColor: COR.fundo },
  playlistArtRowMosaico: { flex: 1, width: '100%', flexDirection: 'row', gap: 2 },
  playlistTitle: { fontFamily: FONT.display, color: COR.texto, fontSize: 14, fontWeight: '650' as any, marginTop: ESP.md },
  playlistMeta: { ...TIPO.numero, color: COR.textoFraco, marginTop: ESP.xs },
  // A página de uma playlist sem o cabeçalho da `Page` (8/11): o voltar à esquerda,
  // à altura do título das outras páginas, e o cabeçalho com o mosaico logo a seguir.
  paginaDaPlaylist: { flex: 1, minWidth: 0 },
  voltarDaPlaylist: { flexDirection: 'row', paddingTop: ESP.xxl, marginBottom: ESP.lg },
  // A cor da capa no topo da playlist (8/11, `LavagemDaPlaylist`): por trás de tudo, sem rolar.
  lavagemDaPlaylist: { position: 'absolute', top: 0, left: 0, right: 0, height: 520 },
  detailHero: { minHeight: 210, flexDirection: 'row', alignItems: 'center', gap: ESP.xxl, paddingBottom: ESP.xxl, marginBottom: ESP.xl, borderBottomWidth: 1, borderBottomColor: COR.linhaSuave },
  detailHeroBody: { flex: 1, minWidth: 0 },
  detailHeroEyebrow: { ...TIPO.micro, color: COR.textoFraco, marginBottom: ESP.sm },
  detailHeroTitle: { fontFamily: FONT.display, color: COR.texto, fontSize: 34, lineHeight: 40, fontWeight: '720' as any, letterSpacing: -.55 },
  detailHeroMeta: { ...TIPO.corpo, color: COR.textoMedio, marginTop: ESP.sm },
  /** As ações ao lado do título de uma página: o play de metal fecha a linha. */
  accoesDaPagina: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm },
  detailHeroActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: ESP.sm, marginTop: ESP.xl },
  detailSearch: { width: 390, maxWidth: '60%' as any, marginBottom: ESP.xl },
  /** A barra da tabela: pesquisa à esquerda, ordenação à direita. A ordenação
   * esteve no cabeçalho, ao lado do Play, e não é uma acção sobre a playlist —
   * é o controlo da lista que está aqui por baixo. */
  detailToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: ESP.lg, marginBottom: ESP.xl },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 9, marginTop: 20 }, dialogBody: { fontFamily: FONT.body, color: COR.textoMedio, fontSize: 13, lineHeight: 20 }, formLabel: { fontFamily: FONT.mono, color: COR.textoFraco, fontSize: 9, fontWeight: '800', letterSpacing: 1.1, marginBottom: 8 }, destination: { minHeight: 43, paddingHorizontal: 12, borderRadius: RAIO.cartao, borderWidth: 1, borderColor: COR.linha, flexDirection: 'row', alignItems: 'center', gap: 10 },
  statsHero: { borderRadius: 12, padding: 22, marginBottom: 18 }, statsHeroLabel: { fontFamily: FONT.mono, color: '#FFF', fontSize: 10, fontWeight: '800', letterSpacing: 1.5, opacity: .85 }, statsHeroValue: { fontFamily: FONT.display, color: '#FFF', fontSize: 38, fontWeight: '800', marginTop: 6, letterSpacing: -.5 }, statsHeroNote: { fontFamily: FONT.body, color: '#FFF', fontSize: 11, marginTop: 4, opacity: .8 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 26 }, statsCell: { flexGrow: 1, flexBasis: 150, borderRadius: RAIO.cartao, borderWidth: 1, borderColor: COR.linha, backgroundColor: COR.painel, padding: 16 }, statsCellValue: { fontFamily: FONT.display, color: COR.texto, fontSize: 24, fontWeight: '800' },
  statsChart: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 140, marginTop: 10 }, statsRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 7, paddingHorizontal: 8, borderRadius: RAIO.cartao, cursor: 'pointer' } as any, statsRank: { fontFamily: FONT.mono, width: 18, textAlign: 'center', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  // As Definições (26/9): uma coluna ao centro, o índice das secções à
  // esquerda dela e a secção aberta à direita.
  definicoes: { width: '100%' as any, maxWidth: 980, alignSelf: 'center', paddingHorizontal: ESP.xxxl, paddingTop: ESP.xl, paddingBottom: ESP.xxxl },
  definicoesTitulo: { ...TIPO.display, color: COR.texto, lineHeight: 40, marginBottom: ESP.xl },
  definicoesCorpo: { flexDirection: 'row', alignItems: 'flex-start', gap: ESP.xxl },
  definicoesIndice: { width: 196, gap: 2, position: 'sticky' as any, top: 0 },
  definicoesIndiceEmLinha: { width: 'auto' as any, position: 'relative' as any, flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  definicoesItem: { height: 40, borderRadius: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 11 },
  definicoesItemHover: { backgroundColor: 'rgba(233,234,238,0.04)' },
  definicoesItemAtivo: { backgroundColor: 'rgba(233,234,238,0.08)' },
  definicoesItemTexto: { ...TIPO.corpo, color: COR.textoMedio, fontWeight: '600' as any },
  definicoesPainel: { flex: 1, minWidth: 0 },
  settingsCard: { width: '100%' as any, maxWidth: 720, borderRadius: RAIO.cartao, borderWidth: 1, borderColor: COR.linha, backgroundColor: COR.painel, overflow: 'hidden' }, settingsCardTitle: { height: 53, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1, borderBottomColor: COR.linha }, settingLine: { minHeight: 52, paddingHorizontal: 17, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COR.linha, flexDirection: 'row', alignItems: 'center', gap: 12 }, settingHover: { backgroundColor: COR.hover }, settingAcesa: { backgroundColor: COR.metalSuave }, settingLabel: { ...TIPO.corpo, color: COR.texto, fontWeight: '600' as any }, settingValue: { fontFamily: FONT.body, color: COR.textoMedio, fontSize: 12, textAlign: 'right', maxWidth: 230 }, settingDescription: { fontFamily: FONT.body, color: COR.textoMedio, fontSize: 12, lineHeight: 17, marginTop: 3 },
  player: {
    // Sem linha por cima (9/11): a lista da página desvanece antes de lhe chegar
    // (`rolo-da-pagina`). Os 24 px de lado são os 8 de margem e os 16 de antes.
    height: 72, backgroundColor: 'transparent',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: ESP.xl, zIndex: 25,
  }, playerTrack: { width: '30%', minWidth: 210, maxWidth: 390, flexDirection: 'row', alignItems: 'center', gap: ESP.xs }, playerTrackLink: { maxWidth: '100%', minWidth: 0, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: ESP.md }, playerSave: { flexShrink: 0 }, playerTitle: { ...TIPO.corpo, color: COR.texto, fontWeight: '600' as any, minWidth: 0, flexShrink: 1 }, playerArtista: { ...TIPO.corpo, fontSize: 12, color: COR.textoMedio, marginTop: 1 }, playerCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', maxWidth: 760 }, playerControls: { flexDirection: 'row', alignItems: 'center', gap: 6 }, playButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginHorizontal: 5 }, progressRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 3 }, timeText: { ...TIPO.numero, minWidth: 42, color: COR.textoFraco, fontSize: 11, textAlign: 'center' }, progressHit: { flex: 1, height: 14, justifyContent: 'center', cursor: 'pointer' } as any, progressTrack: { height: 3, marginBottom: 1, backgroundColor: '#353540', borderRadius: 2, overflow: 'hidden' }, progressFill: { height: 3, backgroundColor: COR.texto, borderRadius: 2 }, marcaDoRefraoRotulo: { fontFamily: FONT.body, fontSize: 11, color: COR.textoMedio }, playerRight: { width: '30%', minWidth: 120, maxWidth: 390, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' }, playerError: { fontFamily: FONT.body, color: COR.erro, fontSize: 10, maxWidth: 220 },
  volumeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: 16 }, volumeHit: { width: 90, height: 14, justifyContent: 'center', cursor: 'pointer' } as any, volumeTrack: { height: 3, marginBottom: 1, backgroundColor: '#353540', borderRadius: 2, overflow: 'hidden' }, volumeFill: { height: 3, backgroundColor: COR.texto, borderRadius: 2 },

  // ---------------------------------------------------------------- social --


  // --- caixa de entrada ---
  // --- conversa ---

  // ------------------------------------------------------------ now playing --
  // Tudo sai dos tokens. O que substitui: raios de 12, 18 e 20, superficies
  // marteladas fora da paleta (#101016, #14141d, rgba(255,255,255,.02)),
  // fontes de 9, 10, 12, 16 e 22 px e pesos 500/600/700/800.
  // O Now Playing ("A+", 25/9): a página inteira é dele, sem cabeçalho de
  // página. Ver lib/leitorDoPc.ts para as medidas.
  npPagina: { flex: 1, minWidth: 0, position: 'relative', overflow: 'hidden' },
  npTopo: { height: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 32 },
  npVoltar: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(233,234,238,0.06)', transition: 'background-color 160ms var(--dt-curva)' } as any,
  npVoltarHover: { backgroundColor: 'rgba(233,234,238,0.12)' },
  npOrigem: { minWidth: 0, flexShrink: 1, gap: 1 },
  npOrigemAntes: { ...TIPO.legenda, color: COR.textoFraco, letterSpacing: 0.2 },
  npOrigemLinha: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0 },
  npOrigemNome: { ...TIPO.corpo, color: COR.texto, fontWeight: '600' as any, flexShrink: 1 },
  npOrigemNomeHover: { textDecorationLine: 'underline' },
  npGrelha: { flex: 1, minHeight: 0, flexDirection: 'row', alignItems: 'stretch', gap: 64, paddingHorizontal: 40, paddingTop: ESP.xs },
  npEstreito: { paddingHorizontal: 40, paddingTop: ESP.xs, paddingBottom: ESP.xxl },
  npLado: { flexShrink: 0 },
  // O fundo: a capa desfocada e um véu. `inset` negativo e escala para o
  // desfoque não mostrar as bordas claras da imagem.
  npFundo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  npFundoCapa: {
    position: 'absolute', top: -80, left: -80, right: -80, bottom: -80,
    backgroundSize: 'cover', backgroundPosition: 'center',
    filter: 'blur(70px) saturate(1.2) brightness(.62)', transform: [{ scale: 1.1 }],
  } as any,
  // A cor da capa na janela inteira (26/9): por baixo da barra de título, da
  // lateral e do leitor. O véu escurece a lateral (os primeiros ~240 px) para
  // o texto se ler, e o lado da fila e o fundo como no Now Playing.
  janelaCor: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' } as any,
  janelaCorVeu: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundImage: 'linear-gradient(90deg,rgba(6,6,8,.46) 0px,rgba(6,6,8,.40) 240px,rgba(6,6,8,.30) 34%,rgba(6,6,8,.46) 55%,rgba(6,6,8,.72) 72%,rgba(6,6,8,.82) 100%),'
      + 'linear-gradient(180deg,rgba(6,6,8,.18) 0px,rgba(6,6,8,0) 90px,rgba(6,6,8,0) 58%,rgba(6,6,8,.86) 100%)',
  } as any,
  // A sala do Palco (8/12, a Home): o mesmo lugar da cor na janela, com um véu que só
  // escurece a lateral e o leitor. O meio, onde vive o palco, fica com a cor toda.
  salaNaPagina: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden', zIndex: 0 } as any,
  salaSemGl: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as any,
  salaVeu: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundImage: 'linear-gradient(90deg,rgba(6,6,8,.58) 0px,rgba(6,6,8,.50) 240px,rgba(6,6,8,.06) 320px,rgba(6,6,8,0) 60%),'
      + 'linear-gradient(180deg,rgba(6,6,8,0) 0px,rgba(6,6,8,0) 72%,rgba(6,6,8,.80) 100%)',
  } as any,
  salaVeuNaPagina: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundImage: 'linear-gradient(180deg,rgba(6,6,8,0) 0px,rgba(6,6,8,0) 70%,rgba(6,6,8,.6) 100%)',
  } as any,
  npFundoVeu: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundImage: 'linear-gradient(90deg,rgba(6,6,8,.30) 0%,rgba(6,6,8,.42) 45%,rgba(6,6,8,.72) 68%,rgba(6,6,8,.82) 100%),'
      + 'linear-gradient(180deg,rgba(6,6,8,0) 55%,rgba(6,6,8,.85) 100%)',
  } as any,
  // A foto do artista no fundo (5/11, "Now Playing background: Artist photo"):
  // nítida e um pouco escurecida, porque uma foto clara não é uma capa desfocada.
  npFundoFoto: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundSize: 'cover',
    filter: 'saturate(1.05) brightness(.78)',
  } as any,
  // O véu do layout Cinema (5/11, a maquete `docs/now-playing-cinema-maquete.html`):
  // escuro à esquerda, onde vive o título enorme, mais leve no meio para o fundo
  // se ver, e escuro em cima e em baixo para a barra de título e o leitor.
  cinemaVeu: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundImage: 'linear-gradient(180deg,rgba(6,6,8,.72) 0px,rgba(6,6,8,0) 150px),'
      + 'linear-gradient(0deg,rgba(6,6,8,.96) 0px,rgba(6,6,8,.6) 110px,rgba(6,6,8,0) 300px),'
      + 'linear-gradient(90deg,rgba(6,6,8,.95) 0px,rgba(6,6,8,.86) 230px,rgba(6,6,8,.58) 44%,rgba(6,6,8,.2) 64%,rgba(6,6,8,.42) 82%,rgba(6,6,8,.7) 100%)',
  } as any,
  // Os dois pontos por baixo da capa (capa / letras), como no iPhone.
  npPontos: { flexDirection: 'row', justifyContent: 'center', gap: 2, marginTop: ESP.sm },
  npPontoAlvo: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' } as any,
  npPonto: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(233,234,238,.28)' },
  npPontoAtivo: { backgroundColor: COR.texto },
  npIcones: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: ESP.md, marginLeft: -8 },
  npIconesFio: { width: 1, height: 18, backgroundColor: COR.linha, marginHorizontal: 10 },
  /** Nome e artista, um por linha. Estiveram na mesma linha dos ícones, onde o
   * título competia por largura com quatro botões e era cortado a meio -- e o
   * artista não aparecia como texto em lado nenhum. */
  npIdentidade: { marginTop: ESP.sm, gap: 2 },
  npArtista: { ...TIPO.corpo, fontSize: 16, color: COR.textoMedio },
  npArtistaHover: { color: COR.texto, textDecorationLine: 'underline' as const },
  /**
   * O ALVO do toque, que é outra coisa que o texto.
   *
   * As duas linhas acima são estilo de TEXTO -- `color` e sublinhado -- e
   * estavam a ser postas no `Pressable`, que aqui é uma View. A `color` do
   * `<Text>` lá dentro ganhava sempre à que vinha do pai, por isso passar o
   * rato por cima não mudava nada, e o nome lia-se como texto morto. Agora o
   * realce vive no `<Text>` e a View trata só do alvo.
   *
   * O cursor é explícito porque nesta app é sempre explícito -- ver o
   * `statsRow`, o `progressHit` e o `volumeHit`. Sem ele o ponteiro fica em
   * seta, que é a primeira coisa a dizer "isto não se clica".
   */
  npArtistaAlvo: { alignSelf: 'flex-start' as const, cursor: 'pointer' } as any,
  /** Sem artista a que ir, o alvo continua lá mas não se anuncia. */
  npArtistaAlvoInerte: { cursor: 'default' } as any,
  npTitulo: { fontFamily: FONT.display, color: COR.texto, fontSize: 30, fontWeight: '700' as any, letterSpacing: -.5, lineHeight: 36 },
  // A fila e uma coluna editorial aberta, nao outra caixa dentro da pagina.
  // As linhas e o destaque da proxima faixa chegam para lhe dar estrutura.
  // A fila é um cartão (30/10, da maquete): redondo, com uma borda fina e um fundo de vidro, em vez de uma lista solta.
  npFila: { flex: 1, minWidth: 300, minHeight: 0, borderRadius: 22, borderWidth: 1, borderColor: COR.linhaSuave,
    backgroundColor: 'rgba(8,8,12,.5)', paddingHorizontal: ESP.lg, paddingTop: ESP.md, overflow: 'hidden' } as any,
  // A que toca, à cabeça da fila (25/11, a proposta A da maquete do cartão): o rótulo em letra
  // técnica, a capa, o nome, o tempo e um fio de progresso por baixo. Era uma barra cinzenta acesa.
  npAgora: { paddingHorizontal: ESP.sm, paddingTop: ESP.md },
  npAgoraLinha: { flexDirection: 'row', alignItems: 'center', gap: ESP.md, marginTop: ESP.md },
  npAgoraTitulo: { ...TIPO.seccao, color: COR.texto },
  npAgoraArtista: { ...TIPO.legenda, color: COR.textoMedio, marginTop: 3 },
  npAgoraTempo: { ...TIPO.numero, color: COR.textoFraco },
  npFio: { height: 2, borderRadius: 1, backgroundColor: 'rgba(233,234,238,.08)', marginTop: ESP.md, overflow: 'hidden' },
  // Cresce por `scaleX` (no compositor), como o fio de quem ouve na lateral.
  npFioFeito: { height: 2, backgroundColor: COR.texto, transformOrigin: '0 50%' } as any,
  // A letra técnica dos rótulos ("NOW PLAYING", "NEXT · 12 SONGS"): a mesma do About.
  npMicro: { ...TIPO.micro, color: COR.textoFraco },
  // "Next · 12 songs" e quanto falta, por cima das próximas.
  npProximas: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm, minHeight: 36, paddingHorizontal: ESP.sm, paddingTop: ESP.lg, paddingBottom: ESP.xs },
  // A cabeça do cartão: as abas e os botões da fila, com um fio por baixo.
  npFilaCabeca: { flexDirection: 'row', alignItems: 'stretch', gap: ESP.md, height: 46, paddingHorizontal: ESP.sm,
    boxShadow: 'inset 0 -1px 0 rgba(233,234,238,.07)' } as any,
  npAbas: { flexDirection: 'row', alignItems: 'stretch', gap: 26 },
  // "Playing from Liked Songs" no painel da direita, à esquerda da linha do Radio.
  npOrigemNoPainel: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm, minWidth: 0, flexShrink: 1 },
  npOrigemNoPainelNome: { ...TIPO.corpo, fontSize: 13, fontWeight: '600' as any, color: COR.texto, flexShrink: 1 },
  // Uma aba: texto, e na escolhida a linha de aço (`ESTADO.linhaEscolhida`), assente no fio.
  npAba: { flexDirection: 'row', alignItems: 'flex-end', gap: 7, paddingBottom: 13 },
  npAbaTexto: { fontFamily: FONT.display, fontSize: 15, fontWeight: '650' as any, color: COR.textoMedio },
  // Os botões da fila (baralhar, guardar, limpar), ou o que se faz com as escolhidas.
  npFilaAcoes: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  npFilaHeading: { ...TIPO.seccao, fontSize: 18, color: COR.texto },
  npFilaContagem: { ...TIPO.numero, color: COR.textoFraco },
  npFilaLimpar: { paddingHorizontal: ESP.sm, paddingVertical: 4, borderRadius: RAIO.cartao },
  npFilaLimparTexto: { ...TIPO.corpo, fontSize: 13, color: COR.textoMedio, fontWeight: '600' as any },
  // "Back to Liked Songs · 43 left" (9/11): uma linha inteira, com o hover do Save e do Clear.
  npFilaVoltar: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm, minHeight: 32, paddingHorizontal: ESP.sm, marginBottom: ESP.sm, borderRadius: RAIO.cartao },
  npFilaVoltarDetalhe: { ...TIPO.legenda, color: COR.textoFraco },
  // O X da linha (28/11): à direita do "43 left", do tamanho de um botão pequeno.
  npFilaVoltarFechar: { width: 22, height: 22, marginRight: -4, borderRadius: RAIO.ctrl, alignItems: 'center', justifyContent: 'center' },
  npRadioErro: { ...TIPO.legenda, color: COR.textoMedio, paddingHorizontal: ESP.sm, paddingBottom: ESP.sm },
  npFilaTitulo: { ...TIPO.corpo, color: COR.texto, fontWeight: '550' as any },
  npFilaDuracao: { ...TIPO.numero, color: COR.textoFraco, marginLeft: ESP.sm },
  // O número da linha da fila (25/11): na coluna da esquerda, alinhado à direita.
  npFilaNumero: { ...TIPO.numero, color: COR.textoFraco, textAlign: 'right' },
  npFilaFim: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm, marginTop: ESP.sm, marginHorizontal: ESP.sm, paddingTop: ESP.md, borderTopWidth: 1, borderTopColor: COR.linhaSuave },
  npFilaFimTexto: { ...TIPO.legenda, color: COR.textoFraco },
});
