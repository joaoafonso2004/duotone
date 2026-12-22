/**
 * O link que abre o leitor (8/12): o da Live Activity da Duotone (a Jam, o
 * temporizador, o AutoMix, o carro), `duotone://controlo/leitor`
 * (`targets/controlos`), que o abre mesmo em pausa. Vai por `controlo/` para a
 * navegação a deixar passar (`eLinkDeControlo`).
 *
 * A ilha da MÚSICA é a do sistema (o `MPNowPlayingInfoCenter`), e o iOS abre a app
 * por ela como pelo ícone, sem sinal nenhum. De 8/12 a 22/12, voltar do segundo
 * plano com uma música a tocar abria o leitor, para a apanhar; mas abria-o também
 * pelo ícone, e o João pediu para sair ("when I open the app it always opens the
 * currently playing page"). A app volta onde estava. Não voltar a pôr sem um sinal
 * que distinga a ilha do ícone.
 *
 * Sem imports de runtime: testado em `test-leitor-ao-voltar.ts`.
 */

export const LINK_DO_LEITOR = 'duotone://controlo/leitor';

export function eLinkDoLeitor(url: string | null | undefined): boolean {
  return /^duotone:\/\/controlo\/leitor\/?(?:[?#].*)?$/.test((url ?? '').trim());
}
