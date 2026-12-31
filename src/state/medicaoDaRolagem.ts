import { lerFotogramas, medirFotogramas } from '../../modules/duotone-diagnostico';
import { registarNaRolagem } from '../lib/playbackDiagnostics';
import { ENTRE_ROLAGENS_MS, JANELA_DA_ROLAGEM_MS, linhaDaRolagem, type ListaMedida } from '../lib/medicaoDaRolagem';
import { aMedirAAbertura } from './medicaoDaAbertura';
import { aMedirOSkip } from './medicaoDoSkip';

/**
 * Mede um arrasto de uma lista grande (`onScrollBeginDrag`). Vai só para o relatório de
 * reprodução: nenhum pedido à rede. O medidor nativo é um só, e a abertura do leitor passa
 * à frente: se ela começar a meio, os números já não são deste arrasto e deitam-se fora.
 */
const ultima = new Map<ListaMedida, number>();
let aMedir = false;

export function medirRolagem(lista: ListaMedida): void {
  const agora = Date.now();
  if (aMedir || aMedirAAbertura() || aMedirOSkip() || agora - (ultima.get(lista) ?? -Infinity) < ENTRE_ROLAGENS_MS) return;
  if (!medirFotogramas(JANELA_DA_ROLAGEM_MS)) return;
  aMedir = true;
  ultima.set(lista, agora);
  // O leitor pode abrir e acabar a medição dele dentro desta janela: vê-se ao longo dela.
  let interrompida = false;
  const vigia = setInterval(() => { if (aMedirAAbertura() || aMedirOSkip()) interrompida = true; }, 250);
  setTimeout(() => {
    clearInterval(vigia);
    aMedir = false;
    if (interrompida || aMedirAAbertura() || aMedirOSkip()) return;
    const linha = linhaDaRolagem(lista, lerFotogramas());
    if (linha) registarNaRolagem(linha);
  }, JANELA_DA_ROLAGEM_MS + 100);
}
