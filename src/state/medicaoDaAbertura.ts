import { lerFotogramas, medirFotogramas } from '../../modules/duotone-diagnostico';
import { registarNaAbertura } from '../lib/playbackDiagnostics';
import { registar } from '../lib/eventos';
import { ouvirTrocas } from '../lib/trocaDeFonte';
import { ouvirDesenhos } from '../lib/quemTrabalha';
import { lerHermes } from '../lib/folegoDoJs';
import {
  JANELA_DA_MEDICAO_MS, MAXIMO_DE_MARCAS_DO_JS, PRAZO_DO_SOM_MS, aberturaLenta, dadosDaAbertura, linhaDaAbertura, marcarEtapa,
  novaMedicao, passosDoBuraco,
  type CaminhoDaAbertura, type EtapaDaAbertura, type MarcaDoJs, type MedicaoDaAbertura,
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
  /** A janela acabou e só falta o som (2/12): ele fecha a medição quando chegar. */
  aEsperaDoSom: boolean;
  /** O que o JavaScript foi acabando (26/12), e onde começou e acabou o maior buraco. */
  marcas: MarcaDoJs[];
  buraco: { desde: number; ate: number };
  /** Acabou um desenho e os efeitos dele ainda não disseram que acabaram. */
  efeitosPorAcabar: boolean;
  lixoNoInicio: number | null;
  /** A janela acabou: o que vier depois (o som tarde) já não é deste buraco. */
  passosFechados: boolean;
};
let emCurso: EmCurso | null = null;
/** O medidor de fotogramas é um só: quem mais o usa (o scroll) pergunta primeiro. */
export const aMedirAAbertura = (): boolean => emCurso !== null;

const agora = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

const lixoAteAgora = (): number | null => lerHermes((globalThis as any).HermesInternal?.getInstrumentedStats?.()).recolhasMs;

/** Um passo do JavaScript que acabou agora (`MarcaDoJs`). Quem desenhou só se lê se demorou. */
function marcarPasso(o: string, quem?: () => string[]): void {
  const e = emCurso;
  if (!e || e.passosFechados || e.marcas.length >= MAXIMO_DE_MARCAS_DO_JS) return;
  const em = agora() - e.inicio;
  const custou = em - (e.marcas[e.marcas.length - 1]?.em ?? 0);
  const nomes = quem && custou >= 16 ? [...new Set(quem())].slice(0, 6).join('+') : '';
  e.marcas.push(nomes ? { em, o, quem: nomes } : { em, o });
}

/** A música nova entrou na store: daqui até à `faixa` é o desenho dela. */
export function marcarALojaNaAbertura(): void { marcarPasso('loja'); }

function aoDesenhar(fase: 'desenho' | 'efeitos', quem: () => string[], comEfeitos: boolean): void {
  const e = emCurso;
  if (!e) return;
  marcarPasso(fase === 'desenho' && e.efeitosPorAcabar ? 'efeitos+desenho' : fase, quem);
  e.efeitosPorAcabar = comEfeitos;
}

/** Começa a medir uma abertura; uma anterior por acabar fecha-se primeiro. */
export function comecarMedicaoDaAbertura(caminho: CaminhoDaAbertura, motivo: string | null = null): void {
  if (emCurso) terminar();
  const inicio = agora();
  const comUi = medirFotogramas(JANELA_DA_MEDICAO_MS);
  // No fim da janela, sem o som ainda (uma música que descarrega), espera-se por ele
  // até ao prazo: é ele que diz quanto se esperou para ouvir (2/12).
  const fechar = () => {
    if (emCurso !== estado) return;
    const passou = agora() - inicio;
    if (estado.m.som == null && passou < PRAZO_DO_SOM_MS) {
      estado.aEsperaDoSom = true;
      estado.fecho = setTimeout(fechar, PRAZO_DO_SOM_MS - passou);
      return;
    }
    terminar();
  };
  const estado: EmCurso = {
    inicio, m: novaMedicao(caminho, motivo), raf: 0, ultimoRaf: inicio, comUi, aEsperaDoSom: false,
    marcas: [], buraco: { desde: 0, ate: 0 }, efeitosPorAcabar: false, lixoNoInicio: lixoAteAgora(), passosFechados: false,
    fecho: setTimeout(fechar, JANELA_DA_MEDICAO_MS + 250),
  };
  // O maior buraco entre fotogramas do JavaScript: um JS ocupado não chega aqui.
  const laco = () => {
    if (emCurso !== estado) return;
    const t = agora();
    if (t - estado.ultimoRaf > estado.m.jsMaiorMs) {
      estado.m = { ...estado.m, jsMaiorMs: t - estado.ultimoRaf };
      estado.buraco = { desde: estado.ultimoRaf - inicio, ate: t - inicio };
    }
    estado.ultimoRaf = t;
    if (t - inicio < JANELA_DA_MEDICAO_MS) estado.raf = requestAnimationFrame(laco);
    else fecharOsPassos(estado);
  };
  estado.raf = requestAnimationFrame(laco);
  emCurso = estado;
  ouvirDesenhos(aoDesenhar);
}

/** O fim da janela: deixa de ouvir o React, e escreve o que encheu o maior buraco. */
function fecharOsPassos(e: EmCurso): void {
  if (e.passosFechados) return;
  e.passosFechados = true;
  ouvirDesenhos(null);
  const passos = passosDoBuraco(e.marcas, e.buraco.desde, e.buraco.ate);
  const lixo = lixoAteAgora();
  e.marcas = [];
  e.m = {
    ...e.m, ...(passos ? { jsPassos: passos } : {}),
    ...(lixo !== null && e.lixoNoInicio !== null ? { jsLixoMs: Math.max(0, lixo - e.lixoNoInicio) } : {}),
  };
}

/** Uma etapa da abertura em curso. Sem medição em curso, não faz nada. */
export function marcarNaAbertura(etapa: EtapaDaAbertura): void {
  if (!emCurso) return;
  // O som só conta depois de a música nova entrar: antes disso, um "a tocar" é da de antes.
  if (etapa === 'som' && emCurso.m.faixa == null) return;
  if (emCurso.m[etapa] == null) marcarPasso(etapa);
  emCurso.m = marcarEtapa(emCurso.m, etapa, agora() - emCurso.inicio);
  if (etapa === 'som' && emCurso.aEsperaDoSom) terminar();
}

function terminar(): void {
  const e = emCurso;
  if (!e) return;
  fecharOsPassos(e);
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
