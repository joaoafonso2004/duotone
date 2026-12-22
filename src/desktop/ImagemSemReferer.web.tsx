import React, { useState } from 'react';

/**
 * Uma capa SEM Referer (1/12), um `<img>` a sério: o `Image` do react-native-web
 * não deixa mudar a política, e as capas dos álbuns e das playlists do YouTube
 * Music vêm do `yt3/lh3.googleusercontent.com`, que responde 429 aos pedidos com o
 * Referer da app (medido a 29/9; ver `CapaSemReferer` nas Biblioteca). No Tauri
 * quem o devia tirar é o filtro do `webview.rs`, que nunca se provou (a P12 do
 * PLANO-TAURI): a grelha dos Artists, que a ia provar, já não usava o `Image`.
 *
 * Era o que o amigo do João viu (feedback de 1/12): a capa do álbum "aparece um
 * segundo e desaparece" pelos fixados, e pelas Playlists carregava 50-60% das
 * vezes. No `Image` do RNW um pedido novo que falhe põe a imagem em ERRORED e
 * tira-a, mesmo que estivesse à vista a partir da cache (a dos fixados, que
 * pedem o mesmo endereço). Um `<img>` não volta a pedir a cada desenho, e um
 * `onError` novo não o faz recarregar.
 *
 * Se falhar, esconde-se (22/12): vê-se o que está por baixo, e não o ícone partido do browser.
 */
export function ImagemSemReferer({ uri, estilo, aoFalhar }: {
  uri: string; estilo: React.CSSProperties; aoFalhar?: () => void;
}) {
  const [falhada, setFalhada] = useState<string | null>(null);
  return <img src={uri} alt="" referrerPolicy="no-referrer" decoding="async" draggable={false}
    onError={() => { setFalhada(uri); aoFalhar?.(); }}
    style={{ display: 'block', objectFit: 'cover', ...estilo, visibility: falhada === uri ? 'hidden' : undefined }} />;
}
