import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { PilulaDeMetal } from '../components/PlayDeMetal';
import { FRASES_DO_APOIO } from '../lib/apoio';
import { ENDERECO_DO_APOIO, ENDERECO_DO_PROJETO, ROTULOS } from '../lib/rotulosDasDefinicoes';
import { paraOShader, type PaletaDaSala } from '../lib/salaDoPalco';
import { coresDoPerfil, coresDoTecido, TECIDO_DA_JANELA, TECIDO_NEUTRO } from '../lib/seda';
import { useJanelaDoApoio } from '../state/apoio';
import { usePlayer } from '../state/player';
import { useSalaDoPalco } from '../state/salaDoPalco';
import { Saida, useASair } from './Saida.web';
import { paletaDe } from './SalaDoPalco.web';
import { Fita } from './sedaDosBotoes.web';
import { COR, FONT, RAIO } from './tokens.web';
import { semNinguemAVer } from './aVista.web';
import { Button, capaDaFaixa, marcar } from './ui.web';

/**
 * "Enjoying Duotone?" no PC (22/12): a mesma janela do iPhone (`components/JanelaDoApoio.tsx`),
 * com o tecido ao vivo. Quando aparece decide o `state/apoio.ts`.
 */
const FUNDO = '#101016';
/** Um fotograma a cada 33 ms: é um tecido devagar, e só enquanto a janela está aberta. */
const COMPASSO_MS = 33;

/** Com a janela da app à frente, e sem um diálogo ou um menu aberto. */
const semNadaPorCima = () => !document.hidden && document.hasFocus() && !document.querySelector('[role="dialog"], [role="menu"], [aria-modal="true"]');

export function JanelaDoApoio({ naHome }: { naHome: boolean }) {
  const { aberta, fechar } = useJanelaDoApoio(naHome, semNadaPorCima);
  return <Saida aberto={aberta}>{() => <Conteudo aoFechar={fechar} />}</Saida>;
}

const SIMBOLO = <Image source={require('../../assets/simbolo.png')} resizeMode="stretch" style={{ width: 118, height: 85.5 }} />;

export function Conteudo({ aoFechar }: { aoFechar: () => void }) {
  const aSair = useASair();
  const caixa = useRef<any>(null);
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;
  // O teclado fica dentro: Escape fecha, e o Tab dá a volta aos três botões.
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    const el = caixa.current as HTMLElement | null;
    el?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar.current(); return; }
      if (e.key !== 'Tab' || !el) return;
      const lista = [...el.querySelectorAll<HTMLElement>('[role="button"], button')];
      if (!lista.length) return;
      const i = lista.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      lista[(i + (e.shiftKey ? -1 : 1) + lista.length + (i < 0 && e.shiftKey ? 1 : 0)) % lista.length]!.focus();
    };
    window.addEventListener('keydown', tecla, true);
    return () => {
      window.removeEventListener('keydown', tecla, true);
      if (antes?.isConnected) antes.focus?.();
    };
  }, []);
  const abrir = (endereco: string) => { window.open(endereco, '_blank', 'noopener,noreferrer'); aoFechar(); };
  return (
    <View pointerEvents={aSair ? 'none' : 'auto'} style={s.fundo} {...marcar('veu', aSair ? 'a-sair' : '')}>
      <Pressable focusable={false} aria-hidden onPress={aoFechar} style={[StyleSheet.absoluteFill, { cursor: 'default' } as any]} />
      <View ref={caixa} role="dialog" aria-modal aria-label={FRASES_DO_APOIO.titulo} tabIndex={-1} style={s.cartao} {...marcar('dialogo', aSair ? 'a-sair' : '')}>
        <View pointerEvents="none" style={s.seda}>
          <SedaDaJanela />
          <div data-dt="metades" role="img" aria-label="Duotone"><i>{SIMBOLO}</i><i>{SIMBOLO}</i></div>
        </View>
        <Text accessibilityRole="header" style={s.titulo}>{FRASES_DO_APOIO.titulo}</Text>
        <Text style={s.texto}>{FRASES_DO_APOIO.texto}</Text>
        <View style={s.botoes}>
          <PilulaDeMetal rotulo={ROTULOS.apoiar} label={ROTULOS.apoiar} altura={44} onPress={() => abrir(ENDERECO_DO_APOIO)} style={s.apoiar} />
          <Button secondary icon="star-outline" onPress={() => abrir(ENDERECO_DO_PROJETO)}>{FRASES_DO_APOIO.estrela}</Button>
          <Pressable accessibilityRole="button" onPress={aoFechar} style={s.nao}>
            {({ hovered }: any) => <Text style={[s.naoTexto, hovered && { color: COR.texto }]}>{FRASES_DO_APOIO.naoAgora}</Text>}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** As cores da capa que está no leitor, menos vivas; sem música, o cinzento neutro. */
async function coresAoAbrir(): Promise<PaletaDaSala> {
  const atual = usePlayer.getState().current, capa = atual ? capaDaFaixa(atual) : null;
  const p = capa ? await paletaDe(capa).catch(() => null) : null;
  return p ? coresDoPerfil(p) : TECIDO_NEUTRO;
}

function SedaDaJanela() {
  const casa = useRef<HTMLDivElement>(null);
  const [pronta, setPronta] = useState(false);
  useEffect(() => {
    const fita = new Fita(TECIDO_DA_JANELA.largura, TECIDO_DA_JANELA.altura);
    casa.current?.appendChild(fita.tela);
    let vivo = true, pedido = 0, ultimo = 0, tempo: number = TECIDO_DA_JANELA.tempo;
    let cores: number[] | null = null;
    const quieta = () => useSalaDoPalco.getState().parada || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const quadro = (agora: number) => {
      pedido = requestAnimationFrame(quadro);
      if (!cores || semNinguemAVer() || agora - ultimo < COMPASSO_MS - 2) return;
      tempo += Math.min(0.1, (agora - ultimo) / 1000) * 0.9;
      ultimo = agora;
      fita.desenhar(cores, tempo);
    };
    const comecar = (p: PaletaDaSala) => {
      if (!vivo || cores) return;
      cores = [...paraOShader(coresDoTecido(p))];
      // Sem placa gráfica fica o degradê de baixo.
      if (!fita.desenhar(cores, tempo)) return;
      setPronta(true);
      ultimo = performance.now();
      if (!quieta()) pedido = requestAnimationFrame(quadro);
    };
    void coresAoAbrir().then(comecar);
    const t = setTimeout(() => comecar(TECIDO_NEUTRO), 1200);
    return () => { vivo = false; clearTimeout(t); cancelAnimationFrame(pedido); fita.largar(); };
  }, []);
  return <div ref={casa} data-dt="seda-da-janela" data-pronta={pronta ? '' : undefined} aria-hidden="true" />;
}

const s = StyleSheet.create({
  fundo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 60, backgroundColor: 'rgba(3,3,5,0.66)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  cartao: { width: 400, maxWidth: '100%', borderRadius: 18, overflow: 'hidden', backgroundColor: FUNDO, paddingHorizontal: 24, paddingBottom: 16, alignItems: 'center', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.1), 0 30px 70px rgba(0,0,0,.6)' } as any,
  seda: { height: 210, alignSelf: 'stretch', marginHorizontal: -24, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: FONT.display, fontSize: 22, lineHeight: 29, fontWeight: '800', letterSpacing: -0.3, color: COR.texto, textAlign: 'center' },
  texto: { fontFamily: FONT.body, fontSize: 15, lineHeight: 22, color: COR.textoMedio, textAlign: 'center', marginTop: 8, maxWidth: 320 },
  botoes: { alignSelf: 'stretch', alignItems: 'stretch', gap: 10, marginTop: 22 },
  apoiar: { borderRadius: RAIO.cartao },
  nao: { height: 40, marginTop: -4, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' } as any,
  naoTexto: { fontFamily: FONT.body, fontSize: 14, lineHeight: 20, fontWeight: '600', color: COR.textoMedio },
});
