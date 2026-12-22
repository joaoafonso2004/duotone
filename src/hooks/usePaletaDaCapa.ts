import { useEffect, useState } from 'react';
import { lerCelulasDaCapa } from '../lib/celulasDaCapa';
import { paletaDaSala, type PaletaDaSala } from '../lib/salaDoPalco';
import { comACorQueHa, TECIDO_NEUTRO } from '../lib/seda';

const lidas = new Map<string, PaletaDaSala>();

/**
 * As três cores do tecido de uma imagem (um cartão, o fundo de um perfil), para um corte de
 * seda que não é da cor do que toca. `null` enquanto não se sabe: o tecido fica cinzento e a
 * cor acende-se quando chega (`TecidoDeSeda`). Sem imagem, o neutro.
 */
export function usePaletaDaCapa(uri: string | null | undefined): PaletaDaSala | null {
  const [lida, setLida] = useState<{ uri: string; paleta: PaletaDaSala } | null>(null);
  const guardada = uri ? lidas.get(uri) : undefined;
  useEffect(() => {
    if (!uri || lidas.has(uri)) return;
    let vivo = true;
    void lerCelulasDaCapa(uri).then((celulas) => {
      const crua = paletaDaSala(celulas);
      const paleta = crua ? comACorQueHa(crua, celulas) : TECIDO_NEUTRO;
      // Uma capa que não respondeu volta a tentar noutra altura.
      if (celulas) lidas.set(uri, paleta);
      if (vivo) setLida({ uri, paleta });
    });
    return () => { vivo = false; };
  }, [uri]);
  if (!uri) return TECIDO_NEUTRO;
  return guardada ?? (lida?.uri === uri ? lida.paleta : null);
}
