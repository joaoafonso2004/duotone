import type { Track } from '../types';

/**
 * Abrir o leitor do iPhone no próprio toque (30/11, a proposta da
 * `docs/abertura-do-leitor-maquete.html`, aprovada pelo João).
 *
 * Nos vídeos de 30/11 o leitor só começava a abrir ~470 ms depois de o dedo
 * largar: o `playTrack` punha a música nova e o `expanded` no mesmo `set`, e as
 * molas arrancavam no efeito do `PlayerRoot`, o último a correr depois dos
 * efeitos dos filhos todos (o motor, a capa 3D, a cor...). Agora o `playTrack`
 * chama isto ANTES de qualquer espera, e o `PlayerRoot` desenha a música tocada
 * como prévia e arranca as molas assim que ela está no ecrã.
 *
 * De 1/12 a 8/12 a música nova só entrava na store quando a folha assentava (uma
 * espera aqui, libertada pelo `PlayerRoot`). Saiu no plano da fluidez (8/12): o
 * som chegava 1,1-2,1 s depois do toque mesmo com a música no iPhone, e a paragem
 * que a espera tentava evitar era o equalizador a ler o ficheiro na main (ver o
 * `playTrack`).
 *
 * Um registo e não um import: o `PlayerRoot` é um componente, e a store não o
 * conhece. Sem ninguém registado (o PC, ou antes de o leitor montar), não faz
 * nada e devolve falso. Sem imports de valores: a store e os testes carregam-no.
 */
type AbrirNoToque = (faixa: Track) => boolean;

let quem: AbrirNoToque | null = null;

/** O `PlayerRoot` regista-se ao montar; devolve quem o desregista. */
export function registarAberturaNoToque(fn: AbrirNoToque): () => void {
  quem = fn;
  return () => { if (quem === fn) quem = null; };
}

/**
 * Pede ao leitor que abra já, com esta música à vista. Devolve se abriu: com
 * falso, abre como sempre (no `set` da música nova). Nunca atira.
 */
export function abrirNoToque(faixa: Track): boolean {
  avisar?.();
  try {
    return quem ? quem(faixa) : false;
  } catch {
    return false;
  }
}

/**
 * A música nova entra na store só depois de a folha arrancar (24/12, o relato da 9.2.2).
 *
 * `preview` e `song` davam sempre o mesmo tempo (95 a 219 ms do toque), desde 1/12: sem uma
 * espera de verdade entre as duas, o React junta-as (a prévia ia com a prioridade normal, a
 * store com a máxima) e o React Native só mostra o ecrã no fim da tarefa. A folha esperava
 * pelo trabalho todo da troca, e as molas só arrancavam aos 132-403 ms. Reproduzido com o
 * ReactFabric da app: na mesma tarefa saem sempre juntas.
 *
 * Não é a espera de 1/12 (a folha ASSENTAR, 330-450 ms, que atrasava o som): é ela ARRANCAR,
 * dois fotogramas depois de se ver. `TETO` é a rede, se o ecrã não chegar a desenhar.
 */
const TETO_DA_FOLHA_MS = 300;
let avisar: (() => void) | null = null;

export function esperarQueAFolhaArranque(): Promise<void> {
  avisar?.();
  return new Promise((pronto) => {
    const acabar = () => {
      clearTimeout(rede);
      if (avisar === acabar) avisar = null;
      pronto();
    };
    const rede = setTimeout(acabar, TETO_DA_FOLHA_MS);
    avisar = acabar;
  });
}

/** As molas arrancaram. Noutra tarefa: o arranque delas tem de seguir para o nativo primeiro. */
export function folhaArrancou(): void {
  const agora = avisar;
  if (agora) setTimeout(agora, 0);
}
