/**
 * Esperar que o ecrã desenhe antes de arrancar uma animação.
 *
 * As molas do driver nativo contam o tempo no nativo: se arrancam com a thread
 * da interface presa (a montar uma árvore grande), o primeiro fotograma que se
 * vê já vem adiantado, e a animação parece congelar e saltar. Um
 * `requestAnimationFrame` só chega depois de a thread da interface desenhar
 * outra vez, por isso dois seguidos garantem que o trabalho que estava na fila
 * já foi feito e que se viu um fotograma limpo antes de a mola começar.
 *
 * Devolve como cancelar (uma mudança a meio da espera não arranca nada).
 */
export function depoisDoFotograma(f: () => void, fotogramas = 2): () => void {
  const pedir: (cb: () => void) => unknown = globalThis.requestAnimationFrame
    ?? ((cb: () => void) => setTimeout(cb, 16));
  const cancelar: (id: unknown) => void = globalThis.cancelAnimationFrame
    ? (id) => globalThis.cancelAnimationFrame(id as number)
    : (id) => clearTimeout(id as ReturnType<typeof setTimeout>);
  let cancelado = false;
  let pedido: unknown = null;
  const passo = (faltam: number) => {
    pedido = pedir(() => {
      pedido = null;
      if (cancelado) return;
      if (faltam <= 1) f();
      else passo(faltam - 1);
    });
  };
  passo(Math.max(1, fotogramas));
  return () => {
    cancelado = true;
    if (pedido !== null) cancelar(pedido);
  };
}

type AgendadorNativo = {
  unstable_scheduleCallback: (prioridade: unknown, f: () => void) => unknown;
  unstable_cancelCallback: (tarefa: unknown) => void;
  unstable_ImmediatePriority: unknown;
};

/**
 * Logo que o que se acabou de pedir siga para o ecrã (24/12): a tarefa seguinte, à
 * frente das outras. O React Native entrega o desenho à thread da interface no fim de
 * cada tarefa, e o que se mandar na seguinte chega lá depois dele; uma mola nativa só
 * começa a contar no primeiro fotograma dela, já com tudo montado.
 *
 * Os dois fotogramas do `depoisDoFotograma` passam pelo JavaScript, que a abrir o
 * leitor está ocupado: na 9.3.0 nunca chegavam, e a folha arrancava pela rede, aos
 * 273-275 ms do toque. Sem o agendador (testes, web), um fotograma.
 */
export function logoASeguir(f: () => void): () => void {
  const nativo = (globalThis as { nativeRuntimeScheduler?: AgendadorNativo }).nativeRuntimeScheduler;
  if (!nativo?.unstable_scheduleCallback) return depoisDoFotograma(f, 1);
  let cancelado = false;
  const tarefa = nativo.unstable_scheduleCallback(nativo.unstable_ImmediatePriority, () => { if (!cancelado) f(); });
  return () => {
    cancelado = true;
    nativo.unstable_cancelCallback?.(tarefa);
  };
}

/**
 * Quando a app deixar de estar ocupada (24/12): `seguidos` fotogramas a chegar a
 * horas, ou o `tetoMs`. Começar a tocar prende a thread da interface ~0,3 s (o
 * AVPlayer, o Now Playing), e a capa a fechar nesse instante via-se num fotograma
 * só -- a gravação do João. Fecha logo a seguir, e vê-se inteira.
 */
export function quandoEstiverLivre(
  f: () => void,
  { limiteMs = 28, seguidos = 4, tetoMs = 500 }: { limiteMs?: number; seguidos?: number; tetoMs?: number } = {},
): () => void {
  let parar: (() => void) | null = null;
  const inicio = Date.now();
  let antes = inicio, bons = 0;
  const passo = () => {
    parar = depoisDoFotograma(() => {
      const agora = Date.now();
      bons = agora - antes <= limiteMs ? bons + 1 : 0;
      antes = agora;
      if (bons >= seguidos || agora - inicio >= tetoMs) f();
      else passo();
    }, 1);
  };
  passo();
  return () => parar?.();
}
