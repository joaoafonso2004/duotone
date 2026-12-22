import type { ImageSourcePropType } from 'react-native';
import type { LadoDoDisco, Metal } from '../lib/metal';

/**
 * As imagens do metal do iPhone (22/12), feitas pelo `scripts/gerar-metal.mjs`: cada forma
 * com a luz em cada um dos `PASSOS` do caminho. O RN só sabe levar uma imagem para a app com
 * o `require` escrito por extenso.
 */
export const DISCOS: Record<Metal, Record<LadoDoDisco, readonly ImageSourcePropType[]>> = {
  aluminio: {
    34: [require('../../assets/metal/aluminio-34-0.png'), require('../../assets/metal/aluminio-34-1.png'), require('../../assets/metal/aluminio-34-2.png'), require('../../assets/metal/aluminio-34-3.png'), require('../../assets/metal/aluminio-34-4.png'), require('../../assets/metal/aluminio-34-5.png'), require('../../assets/metal/aluminio-34-6.png'), require('../../assets/metal/aluminio-34-7.png'), require('../../assets/metal/aluminio-34-8.png')],
    48: [require('../../assets/metal/aluminio-48-0.png'), require('../../assets/metal/aluminio-48-1.png'), require('../../assets/metal/aluminio-48-2.png'), require('../../assets/metal/aluminio-48-3.png'), require('../../assets/metal/aluminio-48-4.png'), require('../../assets/metal/aluminio-48-5.png'), require('../../assets/metal/aluminio-48-6.png'), require('../../assets/metal/aluminio-48-7.png'), require('../../assets/metal/aluminio-48-8.png')],
    62: [require('../../assets/metal/aluminio-62-0.png'), require('../../assets/metal/aluminio-62-1.png'), require('../../assets/metal/aluminio-62-2.png'), require('../../assets/metal/aluminio-62-3.png'), require('../../assets/metal/aluminio-62-4.png'), require('../../assets/metal/aluminio-62-5.png'), require('../../assets/metal/aluminio-62-6.png'), require('../../assets/metal/aluminio-62-7.png'), require('../../assets/metal/aluminio-62-8.png')],
  },
  aco: {
    34: [require('../../assets/metal/aco-34-0.png'), require('../../assets/metal/aco-34-1.png'), require('../../assets/metal/aco-34-2.png'), require('../../assets/metal/aco-34-3.png'), require('../../assets/metal/aco-34-4.png'), require('../../assets/metal/aco-34-5.png'), require('../../assets/metal/aco-34-6.png'), require('../../assets/metal/aco-34-7.png'), require('../../assets/metal/aco-34-8.png')],
    48: [require('../../assets/metal/aco-48-0.png'), require('../../assets/metal/aco-48-1.png'), require('../../assets/metal/aco-48-2.png'), require('../../assets/metal/aco-48-3.png'), require('../../assets/metal/aco-48-4.png'), require('../../assets/metal/aco-48-5.png'), require('../../assets/metal/aco-48-6.png'), require('../../assets/metal/aco-48-7.png'), require('../../assets/metal/aco-48-8.png')],
    62: [require('../../assets/metal/aco-62-0.png'), require('../../assets/metal/aco-62-1.png'), require('../../assets/metal/aco-62-2.png'), require('../../assets/metal/aco-62-3.png'), require('../../assets/metal/aco-62-4.png'), require('../../assets/metal/aco-62-5.png'), require('../../assets/metal/aco-62-6.png'), require('../../assets/metal/aco-62-7.png'), require('../../assets/metal/aco-62-8.png')],
  },
  titanio: {
    34: [require('../../assets/metal/titanio-34-0.png'), require('../../assets/metal/titanio-34-1.png'), require('../../assets/metal/titanio-34-2.png'), require('../../assets/metal/titanio-34-3.png'), require('../../assets/metal/titanio-34-4.png'), require('../../assets/metal/titanio-34-5.png'), require('../../assets/metal/titanio-34-6.png'), require('../../assets/metal/titanio-34-7.png'), require('../../assets/metal/titanio-34-8.png')],
    48: [require('../../assets/metal/titanio-48-0.png'), require('../../assets/metal/titanio-48-1.png'), require('../../assets/metal/titanio-48-2.png'), require('../../assets/metal/titanio-48-3.png'), require('../../assets/metal/titanio-48-4.png'), require('../../assets/metal/titanio-48-5.png'), require('../../assets/metal/titanio-48-6.png'), require('../../assets/metal/titanio-48-7.png'), require('../../assets/metal/titanio-48-8.png')],
    62: [require('../../assets/metal/titanio-62-0.png'), require('../../assets/metal/titanio-62-1.png'), require('../../assets/metal/titanio-62-2.png'), require('../../assets/metal/titanio-62-3.png'), require('../../assets/metal/titanio-62-4.png'), require('../../assets/metal/titanio-62-5.png'), require('../../assets/metal/titanio-62-6.png'), require('../../assets/metal/titanio-62-7.png'), require('../../assets/metal/titanio-62-8.png')],
  },
};
export const PILULAS: Record<Metal, readonly ImageSourcePropType[]> = {
  aluminio: [require('../../assets/metal/aluminio-pilula-0.png'), require('../../assets/metal/aluminio-pilula-1.png'), require('../../assets/metal/aluminio-pilula-2.png'), require('../../assets/metal/aluminio-pilula-3.png'), require('../../assets/metal/aluminio-pilula-4.png'), require('../../assets/metal/aluminio-pilula-5.png'), require('../../assets/metal/aluminio-pilula-6.png'), require('../../assets/metal/aluminio-pilula-7.png'), require('../../assets/metal/aluminio-pilula-8.png')],
  aco: [require('../../assets/metal/aco-pilula-0.png'), require('../../assets/metal/aco-pilula-1.png'), require('../../assets/metal/aco-pilula-2.png'), require('../../assets/metal/aco-pilula-3.png'), require('../../assets/metal/aco-pilula-4.png'), require('../../assets/metal/aco-pilula-5.png'), require('../../assets/metal/aco-pilula-6.png'), require('../../assets/metal/aco-pilula-7.png'), require('../../assets/metal/aco-pilula-8.png')],
  titanio: [require('../../assets/metal/titanio-pilula-0.png'), require('../../assets/metal/titanio-pilula-1.png'), require('../../assets/metal/titanio-pilula-2.png'), require('../../assets/metal/titanio-pilula-3.png'), require('../../assets/metal/titanio-pilula-4.png'), require('../../assets/metal/titanio-pilula-5.png'), require('../../assets/metal/titanio-pilula-6.png'), require('../../assets/metal/titanio-pilula-7.png'), require('../../assets/metal/titanio-pilula-8.png')],
};
