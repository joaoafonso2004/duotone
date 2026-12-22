import { useEffect, useRef } from 'react';
import { PanResponder } from 'react-native';
import { arrastarFoco, ZOOM_MINIMO } from '../lib/profileImageCrop';

/**
 * Arrastar e aproximar um recorte com os dedos: a moldura do editor do PC (`ProfileCropPreview`) e, no
 * iPhone, a capa em tecido e a cara do próprio perfil (`ProfileEditor`). Um dedo arrasta, dois aproximam.
 */
export function useGestoDoRecorte({ image, crop, scale, x, y, zoom, zoomMaximo, onChange, onZoomChange, onDraggingChange }: {
  image: { width: number; height: number };
  /** O recorte de agora, em pixeis da imagem, e quantos pontos do ecra vale cada um. */
  crop: { width: number; height: number }; scale: number;
  x: number; y: number; zoom: number; zoomMaximo: number;
  onChange?: (x: number, y: number) => void; onZoomChange?: (zoom: number) => void;
  /** Suspende o scroll do editor ate terminar ou cancelar o gesto. */
  onDraggingChange?: (dragging: boolean) => void;
}) {
  // Quanto espaco ha para andar em cada eixo, em pixeis da imagem original.
  // Com o zoom em 1 ha SEMPRE um eixo a zero, e e por isso que aproximar e o
  // que destrava o movimento lateral.
  const livreX=image.width-crop.width;
  const livreY=image.height-crop.height;
  const podeAproximar=!!onZoomChange&&zoomMaximo>ZOOM_MINIMO+0.001;
  const podeArrastar=!!onChange&&(livreX>0||livreY>0);
  const podeMexer=podeArrastar||podeAproximar;

  // O gesto e criado UMA vez, mas precisa dos valores mais recentes. Le-os
  // daqui em vez de os fechar dentro dele, senao ficava preso aos do primeiro
  // render e o arrasto saltava para o sitio errado.
  const inicio=useRef({x,y,zoom,distancia:0,dedos:0,dx:0,dy:0});
  const vivo=useRef({x,y,zoom,zoomMaximo,scale,livreX,livreY,onChange,onZoomChange,onDraggingChange});
  vivo.current={x,y,zoom,zoomMaximo,scale,livreX,livreY,onChange,onZoomChange,onDraggingChange};
  const aArrastar=useRef(false);
  const terminar=()=>{
    if(!aArrastar.current)return;
    aArrastar.current=false;
    vivo.current.onDraggingChange?.(false);
  };
  useEffect(()=>terminar,[]);

  /** Entre os dois dedos, em pixeis do ecra. */
  const distanciaEntre=(toques:readonly any[])=>{
    const a=toques[0],b=toques[1];
    return Math.hypot((a?.pageX??0)-(b?.pageX??0),(a?.pageY??0)-(b?.pageY??0));
  };

  /**
   * Recomeca a contar a partir do estado ATUAL.
   *
   * Chamado sempre que o numero de dedos muda. Sem isto, pousar o segundo dedo
   * -- ou levantar um deles a meio -- fazia a imagem dar um salto: o `dx` do
   * PanResponder conta desde o primeiro toque e nunca se repoe, e a distancia
   * entre dedos ainda era a de outro instante. Guarda-se tambem o `dx`/`dy` do
   * momento, para o arrasto passar a medir-se a partir daqui.
   */
  const recomecar=(toques:readonly any[],dx:number,dy:number)=>{
    const v=vivo.current;
    inicio.current={
      x:v.x,y:v.y,zoom:v.zoom,dedos:toques.length,
      distancia:toques.length>=2?distanciaEntre(toques):0,
      dx,dy,
    };
  };

  const gesto=useRef(PanResponder.create({
    onStartShouldSetPanResponder:()=>true,
    onStartShouldSetPanResponderCapture:()=>true,
    onMoveShouldSetPanResponder:(_e,g)=>Math.abs(g.dx)>2||Math.abs(g.dy)>2,
    onPanResponderGrant:(e,g)=>{
      recomecar(e?.nativeEvent?.touches??[],g?.dx??0,g?.dy??0);
      aArrastar.current=true;
      vivo.current.onDraggingChange?.(true);
    },
    // O ScrollView tentava tomar conta do gesto vertical já iniciado na foto.
    onPanResponderTerminationRequest:()=>false,
    onShouldBlockNativeResponder:()=>true,
    onPanResponderRelease:terminar,
    onPanResponderTerminate:terminar,
    onPanResponderMove:(e,g)=>{
      const v=vivo.current;
      const toques=e?.nativeEvent?.touches??[];
      if(toques.length!==inicio.current.dedos){ recomecar(toques,g.dx,g.dy); return; }

      // DOIS DEDOS APROXIMAM, e mais nada. Mexer no foco ao mesmo tempo que no
      // zoom faz a imagem fugir debaixo dos dedos; separados, cada gesto faz
      // uma coisa so e acerta-se num instante.
      if(toques.length>=2&&v.onZoomChange&&inicio.current.distancia>0){
        const agora=distanciaEntre(toques);
        const bruto=inicio.current.zoom*(agora/inicio.current.distancia);
        v.onZoomChange(Math.max(ZOOM_MINIMO,Math.min(v.zoomMaximo,bruto)));
        return;
      }

      if(!v.onChange) return;
      v.onChange(
        arrastarFoco(inicio.current.x,g.dx-inicio.current.dx,v.scale,v.livreX),
        arrastarFoco(inicio.current.y,g.dy-inicio.current.dy,v.scale,v.livreY),
      );
    },
  })).current;

  return {podeMexer,podeAproximar,panHandlers:gesto.panHandlers};
}
