/**
 * Onde está o desenho de um símbolo do Ionicons dentro da sua caixa (22/12), em partes do
 * tamanho. Medido na própria letra (`Ionicons.ttf`, a 400 px): todos têm a CAIXA do desenho
 * ao centro, mas o triângulo do play tem o peso à esquerda, e à vista parece torto.
 */

/** Quanto se puxa para a direita para o centro de massa ficar no centro do botão. */
const CENTRO: Readonly<Record<string, number>> = {
  // Os cantos são redondos: 0,082, e não os 0,104 de um triângulo de bicos.
  play: 0.082,
};
/** A folga vazia de cada lado do desenho. */
const FOLGA: Readonly<Record<string, number>> = {
  play: 0.188,
  pause: 0.28,
  shuffle: 0.092,
  'radio-outline': 0,
  'phone-portrait-outline': 0.217,
};

export const centroDoSimbolo = (nome: string): number => CENTRO[nome] ?? 0;
export const folgaDoSimbolo = (nome: string): number => FOLGA[nome] ?? 0;
/** Um símbolo que vai para uma pílula tem de estar medido (`test-centro-dos-botoes.ts`). */
export const simboloMedido = (nome: string): boolean => nome in FOLGA;
