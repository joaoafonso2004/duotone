import type { ImagemDaAbertura } from './abertura';

/** As peças da abertura (`scripts/gerar-abertura.py`). */
export const IMAGENS_DA_ABERTURA: Record<ImagemDaAbertura, number> = {
  metal: require('../../assets/abertura/metal.webp'),
  leque: require('../../assets/abertura/leque.webp'),
  fio: require('../../assets/abertura/fio.webp'),
  arco: require('../../assets/abertura/arco.webp'),
  anel: require('../../assets/abertura/anel.webp'),
  coroa: require('../../assets/abertura/coroa.webp'),
  semente: require('../../assets/abertura/semente.webp'),
  halo: require('../../assets/abertura/halo.webp'),
  logo: require('../../assets/abertura/logo.webp'),
  lente: require('../../assets/abertura/lente.webp'),
};
