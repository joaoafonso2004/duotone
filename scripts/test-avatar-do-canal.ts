// A foto do canal oficial de um artista sem foto no catálogo (19/12, o João: "usa
// a foto do canal oficial do YouTube"). O Isak: sem foto no catálogo, e a imagem
// do canal dele no YouTube Music era a capa do "HOE HOE HOE".
//
// As respostas são as formas conhecidas do `browse` de um canal (cliente WEB),
// escritas à mão: nada se pediu ao YouTube a partir daqui.
//
// A ordem do que fica guardado (a do catálogo, a foto, a imagem do canal) testa-se
// no módulo real, em test-api-regressions.mjs. Aqui: a leitura da foto, a ordem
// nas duas páginas e no About, o pedido (um por canal, guardado) e a ponte do PC.
//
// 22/12: o Isak voltou a aparecer com uma capa. O canal dele é automático ("Isak -
// Topic"), e o YouTube põe-lhe a capa do último single no lugar da foto (visto numa
// pesquisa a 22/12). Essa deixou de contar, e o topo nunca mostra uma capa.
//
// Lê código como texto: normaliza os finais de linha (o CI do Windows faz
// checkout com CRLF).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chaveDoTitulo } from '../src/lib/albunsDoArtista.ts';
import { avatarNaResposta, eCanalAutomatico, eFotoDeCanal, fotoDoCanalProprio } from '../src/lib/avatarDoCanal.ts';
import { resolverFotoDoHeroi } from '../src/hooks/useFotoDoHeroiDoArtista.ts';

const ler = (f: string) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// --- A leitura da foto ---
const YT3 = 'https://yt3.googleusercontent.com/AbCdEf_isak';
const novo = { header: { pageHeaderRenderer: { content: { pageHeaderViewModel: { image: { decoratedAvatarViewModel: { avatar: { avatarViewModel: { image: { sources: [
  { url: `${YT3}=s72-c-k-c0x00ffffff-no-rj`, width: 72, height: 72 },
  { url: `${YT3}=s160-c-k-c0x00ffffff-no-rj`, width: 160, height: 160 },
] } } } } } } } } } };
assert.equal(avatarNaResposta(novo), `${YT3}=s900-c-k-c0x00ffffff-no-rj`, 'o cabeçalho novo: a maior, pedida a 900');
const antigo = { header: { c4TabbedHeaderRenderer: { avatar: { thumbnails: [
  { url: '//yt3.ggpht.com/isak-antigo=s48-c-k-c0x00ffffff-no-rj', width: 48 },
  { url: '//yt3.ggpht.com/isak-antigo=s176-c-k-c0x00ffffff-no-rj', width: 176 },
] } } } };
assert.equal(avatarNaResposta(antigo), 'https://yt3.ggpht.com/isak-antigo=s900-c-k-c0x00ffffff-no-rj', 'o cabeçalho antigo, com o esquema');
const metadados = { metadata: { channelMetadataRenderer: { avatar: { thumbnails: [{ url: `${YT3}=s900-c-k-c0x00ffffff-no-rj`, width: 900 }] } } }, ...antigo };
assert.equal(avatarNaResposta(metadados), `${YT3}=s900-c-k-c0x00ffffff-no-rj`, 'os metadados primeiro');
assert.equal(avatarNaResposta({ metadata: { channelMetadataRenderer: { avatar: { thumbnails: [{ url: 'https://evil.example.com/x.jpg', width: 900 }] } } } }), null,
  'só imagens dos canais');
assert.equal(avatarNaResposta({ metadata: { channelMetadataRenderer: { avatar: { thumbnails: [{ url: 'https://yt3.ggpht.com/a/default-user=s900-c-k', width: 900 }] } } } }), null,
  'a silhueta do YouTube não é a cara de ninguém');
assert.equal(avatarNaResposta({ metadata: { channelMetadataRenderer: { avatar: { thumbnails: [{ url: 'javascript:alert(1)', width: 900 }] } } } }), null);
assert.equal(avatarNaResposta({}), null);
assert.equal(avatarNaResposta(null), null);

assert.equal(eFotoDeCanal(`${YT3}=s900`), true);
assert.equal(eFotoDeCanal('https://lh3.googleusercontent.com/hoe-hoe-hoe=w600-h600-p'), true, 'a imagem do YouTube Music também é de um canal');
assert.equal(eFotoDeCanal('https://cdn-images.dzcdn.net/images/artist/x/1000x1000-000000-80-0-0.jpg'), false, 'a do catálogo não');
assert.equal(eFotoDeCanal(null), false);

// --- Um canal automático não tem foto, e o do artista prova-se pelas músicas ---
const comTitulo = (title: string) => ({ metadata: { channelMetadataRenderer: { title, avatar: { thumbnails: [{ url: `${YT3}=s900-c-k`, width: 900 }] } } } });
assert.equal(eCanalAutomatico(comTitulo('Isak - Topic')), true);
assert.equal(eCanalAutomatico({ header: { pageHeaderRenderer: { pageTitle: 'Isak - Topic' } } }), true, 'só com o cabeçalho também se sabe');
assert.equal(eCanalAutomatico(comTitulo('Isak')), false);
assert.equal(eCanalAutomatico(comTitulo('Topic')), false, 'o Topic (o produtor) é um artista');
assert.equal(eCanalAutomatico(null), false);
const chave = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const video = (canal: string, titulo: string, foto = 'https://yt3.ggpht.com/cara=s68-c-k-c0x00ffffff-no-rj') => ({ canal, titulo, fotoDoCanal: foto });
const proprio = (...videos: ReturnType<typeof video>[]) => fotoDoCanalProprio(videos, 'Isak', 'Bar Da Praia', chave, chaveDoTitulo);
const CARA = 'https://yt3.ggpht.com/cara=s900-c-k-c0x00ffffff-no-rj';
assert.equal(proprio(video('ISAK', 'ISAK, ZIGARRO & ARMANDO TELES - BAR DA PRAIA')), CARA, 'o nome dele e a música dele, a 900');
assert.equal(proprio(video('IsakVEVO', 'Isak - Bar da Praia (Official Video)')), CARA);
assert.equal(proprio(video('Isak Official', 'Bar da Praia')), CARA);
assert.equal(proprio(video('Isak - Topic', 'Bar Da Praia')), null, 'outra vez o automático, não');
assert.equal(proprio(video('Lyrics da Tuga', 'ISAK, ZIGARRO & ARMANDO TELES - BAR DA PRAIA')), null, 'o canal de outra pessoa, não');
assert.equal(proprio(video('Isak Danielson', 'Bar da Praia')), null, 'nem um nome parecido');
assert.equal(proprio(video('Isak', 'Ending (Official Video)')), null, 'nem um homónimo, com outra música');
assert.equal(proprio(video('Isak', 'Bar da Praia', 'https://evil.example.com/x.jpg')), null);

// --- O pedido: um por canal, guardado no aparelho, nunca com o YouTube a recusar ---
const api = ler('src/api/avatarDoCanal.ts');
assert.match(api, /const VALIDADE = 30 \* DIA_MS;/, 'guardada 30 dias');
assert.match(api, /const VALIDADE_SEM_FOTO = 7 \* DIA_MS;/, 'e "não tem" 7');
assert.match(api, /AsyncStorage\.getItem\(CHAVE\)/, 'no aparelho, e não no yt_cache do Supabase');
assert.doesNotMatch(api, /from '[^']*(supabase|\/cache)'/, 'nem importa o Supabase ou a cache que vai lá');
assert.match(api, /if \(emRecuo\(\)\) return null;/, 'com o YouTube a recusar, não se pede');
assert.match(api, /const url = eCanalAutomatico\(resposta\) \? await procurarCanalProprio\(dono, videos\) : avatarNaResposta\(resposta\);/, 'a capa de um canal automático não conta');
assert.match(api, /const MUSICAS_A_PROCURAR = 2;/, 'no máximo duas pesquisas por artista');
assert.match(api, /avatares-dos-canais:v2'/, 'e as capas que a v1 guardou não voltam');
assert.match(ler('src/api/catalogo.ts'), /v\.url && !v\.doCanal && eFotoDeCanal\(v\.url\) \? \{ \.\.\.v, url: null \} : v/, 'nem as que ficaram como foto do artista');
assert.match(api, /contarPedido\('canal', /, 'e conta nos pedidos ao YouTube');
assert.match(api, /const jaVai = aPedir\.get\(canal\);\n {2}if \(jaVai\) return jaVai;/, 'os pedidos do mesmo canal juntam-se');
assert.match(api, /const FORMA_DO_CANAL = \/\^UC\[A-Za-z0-9_-\]\{22\}\$\/;/, 'só um canal (UC + 22)');
assert.match(ler('src/lib/pedidosAoYouTube.ts'), /'refrao', 'canal', 'outro'\]/, 'o tipo novo no relatório');

// --- A página do iPhone ---
const iphone = ler('src/screens/LibraryGroupScreen.tsx');
assert.match(iphone, /const avatar = useAvatarDoCanal\(foto === null && pagina\?\.provada \? pagina\.canal : null, /,
  'o canal é o que as músicas provaram, nunca um escolhido só pelo nome');
assert.match(iphone, /if \(avatar && !pelaMusica\) lembrarFotoDoCanal\(name, avatar\)/,
  'fica como a foto dele (a grelha e o About), e a de um homónimo não');
assert.match(iphone, /const capaTocada = capa && \(capa === foto \|\| \/\\\/images\\\/artist\\\/\/\.test\(capa\)\) \? capa : null;/,
  'o cartão dos Artists pode trazer a capa de uma música: só abre com ela se for uma foto dele');

// --- O About do iPhone: sem foto, a capa da música (como no PC) ---
const folha = ler('src/components/FolhaSobreAMusica.tsx');
assert.match(folha, /const fotoDoArtista = d\.foto \?\? track\.artworkUrl \?\? null;/);
assert.match(folha, /\{fotoDoArtista \? <Image source=\{\{ uri: fotoDoArtista \}\}/, 'a silhueta só sem capa nenhuma');
assert.match(ler('src/desktop/SobreAMusica.web.tsx'), /const imagem = d\.foto \?\? track\.artworkUrl \?\? null;/, 'a mesma regra do PC');

// --- A página do PC: o herói escolhe uma vez por visita e pede a imagem sem Referer ---
const pc = ler('src/desktop/paginas/BibliotecaPages.web.tsx');
assert.match(pc, /const avatar = useAvatarDoCanal\(foto === null && pagina\?\.provada \? pagina\.canal : null, /,
  'usa o canal oficial provado quando o catálogo não tem foto');
assert.match(pc, /const chaveDaFoto = chaveDaIdentidade\(name, musica\);/);
assert.match(pc, /useFotoDoHeroiDoArtista\(`\$\{contaDaFoto \?\? ''\}\|\$\{chaveDaFoto\}`,/, 'o retrato pertence à conta e à identidade abertas');
const imagemDoHeroi = ler('src/desktop/FotoDoArtista.web.tsx').match(/<img src=\{pequena[^\n]*/)?.[0] ?? '';
assert.match(pc, /<ImagensDoTopo foto=\{editor\.foto\}/, 'e quem a desenha é o topo que também a deixa escolher (22/12)');
assert.match(imagemDoHeroi, /referrerPolicy="no-referrer"/, 'o herói pede-a sem Referer (as do yt3 dão 429 com ele)');
assert.doesNotMatch(pc, /lembrarFotoDoCanal/, 'a foto do canal fica separada da foto do artista usada nas outras superfícies do PC');

// O iPhone usa a mesma escolha (21/12, o João: "repara quantas imagens do artista aparecem").
{
  const ios = ler('src/screens/LibraryGroupScreen.tsx');
  assert.match(ios, /useFotoDoHeroiDoArtista\(`\$\{conta \?\? ''\}\|\$\{chaveDaIdentidade\(name, musica\)\}`,/, 'a mesma chave do PC: a conta e a identidade');
  assert.match(ios, /const semEscolha = fotoDoHeroi\?\.url \?\? \(decidida \? null : capaTocada\);\s[\s\S]*const capaDoArtista = escolhida\?\.url \?\? semEscolha;/, 'à espera, só a que se tocou (ou nada); decidida, uma vez');
  assert.match(ios, /aEsperar=\{!decidida && !escolhida\}/);
  assert.doesNotMatch(ios, /capaDeEntrada/, 'sem a cadeia antiga, que trocava a cada fonte');
  const heroi = ler('src/components/SeccoesDoArtista.tsx');
  assert.match(heroi, /\{aEsperar \|\| foto \? null : <Ionicons name="person"/, 'a silhueta só sem imagem nenhuma');
}
const fontes = { catalogo: undefined, aProcurarCanal: true, canalProvado: false, avatar: undefined };
assert.equal(resolverFotoDoHeroi(fontes), undefined, 'a identidade pendente espera');
assert.deepEqual(resolverFotoDoHeroi({ ...fontes, catalogo: 'catálogo' }), { url: 'catálogo', doCatalogo: true });
assert.equal(resolverFotoDoHeroi({ ...fontes, catalogo: null }), undefined, 'um catálogo sem foto ainda espera pela página do canal');
const canalProvado = { ...fontes, catalogo: null, aProcurarCanal: false, canalProvado: true };
assert.equal(resolverFotoDoHeroi(canalProvado), undefined, 'e pela foto do canal');
assert.deepEqual(resolverFotoDoHeroi({ ...canalProvado, avatar: 'avatar' }), { url: 'avatar', doCatalogo: false });
assert.equal(resolverFotoDoHeroi({ ...canalProvado, avatar: null }), null, 'sem foto nenhuma, nenhuma imagem');
assert.equal(resolverFotoDoHeroi({ ...canalProvado, canalProvado: false, avatar: 'avatar' }), null, 'um canal só pelo nome não serve');
// Sem foto nenhuma, a imagem de um vídeo dele (22/12): só depois de todas, e com todos os vídeos à vista.
const semFoto = { ...canalProvado, avatar: null, deVideo: 'video' };
assert.deepEqual(resolverFotoDoHeroi(semFoto), { url: 'video', doCatalogo: false, deVideo: true });
assert.equal(resolverFotoDoHeroi({ ...semFoto, aProcurarVideos: true }), undefined, 'o primeiro vídeo a chegar podia não ser o melhor');
assert.deepEqual(resolverFotoDoHeroi({ ...semFoto, avatar: 'avatar' }), { url: 'avatar', doCatalogo: false }, 'a do canal dele vem antes');
assert.deepEqual(resolverFotoDoHeroi({ ...fontes, catalogo: null, deOrigem: 'lembrada' }), { url: 'lembrada', doCatalogo: false, deVideo: true }, 'a de outra visita não espera');
assert.deepEqual(resolverFotoDoHeroi({ ...fontes, catalogo: 'catálogo', deOrigem: 'lembrada' }), { url: 'catálogo', doCatalogo: true }, 'e nunca ganha à do catálogo');
for (const [onde, codigo] of [['iPhone', iphone], ['PC', pc]] as const) {
  const escolha = codigo.slice(codigo.indexOf('useFotoDoHeroiDoArtista(`'));
  assert.doesNotMatch(escolha.slice(0, escolha.indexOf('});')), /artworkUrl|pagina\?\.foto/, `${onde}: a capa de uma música nunca é a imagem do artista`);
}

// --- A ponte do PC: o comando aceita só um canal e devolve só o cabeçalho ---
const rede = ler('desktop/src/rede.rs');
const comando = rede.slice(rede.indexOf('pub async fn yt_canal'), rede.indexOf('/// `catalogo:pedir`'));
assert.match(comando, /if !CANAL\.is_match\(&canal\) \{/, 'só um canal');
assert.match(comando, /"https:\/\/www\.youtube\.com\/youtubei\/v1\/browse\?prettyPrint=false"/);
assert.match(comando, /Ok\(json!\(\{ "metadata": j\.get\("metadata"\)[^\n]*"header": j\.get\("header"\)/, 'só o cabeçalho e os metadados');
assert.match(ler('desktop/src/ponte.js'), /lerCanalDoYouTube: \(pedido\) => pedir\('yt_canal', \{ pedido \}\),/);
assert.match(api, /if \(!ponte\.lerCanalDoYouTube\) return null;/, 'uma casca sem o comando não pede pela janela (o CORS recusava)');

console.log('A foto do canal oficial: lida do cabeçalho, um pedido por canal guardado 30 dias, antes da imagem do canal e da capa, e no PC só no herói.');
