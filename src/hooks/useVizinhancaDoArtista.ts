import { useEffect, useMemo, useState } from 'react';
import { fotoOficialDoArtista, fotoOficialJaConhecida, vizinhancaConfirmada } from '../api/catalogo';
import { chaveDeArtista, tituloNoLeitor } from '../lib/artistName';
import { parecidosAVista } from '../lib/musicasDoArtista';
import { useFotoDeOrigem, useFotoEscolhida } from '../state/fotosDosArtistas';
import type { Track } from '../types';

/** Quantas músicas dele na biblioteca servem de prova de quem ele é. */
const PROVAS = 6;
type Vizinhanca = { fas: number | null; parecidos: string[]; resolvida: boolean };
const VIZINHANCA_VAZIA: Vizinhanca = { fas: null, parecidos: [], resolvida: false };

/**
 * Os fãs e os parecidos de um artista, para a página dele (20/10, variante A
 * de `docs/artista-maquete.html`): o "5.1M fans" por baixo do nome e o "Fans
 * also like".
 *
 * **A mesma decisão das recomendações** (`vizinhancaConfirmada`, com as
 * músicas dele na biblioteca como prova): por um nome só vinham os parecidos
 * de um homónimo. Espera pela biblioteca (`pronta`) por isso mesmo.
 *
 * **Quanto custa.** A vizinhança vive em memória, depois no disco do aparelho,
 * e só depois no `yt_cache` do Supabase (`api/cache.ts`): os artistas que as
 * recomendações já decidiram não pedem nada, e um artista que este aparelho
 * nunca viu custa uma leitura ao Supabase (mais uma escrita se for novo para
 * toda a gente) -- uma vez por aparelho, não por visita. Os pedidos ao
 * catálogo (Deezer) não são do Supabase.
 */
export function useVizinhancaDoArtista(nome: string, faixas: readonly Track[], pronta: boolean): Vizinhanca {
  const [estado, setEstado] = useState(VIZINHANCA_VAZIA);
  const provas = useMemo(
    () => [...new Set(faixas.slice(0, PROVAS * 2).map((f) => tituloNoLeitor(f)).filter(Boolean))].slice(0, PROVAS),
    [faixas],
  );
  const chaveDasProvas = provas.join('|');
  useEffect(() => {
    setEstado(VIZINHANCA_VAZIA);
    if (!pronta || !nome) return;
    let vivo = true;
    void vizinhancaConfirmada(nome, provas)
      .catch(() => null)
      .then((v) => {
        if (!vivo) return;
        setEstado(v
          ? { fas: v.artista.fas || null, parecidos: parecidosAVista(v.semelhantes, nome, chaveDeArtista), resolvida: true }
          : { ...VIZINHANCA_VAZIA, resolvida: true });
      });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `chaveDasProvas` resume as provas
  }, [nome, pronta, chaveDasProvas]);
  return estado;
}

/**
 * A foto de um artista do catálogo (a mesma da página dele), para os "Fans also
 * like" e as grelhas dos Artists. Fica no aparelho (`fotoDoArtista`): a que já
 * se sabe desenha-se logo. Não passa pelo Supabase.
 */
export function useFotoDoArtista(nome: string): string | null {
  const [foto, setFoto] = useState<string | null>(() => fotoOficialJaConhecida(nome) ?? null);
  useEffect(() => {
    let vivo = true;
    const ja = fotoOficialJaConhecida(nome);
    setFoto(ja ?? null);
    if (ja !== undefined) return;
    void fotoOficialDoArtista(nome).then((url) => { if (vivo) setFoto(url); });
    return () => { vivo = false; };
  }, [nome]);
  // A que a pessoa escolheu ganha, e a de um vídeo entra quando não há outra (22/12): as
  // duas mudam com a página aberta, e a grelha tem de as acompanhar.
  const minha = useFotoEscolhida(nome)?.url;
  const deOrigem = useFotoDeOrigem(nome);
  return minha ?? (foto || deOrigem);
}
