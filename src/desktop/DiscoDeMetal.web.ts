/**
 * O play do PC como um disco de metal (C3, 1/11; o metal a sério desde 22/12, `lib/metal.ts`).
 *
 * Três camadas: o corpo do metal (os riscos do torno e o bisel polido), a luz por cima, que
 * roda, e o ícone. Na pausa a luz trava como um prato de gira-discos, meia volta a perder
 * velocidade (o travão); no play arranca, um quarto de volta com ressalto (a mola SOLTAR).
 * Parada, nunca roda.
 *
 * As imagens vêm em variáveis do `:root` (`metalDoPc.web.ts` pinta o metal escolhido); os
 * degradês são o que fica se não as houver. As regras vivem em dois documentos, a casca e o
 * mini leitor; os valores saem daqui para os dois as escreverem iguais.
 */
import { curvasDoPc } from '../lib/molasEmCss';
import { DEGRAU_DO_REFLEXO_MS, ocuparLuz, voltaDoDisco } from '../lib/luz';
import { LARGURA_DO_BISEL } from '../lib/metal';

/** Com que se escreve em cima do metal: escuro nos claros, claro no titânio. */
export const TINTA_NO_METAL = 'var(--metal-tinta, #15161b)';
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
 * 12 px de altura (a B tinha 12,7), barras de 3 com 4 entre elas, e o lado direito
 * do play no 15 (o centro de massa fica 0,46 px à direita do meio, o lado para onde
 * o olho já o puxa).
 */
export const GRELHA_DA_BARRA = 36;
export const PLAY_DA_BARRA = 'M15 12v12l10.392-6z';
export const PAUSA_DA_BARRA = 'M13 12h3v12h-3zM20 12h3v12h-3z';

/**
 * As declarações do disco (o botão). Numa camada só dele: numa posição fracionária da
 * barra, o metal encostava a um píxel e o símbolo a outro, e ao premir o símbolo era
 * redesenhado. Assim o disco anda inteiro.
 */
export function estiloDoDisco(): string {
  return `background:${DISCO}; box-shadow:${SOMBRA}; overflow:hidden; isolation:isolate; will-change:transform; ${GRAVADO}`;
}

/** O hover ilumina o metal por baixo do símbolo, sem filtrar nem escalar o ícone. */
export function cssDoHoverDoDisco(): string {
  return `[data-dt~="disco-metal"]:hover{ background:linear-gradient(rgba(255,255,255,.1),rgba(255,255,255,.1)),${DISCO}; }`;
}

/** As declarações da luz (a camada por cima do metal e por baixo do ícone). */
export function estiloDoReflexo(): string {
  return 'position:absolute; inset:0; border-radius:50%; pointer-events:none; z-index:0;'
    + ' background:var(--metal-luz, none) center / 100% 100% no-repeat;';
}

/**
 * O resto do metal: os discos grandes (`metal-g`, com o desenho maior), o símbolo gravado
 * (os SVG não levam `text-shadow`) e as pílulas.
 *
 * Uma pílula é um bisel à volta (o fundo) e a face 2 px para dentro, com a mesma curva: segue
 * qualquer largura sem uma aresta cortada a direito. A luz tem o dobro da largura e corre para
 * o lado a cada clique (`--corrida`, `metalDoPc.web.ts`), com o travão do disco.
 */
export function cssDoMetal(): string {
  const dentro = `content:""; position:absolute; inset:${LARGURA_DO_BISEL}px; border-radius:999px; pointer-events:none; z-index:-1;`;
  return `
    [data-dt~="metal-g"]{ --metal-disco: var(--metal-disco-g); --metal-luz: var(--metal-luz-g); }
    [data-dt~="disco-metal"] svg{ filter: drop-shadow(0 .7px 0 var(--metal-gravado, rgba(255,255,255,.45))); }
    [data-dt~="pilula-metal"]{ position: relative; overflow: hidden; isolation: isolate; ${GRAVADO}
      background: var(--metal-bisel, linear-gradient(180deg, #fafbfd, #4c4e55)); box-shadow: ${SOMBRA}; }
    [data-dt~="pilula-metal"]::before{ ${dentro} box-shadow: inset 0 0 0 1px rgba(0,0,0,.34);
      background: var(--metal-luz-da-face, none) var(--corrida, 0%) 0 / 200% 100% no-repeat, var(--metal-face, none) 0 0 / 100% 100% no-repeat, var(--metal-fundo, #9b9da3);
      transition: background-position var(--dt-travar-ms) var(--dt-travar); }
    [data-dt~="pilula-metal"]::after{ ${dentro} background: #fff; opacity: 0; transition: opacity 110ms linear; }
    [data-dt~="pilula-metal"]:hover::after{ opacity: .12; }
    @media (prefers-reduced-motion: reduce){ [data-dt~="pilula-metal"]::before{ transition: none; } }`;
}

const menosMovimento = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/** O ângulo a que o laço está AGORA, mesmo a meio de uma volta. */
function anguloAgora(el: HTMLElement): number {
  const t = getComputedStyle(el).transform;
  const m = t && t !== 'none' ? /matrix\(([^)]+)\)/.exec(t) : null;
  if (!m) return 0;
  const [a, b] = m[1].split(',').map(Number);
  return (Math.atan2(b, a) * 180) / Math.PI;
}

/**
 * Roda o laço porque se carregou no play (`aTocar` é o estado NOVO). Parte de
 * onde está: carregar outra vez a meio continua daí, sem saltar.
 */
export function rodarReflexo(el: HTMLElement | null | undefined, aTocar: boolean): void {
  if (!el?.animate) return;
  const de = anguloAgora(el);
  const { graus, curva } = voltaDoDisco(aTocar);
  const para = de + graus;
  el.getAnimations().forEach((a) => a.cancel());
  el.style.transform = `rotate(${para}deg)`;
  if (menosMovimento()) {
    // O laço muda de ângulo sem rodar: um degrau de opacidade.
    el.animate([{ opacity: 1 }, { opacity: 1 / 3 }, { opacity: 1 }], { duration: DEGRAU_DO_REFLEXO_MS, easing: 'linear' });
    return;
  }
  const c = curvasDoPc()[curva];
  // A luz anda sobretudo nos primeiros 40 % (o resto é o prato a assentar).
  ocuparLuz(Math.round(c.ms * 0.4));
  el.animate([{ transform: `rotate(${de}deg)` }, { transform: `rotate(${para}deg)` }], { duration: c.ms, easing: c.curva });
}
