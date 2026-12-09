import { energiasDosGravesNativo, temAutomixNativo } from '../../modules/duotone-audio';
import { estadoDeEnergia } from '../../modules/duotone-diagnostico';
import { quantoPoupar } from './adiantarFaixas';
import { bombosDaFaixa, janelasDaFaixa, type Bombo } from './respirarComABatida';
import { energiasDoNativo, type EnergiasDaJanela } from './ritmo';

/**
 * Os bombos de cada faixa, para a capa que pulsa com a batida (9/12, as contas em
 * `respirarComABatida.ts`). Lê-se o ficheiro que já está em disco, a música toda,
 * em janelas de 45 s pelo Swift do AutoMix (`analisarRitmo`, só os graves e o total):
 * uma vez por faixa, com o leitor aberto e a opção ligada. Nenhum pedido.
 *
 * Fica só em memória, nas últimas `MAXIMO` faixas: ler outra vez uma faixa é menos de
 * um segundo de descodificação fora do JavaScript, e guardar centenas de bombos por
 * faixa no AsyncStorage era pesar o arranque. Com o iPhone quente ou em poupança de
 * bateria não se lê (`quantoPoupar`, como a análise do AutoMix).
 */
const MAXIMO = 30;
/** Uma leitura que falhou não se repete antes disto. */
const ESPERA_DEPOIS_DE_FALHAR_MS = 60_000;

const guardados = new Map<string, Bombo[]>();
const falhas = new Map<string, number>();
const emCurso = new Map<string, Promise<void>>();
let fila: Promise<unknown> = Promise.resolve();
let versao = 0;
const ouvintes = new Set<() => void>();

export function ouvirBombos(f: () => void): () => void {
  ouvintes.add(f);
  return () => { ouvintes.delete(f); };
}
export const versaoDosBombos = (): number => versao;

/** Os bombos da faixa, ou `null` se ainda não se leram (uma lista vazia é música sem bombo). */
export function bombosGuardados(id: string): Bombo[] | null {
  return guardados.get(id) ?? null;
}

/** Lê os bombos da faixa, se ainda não há. Uma faixa de cada vez. */
export function analisarBombos(id: string, uri: string, duracaoS: number | null | undefined): Promise<void> {
  if (!temAutomixNativo || !uri || guardados.has(id)) return Promise.resolve();
  if ((falhas.get(id) ?? 0) > Date.now()) return Promise.resolve();
  const ja = emCurso.get(id);
  if (ja) return ja;
  const trabalho = fila.then(async () => {
    if (guardados.has(id)) return;
    if (quantoPoupar(estadoDeEnergia()) === 'tudo') { falhas.set(id, Date.now() + ESPERA_DEPOIS_DE_FALHAR_MS); return; }
    const janelas: { e: EnergiasDaJanela; aPartirDeS: number; ateS: number }[] = [];
    for (const j of janelasDaFaixa(duracaoS)) {
      const e = energiasDoNativo(await energiasDosGravesNativo(uri, j.desde, j.segundos));
      if (!e || e.graves.length === 0) break;
      janelas.push({ e, aPartirDeS: j.aPartirDeS, ateS: j.ateS });
      // Uma janela mais curta do que se pediu é o fim do ficheiro.
      if (e.graves.length / e.fps < j.segundos - 1) break;
    }
    if (!janelas.length) { falhas.set(id, Date.now() + ESPERA_DEPOIS_DE_FALHAR_MS); return; }
    guardados.set(id, bombosDaFaixa(janelas));
    while (guardados.size > MAXIMO) guardados.delete(guardados.keys().next().value!);
    versao++;
    ouvintes.forEach((f) => f());
  }).finally(() => { emCurso.delete(id); });
  fila = trabalho.catch(() => {});
  emCurso.set(id, trabalho);
  return trabalho;
}
