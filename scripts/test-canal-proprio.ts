// O pedido da foto do canal de um artista, no módulo real (22/12, o João: "o isak no
// perfil tem a foto de uma musica em vez de ter da cara dele"). Um canal automático
// ("Isak - Topic") tem a capa do último single no lugar da foto: procura-se o canal
// que o artista fez, e sem ele não há foto. Nada sai daqui: o `fetch` é um duplo.
import assert from 'node:assert/strict';

const CANAL = (n: number) => `UC${String(n).padStart(22, 'a')}`;
const foto = (nome: string) => `https://yt3.ggpht.com/${nome}=s68-c-k-c0x00ffffff-no-rj`;
const pagina = (title: string, nome: string) => ({ metadata: { channelMetadataRenderer: { title, avatar: { thumbnails: [{ url: foto(nome), width: 68 }] } } } });
const video = (canal: string, titulo: string, nome: string) => ({ videoRenderer: {
  videoId: `${nome}-0123456789`.slice(0, 11), title: { runs: [{ text: titulo }] }, ownerText: { runs: [{ text: canal }] },
  channelThumbnailSupportedRenderers: { channelThumbnailWithLinkRenderer: { thumbnail: { thumbnails: [{ url: foto(nome) }] } } },
} });

const pedidos: string[] = [];
let responder: (corpo: any) => unknown = () => ({});
globalThis.fetch = (async (_url: string, opcoes: { body: string }) => {
  const corpo = JSON.parse(opcoes.body);
  pedidos.push(corpo.browseId ?? corpo.query);
  const r = responder(corpo);
  return r instanceof Error ? { ok: false, status: 500 } : { ok: true, status: 200, json: async () => r };
}) as unknown as typeof fetch;

const { avatarDoCanal, avatarJaConhecido } = await import('../src/api/avatarDoCanal.ts');
const isak = { nome: 'Isak', titulos: ['Calipo De Cerveja', 'Bar Da Praia', 'Batota'] };

// Um canal do artista: a foto dele, num pedido só.
responder = () => pagina('Dave Blunts', 'dave');
assert.equal(await avatarDoCanal(CANAL(1), { nome: 'Dave Blunts', titulos: ['x'] }), foto('dave').replace('s68', 's900'));
assert.equal(pedidos.length, 1, 'sem pesquisas');

// Um canal automático: o do próprio artista, provado pela segunda música.
pedidos.length = 0;
responder = (c) => (c.browseId ? pagina('Isak - Topic', 'capa') : { contents: [
  video('Isak - Topic', 'Bar Da Praia', 'capa'), video('Lyrics da Tuga', 'ISAK - BAR DA PRAIA', 'letras'),
  video('ISAK', 'ISAK, ZIGARRO & ARMANDO TELES - BAR DA PRAIA', 'cara')] });
assert.equal(await avatarDoCanal(CANAL(2), isak), foto('cara').replace('s68', 's900'), 'a cara dele, e não a capa');
assert.deepEqual(pedidos, [CANAL(2), 'Isak Calipo De Cerveja', 'Isak Bar Da Praia'], 'pára quando acerta');
await avatarDoCanal(CANAL(2), isak);
assert.equal(pedidos.length, 3, 'e fica guardada');

// Só o automático (o Isak de verdade): nenhuma foto, e no máximo duas pesquisas.
pedidos.length = 0;
responder = (c) => (c.browseId ? pagina('Isak - Topic', 'capa') : { contents: [video('Isak - Topic', c.query, 'capa')] });
assert.equal(await avatarDoCanal(CANAL(3), isak), null, 'a capa não serve de cara');
assert.equal(pedidos.length, 3);
assert.equal(avatarJaConhecido(CANAL(3)), null, 'e "não tem" também fica guardado');

// Uma pesquisa que falha não é "não tem": a próxima abertura tenta outra vez.
responder = (c) => (c.browseId ? pagina('Isak - Topic', 'capa') : new Error('rede'));
assert.equal(await avatarDoCanal(CANAL(4), isak), null);
assert.equal(avatarJaConhecido(CANAL(4)), undefined, 'uma falha não fica');

console.log('A foto do canal: a do artista, nunca a capa de um canal automático; até duas pesquisas, guardada, e uma falha tenta outra vez.');
