import { registar } from '../lib/eventos';
import { deveMandar, type TipoDeFalhaCalada } from '../lib/falhasCaladas';
import { registarNaSaudeDaApp } from '../lib/playbackDiagnostics';

/**
 * O registo das falhas caladas (25/12, `lib/falhasCaladas.ts`). Vai para a secção "app
 * health" do relatório e para o `app_events` (`falha_calada`), no lote dos outros eventos:
 * nenhum pedido a mais. Só números e etiquetas, nunca o nome de uma música.
 *
 * Não importa o leitor: é ele que chama isto.
 */
const ultimas = new Map<TipoDeFalhaCalada, number>();
let mandadas = 0;

export function registarFalhaCalada(
  tipo: TipoDeFalhaCalada, texto: string, dados: Record<string, string | number | boolean> = {},
): void {
  try {
    registarNaSaudeDaApp(`silent failure: ${texto}`);
    const agora = Date.now();
    if (!deveMandar(ultimas.get(tipo), mandadas, agora)) return;
    ultimas.set(tipo, agora);
    mandadas++;
    registar('falha_calada', { tipo, ...dados });
  } catch { /* a observação nunca pode ser o que parte a app */ }
}
