/**
 * A frase que quem cria conta vê quando o servidor recusa o registo (15/11).
 *
 * Com a app pública, o registo pode ser fechado por uns tempos no painel do
 * Supabase (Authentication → Sign In / Providers → "Allow new users to sign
 * up"), para a base não crescer de repente. O servidor responde então
 * "Signups not allowed for this instance" (código `signup_disabled`), que não
 * diz nada a quem chega e parece um erro da app. Os outros erros conhecidos têm a
 * sua frase, e o resto fica na genérica: nada do servidor chega cru ao ecrã.
 *
 * Sem imports: `scripts/test-mensagem-do-registo.ts`.
 */

export const REGISTO_FECHADO = 'Sign-ups are closed for now. Try again in a few days.';

export function mensagemDoRegisto(
  erro: { message?: string | null; code?: string | null } | null | undefined,
): string | null {
  if (!erro) return null;
  const texto = erro.message ?? '';
  if (erro.code === 'signup_disabled' || /sign-?ups? (are )?not allowed/i.test(texto)) return REGISTO_FECHADO;
  // O que o Auth responde mais vezes, em frases para pessoas (23/12, auditoria M12).
  if (erro.code === 'user_already_exists' || /already (been )?registered/i.test(texto)) return 'That email already has an account. Sign in instead.';
  if (erro.code === 'email_address_invalid' || /(invalid|validate).*email|email.*invalid/i.test(texto)) return "That email doesn't look right. Check it and try again.";
  if (erro.code === 'weak_password' || /password should|weak password/i.test(texto)) return 'Use a longer password, with at least 6 characters.';
  if (/rate limit|too many/i.test(texto) || erro.code === 'over_email_send_rate_limit') return 'Too many tries. Wait a few minutes and try again.';
  return "Couldn't create the account. Try again.";
}
