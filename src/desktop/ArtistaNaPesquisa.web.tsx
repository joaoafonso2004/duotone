import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PilulaDeMetal } from '../components/PlayDeMetal';
import { capaQuadradaGrande } from '../lib/capaGrande';
import type { ArtistaEncontrado } from '../lib/pesquisaPorTipo';
import { paraOShader } from '../lib/salaDoPalco';
import { coresDoPerfil, coresDoTecido, TECIDO_DA_JANELA, TECIDO_NEUTRO } from '../lib/seda';
import { useSalaDoPalco } from '../state/salaDoPalco';
import { semNinguemAVer } from './aVista.web';
import { paletaDe } from './SalaDoPalco.web';
import { Fita } from './sedaDosBotoes.web';
import { COR, ESP, FONT, RAIO, TIPO } from './tokens.web';
import { Button } from './ui.web';

/** Um fotograma a cada 33 ms, e só com o rato em cima: em repouso o tecido está parado. */
const COMPASSO_MS = 33;

/**
 * O artista que se procurou, no topo da pesquisa do PC (25/12, a B · Fotografia de
 * `docs/pesquisa-artista-maquete.html`; no iPhone é o `components/ArtistaNaPesquisa.tsx`):
 * uma faixa de seda das cores da fotografia, com a fotografia a desfazer-se nela.
 */
export function ArtistaNaPesquisa({ artista, aoAbrir, aoTocarMix, aAbrirMix, aoMenu }: {
  artista: ArtistaEncontrado; aoAbrir: () => void; aoTocarMix: () => void; aAbrirMix: boolean; aoMenu: (e: any) => void;
}) {
  const [emCima, setEmCima] = useState(false);
  // O cartão não é um botão: os botões estão lá dentro, e botão dentro de botão é HTML
  // inválido. O clique vive por baixo deles, do tamanho da faixa.
  return <View style={s.faixa} {...({ onContextMenu: aoMenu, onMouseEnter: () => setEmCima(true), onMouseLeave: () => setEmCima(false) } as any)}>
    <TecidoDaFaixa foto={artista.foto} aMexer={emCima} />
    {artista.foto ? <Foto uri={capaQuadradaGrande(artista.foto, 720) ?? artista.foto} /> : null}
    <View pointerEvents="none" style={s.veu} />
    <Pressable onPress={aoAbrir} accessibilityRole="link" accessibilityLabel={`Open ${artista.nome}`} style={StyleSheet.absoluteFill} />
    <View pointerEvents="box-none" style={s.dentro}>
      <View pointerEvents="none" style={s.texto}>
        <Text accessibilityRole="header" numberOfLines={2} style={s.nome}>{artista.nome}</Text>
        {artista.legenda ? <Text numberOfLines={1} style={s.legenda}>{artista.legenda}</Text> : null}
      </View>
      <View pointerEvents="box-none" style={s.botoes}>
        <PilulaDeMetal icone="radio-outline" rotulo="Mix" label={`${artista.nome} Mix`} onPress={aoTocarMix} ocupado={aAbrirMix} altura={40} />
        <Button secondary icon="person-outline" onPress={aoAbrir}>Open</Button>
      </View>
    </View>
  </View>;
}

/** Sem Referer: com ele o servidor das fotografias responde 429 ao fim de poucas. */
function Foto({ uri }: { uri: string }) {
  const [pronta, setPronta] = useState(false);
  return <div aria-hidden="true" style={{
    position: 'absolute', right: 20, top: -14, width: 360, height: 304, pointerEvents: 'none', opacity: pronta ? 1 : 0, transition: 'opacity .28s',
    WebkitMaskImage: MASCARA, maskImage: MASCARA,
  }}>
    <img src={uri} alt="" referrerPolicy="no-referrer" decoding="async" draggable={false} onLoad={() => setPronta(true)}
      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
  </div>;
}
/** No iPhone é a mesma elipse, desenhada em `assets/seda/foto-na-seda.png`. */
const MASCARA = 'radial-gradient(49% 84% at 51% 42%, #000 20%, rgba(0,0,0,.86) 38%, rgba(0,0,0,.5) 58%, rgba(0,0,0,.16) 80%, transparent 100%)';

function TecidoDaFaixa({ foto, aMexer }: { foto: string | null; aMexer: boolean }) {
  const casa = useRef<HTMLDivElement>(null);
  const [pronta, setPronta] = useState(false);
  const pano = useRef<{ fita: Fita; cores: number[]; tempo: number } | null>(null);
  useEffect(() => {
    const fita = new Fita(TECIDO_DA_JANELA.largura, TECIDO_DA_JANELA.altura);
    casa.current?.appendChild(fita.tela);
    let vivo = true;
    void (foto ? paletaDe(foto).catch(() => null) : Promise.resolve(null)).then((p) => {
      if (!vivo) return;
      const cores = [...paraOShader(coresDoTecido(p ? coresDoPerfil(p) : TECIDO_NEUTRO))];
      // Sem placa gráfica fica o degradê de baixo.
      if (!fita.desenhar(cores, TECIDO_DA_JANELA.tempo)) return;
      pano.current = { fita, cores, tempo: TECIDO_DA_JANELA.tempo };
      setPronta(true);
    });
    return () => { vivo = false; pano.current = null; fita.largar(); };
  }, [foto]);
  useEffect(() => {
    if (!aMexer || !pronta || useSalaDoPalco.getState().parada || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let pedido = 0, ultimo = performance.now();
    const quadro = (agora: number) => {
      pedido = requestAnimationFrame(quadro);
      const p = pano.current;
      if (!p || semNinguemAVer() || agora - ultimo < COMPASSO_MS - 2) return;
      p.tempo += Math.min(0.1, (agora - ultimo) / 1000) * 0.9;
      ultimo = agora;
      p.fita.desenhar(p.cores, p.tempo);
    };
    pedido = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(pedido);
  }, [aMexer, pronta]);
  // O tecido da janela do apoio desfaz-se em baixo; aqui a faixa é toda tecido.
  return <div ref={casa} data-dt="seda-da-janela" data-pronta={pronta ? '' : undefined} aria-hidden="true" style={{ WebkitMaskImage: 'none', maskImage: 'none' }} />;
}

const s = StyleSheet.create({
  faixa: { height: 200, marginBottom: ESP.xl, borderRadius: RAIO.superficie, overflow: 'hidden', backgroundColor: COR.elevado, cursor: 'pointer' } as any,
  // Sem sombra nas letras (o `numberOfLines` corta-a numa caixa): quem as deixa ler é o véu.
  veu: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundImage: 'linear-gradient(90deg, rgba(7,7,10,.62), rgba(7,7,10,.36) 34%, transparent 66%)' } as any,
  dentro: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 26, paddingBottom: 24 },
  texto: { maxWidth: '62%' },
  nome: { fontFamily: FONT.display, fontSize: 40, lineHeight: 48, fontWeight: '800', letterSpacing: -0.8, color: COR.texto },
  legenda: { ...TIPO.corpo, color: 'rgba(255,255,255,.84)' },
  botoes: { flexDirection: 'row', alignItems: 'center', gap: ESP.md, marginTop: ESP.md },
});
