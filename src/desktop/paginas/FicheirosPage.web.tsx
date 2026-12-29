import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Revelar } from '../../components/Revelar';
import { tituloDaFaixa } from '../../lib/artistName';
import { doDom } from '../../lib/discoDosFicheiros.web';
import { procurarNosFicheiros } from '../../lib/ficheirosLocais';
import { FRASES_DOS_ESTADOS } from '../../lib/frasesDosEstados';
import { contarMusicas } from '../../lib/avisoDeRemocao';
import {
  apagar, atualizarFicheiros, escolherEImportar, FICHEIROS_LIGADOS, importar, tentarOutraVez, useEstadoDoFicheiro, useFicheirosLocais,
  useLinhasDosFicheiros, usePorEnviar,
} from '../../state/ficheirosLocais';
import type { Track } from '../../types';
import { Carregando } from '../Carregando.web';
import { styles } from '../estilos.web';
import { FichasDaBiblioteca } from '../FichasDaBiblioteca.web';
import type { CommonPageProps, Route } from '../rotas';
import { COR, ESP, RAIO, TIPO } from '../tokens.web';
import { ProcurarEmTudo } from '../ProcurarEmTudo.web';
import { Button, ContentScroll, Dialog, Empty, Field, marcar, Page, TrackTable } from '../ui.web';

/**
 * "Your files" no PC (24/12, a A de `docs/ficheiros-locais-final-maquete.html`): as músicas
 * que a pessoa importou, na mesma tabela das Liked Songs, com o estado de cada uma. Largar
 * ficheiros em qualquer página importa-os (`LargarFicheiros`, em baixo).
 */
const FORMATOS = 'MP3, M4A, FLAC, WAV or OGG · up to 20 MB each';
const ORIGEM = { tipo: 'ficheiros', nome: 'Your files' } as const;

export function FicheirosPage({ navigate, tocarMusica, more }: CommonPageProps & { navigate: (r: Route) => void }) {
  const linhas = useLinhasDosFicheiros();
  const lida = useFicheirosLocais((s) => s.lida);
  const [procura, setProcura] = useState('');
  useEffect(() => { atualizarFicheiros(); }, []);
  const faixas = useMemo(() => {
    const ids = new Set(procurarNosFicheiros(linhas.map((l) => l.ficheiro), procura).map((f) => f.id));
    return linhas.filter((l) => ids.has(l.ficheiro.id)).map((l) => l.faixa);
  }, [linhas, procura]);
  const estado = useCallback((t: Track) => <EstadoDaLinha id={t.sourceId} />, []);
  const juntar = <Button icon="add" onPress={() => void escolherEImportar()}>Add files</Button>;
  return <Page title="Library" fichas={<FichasDaBiblioteca valor="ficheiros" navigate={navigate} />}
    subtitle={linhas.length ? `${contarMusicas(linhas.length)} · synced to your account` : undefined}>
    {linhas.length ? <View style={styles.songsToolbar}>
      <View style={styles.songsSearch}><Field icon="search" placeholder="Search your files" value={procura} onChangeText={setProcura} /></View>
      <View style={{ flex: 1 }} />
      {procura ? <Text style={styles.songsResultCount}>{faixas.length} of {contarMusicas(linhas.length)}</Text> : null}
      {juntar}
    </View> : null}
    <FaixaDoEnvio />
    <ContentScroll scrollKey="ficheiros">
      {!lida ? <Carregando forma="linhas" quantas={8} /> : <TrackTable plain colunaDoAlbum showSavedBadge saltoParaAtual listKey="ficheiros" tracks={faixas}
        caraDaLinha={estado} larguraDaCara={178}
        onPlay={(t) => tocarMusica(t, linhas.map((l) => l.faixa), undefined, ORIGEM)} onMore={(t, c) => more(t, c, { de: ORIGEM })}
        empty={procura ? <Empty icon="search-outline" title={FRASES_DOS_ESTADOS.semCorrespondencias.titulo} body={FRASES_DOS_ESTADOS.semCorrespondencias.corpo(procura)} action={<ProcurarEmTudo texto={procura} />} />
          : <Empty icon="musical-notes-outline" title="Add your own music"
            body="Drop songs here, or choose them. They are synced to your account, so they play on your iPhone too." action={<View style={{ alignItems: 'center', gap: ESP.md, marginTop: ESP.md }}>
              {juntar}<Text style={{ ...TIPO.legenda, color: COR.textoFraco }}>{FORMATOS}</Text></View>} />} />}
    </ContentScroll>
  </Page>;
}

/** O estado de uma música, à direita. Só esta célula redesenha enquanto ela sobe ou desce. */
function EstadoDaLinha({ id }: { id: string }) {
  const e = useEstadoDoFicheiro(id);
  if (!e || e.estado === 'ok') return null;
  if (e.estado === 'nuvem') return <Icone nome="cloud-outline" dica="Downloads when you play it" />;
  if (e.estado === 'aqui') return <Icone nome="arrow-down-circle" dica="On this PC" />;
  if (e.estado === 'falhou') return <View style={s.estado}>
    <Ionicons name="alert-circle-outline" size={15} color={COR.erro} />
    <Text numberOfLines={1} style={[s.texto, { color: COR.erro }]}>{"Couldn't sync"}</Text>
    <Pressable {...marcar('premir')} accessibilityRole="button" onPress={(ev: any) => { ev?.stopPropagation?.(); tentarOutraVez(id); }}>
      <Text style={s.tentar}>Retry</Text></Pressable>
  </View>;
  return <View style={s.estado}>
    {e.estado === 'espera' ? <Ionicons name="time-outline" size={15} color={COR.textoFraco} /> : <Anel pct={e.pct} />}
    <Text numberOfLines={1} style={s.texto}>{e.estado === 'espera' ? 'Waiting to sync' : `${e.estado === 'enviar' ? 'Syncing' : 'Downloading'} ${e.pct}%`}</Text>
  </View>;
}
const Icone = ({ nome, dica }: { nome: 'cloud-outline' | 'arrow-down-circle'; dica: string }) =>
  <View accessible accessibilityLabel={dica} {...({ dataSet: { dica } } as any)}><Ionicons name={nome} size={16} color={COR.textoMedio} /></View>;
const Anel = ({ pct }: { pct: number }) => <View style={[s.anel, { backgroundImage: `conic-gradient(${COR.texto} ${pct}%, rgba(233,234,238,.18) 0)` } as any]} />;

/** "Adding 3 of 12" e depois "Syncing 9 songs", com a barra da que está a subir. */
function FaixaDoEnvio() {
  const importacao = useFicheirosLocais((x) => x.importacao);
  const aEnviar = useFicheirosLocais((x) => !!x.aEnviar);
  const enviado = useFicheirosLocais((x) => x.enviado);
  const faltam = usePorEnviar();
  const pct = importacao ? Math.round((importacao.feitas / importacao.total) * 100) : enviado;
  return <Revelar aberto={!!importacao || (faltam > 0 && aEnviar)}>{() => <View style={s.faixa} accessibilityRole="progressbar">
    <Anel pct={pct} />
    <Text style={s.faixaTexto}>{importacao ? `Adding ${importacao.feitas} of ${importacao.total}` : faltam === 1 ? 'Syncing 1 song' : `Syncing ${faltam} songs`}</Text>
    <View style={s.barra}><View {...marcar('desliza')} style={[s.cheio, { width: `${pct}%` }]} /></View>
    <Text style={s.pct}>{pct}%</Text>
  </View>}</Revelar>;
}

/**
 * Largar ficheiros na janela. Montado uma vez, em todas as páginas: a casca deixa passar o
 * largar do Windows (`disable_drag_drop_handler`), e sem o `preventDefault` a janela saía da
 * app para abrir o ficheiro. A página de importar playlists trata dos dela.
 */
export function LargarFicheiros({ rota, navigate }: { rota: Route['name']; navigate: (r: Route) => void }) {
  const [aLargar, setALargar] = useState(false);
  const deOutra = rota === 'import' || rota === 'spotify-import';
  const ativo = FICHEIROS_LIGADOS && !deOutra;
  useEffect(() => {
    const temFicheiros = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const sobre = (e: DragEvent) => {
      if (!temFicheiros(e)) return;
      e.preventDefault();
      if (!deOutra && e.dataTransfer) e.dataTransfer.dropEffect = ativo ? 'copy' : 'none';
      if (ativo) setALargar(true);
    };
    const sai = (e: DragEvent) => { if (!e.relatedTarget) setALargar(false); };
    const larga = (e: DragEvent) => {
      if (!temFicheiros(e)) return;
      e.preventDefault();
      setALargar(false);
      const ficheiros = [...(e.dataTransfer?.files ?? [])];
      if (!ativo || !ficheiros.length) return;
      navigate({ name: 'ficheiros' });
      void importar(ficheiros.map(doDom));
    };
    window.addEventListener('dragover', sobre);
    window.addEventListener('dragleave', sai);
    window.addEventListener('drop', larga);
    return () => { window.removeEventListener('dragover', sobre); window.removeEventListener('dragleave', sai); window.removeEventListener('drop', larga); };
  }, [ativo, deOutra, navigate]);
  if (!ativo) return null;
  return <View pointerEvents="none" aria-hidden={!aLargar} {...marcar('largar-ficheiros')} style={[s.largar, { opacity: aLargar ? 1 : 0 }]}>
    <View style={s.zona}>
      <Ionicons name="arrow-up-circle-outline" size={40} color={COR.metalClaro} />
      <Text style={s.zonaTitulo}>Drop to add to Your files</Text>
      <Text style={s.texto}>{FORMATOS}</Text>
    </View>
  </View>;
}

/** O aviso antes de apagar. A cópia de onde se importou não é da app: fica onde estava. */
export function ApagarFicheiro({ faixa, aoFechar }: { faixa: Track | null; aoFechar: () => void }) {
  return <Dialog open={!!faixa} title="Delete from all devices?" onClose={aoFechar}>
    <Text style={styles.dialogBody}>{`"${faixa ? tituloDaFaixa(faixa) : ''}" leaves your account, your playlists and Liked Songs, on this PC and on your iPhone. The file you imported it from stays where it is.`}</Text>
    <View style={styles.dialogActions}>
      <Button secondary onPress={aoFechar}>Cancel</Button>
      <Button danger onPress={() => { const id = faixa?.sourceId; aoFechar(); if (id) void apagar(id); }}>Delete</Button>
    </View>
  </Dialog>;
}

const s = StyleSheet.create({
  estado: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  texto: { ...TIPO.legenda, color: COR.textoMedio, fontVariant: ['tabular-nums'] },
  tentar: { ...TIPO.legenda, color: COR.texto, fontWeight: '600', textDecorationLine: 'underline' },
  // Um anel sem SVG: o cone, com o miolo recortado por uma máscara.
  anel: { width: 15, height: 15, borderRadius: 8, maskImage: 'radial-gradient(circle, transparent 5px, #000 5.5px)' } as any,
  faixa: { flexDirection: 'row', alignItems: 'center', gap: ESP.md, marginHorizontal: ESP.xxxl, marginBottom: ESP.lg, paddingHorizontal: ESP.lg, height: 44,
    borderRadius: RAIO.cartao, backgroundColor: COR.elevado },
  faixaTexto: { ...TIPO.corpo, color: COR.texto, fontWeight: '600' },
  barra: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(233,234,238,0.14)', overflow: 'hidden' },
  cheio: { height: 4, borderRadius: 2, backgroundColor: COR.texto },
  pct: { ...TIPO.legenda, color: COR.textoMedio, fontVariant: ['tabular-nums'], width: 38, textAlign: 'right' },
  largar: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 40, padding: 28, backgroundColor: 'rgba(6,6,8,0.78)' },
  zona: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: RAIO.superficie, borderWidth: 2, borderStyle: 'dashed', borderColor: COR.metalClaro },
  zonaTitulo: { ...TIPO.titulo, color: COR.texto },
});
