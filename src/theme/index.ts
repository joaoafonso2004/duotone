import { Platform } from 'react-native';

export const colors = {
  bg: '#060608',
  surface: '#14141C',
  surfaceHigh: '#1D1D28',
  surfacePressed: '#242433',
  // Um interruptor ligado no iPhone (22/12): era o branco do texto, com a bola branca por
  // cima, e não se via a bola. Neste cinzento ela destaca-se (3,3) e o trilho lê-se ligado.
  interruptor: '#8A8D97',
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.14)',

  text: '#E9EAEE',
  // O branco e o preto são os do PC (A7, 1/11). O branco é um pouco menos forte
  // do que o de antes, por isso os níveis subiram: o segundo a 62% (6,6 sobre o
  // fundo, o que tinha), e o terceiro a 52%, que dá 4,5 ou mais até na superfície
  // premida, o mínimo para texto normal. A 48% ficava nos 4,2.
  textSecondary: 'rgba(233,234,238,0.62)',
  textTertiary: 'rgba(233,234,238,0.52)',

  accent: '#8B5CF6',
  accentAlt: '#EC4899',
  accentSoft: 'rgba(139,92,246,0.16)',

  spotify: '#1DB954',
  spotifySoft: 'rgba(29,185,84,0.14)',
  youtube: '#FF4E45',
  youtubeSoft: 'rgba(255,78,69,0.14)',

  // Presenca: um amigo ligado. Estava escrito a mao em dois sitios com
  // dois verdes ligeiramente diferentes -- e um estado com significado,
  // por isso tem nome.
  online: '#7EDDB7',

  danger: '#FF453A',
  overlay: 'rgba(0,0,0,0.55)',
};

export const gradients = {
  aurora: ['#7C3AED', '#DB2777'] as const,
  auroraDim: ['rgba(124,58,237,0.35)', 'rgba(219,39,119,0.25)'] as const,
  fadeDown: ['rgba(6,6,8,0)', '#060608'] as const,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

/**
 * O ritmo da Home do iPhone (8/12, o João: "muito crowded", o Jump back in quase
 * em cima da linha de cima). 32 pt entre secções e 12 do título ao conteúdo,
 * iguais em todas: eram 16 entre umas, 0 antes do Jump back in e 8 no título.
 */
export const HOME = { entreSeccoes: spacing.xxl, tituloAoConteudo: spacing.md } as const;

/**
 * Os raios do iPhone (20/12, a fase 2 da auditoria de design): 6 · 8 · 12 · 18 · 24 ·
 * pílula, e os círculos (metade do lado). O 18 tomou o lugar do 16: já era o mais usado
 * depois do 12. `test-escalas.ts` falha com outro valor fora das exceções nomeadas.
 */
export const radii = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

/**
 * A letra do iPhone (20/12, a fase 2): oito tamanhos, 32 · 28 · 22 · 17 · 15 · 13 · 12 · 11
 * (o 32 é o título da Home, que o João quis como está), e dois pesos para destacar: 600
 * no texto e 800 nos títulos (o 700 fazia o mesmo papel que os dois, sem regra). A letra
 * de cartaz (o nome do artista, os números do Your 2026) fica fora, com nome, no
 * `test-escalas.ts`.
 */
export const type = {
  largeTitle: {
    fontSize: 32,
    fontWeight: '800' as const,
    letterSpacing: 0.2,
    color: colors.text,
  },
  title: {
    fontSize: 22,
    fontWeight: '800' as const,
    color: colors.text,
  },
  headline: {
    fontSize: 17,
    fontWeight: '600' as const,
    color: colors.text,
  },
  body: {
    fontSize: 15,
    fontWeight: '400' as const,
    color: colors.text,
  },
  caption: {
    fontSize: 13,
    fontWeight: '500' as const,
    color: colors.textSecondary,
  },
  micro: {
    fontSize: 11,
    fontWeight: '600' as const,
    letterSpacing: 0.6,
    textTransform: 'uppercase' as const,
    color: colors.textTertiary,
  },
};

export const shadows = {
  card: Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.35,
      shadowRadius: 16,
    },
    default: { elevation: 8 },
  }),
};

/** Altura do mini-player (usada para paddings de listas) */
export const MINI_PLAYER_HEIGHT = 64;

/**
 * Até onde o texto acompanha o "Tamanho do texto" do iOS.
 *
 * Sem limite nenhum, o texto crescia até ao tamanho máximo de acessibilidade
 * (mais de 3x) dentro de caixas de altura FIXA -- a barra dos separadores e
 * os cartões de 120 pt da Pesquisa
 * -- e saía delas ou era cortado. Os limites deixam-no crescer até onde a caixa
 * aguenta; o resto do texto (parágrafos, definições) cresce à vontade.
 * Por confirmar num iPhone com o texto no máximo (25/9).
 */
export const ESCALA_MAXIMA = {
  /** Caixas de altura fixa: a barra dos separadores. */
  fixa: 1.2,
  /** Linhas de lista e cartões: podem crescer um pouco mais. */
  lista: 1.4,
} as const;
