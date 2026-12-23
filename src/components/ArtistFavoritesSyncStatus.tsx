import React from 'react';
import { Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';
import { useArtistasFavoritos } from '../state/artistasFavoritos';
import { useSemSalto } from './Revelar';

/** `style` por cima do de origem: no PC entra direto no `Page` e leva a margem da página. */
export function ArtistFavoritesSyncStatus({ style }: { style?: StyleProp<ViewStyle> } = {}) {
  const estado = useArtistasFavoritos(s => s.estado);
  useSemSalto(estado === 'error' || estado === 'pending');
  if (estado !== 'error' && estado !== 'pending') return null;
  return <Pressable hitSlop={{ top: 3, bottom: 3, left: 4, right: 4 }} accessibilityRole="button" onPress={() => void useArtistasFavoritos.getState().carregar()}
    style={[{ paddingVertical: 10, paddingHorizontal: 16 }, style]}>
    <Text style={{ color: '#C6C6D0', fontSize: 12 }}>{estado === 'error'
      ? 'Artist favourites waiting to sync. Tap to retry.' : 'Syncing artist favourites…'}</Text>
  </Pressable>;
}
