import { useEffect, useMemo, useState } from 'react';
import { capaVazia } from '../lib/capaVazia';
import { lerCelulasDaCapa } from '../lib/celulasDaCapa';

/** As que já se viram em branco: da vez seguinte saem logo. */
const vazias = new Set<string>();

/**
 * As capas de um mosaico sem as que são um quadrado branco (22/12, a Daily mix): uma em branco
 * dá lugar à seguinte. A leitura é a das cores da app (4 × 4, em cache no aparelho).
 */
export function useCapasComImagem(capas: readonly string[], quantas = 4): string[] {
  const [, setVistas] = useState(0);
  const chave = capas.join('|');
  useEffect(() => {
    let vivo = true;
    // Só as que podem entrar: as do mosaico e outras tantas para as trocar.
    for (const uri of capas.slice(0, quantas * 2)) {
      if (vazias.has(uri)) continue;
      void lerCelulasDaCapa(uri).then((c) => {
        if (!capaVazia(c)) return;
        vazias.add(uri);
        if (vivo) setVistas((n) => n + 1);
      });
    }
    return () => { vivo = false; };
    // As capas leem-se pela chave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, quantas]);
  const boas = capas.filter((c) => !vazias.has(c));
  const escolha = (boas.length ? boas : capas).slice(0, quantas).join('|');
  return useMemo(() => (escolha ? escolha.split('|') : []), [escolha]);
}
