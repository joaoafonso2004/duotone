import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PersistStorage, StorageValue } from 'zustand/middleware';
import { juntarSessao, partirSessao, SUFIXO_DA_FILA, SUFIXO_DA_ORDEM } from '../lib/sessaoPartida';
import { registarFalhaCalada } from './falhasCaladas';

/** O leitor no disco: a música, a posição e a fila com que a app volta a abrir. Saiu do `player.ts` a 30/12. */

/** A app está em segundo plano (o `App.tsx` liga-o; a store não importa o React Native). */
let emSegundoPlano: () => boolean = () => false;
export function definirEmSegundoPlano(f: () => boolean): void { emSegundoPlano = f; }

// O middleware `persist` chama o storage em CADA `set`, incluindo o progresso.
// `createJSONStorage` faria o JSON.stringify ANTES de chegar a um debounce e,
// numa fila com 2.000 faixas, serializava-a várias vezes por segundo mesmo que
// só escrevesse no disco de três em três. Este storage adia também a própria
// serialização: durante o intervalo guarda apenas a referência para o retrato
// mais recente.
//
// E a fila vive noutra chave (lib/sessaoPartida.ts): a posição muda a cada
// segundo, e a fila inteira ia atrás dela para o disco de três em três.
//
// Em segundo plano a janela é de 30 s (1/10): com o ecrã desligado ninguém
// está a ver a posição, e eram escritas no disco de três em três segundos a
// música inteira. O preço é a sessão restaurada depois de o iOS matar a app
// poder voltar até 30 s atrás. Com a app à frente fica nos 3 s.
const ESCRITA_A_FRENTE_MS = 3000;
const ESCRITA_EM_SEGUNDO_PLANO_MS = 30_000;
/** Escreve já o que está à espera (ver `gravarSessaoJa`). */
let escreverSessaoPendente: (() => void) | null = null;
/**
 * A app vai para segundo plano (o `App.tsx`): o retrato pendente vai já para o
 * disco. Daqui o iOS pode matá-la sem aviso, e a janela de 3 s (ou de 30 s)
 * perdia o último estado (8/12, o João: fechava o leitor, matava a app, e ao
 * abrir voltava a última música no mini).
 */
export function gravarSessaoJa(): void {
  escreverSessaoPendente?.();
}
/** Sem isto no disco a app volta a abrir com a fila de antes, e não se sabia porquê (30/12). */
const naoGravou = (e: unknown) => registarFalhaCalada('sessao-por-gravar', `the queue was not saved on this device (${(e as Error)?.name ?? 'error'})`);
export function deferredJsonStorage(): PersistStorage<any> {
  let pendingName: string | null = null;
  let pendingValue: StorageValue<any> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** A fila da última escrita que chegou ao disco (referência, não conteúdo). */
  let filaNoDisco: unknown = undefined;
  let ordemNoDisco: unknown = undefined;
  /** O último retrato tinha música: o seguinte sem ela é um fecho. */
  let tinhaFaixa = false;
  const escrever = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const key = pendingName;
    const v = pendingValue;
    pendingName = null;
    pendingValue = null;
    if (key && v != null) {
      // Só aqui — uma vez por janela — se serializa, e a fila só se
      // ela mudou. Fila primeiro: a sessão nunca aponta para uma fila
      // que ainda não está no disco.
      const partes = partirSessao(v as any, filaNoDisco, ordemNoDisco);
      const fila = partes.fila == null ? Promise.resolve()
        : AsyncStorage.setItem(key + SUFIXO_DA_FILA, partes.fila).then(() => { filaNoDisco = partes.filaEscrita; });
      if (partes.ordem != null) AsyncStorage.setItem(key + SUFIXO_DA_ORDEM, partes.ordem).then(() => { ordemNoDisco = partes.ordemEscrita; }).catch(naoGravou);
      fila.then(() => AsyncStorage.setItem(key, partes.sessao)).catch(naoGravou);
    }
  };
  escreverSessaoPendente = escrever;
  return {
    getItem: async (name: string) => {
      const [raw, fila, ordem] = await Promise.all([
        AsyncStorage.getItem(name), AsyncStorage.getItem(name + SUFIXO_DA_FILA), AsyncStorage.getItem(name + SUFIXO_DA_ORDEM),
      ]);
      const v = juntarSessao(raw, fila, ordem) as StorageValue<any> | null;
      // A sessão guardada tinha música: fechar o mini logo a seguir (o primeiro
      // `set` depois de hidratar) também é um fecho, e escreve-se já.
      if ((v as any)?.state?.current) tinhaFaixa = true;
      return v;
    },
    setItem: (name: string, value: StorageValue<any>) => {
      pendingName = name;
      pendingValue = value;
      // Fechar o leitor (havia música e deixou de haver) escreve já: é raro, e é a
      // escrita que não se pode perder (sem ela a app abria com a música de antes no
      // mini). Só na passagem: um `set` antes de a sessão hidratar também vem sem
      // música, e escrevê-lo já apagava a guardada.
      const temFaixa = !!(value as any)?.state?.current;
      const fechou = tinhaFaixa && !temFaixa;
      tinhaFaixa = temFaixa;
      if (fechou) { escrever(); return; }
      if (!timer) timer = setTimeout(escrever, emSegundoPlano() ? ESCRITA_EM_SEGUNDO_PLANO_MS : ESCRITA_A_FRENTE_MS);
    },
    removeItem: (name: string) => {
      if (pendingName === name) {
        pendingName = null;
        pendingValue = null;
        if (timer) clearTimeout(timer);
        timer = null;
      }
      filaNoDisco = undefined;
      ordemNoDisco = undefined;
      return AsyncStorage.multiRemove([name, name + SUFIXO_DA_FILA, name + SUFIXO_DA_ORDEM]);
    },
  };
}
