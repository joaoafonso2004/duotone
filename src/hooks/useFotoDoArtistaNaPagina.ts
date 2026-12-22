import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { videosDoCanal } from '../api/avatarDoCanal';
import type { DetalheDaPesquisa } from '../api/search';
import { tituloDaFaixa } from '../lib/artistName';
import { avisarErro } from '../lib/avisoDeRemocao';
import {
  eFotografiaDaConta, ENQUADRAMENTO_DE_VIDEO, imagemDoVideo, imagensDosVideos, videoDaImagem, ZOOM_MAXIMO_DA_FOTO,
  type Enquadramento, type VideoAchado,
} from '../lib/fotoDoArtista';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { pickProfileImage, type SelectedProfileImage } from '../lib/profileImage';
import { imageCrop } from '../lib/profileImageCrop';
import { chaveDeArtista } from '../lib/artistName';
import { escolherFotografia, escolherVideo, reposicionarFoto, tirarEscolha, useFotosDosArtistas, type FotoDaPessoa } from '../state/fotosDosArtistas';
import type { Track } from '../types';
import { useGestoDoRecorte } from './useGestoDoRecorte';

/**
 * As imagens dos vídeos de um artista sem foto, a partir do que a página já pesquisou
 * (22/12, `lib/fotoDoArtista.ts`). Nenhum pedido a mais. `ativo`: só se faz a conta
 * quando se sabe que não há outra foto.
 */
export function useImagensDosVideos({ ativo, nome, canal, pesquisa, detalhes, minhas, dele }: {
  ativo: boolean; nome: string;
  /** O canal, só depois de se saber que não tem foto: a procura dela trouxe vídeos. */
  canal: string | null;
  /** O que a pesquisa pelo nome trouxe (o `artist` é o canal), e o que diz de cada um. */
  pesquisa: readonly Track[]; detalhes: Record<string, DetalheDaPesquisa>;
  /** As músicas que provam quem ele é: as da biblioteca e as do canal. */
  minhas: readonly Track[]; dele: readonly Track[] | undefined;
}): { sugestoes: string[]; origem: string | null } {
  return useMemo(() => {
    if (!ativo) return SEM_IMAGENS;
    const videos: VideoAchado[] = [...videosDoCanal(canal), ...pesquisa.filter((t) => t.source === 'youtube' && detalhes[t.sourceId]?.imagemGrande)
      .map((t) => ({ id: t.sourceId, titulo: t.title, canal: t.artist ?? '', visualizacoes: detalhes[t.sourceId]?.visualizacoes }))];
    return imagensDosVideos(videos, nome, [...minhas, ...(dele ?? [])].map((t) => tituloDaFaixa(t)));
  }, [ativo, nome, canal, pesquisa, detalhes, minhas, dele]);
}
const SEM_IMAGENS = { sugestoes: [] as string[], origem: null };

/** O que o topo mostra: o endereço e, se não for uma foto do catálogo, onde assenta. */
export type FotoNoTopo = { url: string; e: Enquadramento | null };

type Rascunho = Enquadramento & {
  /** O vídeo ou o ficheiro da conta; `null` com `foto` (acabada de escolher), com `original`, ou sem nada escolhido. */
  imagem: string | null; url: string | null; foto?: SelectedProfileImage; original?: boolean;
};
/** As medidas de uma imagem de vídeo, até a verdadeira chegar. */
const DE_VIDEO = { width: 1280, height: 720 };

/**
 * Escolher a foto de um artista na própria página (a A de
 * `docs/foto-do-artista-maquete.html`), nas duas plataformas: o que está escolhido, onde
 * assenta e o que fazer com isso. Quem desenha é a página.
 */
export function useEditorDaFoto({ nome, minha, atual, original }: {
  nome: string; minha: FotoDaPessoa | null;
  /** O que o topo mostra agora. */
  atual: FotoNoTopo | null;
  /** A foto que havia sem escolha nenhuma, se não for de um vídeo. */
  original: string | null;
}) {
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [aGuardar, setAGuardar] = useState(false);
  const [tamanhos, setTamanhos] = useState<Record<string, { width: number; height: number }>>({});
  const [caixa, setCaixa] = useState({ width: 0, height: 0 });
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  // A página passou a ser a de outro artista: o que se estava a escolher não é deste.
  useEffect(() => { setRascunho(null); }, [nome]);

  const abrir = () => {
    const guardada = useFotosDosArtistas.getState().escolhidas[chaveDeArtista(nome)]?.imagem ?? null;
    const video = videoDaImagem(atual?.url);
    const e = atual?.e ?? ENQUADRAMENTO_DE_VIDEO;
    setRascunho(minha && guardada ? { imagem: guardada, url: minha.url, x: minha.x, y: minha.y, z: minha.z }
      : video ? { imagem: video, url: atual!.url, x: e.x, y: e.y, z: e.z }
      : { imagem: null, url: atual?.url ?? null, original: !!atual, x: 0.5, y: 0.5, z: 1 });
  };
  const escolher = (video: string) => setRascunho((r) => (r?.imagem === video ? r : { imagem: video, url: imagemDoVideo(video), ...ENQUADRAMENTO_DE_VIDEO }));
  const escolherOriginal = () => setRascunho({ imagem: null, url: original, original: true, x: 0.5, y: 0.5, z: 1 });
  const escolherDoAparelho = async () => {
    try {
      const foto = await pickProfileImage();
      if (!foto || !vivo.current) return;
      setTamanhos((t) => ({ ...t, [foto.uri]: { width: foto.width, height: foto.height } }));
      setRascunho({ imagem: null, url: foto.uri, foto, x: 0.5, y: 0.25, z: 1 });
    } catch (e) { avisarErro(mensagemDeErro(e, "Couldn't open that photo.")); }
  };
  const guardar = async () => {
    const r = rascunho;
    if (!r || aGuardar) return;
    const e = { x: r.x, y: r.y, z: r.z };
    if (r.foto) {
      setAGuardar(true);
      try { await escolherFotografia(nome, r.foto, e); }
      catch (erro) { if (vivo.current) setAGuardar(false); avisarErro(mensagemDeErro(erro, "Couldn't save the photo.")); return; }
      if (!vivo.current) return;
      setAGuardar(false);
    } else if (r.original) tirarEscolha(nome);
    else if (eFotografiaDaConta(r.imagem)) reposicionarFoto(nome, e);
    // Fechar sem mexer em nada não é uma escolha: a de origem continua a poder mudar sozinha.
    else if (r.imagem && (minha || !mesma(r, atual))) escolherVideo(nome, r.imagem, e);
    setRascunho(null);
  };

  const url = rascunho?.url ?? null;
  const image = (url && tamanhos[url]) || DE_VIDEO;
  const largura = caixa.width || 1, altura = caixa.height || 1;
  const z = rascunho?.z ?? 1;
  const crop = imageCrop(image.width, image.height, largura / altura, rascunho?.x, rascunho?.y, z);
  const mudar = useCallback((n: Partial<Enquadramento>) => setRascunho((r) => (r ? { ...r, ...n } : r)), []);
  const podeAjustar = !!url && !rascunho?.original;
  const { panHandlers } = useGestoDoRecorte({
    image, crop, scale: largura / crop.width, x: rascunho?.x ?? 0.5, y: rascunho?.y ?? 0.5, zoom: z, zoomMaximo: ZOOM_MAXIMO_DA_FOTO,
    onChange: podeAjustar ? (x, y) => mudar({ x, y }) : undefined, onZoomChange: podeAjustar ? (novo) => mudar({ z: novo }) : undefined,
  });

  return {
    aEditar: !!rascunho, aGuardar, podeGuardar: !!url && !aGuardar, podeAjustar, panHandlers, setCaixa,
    /** O que o topo mostra enquanto se escolhe. */
    foto: rascunho ? (url ? { url, e: rascunho.original ? null : { x: rascunho.x, y: rascunho.y, z: rascunho.z } } : null) : atual,
    escolhido: rascunho?.imagem ?? null, comOriginal: !!rascunho?.original, comFotoNova: !!rascunho?.foto, fotoDaConta: eFotografiaDaConta(rascunho?.imagem) ? url : null,
    aproximar: (fator: number) => { if (podeAjustar) mudar({ z: Math.max(1, Math.min(ZOOM_MAXIMO_DA_FOTO, z * fator)) }); },
    medir: (de: string, width: number, height: number) => {
      if (width > 0 && height > 0) setTamanhos((t) => (t[de]?.width === width && t[de]?.height === height ? t : { ...t, [de]: { width, height } }));
    },
    abrir, cancelar: () => { if (!aGuardar) setRascunho(null); }, escolher, escolherOriginal, escolherDoAparelho, guardar,
  };
}
export type EditorDaFoto = ReturnType<typeof useEditorDaFoto>;

const mesma = (r: Rascunho, a: FotoNoTopo | null) => !!a?.e && r.url === a.url && r.x === a.e.x && r.y === a.e.y && r.z === a.e.z;

/**
 * As imagens do topo umas por cima das outras: uma nova acende sobre a que lá está, e a
 * de baixo só sai depois. Sem isto, a que lá estava saltava para o enquadramento da nova
 * enquanto ela não chegava. `foto: null` apaga o que houver.
 */
export function useCamadasDaFoto(foto: FotoNoTopo | null) {
  const [camadas, setCamadas] = useState<{ id: number; foto: FotoNoTopo }[]>(() => (foto ? [{ id: 0, foto }] : []));
  const seguinte = useRef(1);
  const topo = camadas[camadas.length - 1];
  const url = foto?.url ?? null;
  if (foto && topo?.foto.url !== foto.url) setCamadas([...camadas.slice(-1), { id: seguinte.current++, foto }]);
  else if (foto && topo && topo.foto !== foto && !iguais(topo.foto.e, foto.e)) setCamadas([...camadas.slice(0, -1), { ...topo, foto }]);
  useEffect(() => {
    if (url) return;
    const t = setTimeout(() => setCamadas([]), 450);
    return () => clearTimeout(t);
  }, [url]);
  /** A de cima já se vê: passado o fundido, a de baixo sai. */
  const chegou = useCallback((id: number) => {
    setTimeout(() => setCamadas((c) => (c.length > 1 && c[c.length - 1]!.id === id ? c.slice(-1) : c)), 600);
  }, []);
  return { camadas, aApagar: !foto, chegou };
}
const iguais = (a: Enquadramento | null, b: Enquadramento | null) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.z === b.z);
