import type React from 'react';

/** O par do PC da `PanoDoPerfil.tsx`: lá o perfil tem o seu desenho (`ProfileHeroPc`), e não há pano. */
export const TEM_PANO = false;
export function useLugaresDoPano(_: { voltar: boolean }): null { return null; }
export function ConteudoDoPano({ children }: { grupo: string; children: React.ReactNode }): React.ReactElement { return <>{children}</>; }
export function PanoDoPerfil(_: Record<string, unknown>): null { return null; }
