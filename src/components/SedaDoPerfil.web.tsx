import type { PaletaDaSala } from '../lib/salaDoPalco';

/** O par do PC da `SedaDoPerfil.tsx`: lá o perfil tem o seu desenho (`ProfileHeroPc`), e isto não desenha nada. */
export type CoresDaSedaDoPerfil = PaletaDaSala | null;
export function useSedaDoPerfil(_: string | null): CoresDaSedaDoPerfil { return null; }
export function BotaoDoPerfil(_: { rotulo: string; cores: CoresDaSedaDoPerfil; onPress: () => void; desligado?: boolean }): React.ReactElement | null { return null; }
export function MusicaDoPerfil(_: {
  faixa: { source: string; sourceId: string }; titulo: string; artista: string; capa: string | null; cores: CoresDaSedaDoPerfil; ocupado?: boolean; onTocar: () => void; onSegurar?: () => void;
}): React.ReactElement | null { return null; }
