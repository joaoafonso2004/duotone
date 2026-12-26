import type { PublicProfile } from '../api/profiles';

/**
 * O teu nome, @ e fotografia na lateral do PC (26/12, o João: "o que aconteceu?").
 *
 * A lateral pedia-os uma só vez, ao abrir, e uma falha ficava calada: com a rede
 * lenta no arranque a seguir a uma atualização, ficava "Profile" e o email até se
 * reiniciar a app. Agora mostra logo os últimos que leu (guardados neste PC, e só
 * os da conta que está aberta) e, se o pedido falhar, repete-o poucas vezes.
 */
export type PerfilDaLateral = Pick<PublicProfile, 'id' | 'name' | 'username' | 'avatar_url'>;

const CHAVE = 'duotone:perfil-da-lateral';
/** No máximo 4 pedidos a mais por arranque, e só quando falham. */
export const ESPERAS_DO_PERFIL_MS: readonly number[] = [3_000, 10_000, 30_000, 120_000];

/** O último perfil lido desta conta; o de outra conta nunca serve. */
export function lerPerfilGuardado(userId: string | null | undefined): PerfilDaLateral | null {
  if (!userId) return null;
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE) ?? 'null');
    if (!p || p.id !== userId || typeof p.name !== 'string' || !p.name) return null;
    return {
      id: p.id,
      name: p.name,
      username: typeof p.username === 'string' ? p.username : '',
      avatar_url: typeof p.avatar_url === 'string' ? p.avatar_url : null,
    };
  } catch { return null; }
}

export function guardarPerfil(p: PerfilDaLateral): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ id: p.id, name: p.name, username: p.username, avatar_url: p.avatar_url }));
  } catch { /* sem armazenamento: pede-se outra vez ao abrir */ }
}

/** Ao sair da conta (`limparPerfisPublicos`). No iPhone não há nada guardado. */
export function esquecerPerfilGuardado(): void {
  try { localStorage.removeItem(CHAVE); } catch { /* idem */ }
}

/**
 * Pede o perfil e, se falhar ou vier vazio (uma sessão ainda por renovar), volta a
 * pedir nas `esperas`. Devolve como parar: depois disso nada chega.
 */
export function pedirPerfilComTentativas(
  pedir: () => Promise<PerfilDaLateral | undefined>,
  aoChegar: (p: PerfilDaLateral) => void,
  esperas: readonly number[] = ESPERAS_DO_PERFIL_MS,
): () => void {
  let parado = false;
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const tentar = async (n: number) => {
    const p = await pedir().catch(() => undefined);
    if (parado) return;
    if (p) { aoChegar(p); return; }
    if (n < esperas.length) relogio = setTimeout(() => void tentar(n + 1), esperas[n]);
  };
  void tentar(0);
  return () => { parado = true; clearTimeout(relogio); };
}
