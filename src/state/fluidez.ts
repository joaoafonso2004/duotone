import { definirFluidez } from '../../modules/duotone-diagnostico';

/**
 * Os 120 Hz das animações nativas do iPhone (3/10, ver
 * `modules/duotone-diagnostico/ios/DuotoneFluidez.swift`).
 *
 * O React Native anima tudo num relógio que, sem pedir, fica nos 60 Hz. Pedir
 * sempre os 120 fazia as animações que nunca param (a capa a flutuar, a barra
 * a avançar) gastar o dobro, e por isso pede-se só quando se nota: as
 * transições (abrir o leitor, uma folha, a base a mudar), os gestos (o dedo no
 * ecrã) e um toque. Fora disso, o relógio volta ao de sempre.
 *
 * Duas formas:
 *  - `pedirFluidez(ms)`: uma transição com duração conhecida;
 *  - `segurarFluidez()`: enquanto um dedo arrasta; devolve quem larga (e a
 *    mola que vem depois de largar ainda leva uns ms).
 */

let ate = 0;
let segurados = 0;
let alta = false;
let temporizador: ReturnType<typeof setTimeout> | null = null;

function ligar(): void {
  if (alta) return;
  alta = true;
  definirFluidez(true);
}

function verificar(): void {
  temporizador = null;
  if (segurados > 0) return;
  const falta = ate - Date.now();
  if (falta > 0) { temporizador = setTimeout(verificar, falta); return; }
  if (!alta) return;
  alta = false;
  definirFluidez(false);
}

/** A taxa alta durante `ms` (a duração da transição, com folga). */
export function pedirFluidez(ms = 700): void {
  ate = Math.max(ate, Date.now() + ms);
  ligar();
  if (temporizador == null) temporizador = setTimeout(verificar, ms);
}

/** A taxa alta enquanto um gesto dura. Largar dá ainda `depois` ms (a mola). */
export function segurarFluidez(depois = 700): () => void {
  segurados++;
  ligar();
  let largado = false;
  return () => {
    if (largado) return;
    largado = true;
    segurados = Math.max(0, segurados - 1);
    pedirFluidez(depois);
  };
}

/** Para os testes: o estado de agora. */
export function fluidezAgora(): { alta: boolean; segurados: number } {
  return { alta, segurados };
}

/**
 * Algo se mexe: uma transição pedida que ainda não acabou, ou um dedo no ecrã.
 * São os mesmos pedidos dos 120 Hz (o leitor a abrir, uma folha, um toque numa
 * linha, um arrasto), por isso é a melhor medida que a app tem de "o ecrã está a
 * animar".
 */
export function emMovimento(agora = Date.now()): boolean {
  return segurados > 0 || ate > agora;
}

/** Quanto se espera, depois de tudo parar, antes de correr o que ficou à espera. */
export const SOSSEGO_MS = 250;
/** Nunca se espera mais do que isto (um gesto que não largasse prendia a tarefa). */
export const MAXIMO_A_ESPERA_MS = 6000;

/**
 * Trabalho que pode esperar (montar um separador escondido, ...) corre quando
 * nada se mexe, `folgaMs` depois de a última transição acabar (8/12, plano da
 * fluidez T7).
 *
 * Fazia-o o `InteractionManager.runAfterInteractions`, mas no React Native 0.86
 * ele é um esboço: corre num `setImmediate`, sem esperar por nada (e o
 * `createInteractionHandle` devolve -1). Os separadores escondidos montavam-se
 * aos 0,7 s e depois a cada 0,4 s, também a meio da abertura do leitor; os
 * `js_lento` de 1,5-1,8 s no primeiro minuto da 7.11.0 caem aí.
 *
 * Sem dedo no ecrã, acorda uma vez quando a transição acaba; com dedo, volta a
 * ver a cada `folgaMs`. Devolve quem cancela.
 */
export function depoisDoMovimento(fn: () => void, folgaMs = SOSSEGO_MS): { cancel(): void } {
  const limite = Date.now() + MAXIMO_A_ESPERA_MS;
  let viva = true;
  let espera: ReturnType<typeof setTimeout> | null = null;
  const tentar = () => {
    espera = null;
    if (!viva) return;
    const agora = Date.now();
    if (agora < limite && emMovimento(agora)) {
      const falta = segurados > 0 ? folgaMs : ate - agora + folgaMs;
      espera = setTimeout(tentar, Math.max(1, Math.min(falta, limite - agora)));
      return;
    }
    viva = false;
    fn();
  };
  espera = setTimeout(tentar, folgaMs);
  return {
    cancel() {
      viva = false;
      if (espera != null) clearTimeout(espera);
      espera = null;
    },
  };
}
