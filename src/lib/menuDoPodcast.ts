/**
 * O menu de um podcast seguido, na Library (14/12, o João: "não tem como remover um
 * podcast da library nem no iOS nem no Windows, no Windows não tem como fazer botão
 * direito"). Abre no botão direito do PC (`MenuDeContexto`) e ao segurar no iPhone
 * (`MenuFlutuante`), com as mesmas linhas.
 *
 * A Library mostra os podcasts SEGUIDOS: tirar um é deixar de o seguir
 * (`alternarSeguir`), e o aviso tem "Undo". O Continue listening não muda: um episódio
 * a meio continua lá.
 *
 * Puro: `scripts/test-menu-do-podcast.ts`.
 */

export type AcaoDoPodcast = 'abrir' | 'tirar';

export type LinhaDoPodcast = {
  id: AcaoDoPodcast;
  rotulo: string;
  icone: string;
  inicioDeGrupo?: boolean;
  perigo?: boolean;
};

export const FRASES_DO_PODCAST = {
  abrir: 'Go to podcast',
  // As mesmas palavras de tirar um álbum ou uma playlist da biblioteca.
  tirar: 'Remove from library',
  tirado: 'Removed from your library',
  falhou: "Couldn't update your podcasts.",
} as const;

export function menuDoPodcast(): LinhaDoPodcast[] {
  return [
    { id: 'abrir', rotulo: FRASES_DO_PODCAST.abrir, icone: 'mic-outline' },
    { id: 'tirar', rotulo: FRASES_DO_PODCAST.tirar, icone: 'remove-circle-outline', inicioDeGrupo: true, perigo: true },
  ];
}

/**
 * O menu de um episódio do Continue listening (15/12, o João: "o de cima não reage ao
 * botão direito"). Tirar um volta-o ao início, como antes de o começar: não fica
 * "Played", que não se ouviu. O que está no leitor não se tira (a posição dele voltava
 * daqui a 5 s), e sem o podcast conhecido não há para onde ir.
 */
export const FRASES_DO_CONTINUAR = {
  tirar: 'Remove from Continue listening',
  tirado: 'Removed from Continue listening',
} as const;

export function menuDoEpisodioAContinuar(c: { temPodcast: boolean; noLeitor: boolean }): LinhaDoPodcast[] {
  const linhas: LinhaDoPodcast[] = [];
  if (c.temPodcast) linhas.push({ id: 'abrir', rotulo: FRASES_DO_PODCAST.abrir, icone: 'mic-outline' });
  if (!c.noLeitor) linhas.push({ id: 'tirar', rotulo: FRASES_DO_CONTINUAR.tirar, icone: 'remove-circle-outline', inicioDeGrupo: linhas.length > 0, perigo: true });
  return linhas;
}
