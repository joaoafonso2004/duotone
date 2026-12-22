/**
 * Alguém vê a janela? (22/12, o João: "queria otimizar a app do windows"). Com um jogo em
 * ecrã inteiro por cima, a app continuava a desenhar a Seda e os botões: medido na 9.2.0
 * dele, 77 % de um núcleo no processo da placa, à espera de uma placa que o jogo já enchia.
 *
 * Escondida e minimizada já paravam (`document.hidden`, pela ponte). "Tapada" é à parte: a
 * janela está aberta, só que outra a cobre toda. Só o DESENHO para. A música, a posição, a
 * presença ("Online now") e as sincronizações não leem isto, de propósito.
 *
 * A casca diz quando muda (`desktop/src/ambiente.rs`, `vigiar_se_esta_tapada`).
 */
let tapada = false;
const ouvintes = new Set<() => void>();

/** Escondida, minimizada ou tapada por completo: desenhar é trabalho para ninguém. */
export const semNinguemAVer = (): boolean => tapada || (typeof document !== 'undefined' && document.hidden === true);

/** Avisa quando a janela se tapa, se destapa, se esconde ou volta. Devolve como deixar de ouvir. */
export function ouvirAVista(f: () => void): () => void {
  ouvintes.add(f);
  return () => { ouvintes.delete(f); };
}

function mudou(): void {
  // As animações sem fim do CSS também param (a regra `data-sem-vista`, na casca).
  document.documentElement.toggleAttribute('data-sem-vista', semNinguemAVer());
  for (const f of [...ouvintes]) f();
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', mudou);
  document.addEventListener('duotone:tapada', (e) => {
    const nova = (e as CustomEvent).detail === true;
    if (nova === tapada) return;
    tapada = nova;
    mudou();
  });
}
