import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { brilhoDoPapel } from '../lib/vidroDaJanela';
import { marcar } from './ui.web';

/**
 * O papel de parede do Windows, desfocado, por trás da app (13/12): é o Mica de quem tem os
 * "Efeitos de transparência" do Windows desligados, que ficava uma cor lisa
 * (`desktop/src/vidro.rs`). Só se monta quando a casca diz que é a página que o pinta.
 *
 * A imagem encolhe-se uma vez a 160 px de largo e é essa que se estica: com o desfoque por
 * cima não se nota, e a página não guarda um papel de parede de 4K descodificado.
 */

const LARGURA = 160;
type Papel = { cor: string; imagem: string | null; brilho: number };
let ultimo: { marca: string; papel: Papel } | null = null;

async function encolher(base64: string): Promise<{ imagem: string; brilho: number } | null> {
  const img = new Image();
  img.src = `data:image/*;base64,${base64}`;
  await img.decode();
  const tela = document.createElement('canvas');
  tela.width = LARGURA;
  tela.height = Math.max(1, Math.round((LARGURA * img.naturalHeight) / img.naturalWidth));
  const ctx = tela.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, tela.width, tela.height);
  const { data } = ctx.getImageData(0, 0, tela.width, tela.height);
  let soma = 0;
  for (let i = 0; i < data.length; i += 4) soma += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  return { imagem: tela.toDataURL('image/jpeg', 0.92), brilho: brilhoDoPapel(soma / (data.length / 4) / 255) };
}

async function lerPapel(marca: string): Promise<Papel | null> {
  if (ultimo?.marca === marca) return ultimo.papel;
  const p = await window.duotoneDesktop?.papelDoWindows?.();
  if (!p) return null;
  // Uma imagem que não abre deixa a cor lisa, como um ambiente de trabalho sem imagem.
  const pequena = p.imagem ? await encolher(p.imagem).catch(() => null) : null;
  const papel = { cor: p.cor, imagem: pequena?.imagem ?? null, brilho: pequena?.brilho ?? 0.6 };
  ultimo = { marca, papel };
  return papel;
}

export function PapelDoWindows({ marca }: { marca: string }) {
  const [papel, setPapel] = useState<Papel | null>(() => (ultimo?.marca === marca ? ultimo.papel : null));
  useEffect(() => {
    let vivo = true;
    void lerPapel(marca).then((p) => { if (vivo && p) setPapel(p); }).catch(() => {});
    return () => { vivo = false; };
  }, [marca]);
  if (!papel) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} {...marcar('papel-do-windows')}>
      <View style={[styles.papel, {
        filter: `blur(36px) saturate(1.25) brightness(${papel.brilho})`,
        ...(papel.imagem ? { backgroundImage: `url("${papel.imagem}")` } : { backgroundColor: papel.cor }),
      } as any]} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Mais largo do que a janela: o desfoque desvanece nas bordas.
  papel: {
    position: 'absolute', top: -80, right: -80, bottom: -80, left: -80,
    backgroundSize: 'cover', backgroundPosition: 'center',
  } as any,
});
