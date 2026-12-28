// Executa a página iOS real e carrega dados por efeitos. Verifica as filas
// enviadas ao player pelos botões e pelas linhas, sem tocar na rede/áudio.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const slots = [], effects = [];
let cursor = 0;
const slot = initial => { const i = cursor++; if (!(i in slots)) slots[i] = initial(); return i; };
const changed = (a, b) => !a || !b || a.length !== b.length || b.some((v, i) => !Object.is(v, a[i]));
const React = {
  Fragment: Symbol('Fragment'),
  createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
  useState(initial) { const i = slot(() => typeof initial === 'function' ? initial() : initial);
    return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next; }]; },
  useMemo(fn, deps) { const i = slot(() => ({})); if (changed(slots[i].deps, deps)) slots[i] = { deps, value: fn() }; return slots[i].value; },
  useCallback(fn, deps) { return this.useMemo(() => fn, deps); },
  useRef(initial) { const i = slot(() => ({current:initial})); return slots[i]; },
  useEffect(fn, deps) { const i = slot(() => ({})); if (changed(slots[i].deps, deps)) {
    slots[i].cleanup?.(); slots[i].deps = deps; effects.push(() => { slots[i].cleanup = fn(); });
  } },
};
// Hooks importados são funções soltas, sem `this`.
React.useCallback = (fn, deps) => React.useMemo(() => fn, deps);
React.useId = () => "id";
const track = (id, duration) => ({ source: 'youtube', sourceId: id, title: id, artist: 'Isak', durationSeconds: duration });
const library = [track('saved-a', 100), track('saved-b', 120)];
// Mais do que as cinco à vista (20/10): o "See all songs" tem de aparecer.
const more = ['a', 'b', 'c', 'd', 'e'].map((x, i) => track(`more-${x}`, 180 + i));
const album = { id: 'album', title: 'Jon', artworkUrl: null, channelTitle: 'Album · 2026', tipo: 'Album', ano: '2026' };
const single = { id: 'single', title: 'Tia', artworkUrl: null, channelTitle: 'Single · 2025', tipo: 'Single', ano: '2025' };
const page = { musicas: [library[0], ...more], albuns: [album, single], mix: { playlistId: 'radio', videoId: 'radio-a' }, maisRecente: null, foto: 'canal.jpg' };
let resolverPagina;
const paginaPromise = new Promise(resolve => { resolverPagina = resolve; });
const calls = [], pushes = [], albunsAbertos = [];
const player = {
  shuffle: false, shuffleInteligente: false,
  tocarLista: async (...args) => calls.push(['list', ...args]),
  playTrack: (...args) => calls.push(['track', ...args]),
  // Tocar numa linha (6/10): a mesma fila, pela ação que sabe do "Start Radio from a song".
  tocarMusica: (...args) => calls.push(['track', ...args]),
  toggleShuffle: () => {},
};
const usePlayer = Object.assign(selector => selector(player), { getState: () => player });
const mocks = {
  react: React,
  'react-native': { ActivityIndicator: 'Spinner', Alert: { alert: (...args) => calls.push(['alert', ...args]) },
    FlatList: 'FlatList', Animated: { FlatList: 'FlatList', ScrollView: 'ScrollView', View: 'AnimatedView' }, Pressable: 'Pressable', Text: 'Text', View: 'View',
    StyleSheet: { create: x => x, hairlineWidth: 1 }, useWindowDimensions: () => ({ width: 390, height: 844 }) },
  '@react-navigation/native': { useFocusEffect: fn => React.useEffect(fn, [fn]), useIsFocused: () => true },
  'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 34 }) },
  'expo-image': { Image: 'Image' }, '../components/LinearGradient': { LinearGradient: 'Gradient' }, '@expo/vector-icons/Ionicons': 'Icon',
  // As peças da página (23/10, docs/artista-ios-maquete.html) e a vizinhança do catálogo, sem rede.
  // O topo em tecido (23/12) precisa do nativo: aqui a página é a de sempre.
  '../components/PanoDaPagina': { TEM_PANO_NA_PAGINA: false, MarcaDoPano: 'SilkMark', PanoDoArtista: 'Silk', useLugaresDaPagina: () => ({ medidas: { fim: 126 } }) },
  '../components/SeccoesDoArtista': {
    CapaDoArtistaEmPano: 'SilkHero',
    alturaDaCapaDoArtista: () => 540, BolaDeVidro: 'GlassBall', BotaoDeTocar: 'PlayButton', CabecalhoDaSeccao: 'SectionHeader',
    CapaDoArtista: 'ArtistHero', DiscosDoArtista: 'Discs', FundoDaCorDoArtista: 'Tint', GrelhaDeMusicas: 'SongsGrid',
    LancamentoEmDestaque: 'Latest', ParecidosDoArtista: 'Similar', SobreOArtista: 'About',

  }, '../components/Seda': {
    // O Shuffle e o Mix ao lado do Play (21/12, a C de docs/mix-artista-maquete.html), de seda desde 22/12.
    BotaoDeSeda: 'Silk', BotaoDeShuffle: 'SilkShuffle',
  },
  '../components/MusicasDoArtistaSheet': { MusicasDoArtistaSheet: 'SongsSheet' },
  '../components/SeletorDeTexto': { SeletorDeTexto: 'TextTabs' },
  // Voltar até ao quadrado de onde abriu (24/11): aqui, o goBack de sempre.
  '../components/PaginaDoQuadrado': { useSegurarAPagina() {}, useVoltarDaPagina: () => () => {}, LinhaEmCascata: ({ children }) => children },
  // Um disco abre a página do álbum (26/11, item 15 do plano de melhorias).
  '../navigation/abrirAlbum': { abrirAlbum: (_navigation, album) => albunsAbertos.push(album) },
  '../hooks/useVizinhancaDoArtista': { useVizinhancaDoArtista: () => ({ fas: 5_100_000, parecidos: ['Bon Iver'] }) },
  // Quem é o artista (15/12): aberto sem música, a biblioteca tal como está.
  '../hooks/useIdentidadeDoArtista': {
    useIdentidadeDoArtista: (_nome, _musica, doNome, pronta) => ({ pronta, pelaMusica: false, faixas: doNome, provas: doNome, doCatalogo: undefined }),
    chaveDaIdentidade: (nome, musica) => `${nome.toLowerCase()}|${musica ? musica.sourceId : ''}`,
  },
  // A conta, para a escolha da imagem do topo (21/12).
  '../state/auth': { useAuth: selector => selector({ session: { user: { id: 'conta' } }, offlineUserId: null }) },
  // A cor do artista também na barra de cima, opaca (29/11).
  '../hooks/useCorDoAmbiente': { useCorDoAmbiente: () => null },
  // A foto do canal oficial (19/12): aqui o catálogo tem a dele, e não se pede.
  '../hooks/useAvatarDoCanal': { useAvatarDoCanal: () => null },
  '../components/EmptyState': { EmptyState: 'Empty' },
  '../components/FalhaAoCarregar': { FalhaAoCarregar: 'Falha' }, '../components/BotoesDeVidro': { LADO_DE_CIMA: 36 }, '../state/vooDoQuadrado': { dadosDoVoo: () => null },
  '../components/CabecalhoDaPlaylist': { CabecalhoDaPlaylist: 'Head' }, '../components/PlayDeMetal': { PlayDeMetal: 'Play' },
  '../lib/likedSongsCache': { readLikedSongsCache: async () => [] },
  '../components/Skeleton': { SkeletonDeFaixas: 'Skeleton', SkeletonDePrateleira: 'ShelfSkeleton' },
  '../state/gruposDaBiblioteca': { gruposDaBiblioteca: tracks => [{chave:'isak',faixas:tracks}] },
  '../state/discoDoRecente': { discoDoRecente: async () => null }, '../state/doca': { useAlturaDosSeparadores: () => 54 },
  '../lib/avisoDeRemocao': { avisarErro() {}, avisarFeito() {} },
  // Os álbuns guardados (15/11): o "Save album" do menu de um disco.
  '../state/albunsGuardados': { alternarAlbumGuardado: async () => 'guardado', useAlbunsGuardados: (sel) => sel({ ids: new Set(), albuns: [] }) },
  '../lib/albunsGuardados': { FRASES_DOS_ALBUNS: { feitoGuardar: 'Saved', feitoTirar: 'Removed' } },
  '../lib/mensagemDeErro': { mensagemDeErro: (_e, f) => f },
  '../components/PillButton': { PillButton: 'Pill' }, '../components/Screen': { Screen: 'Screen', useCabecalhoQueEncolhe: () => ({
    rolagem: { setValue() {}, interpolate: () => 0 }, onScroll: undefined, scrollEventThrottle: 16, espaco: 0, definirEspaco() {}, repor() {},
  }) },
  '../components/TrackActionsSheet': { TrackActionsSheet: 'Actions' }, '../components/TrackRow': { TrackRow: 'TrackRow' },
  '../components/YtPlaylistRecommendationSheet': { YtPlaylistRecommendationSheet: 'AlbumSheet' }, '../components/ShareFriendSheet': { ShareFriendSheet: 'Share' },
  '../hooks/useCatalogoAssente': { useCatalogoAssente: () => 0 },
  '../state/catalogoDeFaixas': { comCatalogo: x => x, anoDoCatalogoDe: () => null, useCatalogoDeFaixas: (sel) => sel({ versao: 0 }) }, '../api/library': { getLibrary: async () => library },
  '../lib/cacheDaBiblioteca': { lerFaixas: async read => read() }, '../api/catalogo': { fotoOficialDoArtista: async () => 'catalogo.jpg', fotoOficialJaConhecida: () => undefined },
  // Escolher a foto (22/12) tem o seu teste (test-foto-do-artista.ts): aqui ninguém escolheu nenhuma.
  '../components/FotoDoArtista': { ApagaSe: ({ children }) => children, PainelDaFoto: 'PhotoPanel' },
  '../hooks/useFotoDoArtistaNaPagina': { useImagensDosVideos: () => ({ sugestoes: [], origem: null }), useEditorDaFoto: ({ atual }) => ({ aEditar: false, foto: atual }) },
  '../lib/fotoDoArtista': { ENQUADRAMENTO_DE_VIDEO: { x: 0.5, y: 0, z: 1.2 }, imagemDoVideo: (id) => id, videoDaImagem: () => null },
  '../state/fotosDosArtistas': { useFotoDeOrigem: () => null, useFotoEscolhida: () => null, useLembrarDeOrigem() {} },
  '../api/albunsDoArtista': { paginaDoArtista: () => paginaPromise }, '../api/search': { pesquisarMusica: async () => ({ faixas: more, continuacao: null, detalhes: {} }) },
  '../state/artistasFavoritos': { useArtistasFavoritos: Object.assign(selector => selector({ chaves: new Set(), alternar() {} }), { getState: () => ({ carregar: async () => {} }) }) },
  '../state/novosLancamentos': { marcarArtistaAberto() {} },
  // A ordem tem o seu teste (test-ordem-do-artista.ts): aqui fica a da lista.
  '../lib/ordemDoArtista': {
    detalheDaLinha: () => null, infoDe: () => null, ordenarMusicasDoArtista: lista => lista, comAnoDoCatalogo: (i) => i,
    infoDaPesquisa: () => ({ porVideo: {}, porTitulo: {} }), modosComDados: () => [],
    OPCOES_DA_ORDEM: [{ id: 'ouvidas', label: 'Most played' }, { id: 'recentes', label: 'Newest' }],
  },
  '../lib/albunsDoArtista': { chaveDoTitulo: x => x },
  '../lib/frasesDosEstados': { FRASES_DOS_ESTADOS: { artistaSemMusicas: { titulo: 'No songs yet', corpo: "We couldn't find songs by this artist." } } },
  '../lib/prefs': { getOrdemDoArtista: async () => 'ouvidas', setOrdemDoArtista: async () => {} },
  '../state/saved': { useSaved: { getState: () => ({ refresh() {} }) } }, '../state/player': { usePlayer },
  '../state/mixDoArtista': { tocarMixDoArtista: async (...args) => { calls.push(['mix', ...args]); return true; } },
  // O menu de um disco no toque longo (8/11): não entra neste ensaio do Play.
  '../state/acoesDoDisco': { discoSemAbrir: async () => {}, guardarDiscoComoPlaylist: async () => {} },
  '../lib/menuDoLancamento': { menuDoLancamento: () => [] },
  '../state/connectivity': { useConnectivity: selector => selector({ offline: false }) },
  '../state/theme': { useTheme: selector => selector({ theme: { gradient: ['#000', '#333'], color: '#fff' }, porTras: { color: '#fff' } }) },
  '../theme': { colors: {}, spacing: {}, radii: {}, type: {}, MINI_PLAYER_HEIGHT: 64 }, '../lib/haptics': { hapticSelection() {} },
  '../lib/artistName': { chaveDeArtista: name => name.toLowerCase(), displayArtist: t => t.artist, tituloDaFaixa: t => t.title,
    agruparPorArtista: tracks => [{ chave: 'isak', faixas: tracks }], eDoArtista: (t, chave) => t.artist.toLowerCase() === chave },
  '../lib/capaDoEcraBloqueado': { capaParaLista: x => x },
};
// A escolha da imagem do topo (21/12) é a verdadeira, a mesma do PC.
{
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'src/hooks/useFotoDoHeroiDoArtista.ts'), 'utf8');
  const js = ts.transpileModule(fonte, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const m = { exports: {} };
  vm.runInNewContext(js, { module: m, exports: m.exports, setTimeout, clearTimeout, require: id => { assert.equal(id, 'react'); return React; } });
  mocks['../hooks/useFotoDoHeroiDoArtista'] = m.exports;
}
// As regras da lista e do cabeçalho (20/10) são as verdadeiras, e não um duplo.
{
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'src/lib/musicasDoArtista.ts'), 'utf8');
  const js = ts.transpileModule(fonte, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const m = { exports: {} };
  vm.runInNewContext(js, { module: m, exports: m.exports });
  mocks['../lib/musicasDoArtista'] = m.exports;
}
const file = path.join(__dirname, '..', 'src/screens/LibraryGroupScreen.tsx');
const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true,
} }).outputText;
const moduleUnderTest = { exports: {} };
vm.runInNewContext(code, { AbortController, setTimeout, clearTimeout, requestAnimationFrame: fn => setImmediate(fn), cancelAnimationFrame: clearImmediate,
  module: moduleUnderTest, exports: moduleUnderTest.exports, require: id => {
  assert.ok(id in mocks, 'Import sem duplo: ' + id); return mocks[id];
} });
const Screen = moduleUnderTest.exports.LibraryGroupScreen;
let tree;
// A imagem do topo a cada desenho (23/10): a capa do cartão que se tocou não entra (22/12), e a foto entra uma vez.
const herois = [];
function render() { cursor = 0; tree = Screen({ route: { params: { type: 'artist', name: 'Isak', capa: 'capa-tocada.jpg' } }, navigation: { goBack() {}, push: (...args) => pushes.push(args) } });
  const heroi = find(n => n.type === 'ArtistHero'); if (heroi) herois.push(heroi.props.foto?.url ?? null);
  effects.splice(0).forEach(fn => fn()); return tree; }
const nodes = node => !node || typeof node !== 'object' ? [] : [node,
  ...(node.props?.children ?? []).flat(Infinity).flatMap(nodes),
  ...nodes(node.props?.accoes), ...nodes(node.props?.topLeft)];
const text = node => typeof node === 'string' ? node : (node?.props?.children ?? []).flat(Infinity).map(text).join('');
const find = predicate => nodes(tree).find(predicate);
// O Play grande (nas ações do cabeçalho); o pequeno da barra de cima vem depois.
const play = () => nodes(find(n => n.type === 'ArtistHero')).find(n => n.type === 'PlayButton' && n.props.label === 'Play Isak');
const grelha = () => find(n => n.type === 'SongsGrid');
const folha = () => find(n => n.type === 'SongsSheet');
const flush = async () => { for (let i = 0; i < 4; i++) { await new Promise(r => setTimeout(r, 0)); render(); } };
const ids = tracks => Array.from(tracks, t => t.sourceId);

async function main() {
  render();
  assert.ok(find(n => n.type === 'Silk' && n.props.label === 'Isak Mix'), 'Mix está presente antes de qualquer resposta remota');
  // 21/12 (a C de docs/mix-artista-maquete.html): Play, Shuffle e Mix, por esta ordem, à esquerda.
  const ordem = nodes(find(n => n.type === 'ArtistHero').props.accoes).map(n => n.type).filter(t => ['PlayButton', 'SilkShuffle', 'Silk', 'View'].includes(t));
  assert.deepEqual(ordem, ['PlayButton', 'SilkShuffle', 'Silk', 'View'], 'o Play primeiro, o Shuffle, o Mix, e o espaço a seguir');
  assert.ok(find(n => n.type === 'Skeleton' && n.props.linhas === 4), 'a primeira imagem já contém o carregamento das Top Songs');
  await flush();
  // Uma página só (23/10): nada de separadores, e as Top Songs com o "›".
  assert.equal(nodes(tree).filter(n => n.props?.accessibilityRole === 'tab').length, 0, 'sem separadores');
  const topo = find(n => n.type === 'SectionHeader' && n.props.titulo === 'Songs');
  assert.ok(topo, 'o título "Songs" (3/12: com Newest, "Top Songs" mentia)');
  // A ordem na mesma linha enquanto a lista chega; sem nada que ordenar, sai.
  assert.equal(topo.props.direita?.type, 'TextTabs', 'o seletor da ordem à direita do título');
  assert.deepEqual(topo.props.direita.props.opcoes.map((o) => o.label), ['Most played', 'Newest']);
  // A lista aparece uma vez, inteira (27/11): à espera do canal, o esqueleto.
  // As tuas antes dele eram reordenadas a seguir (o João: "tudo se altera várias vezes").
  assert.ok(!grelha(), 'sem a grelha antes do canal');
  assert.ok(find(n => n.type === 'Skeleton' && n.props.linhas === 4), 'o esqueleto fica até o canal responder');
  assert.equal(play().props.desligado, false, 'o Play não se apaga à espera da lista');
  assert.ok(find(n => n.type === 'ShelfSkeleton'), 'a discografia a chegar');
  play().props.onPress();
  assert.deepEqual(ids(calls.at(-1)[1]), ['saved-a', 'saved-b'], 'o Play toca o que já há');
  // Por baixo do nome, os fãs e quantas são tuas; nunca "0 songs".
  const heroi = find(n => n.type === 'ArtistHero');
  assert.equal(heroi.props.fas, '5.1M fans'); assert.equal(heroi.props.tuas, '2 in your library');
  resolverPagina(page); await flush();
  assert.equal(find(n => n.type === 'SectionHeader' && n.props.titulo === 'Songs').props.direita, undefined, 'sem nada que ordenar (o duplo do modosComDados), o seletor sai');
  const todas = ['saved-a', 'saved-b', 'more-a', 'more-b', 'more-c', 'more-d', 'more-e'];
  assert.deepEqual(ids(grelha().props.musicas), todas, 'as tuas primeiro, depois as dele, na grelha (até 12)');
  assert.ok(!find(n => n.type === 'Skeleton' || n.type === 'ShelfSkeleton'), 'chegaram: sem esqueletos');
  const linha = t => grelha().props.renderLinha(t);
  assert.equal(linha(library[0]).props.showSavedBadge, true, 'as tuas vêm marcadas');
  // O Play e as linhas tocam a página toda.
  for (const [shuffle, smart] of [[true, false], [true, true], [false, false]]) {
    player.shuffle = shuffle; player.shuffleInteligente = smart; render(); play().props.onPress();
    assert.deepEqual(ids(calls.at(-1)[1]), todas);
    assert.equal(calls.at(-1)[2], shuffle); assert.equal(calls.at(-1)[3], smart, 'respeita o modo do leitor');
  }
  linha(more[1]).props.onPress();
  assert.deepEqual(ids(calls.at(-1)[2]), todas, 'tocar uma linha usa a mesma fila');
  // O "›" das Top Songs abre a folha com todas: tocar uma, ou todas baralhadas.
  assert.equal(folha().props.visible, false);
  find(n => n.type === 'SectionHeader' && n.props.titulo === 'Songs').props.aoCarregar(); render();
  assert.equal(folha().props.visible, true, 'a folha abriu');
  assert.deepEqual(ids(folha().props.musicas), todas);
  folha().props.aoTocar(more[2]); assert.deepEqual(ids(calls.at(-1)[2]), todas, 'da folha, a fila é a página toda');
  player.shuffle = false; render(); folha().props.aoTocarTudo(true);
  assert.equal(calls.at(-1)[0], 'list'); assert.equal(calls.at(-1)[2], true, 'o Shuffle da folha baralha');
  folha().props.onClose(); render(); assert.equal(folha().props.visible, false);
  // A discografia em dois carrosséis; um disco abre a página dele (26/11; era uma folha).
  const discos = nodes(tree).filter(n => n.type === 'Discs');
  assert.deepEqual(discos.map(d => [d.props.titulo, d.props.discos.map(x => x.id)]), [['Albums', ['album']], ['Singles & EPs', ['single']]]);
  discos[1].props.aoAbrir(single); render();
  assert.equal(albunsAbertos.at(-1).id, 'single');
  assert.equal(albunsAbertos.at(-1).artista, 'Isak', 'o artista vai para a página (e para o coração)');
  // "Fans Also Like" abre a página do outro artista.
  const parecidos = find(n => n.type === 'Similar');
  assert.deepEqual(parecidos.props.nomes, ['Bon Iver']);
  parecidos.props.aoAbrir('Bon Iver');
  assert.equal(JSON.stringify(pushes.at(-1)), JSON.stringify(['LibraryGroup', { type: 'artist', name: 'Bon Iver' }]));
  // O About fecha a página com os números que ela já tem.
  const sobre = find(n => n.type === 'About');
  assert.equal(sobre.props.fas, '5.1M fans');
  assert.equal(sobre.props.numeros.map(x => `${x.valor} ${x.rotulo}`).join(' | '), '2 in your library | 7 songs | 1 album');
  find(n => n.type === 'Silk' && n.props.label === 'Isak Mix').props.onPress(); await flush();
  const mix = calls.find(c => c[0] === 'mix'); assert.equal(mix[1], 'Isak'); assert.equal(mix[2].mix.playlistId, 'radio');
  // A imagem do topo: nunca a capa do cartão que se tocou (22/12), e a do catálogo uma vez.
  const trocas = herois.filter((f, i) => i === 0 || f !== herois[i - 1]);
  assert.deepEqual(trocas, [null, 'catalogo.jpg'], 'a imagem do topo muda uma vez: ' + trocas.join(' -> '));
  console.log('Página do artista: as tuas primeiro e marcadas na grelha, a folha com todas, o cabeçalho sem "0 songs", a fila da página toda, shuffle, discografia, parecidos, About, Mix e a imagem que muda uma vez passaram.');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
