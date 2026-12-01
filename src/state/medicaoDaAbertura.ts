import { lerFotogramas, medirFotogramas } from '../../modules/duotone-diagnostico';
import { registarNaAbertura } from '../lib/playbackDiagnostics';
import { registar } from '../lib/eventos';
import { ouvirTrocas } from '../lib/trocaDeFonte';
import {
  JANELA_DA_MEDICAO_MS, aberturaLenta, dadosDaAbertura, linhaDaAbertura, marcarEtapa, novaMedicao,
  type CaminhoDaAbertura, type EtapaDaAbertura, type MedicaoDaAbertura,
} from '../lib/medicaoDaAbertura';

/**
 * Mede cada abertura do leitor depois de tocar numa música (30/11; as contas em
 * `lib/medicaoDaAbertura.ts`). A linha vai sempre para o relatório de
 * reprodução; as lentas vão também para o `app_events` (`abertura_lenta`), até
 * `MAXIMO_DE_EVENTOS` por abertura da app, para se verem sem o João ter de
 * mandar nada. Custo: um relógio nativo e um `requestAnimationFrame` durante
 * um segundo, só depois de um toque; na rede, no máximo cinco linhas por sessão.
 */

const MAXIMO_DE_EVENTOS = 5;
let enviados = 0;

// A troca de fonte no motor (1/12): o pedido e a resposta, para os juntar ao pior
// fotograma. Sem medição em curso, `marcarNaAbertura` não faz nada.
ouvirTrocas((fase) => marcarNaAbertura(fase === 'pedida' ? 'fonte' : 'item'));

type EmCurso = {
  inicio: number;
  m: MedicaoDaAbertura;
  raf: number;
  ultimoRaf: number;
  fecho: ReturnType<typeof setTimeout>;
  comUi: boolean;
};
let emCurso: EmCurso | null = null;

const agora = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

/** Começa a medir uma abertura; uma anterior por acabar fecha-se primeiro. */
export function comecarMedicaoDaAbertura(caminho: CaminhoDaAbertura, motivo: string | null = null): void {
  if (emCurso) terminar();
  const inicio = agora();
  const comUi = medirFotogramas(JANELA_DA_MEDICAO_MS);
  const estado: EmCurso = {
    inicio, m: novaMedicao(caminho, motivo), raf: 0, ultimoRaf: inicio, comUi,
    fecho: setTimeout(() => { if (emCurso === estado) terminar(); }, JANELA_DA_MEDICAO_MS + 250),
  };
  // O maior buraco entre fotogramas do JavaScript: um JS ocupado não chega aqui.
  const laco = () => {
    if (emCurso !== estado) return;
    const t = agora();
    estado.m = { ...estado.m, jsMaiorMs: Math.max(estado.m.jsMaiorMs, t - estado.ultimoRaf) };
    estado.ultimoRaf = t;
    if (t - inicio < JANELA_DA_MEDICAO_MS) estado.raf = requestAnimationFrame(laco);
  };
  estado.raf = requestAnimationFrame(laco);
  emCurso = estado;
}

/** Uma etapa da abertura em curso. Sem medição em curso, não faz nada. */
export function marcarNaAbertura(etapa: EtapaDaAbertura): void {
  if (!emCurso) return;
  emCurso.m = marcarEtapa(emCurso.m, etapa, agora() - emCurso.inicio);
}

function terminar(): void {
  const e = emCurso;
  if (!e) return;
  emCurso = null;
  cancelAnimationFrame(e.raf);
  clearTimeout(e.fecho);
  const m: MedicaoDaAbertura = { ...e.m, ui: e.comUi ? lerFotogramas() : null };
  try {
    registarNaAbertura(linhaDaAbertura(m));
    if (aberturaLenta(m) && enviados < MAXIMO_DE_EVENTOS) {
      enviados++;
      registar('abertura_lenta', dadosDaAbertura(m));
    }
  } catch { /* medir nunca pode partir a abertura */ }
}
