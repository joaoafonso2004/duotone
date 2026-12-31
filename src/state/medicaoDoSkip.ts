import { lerFotogramas, medirFotogramas } from '../../modules/duotone-diagnostico';
import { registar } from '../lib/eventos';
import { passosDoBuraco, MAXIMO_DE_MARCAS_DO_JS, type MarcaDoJs } from '../lib/medicaoDaAbertura';
import { dadosDoSkip, JANELA_DO_SKIP_MS, linhaDoSkip, skipLento, type MedicaoDoSkip } from '../lib/medicaoDoSkip';
import { registarNaAbertura } from '../lib/playbackDiagnostics';
import { ouvirDesenhos } from '../lib/quemTrabalha';
import { aMedirAAbertura } from './medicaoDaAbertura';

/**
 * Mede os primeiros skips de cada abertura da app (31/12, `lib/medicaoDoSkip.ts`). Uma linha para o
 * relatório; para o `app_events` vai o primeiro, para se ter com que comparar, e os lentos, até cinco.
 * Custo: um relógio nativo e um `requestAnimationFrame` durante um segundo, no máximo oito vezes.
 *
 * O medidor de imagens é um só. A abertura do leitor passa à frente: a começar a meio, este deita-se fora.
 */
const MAXIMO_POR_SESSAO = 8, MAXIMO_DE_EVENTOS = 5, ENTRE_SKIPS_MS = 5000;
let medidos = 0, enviados = 0, ultimo = -Infinity;
type EmCurso = { inicio: number; m: MedicaoDoSkip; marcas: MarcaDoJs[]; buraco: [number, number]; entrou: boolean };
let emCurso: EmCurso | null = null;
/** Quem mais usa o medidor (o scroll) pergunta primeiro. */
export const aMedirOSkip = (): boolean => emCurso !== null;

const agora = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

function marcar(o: string, quem?: () => string[]): void {
  const e = emCurso;
  if (!e || e.marcas.length >= MAXIMO_DE_MARCAS_DO_JS) return;
  const em = agora() - e.inicio;
  const nomes = quem && em - (e.marcas[e.marcas.length - 1]?.em ?? 0) >= 16 ? [...new Set(quem())].slice(0, 6).join('+') : '';
  e.marcas.push(nomes ? { em, o, quem: nomes } : { em, o });
}

/** Um seguinte ou anterior acabou de ser pedido. Só com a app à vista. */
export function comecarMedicaoDoSkip(direcao: 1 | -1, onde: 'leitor' | 'mini', acrilico: boolean): void {
  const inicio = agora();
  if (emCurso || aMedirAAbertura() || medidos >= MAXIMO_POR_SESSAO || inicio - ultimo < ENTRE_SKIPS_MS) return;
  const comUi = medirFotogramas(JANELA_DO_SKIP_MS);
  medidos++;
  ultimo = inicio;
  const e: EmCurso = {
    inicio, marcas: [], buraco: [0, 0], entrou: false,
    m: { direcao, onde, acrilico, faixa: null, som: null, jsMaiorMs: 0, jsPassos: '', ui: null },
  };
  emCurso = e;
  ouvirDesenhos((fase, quem) => marcar(fase, quem));
  let antes = inicio, interrompida = false;
  const laco = () => {
    if (emCurso !== e) return;
    const t = agora();
    if (aMedirAAbertura()) interrompida = true;
    if (t - antes > e.m.jsMaiorMs) { e.m.jsMaiorMs = t - antes; e.buraco = [antes - inicio, t - inicio]; }
    antes = t;
    if (t - inicio < JANELA_DO_SKIP_MS && !interrompida) requestAnimationFrame(laco);
  };
  requestAnimationFrame(laco);
  setTimeout(() => {
    emCurso = null;
    // A abertura já pôs o ouvinte dela: não se tira.
    if (interrompida || aMedirAAbertura()) return;
    ouvirDesenhos(null);
    // Recomeçou a mesma música (o "anterior" passados 3 s), ou não havia seguinte.
    if (!e.entrou) return;
    try {
      const m: MedicaoDoSkip = { ...e.m, jsPassos: passosDoBuraco(e.marcas, e.buraco[0], e.buraco[1]), ui: comUi ? lerFotogramas() : null };
      registarNaAbertura(linhaDoSkip(m));
      if (enviados >= MAXIMO_DE_EVENTOS || (enviados > 0 && !skipLento(m))) return;
      enviados++;
      registar('skip_lento', dadosDoSkip(m));
    } catch { /* medir nunca pode partir o skip */ }
  }, JANELA_DO_SKIP_MS + 250);
}

/** `loja`: a música nova entrou na store. `faixa`: está desenhada. `som`: já se ouve. */
export function marcarNoSkip(o: 'loja' | 'faixa' | 'som'): void {
  const e = emCurso;
  if (!e) return;
  marcar(o);
  if (o === 'loja') e.entrou = true;
  else if (e.entrou && e.m[o] == null) e.m[o] = agora() - e.inicio;
}
