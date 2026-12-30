import { create } from 'zustand';
import { getManterTomNaVelocidade, setManterTomNaVelocidade } from '../lib/prefs';

/**
 * "Keep original pitch" (20/12, feedback: "slow down or speed up the song with pitch
 * enabled or disabled... to make a slowed or sped up version by ourself"). Desligada
 * (de origem), o tom acompanha a velocidade: o lento soa mais grave, a "slowed", e o
 * rápido mais agudo, a "sped up". Ligada, a velocidade muda e o tom fica o da música
 * (o motor estica o tempo). Os episódios de podcast mantêm-no sempre (13/12).
 *
 * Quem a aplica: o motor do iPhone (`YouTubePlayerView.tsx`, o `preservesPitch` do
 * expo-video e o `definirTomDaVelocidade` do módulo nativo) e o do PC
 * (`desktop/motorDeAudio.web.tsx`, o `preservesPitch` de cada `<audio>`), ao vivo.
 * Lida no arranque (App.tsx).
 */
export const useTomDaVelocidade = create<{ manter: boolean }>(() => ({ manter: false }));

let lido = false;

/** Lê a opção guardada, uma vez. */
export function lerManterTom(): void {
  if (lido) return;
  lido = true;
  void getManterTomNaVelocidade()
    .then((manter) => useTomDaVelocidade.setState({ manter }))
    .catch(() => {});
}

/** Quem quer saber de uma mudança feita À MÃO (a Jam, 30/12); a leitura do arranque não conta. */
let aoMudar: (manter: boolean) => void = () => {};
export function ouvirOTom(fn: (manter: boolean) => void): void { aoMudar = fn; }

/** Muda a opção: vale já, na música que toca. */
export function manterTomNaVelocidade(manter: boolean): void {
  lido = true;
  useTomDaVelocidade.setState({ manter });
  void setManterTomNaVelocidade(manter);
  aoMudar(manter);
}
