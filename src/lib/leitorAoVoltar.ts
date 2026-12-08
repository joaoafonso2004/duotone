/**
 * Tocar na ilha abre o leitor (8/12, o João: "No Spotify quando clico aqui em cima
 * na ilha do iPhone abre a app dentro do currently playing").
 *
 * A ilha da música é a do SISTEMA (o `MPNowPlayingInfoCenter`), e o iOS abre a app
 * por ela como pelo ícone: sem link, sem opção de arranque, sem `NSUserActivity`. O
 * mesmo no cartão do ecrã bloqueado e no Centro de Controlo. Visto num repositório
 * que resolveu isto (o Skyr, svoltolini/Skyr#88) e nos fóruns da Apple: não há sinal.
 * Por isso a regra é a dele: voltar do segundo plano com uma música a TOCAR abre o
 * leitor. Também pelo ícone, pelo seletor de apps e ao desbloquear com ela a tocar;
 * não pelo Centro de Controlo nem pelo Face ID (a app só fica inativa), nem em pausa,
 * nem no arranque, nem com o leitor já aberto.
 *
 * A Live Activity da Duotone (a Jam, o temporizador, o AutoMix, o carro) é nossa, e
 * essa diz por onde abre: `duotone://controlo/leitor` (`targets/controlos`), que abre
 * o leitor mesmo em pausa. Vai por `controlo/` para a navegação a deixar passar
 * (`eLinkDeControlo`). Sem imports de runtime: testado em `test-leitor-ao-voltar.ts`.
 */

export const LINK_DO_LEITOR = 'duotone://controlo/leitor';

export function eLinkDoLeitor(url: string | null | undefined): boolean {
  return /^duotone:\/\/controlo\/leitor\/?(?:[?#].*)?$/.test((url ?? '').trim());
}

export type LeitorAoVoltar = { temMusica: boolean; aTocar: boolean; aberto: boolean };

/**
 * Quem vigia o `AppState`: a cada mudança diz se abre o leitor. Lembra-se de que a
 * app esteve em segundo plano até ela voltar a ficar ativa (pelo meio pode passar
 * por inativa).
 */
export function criarVoltaDoSegundoPlano(): (estado: string, leitor: LeitorAoVoltar) => boolean {
  let fora = false;
  return (estado, leitor) => {
    if (estado === 'background') { fora = true; return false; }
    if (estado !== 'active') return false;
    const voltou = fora;
    fora = false;
    return voltou && leitor.temMusica && leitor.aTocar && !leitor.aberto;
  };
}
