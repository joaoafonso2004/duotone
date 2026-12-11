/**
 * Quem aparece na lateral do PC, e por que ordem (26/9). Puro e sem imports:
 * `scripts/test-amigos-na-lateral.ts`.
 *
 * Amigos aceites que estão ONLINE ou A OUVIR. Primeiro quem está a ouvir (é o
 * que dá para fazer alguma coisa: ouvir com ele), depois os outros, e dentro de
 * cada grupo por nome -- uma ordem que mexesse a cada batimento faria as linhas
 * saltar debaixo do rato. No máximo oito linhas; o resto é "+N more online".
 *
 * A OUVIR conta como online nesta lista (8/11). A presença tem dois relógios:
 * o `online_until`, que só se renova com a app à frente, e o `playing_until`,
 * que se renova enquanto a música toca, também com o ecrã bloqueado. Com o
 * iPhone bloqueado a tocar, o primeiro caducava e o amigo saía da lista -- e o
 * Social, que lê o segundo, punha-o em "Listening now" com o "Listen along".
 * O João via o calito a ouvir no Social e não o via nos amigos ("nem mostra
 * online, sendo que ele está a ouvir música"). Aqui aparece com a música, o
 * ponto verde e entra no "N ONLINE". O `online` do resto da app (as conversas,
 * o "Last seen") fica o da app à frente.
 */
export const MAXIMO_NA_LATERAL = 8;

type Atividade = { listening: boolean; track: unknown } | null;
type Amigo = {
  friendId: string; name: string; username: string; status: string; online?: boolean;
  currentlyPlaying?: unknown | null; musicActivity?: Atividade;
};

/**
 * O que o amigo está a ouvir AGORA: com a app à frente (`currentlyPlaying`, que
 * só vem com ele online) ou em segundo plano (`musicActivity.listening`). As
 * duas são o mesmo `currently_playing` da presença, com a posição e o
 * `updatedAt` para a barra de progresso.
 */
export function musicaDoAmigo<F>(a: { currentlyPlaying?: F | null; musicActivity?: Atividade }): F | null {
  if (a.currentlyPlaying) return a.currentlyPlaying;
  return a.musicActivity?.listening ? (a.musicActivity.track as F) : null;
}

export function amigosNaLateral<T extends Amigo>(amigos: readonly T[], maximo = MAXIMO_NA_LATERAL): { visiveis: T[]; resto: number; online: number } {
  const ativos = amigos.filter((a) => a.status === 'accepted' && (a.online || !!musicaDoAmigo(a)));
  const nome = (a: Amigo) => (a.name || a.username || '').toLocaleLowerCase();
  const ordem = [...ativos].sort((a, b) => {
    const ouveA = musicaDoAmigo(a) ? 0 : 1;
    const ouveB = musicaDoAmigo(b) ? 0 : 1;
    return ouveA - ouveB || nome(a).localeCompare(nome(b));
  });
  // "N ONLINE" conta quem está na lista: a app à frente ou a música a tocar.
  return { visiveis: ordem.slice(0, maximo), resto: Math.max(0, ordem.length - maximo), online: ativos.length };
}

/**
 * Com quem o amigo está a ouvir (10/12, o João: "como se ligasse as fotos uma à
 * outra quando estão com o listening with ou em JAM"): o `com` que a música dele
 * traz na presença ao vivo -- quem segue no Listen along, ou o anfitrião da Jam
 * em que está (`presenceSync.ts`). Vai dentro da música, por isso a escuta
 * privada também o esconde. Sem ele (uma versão antiga, só a tabela), `null`.
 */
export function comQuemOuve(a: Amigo): string | null {
  const f = musicaDoAmigo(a) as { com?: unknown } | null;
  return f && typeof f.com === 'string' && f.com && f.com !== a.friendId ? f.com : null;
}

/**
 * Uma linha da lateral com a ligação (a A · Fio de docs/amigos-juntos-maquete.html):
 * o `anfitriao` tem ligados por baixo, cada `ligado` aponta para ele (o fio desce
 * até ao `ultimo`), e quem está a ouvir CONTIGO é `comigo` (a H2: o anel e
 * "Listening with you", sem fio, que a tua cara está lá em cima).
 */
export type LinhaLigada<T> = { amigo: T; papel: 'anfitriao' | 'ligado' | 'comigo' | null; anfitriao: T | null; ultimo: boolean };

/**
 * Os ligados passam para logo a seguir ao anfitrião; o resto fica na ordem de
 * `amigosNaLateral`. Segue-se o `com` até ao fim (A segue B, que segue C: os
 * dois ficam com C), só por quem está na lista. Um anfitrião fora dela não liga
 * ninguém, e uma volta (A com B, B com A, num instante de troca) também não.
 */
export function ligarOsAmigos<T extends Amigo>(visiveis: readonly T[], euId: string | null | undefined): LinhaLigada<T>[] {
  const eu = euId || null;
  const porId = new Map(visiveis.map((a) => [a.friendId, a]));
  const naLista = (id: string) => id === eu || porId.has(id);
  const raiz = (a: T): string | null => {
    let id = comQuemOuve(a);
    if (!id || !naLista(id)) return null;
    const vistos = new Set([a.friendId]);
    while (id !== eu) {
      vistos.add(id);
      const seguinte: string | null = comQuemOuve(porId.get(id)!);
      if (!seguinte || !naLista(seguinte)) break;
      if (vistos.has(seguinte)) return null;
      id = seguinte;
    }
    return id;
  };
  const raizes = new Map<string, string>();
  const ligadosDe = new Map<string, T[]>();
  for (const a of visiveis) {
    const r = raiz(a);
    if (!r) continue;
    raizes.set(a.friendId, r);
    if (r !== eu) ligadosDe.set(r, [...(ligadosDe.get(r) ?? []), a]);
  }
  const linhas: LinhaLigada<T>[] = [];
  for (const a of visiveis) {
    const r = raizes.get(a.friendId);
    if (r === eu && eu) { linhas.push({ amigo: a, papel: 'comigo', anfitriao: null, ultimo: false }); continue; }
    if (r) continue; // entra por baixo do anfitrião
    const deles = ligadosDe.get(a.friendId) ?? [];
    linhas.push({ amigo: a, papel: deles.length ? 'anfitriao' : null, anfitriao: null, ultimo: false });
    deles.forEach((l, i) => linhas.push({ amigo: l, papel: 'ligado', anfitriao: a, ultimo: i === deles.length - 1 }));
  }
  return linhas;
}

/** Quantos estão a ouvir contigo (a H2: o número na tua foto), de todos os amigos e não só dos oito. */
export function quantosOuvemComigo<T extends Amigo>(amigos: readonly T[], euId: string | null | undefined): number {
  return quemOuveComigo(amigos, euId).length;
}

/**
 * Quem está a ouvir contigo (11/12, o botão "N with you" do leitor do iPhone, a B
 * de docs/amigos-juntos-leitor-maquete.html), de todos os amigos, por nome. Conta
 * também quem segue alguém que te segue: ouve o mesmo que tu.
 */
export function quemOuveComigo<T extends Amigo>(amigos: readonly T[], euId: string | null | undefined): T[] {
  if (!euId) return [];
  const aOuvir = amigos.filter((a) => a.status === 'accepted' && !!musicaDoAmigo(a));
  const nome = (a: Amigo) => (a.name || a.username || '').toLocaleLowerCase();
  return ligarOsAmigos(aOuvir, euId).filter((l) => l.papel === 'comigo').map((l) => l.amigo)
    .sort((a, b) => nome(a).localeCompare(nome(b)));
}
