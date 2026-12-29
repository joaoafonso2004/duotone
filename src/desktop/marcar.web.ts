/**
 * As marcas que o CSS da casca lê (`[data-dt~="…"]`): num componente RN o `className` não
 * passa, e o `dataSet` passa. Num ficheiro só dela (29/12) para as peças que os cartões do
 * `ui.web.tsx` usam (o disco de metal) a terem sem dar a volta por ele.
 */
export const marcar = (...nomes: string[]) => ({ dataSet: { dt: nomes.filter(Boolean).join(' ') } } as any);
