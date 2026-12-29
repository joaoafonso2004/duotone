/**
 * As regras do metal dos plays no PC (C3, 1/11; o metal com a luz calculada desde 22/12,
 * `lib/metal.ts`).
 *
 * Parado, o disco é uma imagem que o `metalDoPc.web.ts` pinta ao abrir (variáveis do `:root`;
 * o degradê é o que fica se não a houver). Com o rato em cima, ou a carregar, a camada
 * `reflexo` recebe um canvas com a peça ao vivo; o símbolo está sempre por cima. As regras
 * vivem em dois documentos, a casca e o mini leitor, e saem daqui para serem iguais.
 */
import { ocuparLuz } from '../lib/luz';
import { moverLuz } from './metalDoPc.web';

/** Com que se escreve em cima do metal: escuro nos claros, claro no titânio. */
export const TINTA_NO_METAL = 'var(--metal-tinta, #0b0c10)';
export const CONTAGEM_NO_METAL = 'var(--metal-contagem, rgba(20,20,24,.66))';
const SEM_IMAGEM = 'radial-gradient(circle at 50% 36%, #c4c7ce 0%, #8f929b 48%, #5c5f68 100%)';
const DISCO = `var(--metal-disco, ${SEM_IMAGEM}) center / 100% 100% no-repeat`;
/** O fio escuro separa o metal do que está atrás; a sombra pousa-o. */
const SOMBRA = '0 0 0 1px rgba(0,0,0,.55), 0 3px 9px rgba(0,0,0,.45)';
const GRAVADO = 'text-shadow:0 .7px 0 var(--metal-gravado, rgba(255,255,255,.45));';

/**
 * Os dois símbolos partilham o centro (12, 12) no quadrado de 24. Na barra,
 * o disco de 36 deixa uma margem inteira de 6 px quando a posição é inteira.
 * A pausa é simétrica; o play é um triângulo equilátero com o centro de massa
 * e o centro do círculo no mesmo ponto, sem deslocações CSS adicionais.
 */
export const SIMBOLO_DO_PLAY = 'M7.381 4v16l13.856-8z';
export const SIMBOLO_DA_PAUSA = 'M6 4h4v16H6zM14 4h4v16h-4z';

/**
 * Os da barra do leitor, mais pequenos (15/12, o João escolheu a B da
 * `docs/play-mais-pequeno-maquete.html`: "sinto que está grande no player debaixo").
 * Desenhados na grelha do próprio disco (36 × 36, um píxel por unidade) e com as
 * arestas direitas em píxeis inteiros, para não saírem esborratadas a meio píxel:
 * 12 px de altura nos dois (a B tinha 12,7). A pausa tem 8 de largo, barras de 3 e 2 entre
 * elas: com 10 "está quadrado" (o João, 22/12), e com 14 de altura "ta mais alto que o do
 * play" (23/12). E o lado direito
 * do play no 15 (o centro de massa fica 0,46 px à direita do meio, o lado para onde
 * o olho já o puxa).
 */
export const GRELHA_DA_BARRA = 36;
export const PLAY_DA_BARRA = 'M15 12v12l10.392-6z';
export const PAUSA_DA_BARRA = 'M14 12h3v12h-3zM19 12h3v12h-3z';

/**
 * As declarações do disco (o botão). Numa camada só dele: numa posição fracionária da
 * barra, o metal encostava a um píxel e o símbolo a outro, e ao premir o símbolo era
 * redesenhado. Assim o disco anda inteiro.
 */
export function estiloDoDisco(): string {
  return `background:${DISCO}; box-shadow:${SOMBRA}; overflow:hidden; isolation:isolate; will-change:transform; ${GRAVADO}`;
}

/** As declarações da camada onde a peça vive (por cima do metal parado e por baixo do símbolo). */
export function estiloDoReflexo(): string {
  return 'position:absolute; inset:0; border-radius:50%; pointer-events:none; z-index:0;';
}

/**
 * O resto do metal: os discos com outro desenho parado (`metal-g`, `metal-p`), o símbolo
 * gravado (os SVG não levam `text-shadow`) e as pílulas.
 *
 * Uma pílula tem a largura do seu texto, por isso leva sempre o seu canvas. A animação
 * `metal-nasce` não mostra nada: é como o `metalDoPc.web.ts` sabe que ela, ou um disco, apareceu
 * na página (o disco leva então o metal pintado ao seu tamanho).
 */
export function cssDoMetal(): string {
  return `
    [data-dt~="metal-g"]{ --metal-disco: var(--metal-disco-g); }
    [data-dt~="metal-p"]{ --metal-disco: var(--metal-disco-p); }
    [data-dt~="metal-parado"]{ background: var(--metal-disco-p, #9b9da3) center/cover; box-shadow: ${SOMBRA}; ${GRAVADO} }
    [data-dt~="metal-parado"] svg{ filter: drop-shadow(0 .7px 0 var(--metal-gravado, rgba(255,255,255,.45))); }
    [data-dt~="metal-vivo"]{ position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    [data-dt~="disco-metal"] svg{ filter: drop-shadow(0 .7px 0 var(--metal-gravado, rgba(255,255,255,.45))); }
    [data-dt~="pilula-metal"]{ position: relative; overflow: hidden; isolation: isolate; ${GRAVADO}
      background: var(--metal-fundo, #9b9da3); box-shadow: ${SOMBRA}; }
    [data-dt~="pilula-metal"] > [data-dt~="metal-vivo"]{ z-index: -1; }
    [data-dt~="pilula-metal"]::before, [data-dt~="disco-metal"]::before{ content: ""; position: absolute; width: 0; height: 0; animation: metal-nasce 1ms; }
    @keyframes metal-nasce{ from{ opacity: .99; } to{ opacity: 1; } }`;
}

/** O play mudou de estado: a luz viaja para o outro lado (`metalDoPc.web.ts`), a partir de onde está. */
export function rodarReflexo(el: HTMLElement | null | undefined): void {
  if (!el) return;
  // A luz anda sobretudo no princípio (o resto é o metal a assentar): um aviso que chegue já não passa outra.
  ocuparLuz(400);
  moverLuz(el);
}
