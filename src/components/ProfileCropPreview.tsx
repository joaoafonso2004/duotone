import React, { useState } from 'react';
import { Image, Platform, Text, View } from 'react-native';
import type { SelectedProfileImage } from '../lib/profileImage';
import { imageCrop } from '../lib/profileImageCrop';
import { useGestoDoRecorte } from '../hooks/useGestoDoRecorte';
import { colors, type } from './socialTokens';

/**
 * Mostra exatamente o recorte que vai ser gravado — e deixa arrastá-lo.
 *
 * **O que se vê aqui é o que fica.** A moldura tem o mesmo rácio com que a
 * imagem é gravada, por isso não há surpresa entre escolher e ver depois no
 * perfil.
 *
 * O ajuste era feito com quatro botões de setas que mexiam 10% de cada vez, e
 * um "↑ Up / ↓ Down" com uma percentagem ao lado. Ninguém pensa na sua
 * fotografia em percentagens: arrasta-se até ficar bem. Com `onChange` a
 * moldura passa a aceitar o arrasto; sem ele fica só a mostrar.
 *
 * Com `vista`, mostra ISSO em vez da imagem nua — é assim que a capa passa a
 * ser ajustada dentro do próprio cabeçalho do perfil, com a vinheta e o avatar
 * por cima. O gesto e as contas são os mesmos; muda só o que se desenha.
 *
 * **Dois dedos aproximam.** Sem zoom havia sempre um eixo sem folga nenhuma:
 * numa foto vertical o recorte máximo come a largura toda e só sobra ajuste
 * vertical. Não era o arrasto que estava mal — era não haver para onde ir.
 * Aproximar encolhe o recorte, e é isso que abre espaço para andar também
 * para os lados. No PC, onde não há dois dedos, quem faz o mesmo é o controlo
 * de `−`/`+` do editor.
 */
export function ProfileCropPreview({ image, ratio, x=0.5, y=0.5, zoom=1, zoomMaximo=1, vista, onChange, onZoomChange, onDraggingChange }: {
  image:SelectedProfileImage;
  ratio:number;
  x?:number;
  y?:number;
  /** 1 é o recorte de área máxima. Ver `lib/profileImageCrop`. */
  zoom?:number;
  /** O teto desta imagem, que depende da resolução dela. */
  zoomMaximo?:number;
  /** O que desenhar em vez da imagem nua. Não recebe toques: o gesto é daqui. */
  vista?:React.ReactNode;
  /** Recebe o ponto focal novo enquanto se arrasta. */
  onChange?:(x:number,y:number)=>void;
  /** Recebe o zoom novo enquanto se aproximam ou afastam dois dedos. */
  onZoomChange?:(zoom:number)=>void;
  /** Suspende o scroll do editor até terminar ou cancelar o gesto. */
  onDraggingChange?:(dragging:boolean)=>void;
}) {
  const [width,setWidth]=useState(0);
  const crop=imageCrop(image.width,image.height,ratio,x,y,zoom);
  const scale=width>0?width/crop.width:0;

  const {podeMexer,podeAproximar,panHandlers}=useGestoDoRecorte({image,crop,scale,x,y,zoom,zoomMaximo,onChange,onZoomChange,onDraggingChange});

  return <View
    onLayout={e=>setWidth(e.nativeEvent.layout.width)}
    {...(podeMexer?panHandlers:{})}
    accessibilityHint={podeMexer?(podeAproximar?'Drag to choose what shows, pinch to zoom':'Drag to choose what shows'):undefined}
    style={{width:'100%',overflow:'hidden',backgroundColor:colors.surfaceHigh,
      ...(vista?{}:{aspectRatio:ratio}),
      ...(Platform.OS==='web'&&podeMexer?{touchAction:'none',userSelect:'none'} as const:{})}}>
    {vista
      ? <View pointerEvents="none">{vista}</View>
      : width>0&&<View pointerEvents="none"><Image
          source={{uri:image.uri}}
          resizeMode="stretch"
          style={{position:'absolute',width:image.width*scale,height:image.height*scale,left:-crop.originX*scale,top:-crop.originY*scale}}/></View>}
    {podeMexer&&<View pointerEvents="none" style={{position:'absolute',left:0,right:0,bottom:0,alignItems:'center',paddingVertical:6,backgroundColor:colors.overlay}}>
      <Text style={type.micro}>{podeAproximar?'DRAG TO ADJUST · PINCH TO ZOOM':'DRAG TO ADJUST'}</Text>
    </View>}
  </View>;
}
