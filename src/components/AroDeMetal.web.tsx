import React, { useLayoutEffect, useRef } from 'react';
import { View } from 'react-native';
import { vestirAro } from '../desktop/metalDoPc.web';
import { marcar } from '../desktop/ui.web';

/** O aro de metal da fotografia de um perfil, no PC (ver o `AroDeMetal.tsx`): pinta-o o `metalDoPc.web.ts`, ao tamanho e à densidade dele. */
export function AroDeMetal({ lado }: { lado: number }) {
  const no = useRef<View>(null);
  useLayoutEffect(() => { if (no.current) vestirAro(no.current as unknown as HTMLElement); }, [lado]);
  return <View ref={no} pointerEvents="none" {...marcar('aro-metal')}
    style={{ position: 'absolute', left: 0, top: 0, width: lado, height: lado, backgroundSize: '100% 100%' } as any} />;
}
