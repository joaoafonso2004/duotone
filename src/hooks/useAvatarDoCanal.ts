import { useEffect, useState } from 'react';
import { avatarDoCanal, avatarJaConhecido } from '../api/avatarDoCanal';

/**
 * A foto do canal oficial de um artista (19/12, `api/avatarDoCanal.ts`), para a
 * página dele. `undefined`: ainda a caminho (quem desenha espera, para a imagem
 * do topo trocar uma vez só); `null`: sem canal, ou o canal não tem foto.
 * Quem passa o canal já sabe que as músicas o provaram.
 */
export function useAvatarDoCanal(canal: string | null | undefined): string | null | undefined {
  const [avatar, setAvatar] = useState(() => avatarJaConhecido(canal));
  useEffect(() => {
    let vivo = true;
    const ja = avatarJaConhecido(canal);
    setAvatar(ja);
    if (ja !== undefined) return;
    void avatarDoCanal(canal).then((url) => { if (vivo) setAvatar(url); });
    return () => { vivo = false; };
  }, [canal]);
  return canal ? avatar : null;
}
