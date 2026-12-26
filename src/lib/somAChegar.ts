/**
 * O som está a ~0,1 s de sair (26/12, o João: "a música ainda começa mais cedo que a
 * animação"). O motor avisa quando a música ficou pronta e recebeu ordem para tocar;
 * a capa a carregar fecha-se com este aviso, e não com a primeira posição lida.
 *
 * Nos registos da 9.6.0 o som veio 77 a 180 ms depois deste instante. A store só o
 * sabia depois do som: o "a tocar" do AVPlayer chega antes de o ecrã se redesenhar com
 * o motor novo, e era deitado fora.
 *
 * É só um aviso, sem estado guardado: o "a carregar" da app continua a acabar no som
 * verdadeiro (o arranque travado, a Jam e os downloads dependem disso).
 */
const ouvintes = new Set<(sourceId: string) => void>();

export function avisarSomAChegar(sourceId: string): void {
  for (const f of [...ouvintes]) f(sourceId);
}

export function ouvirSomAChegar(f: (sourceId: string) => void): () => void {
  ouvintes.add(f);
  return () => { ouvintes.delete(f); };
}
