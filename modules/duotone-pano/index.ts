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
  /** Não há fotografia para mostrar: desenrola na mesma, em pano liso. */
  semFoto?: boolean;
  /** A página à vista: fora dela não desenha. */
  ativo: boolean;
  onFalhou?: () => void;
  onMedida?: (e: NativeSyntheticEvent<MedidaDoPano>) => void;
};

/** `cara` pára na barra, `selo` apaga-se a caminho, `nome` acende-se nela, `conteudo` é o que rola. */
export type PropsDoSeguidor = ViewProps & { grupo: string; papel: 'cara' | 'selo' | 'nome' | 'conteudo' };

const nativo = Platform.OS === 'ios' ? requireOptionalNativeModule('DuotonePano') : null;

/**
 * A fotografia do perfil em tecido (22/12), desenhada em Metal (ver ios/DuotonePanoView.swift). `null`
 * fora do iPhone e num binário sem o módulo: aí o perfil fica com a capa de antes.
 */
export const PanoNativo: ComponentType<PropsDoPano> | null =
  nativo ? requireNativeView<PropsDoPano>('DuotonePano') : null;

export const SeguidorDoPano: ComponentType<PropsDoSeguidor> | null =
  nativo ? requireNativeView<PropsDoSeguidor>('DuotonePano', 'DuotonePanoSeguidorView') : null;
