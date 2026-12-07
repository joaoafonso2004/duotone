import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { formaDaOndaNativa, temFormaDaOnda } from '../../modules/duotone-audio';
import { estadoDeEnergia } from '../../modules/duotone-diagnostico';
import { quantoPoupar } from '../lib/adiantarFaixas';
import { alturasDaOnda, BARRAS, compactarOnda, descompactarOnda } from '../lib/formaDaOnda';
import { cachedAudioFile } from '../lib/youtubeCache';

/**
 * A onda de cada música já lida (7/12, item 11; as contas em `lib/formaDaOnda.ts`).
 *
 * Lê-se UMA vez por música, do ficheiro em disco, só com a barra em onda escolhida
 * e o leitor aberto, e guarda-se no aparelho (AsyncStorage: é só deste iPhone, e não
 * custa pedido nenhum). Uma de cada vez; com o iPhone quente ou a poupar bateria, não
 * se lê (`quantoPoupar`, como o ritmo do AutoMix). Sem onda, a barra é a linha.
 */
const CHAVE = 'onda:faixas';
/** Mudar as contas (`formaDaOnda.ts` ou o Swift) sobe isto, e o guardado deixa de valer. */
const VERSAO = 1;
const MAXIMO = 400;

type Guardado = { v: number; faixas: Record<string, { o: string; visto: number }> };

let memoria: Guardado | null = null;
let aLer: Promise<Guardado> | null = null;
let vez: Promise<unknown> = Promise.resolve();
const emCurso = new Set<string>();
/** Uma música que não se leu não se tenta outra vez nesta sessão. */
const falhadas = new Set<string>();
let versao = 0;
const ouvintes = new Set<() => void>();

function avisar(): void {
  versao++;
  ouvintes.forEach((f) => f());
}

function ler(): Promise<Guardado> {
  if (memoria) return Promise.resolve(memoria);
  aLer ??= AsyncStorage.getItem(CHAVE)
    .then((cru) => {
      const obj = cru ? JSON.parse(cru) : null;
      memoria = obj && obj.v === VERSAO && obj.faixas && typeof obj.faixas === 'object' ? obj : { v: VERSAO, faixas: {} };
      return memoria!;
    })
    .catch(() => (memoria = { v: VERSAO, faixas: {} }));
  return aLer;
}

function gravar(g: Guardado): void {
  const ids = Object.keys(g.faixas);
  if (ids.length > MAXIMO) {
    ids.sort((a, b) => g.faixas[a]!.visto - g.faixas[b]!.visto);
    for (const id of ids.slice(0, ids.length - MAXIMO)) delete g.faixas[id];
  }
  AsyncStorage.setItem(CHAVE, JSON.stringify(g)).catch(() => {});
}

/** As alturas já desfeitas, a mesma lista de cada vez: a barra redesenha-se a cada posição. */
const desfeitas = new Map<string, { o: string; alturas: number[] }>();

/** A onda desta música, se já foi lida (sem ler o disco). */
export function ondaGuardada(id: string): number[] | null {
  const o = memoria?.faixas[id]?.o;
  if (!o) return null;
  const ja = desfeitas.get(id);
  if (ja?.o === o) return ja.alturas;
  const alturas = descompactarOnda(o);
  if (!alturas) return null;
  if (desfeitas.size > 50) desfeitas.clear();
  desfeitas.set(id, { o, alturas });
  return alturas;
}

function ouvirOndas(f: () => void): () => void {
  ouvintes.add(f);
  return () => { ouvintes.delete(f); };
}
const versaoDasOndas = (): number => versao;

/** Lê a onda do ficheiro em disco e guarda-a. Nunca lança; uma de cada vez. */
export async function lerOndaDaFaixa(id: string, uri: string): Promise<void> {
  if (!temFormaDaOnda || !uri || emCurso.has(id) || falhadas.has(id)) return;
  emCurso.add(id);
  const trabalho = vez.then(async () => {
    const g = await ler();
    if (g.faixas[id]) return;
    if (quantoPoupar(estadoDeEnergia()) === 'tudo') return;
    const alturas = alturasDaOnda(await formaDaOndaNativa(uri, BARRAS));
    if (!alturas) { falhadas.add(id); return; }
    g.faixas[id] = { o: compactarOnda(alturas), visto: Date.now() };
    gravar(g);
    avisar();
  }).catch(() => { falhadas.add(id); }).finally(() => { emCurso.delete(id); });
  vez = trabalho;
  await trabalho;
}

/**
 * A onda da música que toca, para a barra do leitor: `null` sem a opção, ou enquanto
 * não se leu. Com o leitor aberto e a música em disco, lê-a um pouco depois de ela
 * começar (o arranque não partilha o disco nem o processador com ela).
 */
export function useOndaDaFaixa(id: string | null, ligada: boolean, aVista: boolean): number[] | null {
  const v = useSyncExternalStore(ouvirOndas, versaoDasOndas);
  useEffect(() => {
    if (!ligada || !temFormaDaOnda) return;
    // O guardado só se lê com a opção ligada (e chega a meio, se for preciso).
    if (!memoria) { void ler().then(avisar); return; }
    if (!aVista || !id || ondaGuardada(id)) return;
    const t = setTimeout(() => {
      const ficheiro = cachedAudioFile(id);
      if (ficheiro?.exists) void lerOndaDaFaixa(id, ficheiro.uri);
    }, 2000);
    return () => clearTimeout(t);
  }, [ligada, aVista, id, v]);
  return ligada && id ? ondaGuardada(id) : null;
}
