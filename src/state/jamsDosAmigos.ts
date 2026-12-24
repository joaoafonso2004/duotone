import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { sessoesDeAmigos } from '../api/ouvirJuntos';

/**
 * As Jams abertas dos amigos (amigo -> sessão), partilhadas entre a Home e o
 * Social (9/10). Cada um perguntava por si; agora é uma pergunta, guardada
 * `VALIDADE_MS`, e um pedido em curso serve os dois.
 */
const VALIDADE_MS = 2 * 60_000;

let guardadas: { em: number; mapa: Map<string, string> } | null = null;
let emCurso: Promise<Map<string, string>> | null = null;

export function jamsDosAmigos(forcar = false): Promise<Map<string, string>> {
  if (!forcar && guardadas && Date.now() - guardadas.em < VALIDADE_MS) return Promise.resolve(guardadas.mapa);
  if (emCurso) return emCurso;
  emCurso = sessoesDeAmigos()
    .then((mapa) => { guardadas = { em: Date.now(), mapa }; return mapa; })
    .finally(() => { emCurso = null; });
  return emCurso;
}

/** As Jams que se tiraram do Social (24/12): só neste aparelho, pelo id da sessão. */
const ESCONDIDAS = 'jams-escondidas';
export const useJamsEscondidas = create<{ ids: readonly string[] }>()(() => ({ ids: [] }));
void AsyncStorage.getItem(ESCONDIDAS).then((v) => {
  const ids = JSON.parse(v ?? '[]');
  if (Array.isArray(ids)) useJamsEscondidas.setState((s) => ({ ids: [...new Set([...s.ids, ...ids.filter((i) => typeof i === 'string')])] }));
}).catch(() => {});
export function esconderJam(sessao: string, esconder = true): void {
  const outras = useJamsEscondidas.getState().ids.filter((i) => i !== sessao);
  // As últimas 30 chegam: uma Jam acaba, e o id dela não volta.
  const ids = esconder ? [sessao, ...outras].slice(0, 30) : outras;
  useJamsEscondidas.setState({ ids });
  void AsyncStorage.setItem(ESCONDIDAS, JSON.stringify(ids)).catch(() => {});
}

/** Sai da conta: não fica nada da anterior. */
export function esquecerJamsDosAmigos(): void {
  guardadas = null;
}
