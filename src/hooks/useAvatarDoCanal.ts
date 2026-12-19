import { useEffect, useState } from 'react';
import { avatarDoCanal, avatarJaConhecido } from '../api/avatarDoCanal';

/**
 * A foto do canal oficial de um artista (19/12, `api/avatarDoCanal.ts`), para a
 * página dele. `undefined`: ainda a caminho (quem desenha espera, para a imagem
 * do topo trocar uma vez só); `null`: sem canal, ou o canal não tem foto.
 * Quem passa o canal já sabe que as músicas o provaram.
 */
export function useAvatarDoCanal(canal: string | null | undefined): string | null | undefined {
  const [resultado, setResultado] = useState<{ canal: typeof canal; avatar: string | null | undefined } | null>(null);
  useEffect(() => {
    let vivo = true;
    const ja = avatarJaConhecido(canal);
    setResultado({ canal, avatar: ja });
    if (ja !== undefined) return;
    void avatarDoCanal(canal).then((avatar) => { if (vivo) setResultado({ canal, avatar }); });
    return () => { vivo = false; };
  }, [canal]);
  // No primeiro render de um canal novo, o resultado do anterior não serve.
  return resultado && resultado.canal === canal ? resultado.avatar : avatarJaConhecido(canal);
}
