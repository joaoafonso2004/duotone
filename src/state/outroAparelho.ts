import { useEffect } from 'react';
import { create } from 'zustand';
import type { RemoteSession } from '../lib/handoff';
import { getMostrarOutroAparelho, setMostrarOutroAparelho } from '../lib/prefs';
import type { Track } from '../types';
import { comCatalogo, garantirCatalogo, useCatalogoDeFaixas } from './catalogoDeFaixas';

/**
 * O outro aparelho a tocar (1/11, `docs/continuar-aqui-maquete.html`).
 *
 * Quem lê as sessões é o `useHandoffSession` (lib/sessionSync.ts), montado UMA
 * vez, no aviso. Ele publica aqui a oferta, e o botão da barra do PC, a
 * lingueta, o mini e a folha do iPhone leem daqui. Cada um a chamar o hook era
 * um canal do Realtime e uma leitura de segurança por cada sítio.
 */
type Estado = {
  /** A sessão que vale a pena oferecer (fresca, noutra faixa), ou null. */
  oferta: RemoteSession | null;
  /** O aviso de chegada está à vista (a oferta ainda não se viu). */
  aviso: boolean;
  /** Os aparelhos cujo aviso já se fechou (ver `vistosQueFicam`). */
  vistos: string[];
  /** O cartão (PC) ou a folha (iPhone) do outro aparelho está aberto. */
  aberto: boolean;
  /**
   * O leitor do outro aparelho está aberto (iPhone, 20/12): o mini dele abre-o
   * em vez da folha. A lingueta continua a abrir a folha, porque aí há duas
   * músicas. Ver `LeitorDoOutroAparelho`.
   */
  leitor: boolean;
};

export const useOutroAparelho = create<Estado>(() => ({ oferta: null, aviso: false, vistos: [], aberto: false, leitor: false }));

/** O X do aviso: já se viu, e ele recolhe para o sítio que fica. */
export function verOAviso(deviceId: string): void {
  const { vistos } = useOutroAparelho.getState();
  if (!vistos.includes(deviceId)) useOutroAparelho.setState({ vistos: [...vistos, deviceId] });
}

/**
 * A música do outro aparelho como ELE a mostra, só para mostrar (20/12, o João: "a
 * mesma música tem imagens diferentes no PC e no iOS"). O PC mostra a música que
 * toca pelo catálogo (`comCatalogo`, 1/11: a capa quadrada do álbum, o título e o
 * artista), e a sessão traz a faixa crua, com a miniatura do vídeo. O "Continue
 * here" e o coração continuam com a crua, e o leitor do próprio iPhone não muda.
 * Custa uma leitura da `track_catalog` por música nova do PC, e só com ele à vista.
 */
export function useMusicaDoOutroAparelho(sessao: RemoteSession | null | undefined): Track | null {
  const faixa = sessao?.track ?? null;
  const doPc = sessao?.deviceKind === 'desktop' && !!faixa;
  useCatalogoDeFaixas((s) => (doPc ? s.versao : 0));
  const chave = doPc && faixa ? `${faixa.source}:${faixa.sourceId}` : '';
  useEffect(() => {
    if (chave && faixa) void garantirCatalogo([faixa]);
    // A faixa é a mesma enquanto a chave for a mesma.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return faixa && doPc ? comCatalogo(faixa) : faixa;
}

export function abrirOutroAparelho(): void {
  if (useOutroAparelho.getState().oferta) useOutroAparelho.setState({ aberto: true });
}

export function fecharOutroAparelho(): void {
  useOutroAparelho.setState({ aberto: false });
}

export function abrirLeitorDoOutroAparelho(): void {
  if (useOutroAparelho.getState().oferta) useOutroAparelho.setState({ leitor: true });
}

export function fecharLeitorDoOutroAparelho(): void {
  useOutroAparelho.setState({ leitor: false });
}

/**
 * A opção "Show what your PC/iPhone is playing" (15/11, ligada de origem).
 * Desligada, este aparelho deixa de oferecer o outro: sem aviso, sem botão na
 * barra, sem lingueta nem mini. Só aqui: o outro continua a ver este.
 */
export const useMostrarOutroAparelho = create<{ mostrar: boolean }>(() => ({ mostrar: true }));
let mostrarLido = false;

/** Lê a opção do disco, uma vez (a sessão e as Definições chamam isto ao montar). */
export function lerMostrarOutroAparelho(): void {
  if (mostrarLido) return;
  mostrarLido = true;
  void getMostrarOutroAparelho().then((mostrar) => useMostrarOutroAparelho.setState({ mostrar })).catch(() => {});
}

export function mostrarOutroAparelho(mostrar: boolean): void {
  mostrarLido = true;
  useMostrarOutroAparelho.setState({ mostrar });
  void setMostrarOutroAparelho(mostrar);
}
