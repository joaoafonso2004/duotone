import { FRASES, mensagemDeErro } from './mensagemDeErro';

/**
 * O que se diz quando o login falha, e se conta como tentativa (23/12, auditoria
 * do iPhone, A1).
 *
 * Qualquer falha dizia "Invalid credentials", com o campo a vermelho, e contava
 * para o bloqueio: com o servidor em baixo a pessoa mudava uma password que
 * estava certa. Só o "não" do servidor às credenciais é que é delas; sem rede,
 * com o servidor a falhar ou com pedidos a mais, diz-se isso.
 *
 * O email por confirmar só chega com a password certa (o Supabase confere-a
 * primeiro), por isso dizê-lo não revela contas a ninguém.
 *
 * `scripts/test-mensagem-do-login.ts`.
 */
export const LOGIN_ERRADO = 'Invalid credentials. Please check your details.';
export const EMAIL_POR_CONFIRMAR = 'Confirm your email first. The link is in your inbox.';
export const DEMASIADAS_TENTATIVAS = 'Too many attempts. Try again in a minute.';
export const LOGIN_FALHOU = "Couldn't sign in. Try again in a moment.";

type ErroDoLogin = { message?: string; code?: string; status?: number; name?: string };

/** `null`: o servidor respondeu e não reconhece as credenciais (a RPC do username). */
export function falhaDoLogin(erro: ErroDoLogin | null): { frase: string; dasCredenciais: boolean } {
  if (!erro || erro.code === 'invalid_credentials') return { frase: LOGIN_ERRADO, dasCredenciais: true };
  if (erro.code === 'email_not_confirmed') return { frase: EMAIL_POR_CONFIRMAR, dasCredenciais: false };
  if (erro.status === 429) return { frase: DEMASIADAS_TENTATIVAS, dasCredenciais: false };
  // Os servidores antigos do Auth não mandam o código.
  if (erro.status === 400 && /invalid login credentials/i.test(erro.message ?? '')) return { frase: LOGIN_ERRADO, dasCredenciais: true };
  const frase = mensagemDeErro(erro, LOGIN_FALHOU);
  // "A sessão expirou" e "não tens permissão" não dizem nada a quem está a entrar.
  return { frase: frase === FRASES.semRede || frase === FRASES.servidor || frase === FRASES.demorou ? frase : LOGIN_FALHOU, dasCredenciais: false };
}

/** Uma falha que não é do que se escreveu: o campo não fica a vermelho. */
export const naoEDoCampo = (frase: string): boolean =>
  [FRASES.semRede, FRASES.servidor, FRASES.demorou, EMAIL_POR_CONFIRMAR, DEMASIADAS_TENTATIVAS, LOGIN_FALHOU].some((f) => f === frase);
