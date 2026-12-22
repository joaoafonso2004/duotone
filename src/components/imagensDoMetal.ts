import type { ImageSourcePropType } from 'react-native';
import type { LadoDoDisco, Metal } from '../lib/metal';

/**
 * As imagens do metal do iPhone (22/12), feitas pelo `scripts/gerar-metal.mjs`. O RN só
 * sabe levar uma imagem para a app com o `require` escrito por extenso.
 */
export const DISCOS: Record<Metal, Record<LadoDoDisco, { corpo: ImageSourcePropType; luz: ImageSourcePropType }>> = {
  aluminio: {
    34: { corpo: require('../../assets/metal/aluminio-34.png'), luz: require('../../assets/metal/aluminio-34-luz.png') },
    48: { corpo: require('../../assets/metal/aluminio-48.png'), luz: require('../../assets/metal/aluminio-48-luz.png') },
    62: { corpo: require('../../assets/metal/aluminio-62.png'), luz: require('../../assets/metal/aluminio-62-luz.png') },
  },
  aco: {
    34: { corpo: require('../../assets/metal/aco-34.png'), luz: require('../../assets/metal/aco-34-luz.png') },
    48: { corpo: require('../../assets/metal/aco-48.png'), luz: require('../../assets/metal/aco-48-luz.png') },
    62: { corpo: require('../../assets/metal/aco-62.png'), luz: require('../../assets/metal/aco-62-luz.png') },
  },
  titanio: {
    34: { corpo: require('../../assets/metal/titanio-34.png'), luz: require('../../assets/metal/titanio-34-luz.png') },
    48: { corpo: require('../../assets/metal/titanio-48.png'), luz: require('../../assets/metal/titanio-48-luz.png') },
    62: { corpo: require('../../assets/metal/titanio-62.png'), luz: require('../../assets/metal/titanio-62-luz.png') },
  },
};
export const PILULAS: Record<Metal, { face: ImageSourcePropType; luz: ImageSourcePropType }> = {
  aluminio: { face: require('../../assets/metal/aluminio-pilula.png'), luz: require('../../assets/metal/aluminio-pilula-luz.png') },
  aco: { face: require('../../assets/metal/aco-pilula.png'), luz: require('../../assets/metal/aco-pilula-luz.png') },
  titanio: { face: require('../../assets/metal/titanio-pilula.png'), luz: require('../../assets/metal/titanio-pilula-luz.png') },
};
