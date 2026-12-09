import { lerAceites, type Aceite } from '../lib/novoParaTi';

/**
 * O que a Home aprendeu (9/12, o João: "a app deve aprender com o que eu seleciono
 * no home e depois vai para os meus favoritos"): as músicas tocadas a partir da
 * Home e guardadas a seguir. Quem os junta é o `state/aprenderComAHome.ts`; quem os
 * lê são as descobertas (`api/descoberta.ts`, o Discover daily e a Daily mix) e o
 * New to you (`api/naoLancado.ts`). As contas em `lib/novoParaTi.ts`.
 *
 * Só do aparelho e por conta (AsyncStorage): é um gosto, não um dado a sincronizar,
 * e não custa pedidos. Sem imports pesados de propósito: as descobertas importam
 * este ficheiro, e os testes delas carregam-no sem duplos.
 */
let aceites: Aceite[] = [];
let conta: string | null = null;
const CHAVE = (id: string) => `duotone:aceites-da-home:${id}`;

/** Os aceites que contam agora. */
export function aceitesDaHome(agora = Date.now()): Aceite[] {
  return lerAceites(aceites, agora);
}

/** Lê os da conta (no arranque, com a sessão). Os que entraram entretanto ficam. */
export async function lerAceitesDaConta(userId: string): Promise<void> {
  if (conta !== userId) aceites = [];
  conta = userId;
  try {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    const texto = await AsyncStorage.getItem(CHAVE(userId));
    if (conta !== userId || !texto) return;
    aceites = lerAceites([...JSON.parse(texto), ...aceites], Date.now());
  } catch { /* uma cópia partida é como não haver */ }
}

/** Uma música da Home que se guardou. */
export function registarAceite(a: Omit<Aceite, 'em'>, agora = Date.now()): void {
  aceites = lerAceites([...aceites, { ...a, em: agora }], agora);
  const id = conta;
  if (!id) return;
  const texto = JSON.stringify(aceites);
  void import('@react-native-async-storage/async-storage')
    .then((m) => m.default.setItem(CHAVE(id), texto))
    .catch(() => { /* sem espaço: fica a da memória */ });
}

/** Sair da conta: o gosto de uma não passa para a outra. */
export function esquecerAceites(): void {
  aceites = [];
  conta = null;
}
