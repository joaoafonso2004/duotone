import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { aSairDoDisco, FRESCA_MS, lerPaginaGuardada, type LidoDoCanal, type PaginaGuardada } from '../lib/paginasDosArtistas';

/**
 * O disco das páginas de artista (26/12, `lib/paginasDosArtistas.ts`): uma entrada por
 * canal, e um índice com o canal de cada procura (o nome e as músicas que o provam) e a
 * ordem por que se abriram. Só no aparelho: nada vai ao Supabase.
 *
 * Uma página são ~20 KB. No PC o disco é o localStorage (5 MB para a app toda): menos.
 */
const INDICE = 'duotone:paginas-dos-artistas:v1';
const chaveDaPagina = (canal: string) => `duotone:pagina-do-artista:v1:${canal}`;
const PAGINAS = Platform.OS === 'web' ? 25 : 80;
const CANAIS = 400;
/** O canal de uma procura volta a confirmar-se ao fim deste tempo. */
const CANAL_VALE_MS = 30 * 24 * 60 * 60_000;

const canais = new Map<string, { canal: string; em: number }>();
let ordem: string[] = [];
let lido: Promise<void> | null = null;
let gravar: ReturnType<typeof setTimeout> | undefined;

function lerIndice(): Promise<void> {
  lido ??= AsyncStorage.getItem(INDICE).then((texto) => {
    if (!texto) return;
    const i = JSON.parse(texto) as { canais?: [string, { canal: string; em: number }][]; ordem?: string[] };
    for (const [k, v] of i.canais ?? []) if (v && typeof v.canal === 'string' && typeof v.em === 'number') canais.set(k, v);
    ordem = (i.ordem ?? []).filter((c) => typeof c === 'string');
  }).catch(() => {});
  return lido;
}

function gravarIndice(): void {
  clearTimeout(gravar);
  gravar = setTimeout(() => {
    void AsyncStorage.setItem(INDICE, JSON.stringify({ canais: [...canais], ordem })).catch(() => {});
  }, 1000);
}

function tocarNaOrdem(canal: string): void {
  ordem = [...ordem.filter((c) => c !== canal), canal];
}

/** O canal que esta procura deu da última vez, se ainda vale. */
export async function canalGuardado(procura: string): Promise<string | null> {
  await lerIndice();
  const c = canais.get(procura);
  const idade = c ? Date.now() - c.em : Infinity;
  return c && idade >= 0 && idade < CANAL_VALE_MS ? c.canal : null;
}

export async function guardarCanal(procura: string, canal: string): Promise<void> {
  await lerIndice();
  canais.delete(procura);
  canais.set(procura, { canal, em: Date.now() });
  for (const k of canais.keys()) { if (canais.size <= CANAIS) break; canais.delete(k); }
  gravarIndice();
}

export async function paginaGuardada(canal: string): Promise<PaginaGuardada | null> {
  await lerIndice();
  if (!ordem.includes(canal)) return null;
  try {
    const texto = await AsyncStorage.getItem(chaveDaPagina(canal));
    const pagina = texto ? lerPaginaGuardada(JSON.parse(texto), canal) : null;
    if (pagina) { tocarNaOrdem(canal); gravarIndice(); }
    return pagina;
  } catch {
    return null;
  }
}

export async function guardarPagina(l: LidoDoCanal, em = Date.now()): Promise<void> {
  await lerIndice();
  try {
    await AsyncStorage.setItem(chaveDaPagina(l.canal), JSON.stringify({ ...l, em }));
  } catch {
    return; // sem espaço: fica só em memória
  }
  tocarNaOrdem(l.canal);
  for (const velho of aSairDoDisco(ordem, PAGINAS)) {
    ordem = ordem.filter((c) => c !== velho);
    void AsyncStorage.removeItem(chaveDaPagina(velho)).catch(() => {});
  }
  gravarIndice();
}

/**
 * Os lançamentos novos leram o canal e há um disco que a página guardada não tem: a
 * próxima abertura relê-a, em vez de a dar por fresca (o ponto nos Artists dizia que
 * havia novidade e a página não a mostrava).
 */
export async function avisarDosDiscos(canal: string, ids: readonly string[]): Promise<void> {
  const p = await paginaGuardada(canal);
  if (!p) return;
  const tem = new Set(p.discos.map((d) => d.id));
  if (ids.some((id) => !tem.has(id))) await guardarPagina(p, Date.now() - FRESCA_MS);
}
