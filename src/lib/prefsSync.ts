import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { aoVoltar } from './aoVoltar';
import { supabase } from './supabase';
import { updateAccountPrefs } from './accountPrefs';
import { CHAVE_DO_DONO, chavesAEscrever, chavesDeOutraConta, DE_FORA, PREFIXO } from './prefsFusao';

/**
 * As preferências na conta, e não no aparelho.
 *
 * O problema que isto resolve foi medido na prática: com o certificado gratuito
 * a expirar de sete em sete dias, reinstalar a app é rotina — e a cada
 * reinstalação perdiam-se o tema, a qualidade de áudio, o modo do glitch, o
 * equalizador base, o repeat e o shuffle.
 *
 * **A regra de fusão é deliberadamente tímida:** ao entrar, só se escreve
 * localmente uma chave que o aparelho NÃO tenha. Nunca se sobrepõe uma escolha
 * feita aqui por uma que veio de lá. Isso resolve o caso que interessa — o
 * aparelho acabou de ser limpo e não tem nada — sem arriscar apagar uma
 * definição que a pessoa mudou há dois minutos noutro sítio.
 *
 * **Quando se envia:** ao passar para segundo plano, e ao sair. Sem
 * temporizadores: mudar uma definição e fechar a app é o caminho real, e um
 * relógio a correr para isto era exactamente o tipo de trabalho contínuo que se
 * anda a tirar da app.
 */

let utilizador: string | null = null;
let ultimoEnviado = '';
/**
 * O que está na conta já se leu. Antes disso não se envia nada (25/12): numa app acabada
 * de reinstalar, o que o aparelho tem são valores de origem, e bloquear o iPhone antes de
 * a leitura chegar escrevia-os por cima das escolhas guardadas.
 */
let contaLida = false;
let desligarAppState: (() => void) | null = null;
/** O envio que está a correr: um segundo pedido no mesmo instante espera por ele. */
let aEnviar: Promise<void> | null = null;

/** Quem espera que a conta responda (`prefsDaConta`). */
const aEspera = new Set<{ userId: string; responder: (lida: boolean) => void }>();
function avisarQuemEspera(userId: string, lida: boolean): void {
  for (const e of [...aEspera]) if (e.userId === userId) e.responder(lida);
}

/**
 * Espera que o que está na conta já esteja no aparelho (25/12, o João: "o Your 2026 aparece
 * sempre" depois de desinstalar). O que só aparece uma vez por conta tem de perguntar isto antes
 * de se mostrar: numa app acabada de instalar o "já visto" ainda vem a caminho, e o disco vazio
 * lia-se como nunca visto. `false`: a conta não respondeu a tempo, ou mudou. Não faz pedidos:
 * espera pela leitura que o `sincronizarPreferencias` já faz.
 */
export function prefsDaConta(userId: string, limiteMs?: number): Promise<boolean> {
  if (utilizador === userId && contaLida) return Promise.resolve(true);
  return new Promise((resolver) => {
    let relogio: ReturnType<typeof setTimeout> | undefined;
    const e = { userId, responder: (lida: boolean) => { aEspera.delete(e); clearTimeout(relogio); resolver(lida); } };
    aEspera.add(e);
    if (limiteMs !== undefined) relogio = setTimeout(() => e.responder(false), limiteMs);
  });
}

/**
 * Manda já para a conta o que mudou, sem esperar pelo segundo plano: para o que se marca uma vez
 * ("já viste isto"). Dois pedidos por marca; sem rede, vai na próxima saída da app.
 */
export async function guardarJaNaConta(gravar: Promise<unknown>): Promise<void> {
  try { await gravar; } catch { return; }
  await enviar();
}

async function lerLocais(): Promise<Record<string, string>> {
  try {
    const chaves = (await AsyncStorage.getAllKeys())
      .filter((k) => k.startsWith(PREFIXO) && !DE_FORA.has(k));
    if (!chaves.length) return {};
    const pares = await AsyncStorage.multiGet(chaves);
    const saco: Record<string, string> = {};
    for (const [chave, valor] of pares) if (valor != null) saco[chave] = valor;
    return saco;
  } catch {
    return {};
  }
}

/**
 * Um envio de cada vez (10/11). Bloquear o iPhone passa a app por `inactive` e
 * logo a seguir por `background`: eram dois envios em paralelo, os dois a ler a
 * conta antes de o primeiro gravar, e um terceiro pedido para resolver o conflito.
 */
function enviar(): Promise<void> {
  aEnviar ??= enviarAgora().finally(() => { aEnviar = null; });
  return aEnviar;
}

async function enviarAgora(): Promise<void> {
  if (!utilizador || !contaLida) return;
  const userId = utilizador;
  const saco = await lerLocais();
  const retrato = JSON.stringify(saco);
  // Nada mudou desde a última vez: não se gasta rede a repetir.
  if (retrato === ultimoEnviado || retrato === '{}') return;
  try {
    await updateAccountPrefs(userId, current => ({ ...current, ...saco }));
    if (utilizador === userId) ultimoEnviado = retrato;
  } catch {
    // Sem rede: fica para a próxima vez que a app for para segundo plano.
  }
}

/**
 * Traz o que faltar, e passa a enviar o que mudar.
 *
 * Devolve o `parar`, para a app o chamar quando a sessão termina.
 *
 * `aoRestaurar` diz que chaves acabaram de entrar no aparelho (31/10): há preferências que a
 * app leu no arranque, antes de elas chegarem, e que só valiam no arranque seguinte -- o EQ
 * padrão de uma plataforma que acabou de ser reinstalada, por exemplo.
 *
 * `aoTrocarDeConta` diz que chaves da OUTRA conta saíram do aparelho (28/11,
 * `DA_CONTA` em `lib/prefsFusao.ts`): quem as tem em memória larga-as. Sai antes
 * de se ler a conta nova, para a fusão trazer as dela.
 */
export function sincronizarPreferencias(
  userId: string,
  aoRestaurar?: (chaves: string[]) => void,
  aoTrocarDeConta?: (chaves: string[]) => void,
): () => void {
  utilizador = userId;
  ultimoEnviado = '';
  contaLida = false;

  // Uma leitura falhada repete-se ao voltar a rede ou à app (24/12): num aparelho novo
  // aberto num túnel, as preferências da conta só chegavam no arranque seguinte.
  let lidas = false;
  /** As preferências de outra conta já saíram do aparelho: só então se leem as desta. */
  let arrumada = false;
  let aLer = false;

  void (async () => {
    try {
      const dono = await AsyncStorage.getItem(CHAVE_DO_DONO);
      const apagar = chavesDeOutraConta(dono, userId, await AsyncStorage.getAllKeys());
      if (apagar.length) await AsyncStorage.multiRemove(apagar);
      if (dono !== userId) await AsyncStorage.setItem(CHAVE_DO_DONO, userId);
      if (apagar.length) {
        try { aoTrocarDeConta?.(apagar); } catch { /* quem pede não pode partir a sincronização */ }
      }
    } catch {
      // Sem o disco: fica como estava.
    }
    arrumada = true;
    await restaurar();
  })();

  async function restaurar(): Promise<void> {
    if (lidas || aLer || !arrumada || utilizador !== userId) return;
    aLer = true;
    try {
      const { data, error } = await supabase.from('user_prefs')
        .select('prefs').eq('user_id', userId).maybeSingle();
      if (error || utilizador !== userId) return;
      lidas = true;
      if (!data?.prefs) { contaLida = true; avisarQuemEspera(userId, true); return; }

      const locais = await lerLocais();
      const aEscrever = chavesAEscrever(locais, data.prefs as Record<string, unknown>);
      if (aEscrever.length) {
        await AsyncStorage.multiSet(aEscrever);
        try { aoRestaurar?.(aEscrever.map(([chave]) => chave)); } catch { /* quem pede não pode partir a sincronização */ }
      }
      // Só fica como enviado se a conta já tem tudo o que está aqui (25/12): o que se mudou
      // antes de ela responder, ou sem rede, tem de subir na próxima saída.
      const agora = await lerLocais(), naConta = data.prefs as Record<string, unknown>;
      if (utilizador !== userId) return;
      ultimoEnviado = Object.keys(agora).every((k) => naConta[k] === agora[k]) ? JSON.stringify(agora) : '';
      contaLida = true;
      avisarQuemEspera(userId, true);
    } catch {
      // Sem a migração aplicada, ou sem rede: a app fica como estava.
    } finally {
      aLer = false;
    }
  }
  const largarVolta = aoVoltar(() => { void restaurar(); }, 2 * 60_000);

  const aoMudarDeEstado = (estado: string) => {
    if (estado !== 'active') void enviar();
  };
  const sub = AppState.addEventListener('change', aoMudarDeEstado);
  desligarAppState = () => sub.remove();

  return () => {
    largarVolta();
    void enviar();
    desligarAppState?.();
    desligarAppState = null;
    // Sem rede o App pára isto e volta a ligá-lo com ela: quem espera sem prazo continua à espera.
    utilizador = null;
    ultimoEnviado = '';
  };
}
