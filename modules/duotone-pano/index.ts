import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType } from 'react';
import { Platform, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import type { MedidaDoPano, MedidasDoPano } from '../../src/lib/panoDoPerfil';

export type PropsDoPano = ViewProps & {
  /** O nome que junta o pano às peças que o seguem (`SeguidorDoPano`). */
  grupo: string;
  medidas: MedidasDoPano;
  /** As três cores da seda, de 0 a 1 (nove números). */
  cores?: number[] | null;
  /** O id da imagem partilhada do expo-image (`Image.loadAsync`), e não um endereço: o nativo não descarrega nada. */
  foto?: number | null;
  /** As playlists: a frente é seda, com esta capa impressa (uma, ou as quatro do mosaico). Os ids, como em `foto`. */
  capas?: number[] | null;
  /** A seda leva mais da cor (o artista e as playlists). */
  viva?: boolean;
  /** Não há fotografia para mostrar: desenrola na mesma, em pano liso. */
  semFoto?: boolean;
  /** A página à vista: fora dela não desenha. */
  ativo: boolean;
  /** Já desenrolado ao abrir (o Edit profile, por cima do perfil). */
  aberto?: boolean;
  /** Só esta parte da fotografia: o centro e o tamanho, de 0 a 1 (`recorteEmPartes`). */
  recorte?: readonly number[] | null;
  /** Quanto desenrola além do que se rolou, em pontos da maquete: vai lá numa mola. */
  puxado?: number;
  onFalhou?: () => void;
  onMedida?: (e: NativeSyntheticEvent<MedidaDoPano>) => void;
};

/** Um corte liso da mesma seda (`DuotoneSedaView.swift`). */
export type PropsDaSedaNativa = ViewProps & {
  /** O nome que a junta ao scroll da página (`SeguidorDoPano`, papel `conteudo`). Sem ele, fica quieta. */
  grupo?: string;
  /** Apaga-se para a esquerda (o mini), e não para baixo (a Home). */
  lado?: boolean;
  /** A cópia por trás da barra de cima: só se pinta o que a barra mostra, e nada no topo da página. */
  barra?: boolean;
  /** Fica à vista por trás da pesquisa: desenha-se por inteiro, role a Home onde rolar. */
  pesquisa?: boolean;
  cores?: number[] | null;
  /** Quantas músicas passaram: cada uma leva o tecido mais um bocado. */
  passo?: number;
  ativo: boolean;
};

/** `cara` pára na barra, `selo` apaga-se a caminho, `nome` acende-se nela, `conteudo` é o que rola. */
export type PropsDoSeguidor = ViewProps & { grupo: string; papel: 'cara' | 'selo' | 'nome' | 'conteudo' };

/** O cartão do Discover em pano (`DuotonePanoCartaoView.swift`). As medidas sem nota são do ecrã. */
export type PropsDoPanoDoCartao = ViewProps & {
  cores?: number[] | null;
  /** O id da imagem partilhada do expo-image, como no `PropsDoPano`. */
  foto?: number | null;
  /** A barra preta a tirar em cima e em baixo da capa, de 0 a 0,3. */
  corte?: number;
  /** Onde o avesso acaba, num cartão de 440 de largura. */
  bainha: number;
  /** O meio do cartão no ecrã, à frente e parado, e quanto ele anda para sair. */
  repouso: number;
  caminho: number;
  aMexer?: boolean;
  ativo: boolean;
  /** A lista só de imagem do videoclipe, sem som. `null` tira-o. */
  video?: string | null;
  /** O segundo da música em que a pré-escuta começou, e quando se começou a ouvir (ms, relógio da parede; 0 enquanto não há som: só se prepara). */
  videoInicio?: number;
  videoComecou?: number;
  videoCorte?: number;
  onFalhou?: () => void;
  /** `mexe`: é mesmo um vídeo e vai aparecer. Uma capa parada feita vídeo dá `false`, e `porque` diz a razão (relatório). */
  onVideo?: (e: NativeSyntheticEvent<{ mexe: boolean; porque?: string }>) => void;
};

/** A capa do leitor em acrílico (`DuotoneAcrilicoView.swift`). O tamanho é o da tela, com a folga à volta. */
export type PropsDoAcrilico = ViewProps & {
  /** O leitor aberto e já pousado. A `false` larga as imagens e volta ao princípio. */
  aberto: boolean;
  /** À vista: fora disso não desenha, e fica a última imagem. */
  ativo: boolean;
  /** A capa lisa do React Native já saiu: o bloco pode nascer. */
  nascido: boolean;
  letra: boolean;
  semLetra: boolean;
  /** O que se lê na seda quando não há letra. */
  aviso?: string;
  /** De que música é a `foto`, e por que lado entra: 1, -1, ou 0 para trocar sem passagem. */
  chave: string;
  sentido: number;
  /** O id da imagem partilhada do expo-image, como no `PropsDoPano`. */
  foto?: number | null;
  /** As capas da música seguinte e da anterior: ficam na placa, para o skip não esperar por elas (31/12). */
  vizinhas?: number[] | null;
  /** Doze números (`coresDoAcrilico`). */
  cores?: number[] | null;
  onFalhou?: () => void;
  onPronto?: (e: NativeSyntheticEvent<{ chave: string }>) => void;
  onVirou?: (e: NativeSyntheticEvent<{ letra: boolean }>) => void;
  onPousou?: (e: NativeSyntheticEvent<{ lado: number }>) => void;
  /** O que o desenho custou, quando assenta: só números (`state/medidaDoAcrilico.ts`). */
  onMedida?: (e: NativeSyntheticEvent<MedidaDoAcrilico>) => void;
};

const nativo = Platform.OS === 'ios' ? requireOptionalNativeModule('DuotonePano') : null;

/** Um binário com o módulo de antes não sabe recortar nem puxar: o Edit profile fica com a capa parada. */
export const PANO_QUE_SE_EDITA: boolean = Number(nativo?.versao ?? 0) >= 2;

/** O artista e as playlists em tecido, a seda da Home e a do mini (23/12). Sem isto, ficam como estavam. */
export const PANO_NA_APP: boolean = Number(nativo?.versao ?? 0) >= 3;

/** O cartão do Discover em pano, com o videoclipe (24/12). Sem isto, é o cartão de antes. */
export const PANO_NO_DISCOVER: boolean = Number(nativo?.versao ?? 0) >= 4;

/** A capa do leitor em acrílico, com a seda no verso (30/12). Sem isto, a opção nem aparece. */
export const ACRILICO_NA_APP: boolean = Number(nativo?.versao ?? 0) >= 5;

/**
 * A fotografia do perfil em tecido (22/12), desenhada em Metal (ver ios/DuotonePanoView.swift). `null`
 * fora do iPhone e num binário sem o módulo: aí o perfil fica com a capa de antes.
 */
export const PanoNativo: ComponentType<PropsDoPano> | null =
  nativo ? requireNativeView<PropsDoPano>('DuotonePano') : null;

export const SeguidorDoPano: ComponentType<PropsDoSeguidor> | null =
  nativo ? requireNativeView<PropsDoSeguidor>('DuotonePano', 'DuotonePanoSeguidorView') : null;

export const SedaNativa: ComponentType<PropsDaSedaNativa> | null =
  PANO_NA_APP ? requireNativeView<PropsDaSedaNativa>('DuotonePano', 'DuotoneSedaView') : null;

export const PanoDoCartaoNativo: ComponentType<PropsDoPanoDoCartao> | null =
  PANO_NO_DISCOVER ? requireNativeView<PropsDoPanoDoCartao>('DuotonePano', 'DuotonePanoCartaoView') : null;

export const AcrilicoNativo: ComponentType<PropsDoAcrilico> | null =
  ACRILICO_NA_APP ? requireNativeView<PropsDoAcrilico>('DuotonePano', 'DuotoneAcrilicoView') : null;

export type MedidaDoAcrilico = {
  /** Imagens desenhadas, as que o ecrã pediu e não houve, e quantas por segundo. */
  imagens: number; falhadas: number; hz: number;
  gpuMs: number; gpuMaiorMs: number;
  /** Os pontos por ponto (3, ou 2 num iPhone que não dá conta) e se ficou nas 60. */
  escala: number; lento: boolean; quente: boolean;
  /** De a música nova chegar à vista até a passagem começar; -1 sem nenhuma. */
  trocaMs: number;
};
