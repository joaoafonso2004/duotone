import { mesmaPassagem, passagemParaEnviar, type PassagemDoAmigo } from '../lib/passagemDoAmigo';

/**
 * O que os motores contam a quem nos segue (29/12, `lib/passagemDoAmigo.ts`): a passagem
 * do AutoMix que calcularam, e a velocidade acertada a que o iPhone deixa a faixa que
 * entrou numa (`acertoQueFica`). Quem os lê é o `presenceSync`; sem ninguém a ouvir, isto
 * é escrever um objeto e mais nada.
 */
let minha: PassagemDoAmigo | null = null;
const ouvintes = new Set<() => void>();

/** O motor tem um plano para a passagem seguinte, ou deixou de ter (`null`). */
export function anunciarAosAmigos(p: PassagemDoAmigo | null): void {
  const nova = p ? passagemParaEnviar(p) : null;
  if (mesmaPassagem(minha, nova)) return;
  minha = nova;
  ouvintes.forEach((f) => f());
}

export const minhaPassagem = (): PassagemDoAmigo | null => minha;

export function ouvirMinhaPassagem(f: () => void): () => void {
  ouvintes.add(f);
  return () => { ouvintes.delete(f); };
}

let lerAcerto: () => number | null = () => null;
/** O motor diz a velocidade a que a faixa de agora se ouve, quando não é a da loja. */
export function registarVelocidadeAcertada(f: () => number | null): () => void {
  lerAcerto = f;
  return () => { if (lerAcerto === f) lerAcerto = () => null; };
}
export const velocidadeAcertada = (): number | null => lerAcerto();
