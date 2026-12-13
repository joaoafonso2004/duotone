/**
 * Mandar um episódio de podcast a um amigo (13/12): o que vai na `shared_items`
 * (lib/episodioPartilhado.ts), o que volta de lá, e a ligação (lida como texto). O
 * servidor está em test-partilhar-episodios-sql.mjs.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-partilhar-episodios.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  dadosDoEpisodio, episodioParaMandar, episodioRecebido, feedRecebido, lembrarEpisodioRecebido, mensagemComOEpisodio,
  registarQuemConheceOsEpisodios, semOTextoDoEpisodio, textoDoEpisodio,
} from '../src/lib/episodioPartilhado.ts';
import { resumoDaMensagem } from '../src/lib/inAppNotifications.ts';
import { menuDaMensagem } from '../src/lib/menuDaMensagem.ts';
import { musicasUnicas } from '../src/lib/musicasDaConversa.ts';
import type { Track } from '../src/types.ts';

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const faixa: Track = {
  source: 'podcast', sourceId: '3c5aNxOgNH8', title: 'Slow rooms', artist: 'Slow Signals',
  artworkUrl: 'https://img.example/a.jpg', durationSeconds: 2710,
} as Track;
const onde = { podcastId: '1234567', url: 'https://cdn.example/141.mp3', feed: 'https://feeds.example/slow' };

caso('um episódio que este aparelho não conhece não leva cartão', () => {
  assert.equal(episodioParaMandar(faixa), null);
});
caso('um conhecido leva o mp3, o podcast e o feed, e volta igual', () => {
  registarQuemConheceOsEpisodios((id) => (id === faixa.sourceId ? onde : null));
  const dados = episodioParaMandar(faixa);
  assert.deepEqual(dadosDoEpisodio(JSON.parse(JSON.stringify(dados))), onde);
  assert.equal(dados!.title, 'Slow rooms');
  registarQuemConheceOsEpisodios(() => null);
});
caso('o que recebi de um amigo também se pode reencaminhar', () => {
  lembrarEpisodioRecebido(faixa.sourceId, onde);
  assert.deepEqual(episodioRecebido(faixa.sourceId), onde);
  assert.equal(feedRecebido('1234567'), onde.feed);
  assert.equal(episodioParaMandar(faixa)?.url, onde.url);
});
caso('o que chega da rede é validado', () => {
  const bom = { source: 'podcast', sourceId: faixa.sourceId, ...onde };
  assert.ok(dadosDoEpisodio(bom));
  for (const mau of [null, 'x', { ...bom, source: 'youtube' }, { ...bom, sourceId: 'curto' }, { ...bom, url: 'file:///c:/x.mp3' }, { ...bom, podcastId: 12 }])
    assert.equal(dadosDoEpisodio(mau), null);
  assert.equal(dadosDoEpisodio({ ...bom, feed: 'javascript:alert(1)' })?.feed, null);
});
caso('o texto vai por extenso, e quem conhece o cartão só mostra o que se escreveu', () => {
  assert.equal(textoDoEpisodio(faixa), 'Podcast episode: Slow rooms · Slow Signals');
  assert.equal(semOTextoDoEpisodio(mensagemComOEpisodio(faixa), faixa), null);
  assert.equal(semOTextoDoEpisodio(mensagemComOEpisodio(faixa, ' ouve isto '), faixa), 'ouve isto');
  // Sem o cartão (o SQL por correr) o texto fica todo.
  assert.equal(semOTextoDoEpisodio(mensagemComOEpisodio(faixa), null), textoDoEpisodio(faixa));
  assert.equal(semOTextoDoEpisodio('olá', faixa), 'olá');
});
caso('o aviso diz o título, e o Play all da conversa fica só com músicas', () => {
  assert.equal(resumoDaMensagem({ message: null, itemType: 'track', trackData: faixa } as any), 'Sent you Slow rooms');
  const musica = { ...faixa, source: 'youtube', sourceId: 'abcdefghijk' } as Track;
  assert.deepEqual(musicasUnicas([faixa, musica]), [musica]);
});
caso('o menu de um episódio na conversa não tem as Liked Songs nem as playlists', () => {
  const base = { texto: null, minha: false, outro: 'Ana', semRede: false } as any;
  const ids = (f: any) => menuDaMensagem({ ...base, faixa: f }).map((l) => l.id);
  const musica = ids({ guardada: false });
  const episodio = ids({ guardada: false, episodio: true });
  assert.ok(musica.length > episodio.length);
  assert.ok(episodio.includes('fila'));
  assert.ok(!episodio.some((id) => /guardar|playlist|gostar/.test(String(id))), episodio.join(','));
});
caso('a ligação: mandar, o recurso em texto, ler, e tocar a partir de onde ficou', () => {
  const api = ler('src/api/social.ts');
  assert.equal(api.split('eUmEpisodio(itemType, item) ? episodioParaMandar(item) : item').length - 1, 2, 'a dois e em grupo');
  assert.equal(api.split('track_data: null').length - 1 >= 2, true, 'o recurso em texto nos dois');
  assert.equal(api.split('semOTextoDoEpisodio(').length - 1, 3, 'nas três leituras');
  assert.match(api, /if \(episodio\) lembrarEpisodioRecebido\(row\.sourceId, episodio\);/);
  assert.match(ler('src/state/player.ts'), /if \(track\.source === 'podcast' && await tocarUmEpisodio\(track, shouldExpand !== false\)\) return;/);
  assert.match(ler('src/state/podcasts.ts'), /registarTocarEpisodio\(tocarAFaixaDoEpisodio\);/);
  assert.match(ler('src/lib/migracoes.ts'), /partilhar-episodios\.sql', marca: 'fn:shared_episode_valid'/);
  assert.match(ler('src/components/ChatAmigo.tsx'), /source === 'podcast' \? null : <BotaoGuardar/);
  assert.match(ler('src/components/GroupChat.tsx'), /source==='podcast'\?null:<BotaoGuardar/);
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam.`); process.exit(1); }
console.log('\ntest-partilhar-episodios: tudo certo');
