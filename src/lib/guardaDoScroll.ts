/**
 * Um toque que caiu numa página a rolar não muda nada (31/12, o João: "quando estou a
 * fazer scroll clico muitas vezes em botões", nas Definições; o "Tab bar labels" ficou
 * desligado sem ele dar por isso).
 *
 * O React Native já não deixa carregar num `Pressable` com a página a deslizar, mas um
 * interruptor é uma vista do iOS e não passa por aí: o dedo que pára a página em cima
 * dele muda-o. E logo a seguir a parar, um botão também já respondia.
 *
 * Só ouve o começo e o fim de cada movimento: nada corre por fotograma. Sem imports:
 * `scripts/test-guarda-do-scroll.ts`.
 */

/** Depois de a página parar, quanto se espera até um toque contar. */
export const PAUSA_DEPOIS_DO_SCROLL_MS = 200;
/** Quanto depois de levantar o dedo pode ainda chegar o que ele mudou (o interruptor avisa depois). */
export const RESTO_DO_TOQUE_MS = 400;
/** Um fim que nunca chegou não pode trancar a página. */
export const INERCIA_MAXIMA_MS = 8000;

/** Uma barra dentro de uma página: o dedo só é dela na horizontal (a do `Deslizador`, 28/11). */
export const ARRASTO_NA_PAGINA: { activeOffsetX: [number, number]; failOffsetY: [number, number] } = {
  activeOffsetX: [-6, 6], failOffsetY: [-8, 8],
};
/** Um arrasto que falhou sem sair do sítio é um toque na barra; um que andou foi a página a rolar. */
export function foiToqueParado(e: { translationX: number; translationY: number }): boolean {
  return Math.abs(e.translationX) < 6 && Math.abs(e.translationY) < 6;
}

export function criarGuardaDoScroll(agora: () => number = Date.now) {
  let aArrastar = false;
  let deslizaDesde: number | null = null;
  let parouEm = -Infinity;
  let suspeito = false;
  let comODedo = false;
  let levantouEm = -Infinity;

  const aMexer = () => aArrastar
    || (deslizaDesde !== null && agora() - deslizaDesde < INERCIA_MAXIMA_MS)
    || agora() - parouEm < PAUSA_DEPOIS_DO_SCROLL_MS;

  return {
    comecouArrasto() { aArrastar = true; },
    acabouArrasto() { aArrastar = false; parouEm = agora(); },
    comecouInercia() { deslizaDesde = agora(); },
    acabouInercia() { deslizaDesde = null; parouEm = agora(); },
    /** O primeiro dedo pousou. Pousar pára a página, e por isso o movimento acaba aqui. */
    pousou(dedos = 1) {
      if (dedos > 1) return;
      suspeito = aMexer();
      comODedo = true;
      if (aArrastar || deslizaDesde !== null) parouEm = agora();
      aArrastar = false;
      deslizaDesde = null;
    },
    levantou() { comODedo = false; levantouEm = agora(); },
    /** A página está a rolar, ou parou agora mesmo. */
    aMexer,
    /** O que este toque quer mudar pode mudar? */
    valeu(): boolean {
      if (aMexer()) return false;
      return !(suspeito && (comODedo || agora() - levantouEm < RESTO_DO_TOQUE_MS));
    },
  };
}
export type GuardaDoScroll = ReturnType<typeof criarGuardaDoScroll>;
