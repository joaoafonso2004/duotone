import type { Track } from '../types';

/**
 * A biblioteca lida uma vez, e não a cada visita ao separador.
 *
 * ## Porque existe
 *
 * Cada ida aos Artists eram duas consultas ao Supabase (as gostadas mais as
 * faixas de todas as playlists, com junção) e uma espera com o ecrã vazio,
 * para mostrar exatamente o que já lá estava um segundo antes. No PC isto já
 * vivia dentro do `desktop/paginas/comum.web.tsx`; subiu para aqui por duas
 * razões: o iPhone tinha o mesmo problema e não tinha cache nenhuma, e o
 * arranque precisa de encher isto ANTES de alguém tocar num separador -- e o
 * `App.tsx` é partilhado, não pode importar um ficheiro `.web`.
 *
 * ## A chave é o LEITOR
 *
 * São duas listas e não são a mesma: a biblioteca alargada (`getLibrary`) e só
 * as gostadas (`getLikedSongs`). Guardar por função em vez de por nome evita
 * inventar etiquetas que dois sítios teriam de escrever igual.
 *
 * Sem imports de runtime (só o tipo), como o `lib/radio.ts`: é isso que o
 * mantém testável em Node puro -- ver `scripts/test-cache-da-biblioteca.ts`.
 */

export type LeitorDeFaixas = () => Promise<Track[]>;

/**
 * Meia hora. A biblioteca muda quando ELE a muda, e nessas alturas quem mexe
 * força a releitura (o evento `duotone:refresh-library` no PC, o
 * `esquecerBiblioteca` ao trocar de sessão).
 */
export const VALIDADE_DA_BIBLIOTECA_MS = 30 * 60 * 1000;

const guardado = new Map<LeitorDeFaixas, { em: number; faixas: Track[] }>();
/** Uma leitura em curso por leitor: duas páginas a abrir ao mesmo tempo (ou o
 *  aquecimento e uma página) não podem dar duas consultas. */
const emCurso = new Map<LeitorDeFaixas, Promise<Track[]>>();
const validadores = new Map<LeitorDeFaixas, () => Promise<unknown>>();
export function validarLeitor(leitor: LeitorDeFaixas, validar: () => Promise<unknown>): void {
  validadores.set(leitor, validar);
}

/**
 * Sobe a cada invalidação, e é o que impede uma lista VELHA de aterrar depois.
 *
 * Sem isto: pede-se a lista, gosta-se de uma música enquanto ela vem, a
 * resposta chega e guarda-se -- sem a música nova, e por meia hora. É a mesma
 * armadilha do contador de geração das listas do iPhone, e a resposta é a
 * mesma: quem chega fora do seu tempo não escreve.
 */
let geracao = 0;

/**
 * Quem quer saber quando uma lista chega.
 *
 * O navegador do iPhone monta as páginas todas no arranque (`lazy: false`), e
 * os Artists e as Songs montavam ANTES de o aquecimento acabar: liam a cache
 * vazia, e o que o aquecimento trazia ficava por usar até se tocar no
 * separador (13/9). Com isto a lista entra logo na página que já lá está.
 */
type OuvinteDeFaixas = (leitor: LeitorDeFaixas, faixas: Track[]) => void;
const ouvintes = new Set<OuvinteDeFaixas>();

export function ouvirFaixas(fn: OuvinteDeFaixas): () => void {
  ouvintes.add(fn);
  return () => { ouvintes.delete(fn); };
}

/** O que está guardado e ainda vale, ou `null`. Não vai à rede. */
export function faixasEmCache(leitor: LeitorDeFaixas, agora: number = Date.now()): Track[] | null {
  const entrada = guardado.get(leitor);
  if (!entrada) return null;
  return agora - entrada.em < VALIDADE_DA_BIBLIOTECA_MS ? entrada.faixas : null;
}

/**
 * A última lista lida, mesmo fora da validade (13/12): serve para COMPARAR ("esta já é
 * tua?"), nunca para mostrar. O PC fica aberto dias, e reler só para isto era egress.
 */
export function ultimasFaixas(leitor: LeitorDeFaixas): readonly Track[] {
  return guardado.get(leitor)?.faixas ?? NENHUMA;
}
const NENHUMA: readonly Track[] = [];

export function guardarFaixas(leitor: LeitorDeFaixas, faixas: Track[], agora: number = Date.now()): void {
  guardado.set(leitor, { em: agora, faixas });
  for (const fn of ouvintes) {
    try { fn(leitor, faixas); } catch { /* um ouvinte partido não cala os outros */ }
  }
}

/**
 * Esquece tudo.
 *
 * Ao trocar de sessão (a biblioteca é de outra pessoa) e sempre que a
 * biblioteca MUDA -- gostar de uma música, tirar outra. Quem guarda passa pelo
 * `markSaved` da store das guardadas, e é de lá que isto é chamado: sem isso, a
 * lista das gostadas ficava meia hora sem a música que se acabou de guardar.
 */
export function esquecerBiblioteca(): void {
  guardado.clear();
  emCurso.clear();
  geracao++;
}

/**
 * Que lista é cada leitor, para um gosto a poder mudar em vez de a deitar fora.
 * Quem os define (`api/library.ts`) regista-os; um leitor sem tipo é esquecido.
 */
export type TipoDaLista = 'gostadas' | 'alargada';
const tipos = new Map<LeitorDeFaixas, TipoDaLista>();

export function tipoDaLista(leitor: LeitorDeFaixas, tipo: TipoDaLista): void {
  tipos.set(leitor, tipo);
}

/**
 * Esquece só a biblioteca alargada: uma playlist mudou (30/9).
 *
 * Pôr ou tirar uma música de uma playlist muda a alargada e não as gostadas --
 * e reler as gostadas é o mais caro das duas. Um leitor sem tipo também sai:
 * daqui não se sabe o que ele lê.
 */
export function esquecerAlargada(): void {
  geracao++;
  for (const leitor of [...guardado.keys()]) if (tipos.get(leitor) !== 'gostadas') guardado.delete(leitor);
  for (const leitor of [...emCurso.keys()]) if (tipos.get(leitor) !== 'gostadas') emCurso.delete(leitor);
}

/**
 * Um gosto MUDA a lista guardada em vez de a deitar fora (27/9).
 *
 * Deitava fora (`esquecerBiblioteca`), e a página seguinte relia a biblioteca
 * inteira -- as gostadas e as faixas de todas as playlists, às páginas de 1000
 * --, vários MB por cada coração. Era uma das fontes do egress que o Supabase
 * cobrou.
 *
 * - Gostar: a faixa entra à frente nas duas listas (é a mais recente).
 * - Tirar: sai das gostadas. A alargada é ESQUECIDA, porque a faixa pode estar
 *   numa playlist e continuar lá -- daqui não se sabe.
 *
 * A validade continua a contar de quando a lista foi LIDA: o que muda noutro
 * aparelho chega na mesma ao fim da meia hora. E uma leitura em curso nasceu
 * antes do gosto: a geração sobe e ela não se guarda.
 */
export function ajustarGostada(faixa: Track, gostada: boolean): void {
  geracao++;
  emCurso.clear();
  const chave = `${faixa.source}:${faixa.sourceId}`;
  for (const [leitor, entrada] of [...guardado]) {
    const tipo = tipos.get(leitor);
    const semEla = entrada.faixas.filter((t) => `${t.source}:${t.sourceId}` !== chave);
    if (gostada && tipo) guardarFaixas(leitor, [faixa, ...semEla], entrada.em);
    else if (!gostada && tipo === 'gostadas') guardarFaixas(leitor, semEla, entrada.em);
    else guardado.delete(leitor);
  }
}

/**
 * A lista, da cache se ela valer, do servidor se não.
 *
 * `forcar` salta a cache mas continua a partilhar a leitura em curso: quem
 * carrega duas vezes no refrescar não faz duas consultas.
 */
export async function lerFaixas(
  leitor: LeitorDeFaixas,
  opcoes: { forcar?: boolean } = {},
): Promise<Track[]> {
  if (!opcoes.forcar) {
    if (guardado.has(leitor)) await validadores.get(leitor)?.();
    const guardadas = faixasEmCache(leitor);
    if (guardadas) return guardadas;
  }
  const jaVem = emCurso.get(leitor);
  if (jaVem) return jaVem;

  const daMinha = geracao;
  const pedido = leitor()
    .then((faixas) => {
      // Só se guarda o que ainda é verdade: se a biblioteca mudou enquanto isto
      // vinha, esta lista já nasceu velha. Devolve-se a quem pediu (é o que ele
      // tem) mas não se guarda para os outros.
      if (daMinha === geracao) guardarFaixas(leitor, faixas);
      return faixas;
    })
    .finally(() => {
      if (emCurso.get(leitor) === pedido) emCurso.delete(leitor);
    });
  emCurso.set(leitor, pedido);
  return pedido;
}
