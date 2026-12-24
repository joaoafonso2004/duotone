/**
 * Shuffle inteligente: de vez em quando entra uma música que não está na fila.
 *
 * A ideia é a do Spotify e veio de um amigo do João: carregas uma vez no
 * shuffle e é o normal; carregas outra vez e passa a intercalar sugestões
 * relacionadas com o que estás a ouvir. Serve para descobrir coisas sem sair
 * da playlist.
 *
 * **O que este ficheiro decide, e o que não decide.** Decide ONDE entram as
 * sugestões e quando podem voltar. Não vai à rede nem sabe o que é uma
 * recomendação — isso é o `api/radio.ts`, que já existe para o rádio e devolve
 * exatamente o que aqui é preciso. Sem imports de runtime, testável em Node
 * puro (`scripts/test-smart-shuffle.ts`), como o resto da lógica.
 */

export type ModoDeShuffle = 'off' | 'normal' | 'inteligente';

/**
 * Uma sugestão a cada quatro faixas.
 *
 * Nem uma em cada duas — aí deixa de ser a tua playlist — nem uma em cada dez,
 * que não se nota. Quatro é aproximadamente o que o Spotify faz, e é pouco o
 * suficiente para uma sugestão má não estragar a sessão.
 */
export const A_CADA = 4;

/** Uma música sugerida não volta durante este período, mesmo noutro upload. */
export const DIAS_SEM_REPETIR = 30;
export const JANELA_SEM_REPETIR_MS = DIAS_SEM_REPETIR * 24 * 60 * 60 * 1000;
/** Teto local: cobre até uso contínuo durante a janela sem inchar o storage. */
export const LIMITE_DO_HISTORICO = 4000;

export type SugestaoNoHistorico = { em: number; chaves: string[] };

/**
 * Chaves guardadas por sugestão. Eram 3 (o upload e uma identidade); a
 * identidade da música passou a ter variantes -- ver lib/identidadeDaMusica.ts
 * -- e cortar a 3 deitava fora as que apanham outro upload.
 */
export const MAX_CHAVES_POR_SUGESTAO = 12;

/**
 * As duas identidades que interessam: o upload exato e a música.
 *
 * A segunda recebe artista e título já normalizados pelo chamador. É ela que
 * faz `Future - Mask Off (Official Video)` e outro upload de `Mask Off`
 * contarem como a mesma sugestão.
 */
export function chavesDaSugestao(
  upload: string,
  artista: string,
  titulo: string,
): string[] {
  const chaves = upload ? [upload] : [];
  if (artista && titulo) chaves.push(`musica:${artista}|${titulo}`);
  return [...new Set(chaves)];
}

/** Lê apenas entradas válidas e ainda dentro da janela de 30 dias. */
export function lerHistoricoDoSmartShuffle(
  valor: unknown,
  agora: number = Date.now(),
): SugestaoNoHistorico[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter((item): item is { em: number; chaves: unknown[] } =>
      !!item && Number.isFinite(item.em) && Array.isArray(item.chaves)
      && item.em >= agora - JANELA_SEM_REPETIR_MS && item.em <= agora + 24 * 60 * 60 * 1000)
    .map((item) => ({
      em: item.em,
      chaves: [...new Set(item.chaves.filter((k): k is string => typeof k === 'string' && !!k))]
        .slice(0, MAX_CHAVES_POR_SUGESTAO),
    }))
    .filter((item) => item.chaves.length > 0)
    .sort((a, b) => b.em - a.em)
    .slice(0, LIMITE_DO_HISTORICO);
}

export function chavesRecentesDoSmartShuffle(
  historico: readonly SugestaoNoHistorico[],
  agora: number = Date.now(),
): Set<string> {
  const recentes = new Set<string>();
  for (const item of lerHistoricoDoSmartShuffle(historico, agora)) {
    for (const chave of item.chaves) recentes.add(chave);
  }
  return recentes;
}

/** Acrescenta as sugestões que entraram e poda as que já podem voltar. */
export function registarNoHistoricoDoSmartShuffle(
  historico: readonly SugestaoNoHistorico[],
  sugestoes: readonly (readonly string[])[],
  agora: number = Date.now(),
  /** O instante que fica escrito: o de agora, ou o `instanteDaNaoOuvida`. */
  em: number = agora,
): SugestaoNoHistorico[] {
  const novas = sugestoes
    .map((chaves) => ({ em, chaves: [...new Set(chaves.filter(Boolean))].slice(0, MAX_CHAVES_POR_SUGESTAO) }))
    .filter((item) => item.chaves.length > 0);
  return lerHistoricoDoSmartShuffle([...novas, ...historico], agora);
}

/**
 * Junta a memória deste aparelho com a que veio da conta.
 *
 * A mesma entrada (mesmo instante, mesmas chaves) vinda dos dois lados conta
 * uma vez; o resto soma-se. O que vier estragado da conta é deitado fora pelo
 * `lerHistoricoDoSmartShuffle`, como o que vem estragado do armazenamento.
 */
export function juntarHistoricos(
  a: unknown,
  b: unknown,
  agora: number = Date.now(),
): SugestaoNoHistorico[] {
  const vistas = new Set<string>();
  const juntas: SugestaoNoHistorico[] = [];
  for (const item of [...lerHistoricoDoSmartShuffle(a, agora), ...lerHistoricoDoSmartShuffle(b, agora)]) {
    const id = `${item.em}|${item.chaves.join('|')}`;
    if (vistas.has(id)) continue;
    vistas.add(id);
    juntas.push(item);
  }
  return lerHistoricoDoSmartShuffle(juntas, agora);
}

export function foiSugeridaRecentemente(
  chaves: readonly string[],
  recentes: ReadonlySet<string>,
): boolean {
  return chaves.some((chave) => recentes.has(chave));
}

/** O ciclo do botão: off → normal → inteligente → off. */
export function proximoModo(actual: ModoDeShuffle): ModoDeShuffle {
  if (actual === 'off') return 'normal';
  if (actual === 'normal') return 'inteligente';
  return 'off';
}

/** O modo a partir dos dois booleanos que a store guarda. */
export function modoDeShuffle(ligado: boolean, inteligente: boolean): ModoDeShuffle {
  if (!ligado) return 'off';
  return inteligente ? 'inteligente' : 'normal';
}

/**
 * Quantas músicas novas o Smart Shuffle mete (26/9, pedido do João: "se
 * recomenda muitas músicas novas ou poucas"). É o intervalo entre sugestões:
 * poucas = uma em cada seis, normal = uma em cada quatro (`A_CADA`), muitas =
 * uma em cada duas.
 */
export type IntensidadeDoSmartShuffle = 'poucas' | 'normal' | 'muitas';
export const INTENSIDADES: readonly IntensidadeDoSmartShuffle[] = ['poucas', 'normal', 'muitas'];
export function intervaloDaIntensidade(i: IntensidadeDoSmartShuffle | null | undefined): number {
  return i === 'poucas' ? 6 : i === 'muitas' ? 2 : A_CADA;
}

/**
 * Numa lista curta, as sugestões vêm mais vezes (3/12/2026, o feedback de um user:
 * "only 3 to 4 songs show and just stay on repeat"). Com uma em cada quatro, uma
 * lista de 4 músicas era quase só ela própria: as mesmas 4 a voltar. Até 5 músicas,
 * uma sugestão a cada música (alternam); até 12, a cada duas. A intensidade escolhida
 * ("poucas", "muitas") continua a valer quando pede mais vezes.
 */
export function intervaloParaALista(base: number, musicasDaLista: number): number {
  if (musicasDaLista <= 5) return Math.min(base, 1);
  if (musicasDaLista <= 12) return Math.min(base, 2);
  return base;
}

/**
 * Quantas sugestões o Smart Shuffle tem à vista no Up next, e com quantas volta a
 * encher (24/12). Punha 3 ao ligar e depois só uma de cada vez, sem aviso quando
 * falhava: "só costuma recomendar 3 músicas e depois é como se estivesse
 * desativado" (João). Simulado: 12 músicas depois, o Up next já não mostrava nenhuma.
 */
export const SUGESTOES_A_VISTA = 6;
export const SUGESTOES_POUCAS = 3;
/** Com menos músicas do que isto a seguir, as sugestões continuam a fila até `SUGESTOES_POUCAS` (15/12). */
export const POUCAS_A_SEGUIR_NO_SMART = 2;

/**
 * Onde entram as sugestões que faltam.
 *
 * `porVir` é o que vai tocar, pela ordem, e diz quais já são sugestões; `desde` são
 * as músicas da lista tocadas desde a última sugestão, com a que está a tocar. Cada
 * lugar é o índice de `porVir` antes do qual a sugestão entra. Entre duas sugestões
 * ficam sempre `intervalo` músicas da lista, e nunca duas sugestões seguidas,
 * a não ser no fim (`podeNoFim`), quando já não há lista para as separar.
 */
export function lugaresDasSugestoes({ porVir, desde, intervalo, aVista = SUGESTOES_A_VISTA, podeNoFim = false }: {
  porVir: readonly boolean[]; desde: number; intervalo: number; aVista?: number; podeNoFim?: boolean;
}): number[] {
  const cada = Math.max(1, Math.floor(intervalo) || A_CADA);
  let faltam = aVista - porVir.filter(Boolean).length;
  let conta = desde;
  const lugares: number[] = [];
  for (let i = 0; i < porVir.length && faltam > 0; i++) {
    if (porVir[i]) { conta = 0; continue; }
    if (conta >= cada) { lugares.push(i); faltam--; conta = 0; }
    conta++;
  }
  if (podeNoFim && porVir.length + lugares.length < POUCAS_A_SEGUIR_NO_SMART) {
    while (porVir.length + lugares.length < SUGESTOES_POUCAS) lugares.push(porVir.length);
  }
  return lugares;
}

/**
 * Uma sugestão que entrou na fila e nunca chegou a tocar volta a poder sair ao fim
 * de 3 dias, e não de 30 (24/12). Cada vez que se carregava em Shuffle gastavam-se
 * por um mês músicas que ninguém tinha ouvido, e o poço secava. Quando toca (mesmo
 * que se salte), contam os 30 dias.
 */
export const DIAS_SEM_REPETIR_NAO_OUVIDA = 3;
export function instanteDaNaoOuvida(agora: number = Date.now()): number {
  return agora - (DIAS_SEM_REPETIR - DIAS_SEM_REPETIR_NAO_OUVIDA) * 24 * 60 * 60 * 1000;
}

/** O rótulo do botão, para o leitor de ecrã e para o tooltip. */
export function rotuloDoModo(modo: ModoDeShuffle): string {
  if (modo === 'normal') return 'Shuffle';
  if (modo === 'inteligente') return 'Smart shuffle — mixes in new songs';
  return 'Shuffle off';
}
