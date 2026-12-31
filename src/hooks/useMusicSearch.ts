import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pesquisarMaisMusica, pesquisarMusica } from '../api/search';
import { cancoesPelaLetra, versoDaCancao } from '../api/pesquisaPelaLetra';
import { getLibrary } from '../api/library';
import { faixasEmCache, lerFaixas } from '../lib/cacheDaBiblioteca';
import { FRASES_DA_PESQUISA } from '../lib/estadoDaPesquisa';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { registarEspera } from '../lib/temposDeEspera';
import { pesquisarNaBiblioteca } from '../lib/pesquisaLocal';
import { MAXIMO_PELA_LETRA, pareceUmVerso, soAsNovas, type VersoQueBate } from '../lib/pesquisaPelaLetra';
import { comCatalogo } from '../state/catalogoDeFaixas';
import { useCatalogoAssente } from './useCatalogoAssente';
import { trocarClean, verGemeas } from '../state/versoesClean';
import { aoVoltar } from '../lib/aoVoltar';
import type { Track } from '../types';

/** Pesquisa partilhada; mudar ou apagar o texto invalida logo o pedido anterior. */
export function useMusicSearch(query: string, onFound: (query: string) => void) {
  /**
   * O que já é teu aparece PRIMEIRO, e sem esperar por nada.
   *
   * A Pesquisa ia só ao YouTube: com 2.694 faixas guardadas, encontrar uma que
   * já tens obrigava a sair dali e usar a caixa dos Songs. Agora responde de
   * imediato, funciona sem rede, e a procura ao YouTube continua por baixo.
   */
  //
  // A biblioteca vem da cache partilhada (lib/cacheDaBiblioteca.ts), a mesma
  // dos Artists: tinha uma só dela, de 2 minutos, e cada volta à Pesquisa
  // relia-a inteira (30/9, egress). Um gosto muda-a na hora, e uma playlist
  // mexida esquece-a -- guardar e não encontrar a seguir não acontece.
  const [biblioteca, setBiblioteca] = useState<Track[]>(() => faixasEmCache(getLibrary) ?? []);
  const bibliotecaLida = useRef(false);
  const comErro = useRef(false);
  const repetir = useRef<() => void>(() => {});
  useEffect(() => {
    let vivo = true;
    const ler = () => lerFaixas(getLibrary)
      .then((faixas) => {
        bibliotecaLida.current = true;
        if (vivo) setBiblioteca(faixas);
      })
      .catch(() => {
        // Sem biblioteca fica só o YouTube, que é como era antes.
      });
    void ler();
    // O que falhou sem rede repete-se quando ela volta (24/12): a biblioteca, e a
    // pesquisa que ficou com o erro à vista.
    const largar = aoVoltar(() => {
      if (!bibliotecaLida.current) void ler();
      if (comErro.current) repetir.current();
    });
    return () => { vivo = false; largar(); };
  }, []);

  // Com os nomes que o catálogo confirmou por cima dos que a app adivinha:
  // procurar `Magnolia` tem de a encontrar mesmo que o título guardado seja
  // `Playboi Carti - Magnolia (Official Video)`.
  // Só com uma pesquisa escrita, e um lote de cada vez (28/12, o aquecimento): cada música
  // identificada redesenhava a Home inteira, também sem pesquisa e por baixo do leitor.
  const versaoDoCatalogo = useCatalogoAssente(query.trim().length >= 2);
  // Também por outro texto (25/12): com "playboy carti", as tuas do Playboi Carti
  // acham-se pelo nome certo (`useDestaqueDaPesquisa`).
  const procurarNaBiblioteca = useCallback(
    // As MESMAS duas letras que o YouTube exige. Com uma só, metade da
    // biblioteca responde e o resultado é ruído -- e as recomendações
    // desapareciam do ecrã por causa de uma tecla.
    (texto: string): Track[] => (texto.trim().length < 2 ? []
      : pesquisarNaBiblioteca(texto, biblioteca.map(comCatalogo))),
    [biblioteca, versaoDoCatalogo],
  );
  const naBiblioteca = useMemo(() => procurarNaBiblioteca(query), [query, procurarNaBiblioteca]);
  const [results, setResults] = useState<Track[]>([]);
  // "From the lyrics" (9/12, lib/pesquisaPelaLetra.ts): só as que a letra confirmou.
  const [pelaLetra, setPelaLetra] = useState<{ track: Track; verso: VersoQueBate }[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submissao, setSubmissao] = useState(0);
  const aoEncontrar = useRef(onFound);
  aoEncontrar.current = onFound;
  const imediato = useRef(false);
  comErro.current = !!errorMsg;

  useEffect(() => {
    const q = query.trim();
    let atual = true;
    // Era 550 (31/12, a stefbhd: "the search takes a while"): meio segundo parado antes de pedir.
    const espera = imediato.current ? 0 : 300;
    imediato.current = false;
    setResults([]);
    setPelaLetra([]);
    setErrorMsg(null);
    setLoading(q.length >= 2);
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        // A letra (9/12): uma pergunta que parece um verso pergunta também às
        // canções do YouTube Music, ao mesmo tempo (um pedido, só com 4 palavras ou mais).
        const daLetra = pareceUmVerso(q) ? cancoesPelaLetra(q, controller.signal).catch(() => [] as Track[]) : null;
        const inicio = Date.now();
        const found = await pesquisarMusica(q, controller.signal)
          .catch((e) => { if (atual) registarEspera('pesquisa', Date.now() - inicio, 'failed'); throw e; });
        if (!atual) return;
        registarEspera('pesquisa', Date.now() - inicio, found.detalhes ? 'free' : 'fallback');
        setResults(found.faixas);
        if (found.faixas.length) aoEncontrar.current(q);
        setLoading(false);
        // Das que a de cima não trouxe, as primeiras cuja letra tem o verso: uma
        // canção sem a linha não entra (com 4 palavras qualquer pesquisa traz canções).
        // Uma de cada vez: a fila do lrclib é a mesma da letra do Now Playing, e
        // uma pesquisa que já não está no ecrã pára logo (no máximo 5 letras por pesquisa).
        if (daLetra) void daLetra.then(async (cancoes) => {
          const confirmadas: { track: Track; verso: VersoQueBate }[] = [];
          for (const t of soAsNovas(cancoes, found.faixas, MAXIMO_PELA_LETRA + 2)) {
            if (!atual) return;
            const verso = await versoDaCancao(t, q);
            if (!atual) return;
            if (!verso) continue;
            confirmadas.push({ track: t, verso });
            setPelaLetra([...confirmadas]);
            if (confirmadas.length >= MAXIMO_PELA_LETRA) return;
          }
        });
        // Duas iguais nos resultados (9/11): pergunta-se qual e a explicita, uma vez
        // por par, e a clean sai da lista. Na maior parte das pesquisas nao ha pedido.
        void verGemeas(found.faixas, controller.signal).then((trocas) => {
          if (atual && trocas) setResults((antes) => trocarClean(antes, trocas));
        }).catch(() => {});

        // A segunda página vai atrás, sem ninguém esperar por ela.
        //
        // O YouTube devolve ~20 por página e a app ficava-se pela primeira:
        // uma faixa que caísse em 21.º ao procurar pelo nome do artista era
        // inalcançável, mesmo estando lá. Pedir as duas de uma vez juntava
        // meio segundo a TODAS as pesquisas, por isso a primeira aparece já e
        // a segunda entra por baixo quando chegar.
        if (found.continuacao) {
          try {
            const mais = await pesquisarMaisMusica(found.continuacao, controller.signal);
            if (!atual || !mais.faixas.length) return;
            setResults((antes) => {
              const vistos = new Set(antes.map((t) => `${t.source}:${t.sourceId}`));
              return antes.concat(mais.faixas.filter((t) => !vistos.has(`${t.source}:${t.sourceId}`)));
            });
          } catch {
            // A primeira página já está no ecrã; falhar a segunda não é um erro
            // que valha a pena mostrar a ninguém.
          }
        }
      } catch (e: any) {
        // A frase para pessoas, e não o texto do `fetch` ou do InnerTube.
        if (atual) setErrorMsg(mensagemDeErro(e, FRASES_DA_PESQUISA.semMotivo));
      } finally {
        if (atual) setLoading(false);
      }

    }, espera);
    return () => { atual = false; clearTimeout(timer); controller.abort(); };
  }, [query, submissao]);

  const pesquisarAgora = () => {
    imediato.current = true;
    setSubmissao((n) => n + 1);
  };
  repetir.current = pesquisarAgora;
  return { results, naBiblioteca, procurarNaBiblioteca, pelaLetra, loading, errorMsg, pesquisarAgora };
}
