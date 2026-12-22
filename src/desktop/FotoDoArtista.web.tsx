import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useCamadasDaFoto, type EditorDaFoto, type FotoNoTopo } from '../hooks/useFotoDoArtistaNaPagina';
import { imagemPequenaDoVideo, videoDaImagem } from '../lib/fotoDoArtista';
import { COR, ESP, FONT, RAIO } from './tokens.web';
import { BotaoDeSeda, Button, marcar } from './ui.web';

const P = Pressable as any;

/**
 * Escolher a foto de um artista na página dele (22/12, a A de
 * `docs/foto-do-artista-maquete.html`): as imagens entram no lugar dos botões e o topo
 * mostra logo como fica. Arrasta-se e aproxima-se com a roda.
 */

/** As imagens do topo, dentro do quadro com a máscara. Um `<img>` a sério, sem Referer (as do canal davam 429 com ele). */
export function ImagensDoTopo({ foto, imediata, aoMedir }: { foto: FotoNoTopo | null; imediata: boolean; aoMedir: (url: string, w: number, h: number) => void }) {
  const { camadas, aApagar, chegou } = useCamadasDaFoto(foto);
  return <div style={{ position: 'absolute', inset: 0, opacity: aApagar ? 0 : 1, transition: 'opacity 320ms var(--dt-curva)' }}>
    {camadas.map((c) => <Camada key={c.id} foto={c.foto} imediata={imediata && c.id === 0} aoChegar={(w, h) => { aoMedir(c.foto.url, w, h); chegou(c.id); }} />)}
  </div>;
}

function Camada({ foto, imediata, aoChegar }: { foto: FotoNoTopo; imediata: boolean; aoChegar: (w: number, h: number) => void }) {
  const [carregada, setCarregada] = useState(false);
  const [pequena, setPequena] = useState(false);
  const video = videoDaImagem(foto.url);
  const ponto = foto.e ? `${foto.e.x * 100}% ${foto.e.y * 100}%` : '50% 20%';
  return <img src={pequena && video ? imagemPequenaDoVideo(video) : foto.url} alt="" referrerPolicy="no-referrer" decoding="async" draggable={false}
    data-dt="foto-do-heroi" data-carregada={imediata ? 'imediata' : carregada || undefined}
    onLoad={(e) => { setCarregada(true); aoChegar(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight); }}
    onError={() => { if (video) setPequena(true); }}
    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: ponto, display: 'block',
      transform: foto.e && foto.e.z > 1 ? `scale(${foto.e.z})` : undefined, transformOrigin: ponto }} />;
}

/** O botão do canto: "Add photo" sem nenhuma, e só a câmara quando já há uma para trocar. */
export function BotaoDaFoto({ temFoto, aoAbrir }: { temFoto: boolean; aoAbrir: () => void }) {
  return temFoto ? <BotaoDeSeda name="camera-outline" label="Change photo" onPress={aoAbrir} /> : <Button secondary icon="camera-outline" onPress={aoAbrir}>Add photo</Button>;
}

/** Onde se arrasta: por cima da foto, por baixo do nome e dos botões. */
export function AreaDeArrastar({ editor }: { editor: EditorDaFoto }) {
  const no = useRef<any>(null);
  const vivo = useRef(editor);
  vivo.current = editor;
  useEffect(() => {
    const el: HTMLElement | null = no.current;
    // À mão: o React ouve a roda sem poder travar o rolar da página.
    const roda = (e: WheelEvent) => { if (!vivo.current.podeAjustar) return; e.preventDefault(); vivo.current.aproximar(Math.exp(-e.deltaY * 0.0012)); };
    const tecla = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); vivo.current.cancelar(); };
    el?.addEventListener('wheel', roda, { passive: false });
    window.addEventListener('keydown', tecla, true);
    return () => { el?.removeEventListener('wheel', roda); window.removeEventListener('keydown', tecla, true); };
  }, []);
  return <View ref={no} {...(editor.podeAjustar ? editor.panHandlers : {})} accessibilityLabel="Photo position"
    onLayout={(e) => editor.setCaixa({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
    style={[estilos.area, { cursor: editor.podeAjustar ? 'grab' : 'default' } as any]}>
    <View {...marcar('foto-pista')} pointerEvents="none" style={[estilos.pista, !editor.podeAjustar && { opacity: 0 }]}>
      <Text style={estilos.pistaTexto}>Drag to move, scroll to zoom</Text>
    </View>
  </View>;
}

/** A fila que entra no lugar dos botões da página. */
export function EscolherAFoto({ editor, sugestoes, original }: { editor: EditorDaFoto; sugestoes: readonly string[]; original: string | null }) {
  return <View {...marcar('foto-escolha')} style={estilos.fila}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={estilos.imagens}>
      {original ? <Miniatura uri={original} rotulo="Original photo" escolhida={editor.comOriginal} onPress={editor.escolherOriginal} /> : null}
      {editor.fotoDaConta ? <Miniatura uri={editor.fotoDaConta} rotulo="Your photo" escolhida onPress={() => {}} /> : null}
      {sugestoes.map((id, i) => <Miniatura key={id} uri={imagemPequenaDoVideo(id)} rotulo={`Photo ${i + 1}`} escolhida={editor.escolhido === id} onPress={() => editor.escolher(id)} />)}
      <P {...marcar('premir', 'foto-miniatura', editor.comFotoNova ? 'foto-escolhida' : '')} accessibilityRole="button" accessibilityLabel="Your photos" onPress={() => void editor.escolherDoAparelho()} style={[estilos.miniatura, estilos.tuas]}>
        <Ionicons name="add" size={18} color={COR.texto} />
        <Text numberOfLines={1} style={estilos.tuasTexto}>Your photos</Text>
      </P>
    </ScrollView>
    <View style={{ flex: 1 }} />
    <Button secondary onPress={editor.cancelar} disabled={editor.aGuardar}>Cancel</Button>
    <Button onPress={() => void editor.guardar()} disabled={!editor.podeGuardar} ocupado={editor.aGuardar}>{editor.aGuardar ? 'Saving…' : 'Done'}</Button>
  </View>;
}

function Miniatura({ uri, rotulo, escolhida, onPress }: { uri: string; rotulo: string; escolhida: boolean; onPress: () => void }) {
  return <P {...marcar('premir', 'foto-miniatura', escolhida ? 'foto-escolhida' : '')} accessibilityRole="button" accessibilityLabel={rotulo} accessibilityState={{ selected: escolhida }} onPress={onPress} style={estilos.miniatura}>
    <img src={uri} alt="" referrerPolicy="no-referrer" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
  </P>;
}

const estilos = StyleSheet.create({
  area: { position: 'absolute', top: 0, right: 0, bottom: 0, width: '62%', userSelect: 'none', touchAction: 'none' } as any,
  pista: { position: 'absolute', top: ESP.xl + 40, right: ESP.xxxl },
  pistaTexto: { fontFamily: FONT.body, color: COR.texto, fontSize: 13, lineHeight: 18, textShadow: '0 1px 8px rgba(0,0,0,.8)' } as any,
  // A mesma altura da fila dos botões: ao trocar, o nome não se mexe.
  fila: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm, height: '100%' } as any,
  imagens: { gap: ESP.sm, alignItems: 'center', padding: 2 },
  miniatura: { width: 86, height: 48, borderRadius: RAIO.cartao, overflow: 'hidden', backgroundColor: COR.elevado },
  tuas: { width: 96, alignItems: 'center', justifyContent: 'center' },
  tuasTexto: { fontFamily: FONT.body, color: COR.texto, fontSize: 12, lineHeight: 16 },
});
