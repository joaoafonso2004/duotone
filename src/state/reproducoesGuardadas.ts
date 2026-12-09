import AsyncStorage from '@react-native-async-storage/async-storage';
import { definirAoAnotar, juntarReproducoesGuardadas, reproducoesParaGuardar } from '../lib/reproducoesDasFaixas';

/**
 * As reproduções de cada música guardadas no aparelho (9/12, `lib/reproducoesDasFaixas.ts`):
 * a resposta que dá o som só se pede quando a música ainda não está no telemóvel,
 * e o About de uma música guardada ficava sem o número. Uma chave do AsyncStorage
 * com as últimas 3000 (~70 KB), escrita no máximo de 15 em 15 s. Não vai ao
 * Supabase: é sobre o que este aparelho já leu.
 */
const CHAVE = 'reproducoes:v1';
const ESPERA_MS = 15_000;

let lido: Promise<void> | null = null;
let prazo: ReturnType<typeof setTimeout> | null = null;

function gravarDepois(): void {
  if (prazo) return;
  prazo = setTimeout(() => {
    prazo = null;
    AsyncStorage.setItem(CHAVE, JSON.stringify(reproducoesParaGuardar())).catch(() => {});
  }, ESPERA_MS);
}

/** Chamar no arranque. O que se anotar antes de o disco ser lido fica por cima. */
export function instalarReproducoesGuardadas(): Promise<void> {
  lido ??= AsyncStorage.getItem(CHAVE)
    .then((texto) => { if (texto) juntarReproducoesGuardadas(JSON.parse(texto)); })
    .catch(() => {})
    .finally(() => { definirAoAnotar(gravarDepois); });
  return lido;
}
