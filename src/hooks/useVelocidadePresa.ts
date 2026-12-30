import { useOuvirJuntos } from '../state/ouvirJuntos';
import { useSeguirAmigo } from '../state/seguirAmigo';

/**
 * A velocidade que o motor usa quando NÃO é a escolhida (18/10).
 *
 * Numa Jam a velocidade é a da sala (30/12, `velocidadeNaSessao`, lib/jam.ts): quem
 * pode mandar nela mexe na barra, e muda para todos; os outros veem-na parada. A
 * ouvir com um amigo anda-se à velocidade dele (`ritmoDeQuemSigo`). O motor
 * já fazia isso nas duas plataformas, mas a barra do Speed não sabia: deixava
 * mexer, gravava o valor na conta e o som não mudava -- o João, numa Jam em
 * que nem sabia que estava, deu-o como avariado. Quem desenha a barra mostra-a
 * parada neste valor, com o motivo por baixo.
 *
 * A mesma ordem do motor: seguir um amigo ganha à Jam.
 */
export function useVelocidadePresa(): { ritmo: number; motivo: string } | null {
  const ritmoDoAmigo = useSeguirAmigo((s) => (s.seguindo ? s.ritmo ?? 1 : null));
  const emJam = useOuvirJuntos((s) => !!s.sessao);
  const daSala = useOuvirJuntos((s) => s.sessao?.velocidade ?? null);
  const mando = useOuvirJuntos((s) => !!s.sessao && s.possoControlar());
  if (ritmoDoAmigo != null) return { ritmo: ritmoDoAmigo, motivo: "While you listen along, you play at your friend's speed." };
  // Sem a migração (supabase/velocidade-do-jam.sql) continua a ser 1x para todos.
  if (emJam && daSala == null) return { ritmo: 1, motivo: 'Everyone plays at 1x in a Jam.' };
  if (emJam && !mando) return { ritmo: daSala!, motivo: 'The Jam host sets the speed for everyone.' };
  return null;
}
