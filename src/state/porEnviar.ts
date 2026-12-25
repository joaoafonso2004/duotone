import * as Crypto from 'expo-crypto';
import { create } from 'zustand';
import { shareComGrupo, shareItem, type SharedItem } from '../api/social';
import { copiaEmMemoria, guardarCopiaDaConversa } from '../lib/copiaDasConversas';
import { horaDaNova, semAsQueChegaram, type EstadoDoEnvio, type PorEnviar } from '../lib/porEnviar';
import type { Track } from '../types';
import { useAuth } from './auth';
import { useConnectivity } from './connectivity';
import { agoraNoServidor, useSocial } from './social';

/**
 * As mensagens que se veem antes de o servidor as ter (`lib/porEnviar.ts`). Vivem fora do
 * ecrã para uma que falhou continuar lá ao sair e voltar à conversa. Por conta, como a
 * cópia das conversas. Um pedido por mensagem, e a conversa já não se relê ao enviar.
 */
type Conversa = { conta: string; key: string; alvo: { kind: 'friend' | 'group'; id: string } };
type Item = { tipo: 'track' | 'playlist'; item: any };

const NENHUMA: readonly PorEnviar<SharedItem>[] = [];
const chave = (c: Pick<Conversa, 'conta' | 'key'>) => `${c.conta}|${c.key}`;
export const usePorEnviar = create<{ porConversa: Record<string, PorEnviar<SharedItem>[]> }>(() => ({ porConversa: {} }));
/** O que se manda outra vez num "Try again". */
const pedidos = new Map<string, () => Promise<void>>();
/**
 * As que falharam (25/12): seguem sozinhas quando a rede volta, uma vez por volta dela e
 * pela ordem em que se escreveram. O "Try again" continua lá. O id é feito no aparelho, e
 * por isso uma que já tinha chegado não chega duas vezes. Só o iPhone sabe da rede.
 */
const falhadas = new Map<string, Conversa>();
useConnectivity.subscribe((s, p) => {
  if (s.offline || !p.offline || !falhadas.size) return;
  const lista = [...falhadas];
  falhadas.clear();
  for (const [id, c] of lista) if (pedidos.has(id) && useAuth.getState().session?.user.id === c.conta) tentarOutraVez(c, id);
});
/** Uma de cada vez por conversa: duas seguidas chegam pela ordem em que se escreveram. */
const filas = new Map<string, Promise<void>>();

export function usePorEnviarDaConversa(conta: string | undefined, key: string): readonly PorEnviar<SharedItem>[] {
  return usePorEnviar((s) => (conta && key ? s.porConversa[chave({ conta, key })] : undefined) ?? NENHUMA);
}

const mudar = (k: string, f: (lista: PorEnviar<SharedItem>[]) => PorEnviar<SharedItem>[]) =>
  usePorEnviar.setState((s) => ({ porConversa: { ...s.porConversa, [k]: f(s.porConversa[k] ?? []) } }));
const marcar = (k: string, id: string, estado: EstadoDoEnvio) =>
  mudar(k, (l) => l.map((p) => (p.mensagem.id === id ? { ...p, estado } : p)));

function mandar(c: Conversa, id: string): Promise<void> {
  const k = chave(c);
  const vez = (filas.get(k) ?? Promise.resolve()).then(async () => {
    const pedido = pedidos.get(id);
    if (!pedido) return;
    try {
      await pedido();
      pedidos.delete(id);
      const m = usePorEnviar.getState().porConversa[k]?.find((p) => p.mensagem.id === id)?.mensagem;
      marcar(k, id, 'enviada');
      if (!m) return;
      // A lista das conversas e a cópia do aparelho sabem-na já, sem reler nada.
      useSocial.getState().rememberConversation(c.key, [m]);
      guardarCopiaDaConversa(c.conta, c.key, [...(copiaEmMemoria(c.conta, c.key) ?? []).filter((x) => x.id !== id), m]);
    } catch {
      marcar(k, id, 'falhou');
      if (pedidos.has(id)) falhadas.set(id, c);
    }
  });
  filas.set(k, vez);
  return vez;
}

export function enviarMensagem(c: Conversa, texto: string, extra: {
  respostaA?: string | null; item?: Item; eu: SharedItem['sender']; ultima?: string | null;
}): Promise<void> {
  const id = Crypto.randomUUID();
  const { respostaA = null, item } = extra;
  const mensagem: SharedItem = {
    id, groupId: c.alvo.kind === 'group' ? c.alvo.id : null, sender: extra.eu,
    itemType: item?.tipo ?? 'track', playlistId: item?.tipo === 'playlist' ? item.item.id : null, album: null, preset: null, sessionId: null,
    trackData: item?.tipo === 'track' ? item.item as Track : null, message: texto || null,
    createdAt: horaDaNova(agoraNoServidor(), extra.ultima), replyToId: respostaA,
  };
  pedidos.set(id, () => (c.alvo.kind === 'group' ? shareComGrupo : shareItem)(c.alvo.id, item?.tipo ?? 'track', item?.item ?? null, texto || undefined, respostaA, id));
  mudar(chave(c), (l) => [...l, { mensagem, estado: 'a-enviar' }]);
  return mandar(c, id);
}

export function tentarOutraVez(c: Conversa, id: string): void {
  falhadas.delete(id);
  marcar(chave(c), id, 'a-enviar');
  void mandar(c, id);
}
export function esquecerMensagem(c: Conversa, id: string): void {
  pedidos.delete(id);
  falhadas.delete(id);
  mudar(chave(c), (l) => l.filter((p) => p.mensagem.id !== id));
}
/** Uma leitura da conversa trouxe estas. */
export function chegaramDoServidor(conta: string, key: string, linhas: readonly { id: string }[]): void {
  const k = chave({ conta, key });
  const agora = usePorEnviar.getState().porConversa[k];
  if (!agora?.length) return;
  const ficam = semAsQueChegaram(agora, linhas);
  if (ficam.length === agora.length) return;
  for (const p of agora) if (!ficam.includes(p)) pedidos.delete(p.mensagem.id);
  mudar(k, () => ficam);
}
/** O Realtime avisa das minhas: a que saiu daqui já está à vista, e não é preciso reler a conversa. */
export function saiuDaqui(conta: string, key: string, id: string | undefined): boolean {
  return !!id && !!usePorEnviar.getState().porConversa[chave({ conta, key })]?.some((p) => p.mensagem.id === id);
}
