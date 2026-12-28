import { useEffect, useState } from 'react';
import { criarAssentador } from '../lib/assentar';
import { useCatalogoDeFaixas } from '../state/catalogoDeFaixas';
import { depoisDoMovimento } from '../state/fluidez';

/**
 * A versão do catálogo para quem faz um trabalho pesado com ela (a lista dos artistas, que
 * agrupa a biblioteca inteira): um lote de músicas identificadas vale uma vez, no fim, e
 * nunca com o ecrã a mexer-se (tocar numa música identifica-a a meio de abrir o leitor).
 * Ver `lib/assentar.ts`. Com `ativo` falso não ouve nada (a Home sem pesquisa, 28/12).
 */
export function useCatalogoAssente(ativo = true): number {
  const [versao, setVersao] = useState(() => useCatalogoDeFaixas.getState().versao);
  useEffect(() => {
    if (!ativo) return undefined;
    const ler = () => setVersao(useCatalogoDeFaixas.getState().versao);
    const assentador = criarAssentador(ler, { quando: depoisDoMovimento });
    // O que mudou entre o desenho e este efeito.
    ler();
    const parar = useCatalogoDeFaixas.subscribe((s, p) => { if (s.versao !== p.versao) assentador.mudou(); });
    return () => { parar(); assentador.largar(); };
  }, [ativo]);
  return versao;
}
