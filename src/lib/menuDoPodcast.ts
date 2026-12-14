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
