import * as Haptics from 'expo-haptics';
import { isHapticsEnabledSync } from './prefs';

/** Wrappers finos sobre expo-haptics que respeitam a preferência global
 * "Háptica" das Definições (ver prefs.ts). Reexporta os enums para os
 * chamadores não precisarem de importar 'expo-haptics' diretamente. */

export const ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle;
export const NotificationFeedbackType = Haptics.NotificationFeedbackType;

export function hapticImpact(
  style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light
): void {
  if (isHapticsEnabledSync()) Haptics.impactAsync(style);
}

export function hapticSelection(): void {
  if (isHapticsEnabledSync()) Haptics.selectionAsync();
}

/**
 * O coração das Liked Songs (24/12): no instante do toque, nunca à espera do servidor.
 * Tirar sente-se mais leve do que pôr.
 */
export function hapticDoCoracao(por: boolean): void {
  if (por) hapticImpact(); else hapticSelection();
}

/**
 * O detente dos botões de som (20/12, a fase 7 da auditoria de design: "metal só para
 * o que faz som, e o som sente-se no dedo"): um toque leve ao premir e um clique ao
 * largar, como o botão de uma mesa de mistura. Só os botões de metal o têm (tudo o que
 * põe música a tocar); os outros não vibram por serem premidos. Espalha-se no
 * `Pressable`: `{...detente}`.
 */
export const detente = {
  onPressIn: (): void => hapticImpact(Haptics.ImpactFeedbackStyle.Light),
  onPressOut: (): void => hapticSelection(),
};

export function hapticNotification(
  type: Haptics.NotificationFeedbackType = Haptics.NotificationFeedbackType.Success
): void {
  if (isHapticsEnabledSync()) Haptics.notificationAsync(type);
}
