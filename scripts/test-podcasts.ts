/**
 * Os podcasts (9/12, a A de docs/feedback-9-12-maquete.html): a lista de podcasts,
 * o feed, os ids dos episódios, as frases, os saltos e a velocidade
 * (src/lib/podcasts.ts), e as ligações que os fazem correr nas duas plataformas.
 *
 * Correr: node --experimental-strip-types scripts/test-podcasts.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  dataDoEpisodio, dataDoFeed, duracaoDoEpisodio, duracaoDoFeed, engasgoDoEpisodio, estadoDoEpisodio, faixaDoEpisodio, idDoEpisodio,
  legendaDoEpisodio, lerFeed, lerFeedSemPrender, lerPesquisaDePodcasts, limitesDosItens, MAXIMO_DE_EPISODIOS, posicaoDoSalto, quantosNovos,
  rotuloDaVelocidade, semHtml, textoDosNovos, urlDaPesquisaDePodcasts, velocidadeSeguinte,
} from '../src/lib/podcasts.ts';
import { menuDaFaixa, type ContextoDoMenu } from '../src/lib/menuDaFaixa.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
async function casoAssincrono(nome: string, fn: () => Promise<void>): Promise<void> {
  try { await fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}

console.log('\na pesquisa');
caso('o pedido leva o termo codificado', () => {
  assert.equal(urlDaPesquisaDePodcasts(' slow & signals '),
    'https://itunes.apple.com/search?media=podcast&entity=podcast&limit=25&term=slow%20%26%20signals');
});
caso('só os podcasts com feed, sem repetidos, com a capa a 600', () => {
  const r = lerPesquisaDePodcasts({ results: [
    { collectionId: 1, collectionName: 'Slow Signals', artistName: 'Harbour Audio', feedUrl: 'https://feeds.example/slow', artworkUrl100: 'https://img.example/a/100x100bb.jpg', trackCount: 142 },
    { collectionId: 1, collectionName: 'Slow Signals', feedUrl: 'https://feeds.example/slow' },
    { collectionId: 2, collectionName: 'Sem feed' },
    { collectionId: 3, collectionName: 'Feed estranho', feedUrl: 'ftp://x' },
  ] });
  assert.equal(r.length, 1);
  assert.deepEqual(r[0], { id: '1', titulo: 'Slow Signals', autor: 'Harbour Audio', capa: 'https://img.example/a/600x600bb.jpg', feed: 'https://feeds.example/slow', episodios: 142 });
  assert.deepEqual(lerPesquisaDePodcasts(null), []);
  assert.deepEqual(lerPesquisaDePodcasts({ results: 'x' }), []);
});

console.log('\no feed');
const FEED = `<?xml version="1.0"?>
<rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel>
<title>Slow Signals</title><itunes:author>Harbour Audio</itunes:author>
<itunes:image href="https://img.example/capa.jpg"/>
<description><![CDATA[<p>Conversas sobre <b>som</b>.</p>]]></description>
<item><title>141 · The sound of empty rooms</title><guid isPermaLink="false">ep-141</guid>
  <pubDate>Fri, 05 Dec 2026 10:00:00 +0000</pubDate><itunes:duration>1:12:03</itunes:duration>
  <enclosure url="https://cdn.example/141.mp3?a=1&amp;b=2" length="1" type="audio/mpeg"/>
  <description>Reverb &amp; small studios</description></item>
<item><title>142 · Why we stopped</title><guid>ep-142</guid>
  <pubDate>Tue, 09 Dec 2026 06:00:00 GMT</pubDate><itunes:duration>3480</itunes:duration>
  <enclosure url="https://cdn.example/142.mp3" type="audio/mpeg"/></item>
<item><title>Vídeo</title><guid>ep-v</guid><enclosure url="https://cdn.example/v.mp4" type="video/mp4"/></item>
<item><title>Sem áudio</title><guid>ep-x</guid></item>
<item><title>Repetido</title><guid>ep-142</guid><enclosure url="https://cdn.example/142b.mp3" type="audio/mpeg"/></item>
<item><title>Sem tipo</title><guid>ep-140</guid><pubDate>28 Nov 2026</pubDate><enclosure url='https://cdn.example/140.m4a'/></item>
</channel></rss>`;
const lido = lerFeed(FEED, { id: '1', feed: 'https://feeds.example/slow' });
caso('o canal: o título, o autor, a capa e a descrição sem HTML', () => {
  assert.equal(lido.titulo, 'Slow Signals');
  assert.equal(lido.autor, 'Harbour Audio');
  assert.equal(lido.capa, 'https://img.example/capa.jpg');
  assert.equal(lido.descricao, 'Conversas sobre som.');
});
caso('só os episódios com áudio, sem repetidos, do mais recente para o mais antigo', () => {
  assert.deepEqual(lido.episodios.map((e) => e.titulo), ['142 · Why we stopped', '141 · The sound of empty rooms', 'Sem tipo']);
  const [e142, e141] = lido.episodios;
  assert.equal(e141.url, 'https://cdn.example/141.mp3?a=1&b=2');
  assert.equal(e141.duracaoS, 4323);
  assert.equal(e142.duracaoS, 3480);
  assert.equal(e141.descricao, 'Reverb & small studios');
  assert.equal(e141.publicado, Date.UTC(2026, 11, 5, 10));
  assert.equal(e142.publicado, Date.UTC(2026, 11, 9, 6));
  assert.equal(e142.podcastId, '1');
});
caso('um feed enorme fica com os mais recentes', () => {
  const itens = Array.from({ length: MAXIMO_DE_EPISODIOS + 20 }, (_, i) =>
    `<item><guid>g${i}</guid><title>E${i}</title><enclosure url="https://c.example/${i}.mp3" type="audio/mpeg"/><pubDate>${new Date(Date.UTC(2020, 0, 1) + i * 86_400_000).toUTCString()}</pubDate></item>`).join('');
  const f = lerFeed(`<rss><channel><title>X</title>${itens}</channel></rss>`, { id: '9', feed: 'https://f.example' });
  assert.equal(f.episodios.length, MAXIMO_DE_EPISODIOS);
  assert.equal(f.episodios[0].titulo, `E${MAXIMO_DE_EPISODIOS + 19}`);
});
// 10/12, o João: a página do Joe Rogan ficou presa e a app só rolava. O feed tem
// 5,5 MB e 2796 episódios, e lia-se inteiro com expressões na thread do JavaScript.
const itemDoDia = (i: number, desc = '') =>
  `<item><guid>g${i}</guid><title>E${i}</title><description><![CDATA[<p>${desc}</p>]]></description><enclosure url="https://c.example/${i}.mp3" type="audio/mpeg"/><pubDate>${new Date(Date.UTC(2010, 0, 1) + i * 86_400_000).toUTCString()}</pubDate></item>\n`;
const MUITOS = 3000;
caso('um feed de milhares (do mais recente ao mais antigo): os mais recentes, depressa', () => {
  const itens = Array.from({ length: MUITOS }, (_, k) => itemDoDia(MUITOS - 1 - k, 'notas '.repeat(300))).join('');
  const xml = `<rss><channel><title>Grande</title>${itens}</channel></rss>`;
  const t = performance.now();
  const f = lerFeed(xml, { id: '9', feed: 'https://f.example' });
  const ms = performance.now() - t;
  assert.equal(f.episodios.length, MAXIMO_DE_EPISODIOS);
  assert.equal(f.episodios[0].titulo, `E${MUITOS - 1}`);
  assert.equal(f.episodios.at(-1)!.titulo, `E${MUITOS - MAXIMO_DE_EPISODIOS}`);
  assert.equal(f.titulo, 'Grande');
  assert.ok(ms < 400, `leu ${MUITOS} itens em ${Math.round(ms)} ms (só se abrem os do topo)`);
});
caso('um feed de milhares do mais antigo ao mais recente: também os mais recentes', () => {
  const itens = Array.from({ length: MUITOS }, (_, k) => itemDoDia(k)).join('');
  const f = lerFeed(`<rss><channel><title>X</title>${itens}</channel></rss>`, { id: '9', feed: 'https://f.example' });
  assert.equal(f.episodios.length, MAXIMO_DE_EPISODIOS);
  assert.equal(f.episodios[0].titulo, `E${MUITOS - 1}`);
});
caso('os itens acham-se sem expressões, e <itemref> não é um item', () => {
  const xml = '<channel><itemref>x</itemref><item>a</item><item\n id="2">b</item><items/></channel>';
  assert.deepEqual(limitesDosItens(xml).map(([a, b]) => xml.slice(a, b)), ['<item>a</item>', '<item\n id="2">b</item>']);
  assert.deepEqual(limitesDosItens('<item>sem fim'), []);
});
await casoAssincrono('a leitura que não prende dá o mesmo, com pausas pelo meio', async () => {
  const itens = Array.from({ length: 200 }, (_, k) => itemDoDia(199 - k)).join('');
  const xml = `<rss><channel><title>X</title>${itens}</channel></rss>`;
  let pausas = 0;
  const f = await lerFeedSemPrender(xml, { id: '9', feed: 'https://f.example' }, async () => { pausas++; });
  assert.deepEqual(f, lerFeed(xml, { id: '9', feed: 'https://f.example' }));
  assert.ok(pausas >= 7, `${pausas} pausas em 200 episódios`);
});
caso('o feed pede-se com prazo também no corpo, e lê-se aos poucos', () => {
  const api = ler('src/api/podcasts.ts');
  assert.match(api, /await corpoComPrazo\(await comPrazo\(paraHttps\(podcast\.feed\), 25_000, sinal\), 45_000\)/);
  assert.match(api, /return lerFeedSemPrender\(xml, podcast\);/);
  assert.doesNotMatch(api, /return lerFeed\(xml/);
});
caso('lixo não parte', () => {
  assert.deepEqual(lerFeed('não é xml', { id: '1', feed: 'x' }).episodios, []);
  assert.equal(semHtml('a<br>b &lt;3 <script>x</script>'), 'a b <3');
});

console.log('\nas datas e as durações do feed');
caso('itunes:duration em segundos, mm:ss e hh:mm:ss', () => {
  assert.equal(duracaoDoFeed('3600'), 3600);
  assert.equal(duracaoDoFeed('3600.6'), 3601);
  assert.equal(duracaoDoFeed('45:10'), 2710);
  assert.equal(duracaoDoFeed('1:02:03'), 3723);
  assert.equal(duracaoDoFeed(''), null);
  assert.equal(duracaoDoFeed('0'), null);
  assert.equal(duracaoDoFeed('abc'), null);
});
caso('o pubDate com fusos e sem eles', () => {
  assert.equal(dataDoFeed('Tue, 09 Dec 2026 10:00:00 +0100'), Date.UTC(2026, 11, 9, 9));
  assert.equal(dataDoFeed('Tue, 09 Dec 2026 10:00:00 PST'), Date.UTC(2026, 11, 9, 18));
  assert.equal(dataDoFeed('9 December 2026'), Date.UTC(2026, 11, 9));
  assert.equal(dataDoFeed(''), null);
});

console.log('\nos ids');
caso('11 letras do alfabeto dos vídeos, sempre as mesmas para o mesmo episódio', () => {
  const ids = new Set<string>();
  for (let i = 0; i < 5000; i++) {
    const id = idDoEpisodio('https://feeds.example/slow', `ep-${i}`);
    assert.match(id, /^[A-Za-z0-9_-]{11}$/);
    ids.add(id);
  }
  assert.equal(ids.size, 5000);
  assert.equal(idDoEpisodio('https://f', 'g'), idDoEpisodio(' https://f ', ' g '));
  assert.notEqual(idDoEpisodio('https://f', 'g'), idDoEpisodio('https://h', 'g'));
});
caso('a faixa de um episódio: o podcast no lugar do artista', () => {
  const t = faixaDoEpisodio({ id: 'abcdefghijk', titulo: 'E', duracaoS: 60, capa: null }, { titulo: 'Slow Signals', capa: 'https://c' });
  assert.deepEqual(t, { source: 'podcast', sourceId: 'abcdefghijk', title: 'E', artist: 'Slow Signals', album: null, artworkUrl: 'https://c', durationSeconds: 60 });
});

console.log('\nas frases');
const AGORA = Date.UTC(2026, 11, 9, 12);
caso('a data e a duração de um episódio', () => {
  assert.equal(duracaoDoEpisodio(3480), '58 min');
  assert.equal(duracaoDoEpisodio(4323), '1 h 12 min');
  assert.equal(duracaoDoEpisodio(3600), '1 h');
  assert.equal(duracaoDoEpisodio(null), null);
  assert.equal(dataDoEpisodio(Date.UTC(2026, 11, 9, 6), AGORA), 'Today');
  assert.equal(dataDoEpisodio(Date.UTC(2026, 11, 8, 6), AGORA), 'Yesterday');
  assert.equal(dataDoEpisodio(Date.UTC(2026, 11, 5, 10), AGORA), '5 Dec');
  assert.equal(dataDoEpisodio(Date.UTC(2025, 11, 5, 10), AGORA), '5 Dec 2025');
  assert.equal(legendaDoEpisodio({ publicado: Date.UTC(2026, 11, 9, 6), duracaoS: 3480 }, AGORA), 'Today · 58 min');
  assert.equal(legendaDoEpisodio({ publicado: null, duracaoS: null }, AGORA), '');
});
caso('onde ficou: por ouvir, a meio e ouvido', () => {
  assert.deepEqual(estadoDoEpisodio(0, 3600), { tipo: 'novo' });
  assert.deepEqual(estadoDoEpisodio(1020, 3600), { tipo: 'a-meio', falta: '43 min left', fracao: 1020 / 3600 });
  assert.equal((estadoDoEpisodio(100, 4000) as any).falta, '1 h 5 min left');
  assert.deepEqual(estadoDoEpisodio(3580, 3600), { tipo: 'ouvido' });
  assert.deepEqual(estadoDoEpisodio(10, 3600, true), { tipo: 'ouvido' });
  assert.deepEqual(estadoDoEpisodio(100, null), { tipo: 'a-meio', falta: 'In progress', fracao: 0 });
});
caso('os episódios novos desde a última visita', () => {
  assert.equal(textoDosNovos(0), null);
  assert.equal(textoDosNovos(1), '1 new episode');
  assert.equal(textoDosNovos(3), '3 new episodes');
  const eps = [{ publicado: 300 }, { publicado: 200 }, { publicado: null }];
  assert.equal(quantosNovos(eps, 250), 1);
  assert.equal(quantosNovos(eps, null), 0);
});

console.log('\no leitor de um episódio');
caso('os saltos não passam do início nem dos últimos 2 s', () => {
  assert.equal(posicaoDoSalto(10_000, -15, 60_000), 0);
  assert.equal(posicaoDoSalto(20_000, -15, 60_000), 5_000);
  assert.equal(posicaoDoSalto(20_000, 30, 60_000), 50_000);
  assert.equal(posicaoDoSalto(50_000, 30, 60_000), 58_000);
  assert.equal(posicaoDoSalto(50_000, 30, 0), 80_000);
});
caso('a velocidade percorre a lista e volta ao 1×', () => {
  assert.equal(velocidadeSeguinte(1), 1.2);
  assert.equal(velocidadeSeguinte(2), 0.8);
  assert.equal(velocidadeSeguinte(0.8), 1);
  assert.equal(velocidadeSeguinte(1.37), 1);
  assert.equal(rotuloDaVelocidade(1), '1×');
  assert.equal(rotuloDaVelocidade(1.2), '1.2×');
});
// 10/12, o João: um episódio de 2 horas não começava ("Save report"). Arranca sem a
// espera do buffer; parado sem dados à frente é falta de dados, não uma pausa.
const parado = { queriaTocar: true, aTocar: false, posicaoS: 600, bufferS: 600.3, duracaoS: 10_599 };
caso('parado a querer tocar e sem dados à frente é falta de dados', () => {
  assert.equal(engasgoDoEpisodio(parado), true);
  assert.equal(engasgoDoEpisodio({ ...parado, bufferS: 0 }), true, 'nada carregado à volta da posição (o 0 do expo-video)');
  assert.equal(engasgoDoEpisodio({ ...parado, posicaoS: 0, bufferS: 0 }), true, 'nem chegou a tocar');
});
caso('uma pausa de quem ouve, o fim, ou sem saber, não', () => {
  assert.equal(engasgoDoEpisodio({ ...parado, bufferS: 640 }), false, 'com 40 s à frente é uma pausa (o ecrã bloqueado)');
  assert.equal(engasgoDoEpisodio({ ...parado, queriaTocar: false }), false, 'pausado na app');
  assert.equal(engasgoDoEpisodio({ ...parado, aTocar: true }), false, 'a tocar');
  assert.equal(engasgoDoEpisodio({ ...parado, posicaoS: 10_598, bufferS: 10_598 }), false, 'no fim');
  assert.equal(engasgoDoEpisodio({ ...parado, bufferS: -1 }), false, 'sem item');
  assert.equal(engasgoDoEpisodio({ ...parado, bufferS: Number.NaN }), false);
  assert.equal(engasgoDoEpisodio({ ...parado, duracaoS: null }), true, 'sem duração conhecida conta na mesma');
});

console.log('\nas ligações');
caso('a casca do PC: os três comandos registados, com permissão nas duas capacidades e na ponte', () => {
  const comandos = ['podcast_pesquisa', 'podcast_feed', 'podcast_registar'];
  const main = ler('desktop/src/main.rs');
  const build = ler('desktop/build.rs');
  for (const c of comandos) {
    assert.match(main, new RegExp(`podcasts::${c}\\b`), `${c} no invoke_handler`);
    assert.ok(build.includes(`"${c}"`), `${c} no build.rs`);
    for (const cap of ['preview', 'producao']) {
      assert.ok(ler(`desktop/capabilities/${cap}/default.json`).includes(`"allow-${c.replace(/_/g, '-')}"`), `${c} em ${cap}`);
    }
    assert.ok(ler('desktop/src/ponte.js').includes(`'${c}'`), `${c} na ponte`);
  }
});
caso('a casca não guarda os episódios na cache das músicas, e exige Range', () => {
  const audio = ler('desktop/src/audio.rs');
  assert.match(audio, /pub fn registar_podcast/);
  assert.match(audio, /do_podcast/);
});
caso('os episódios: sem letra, sem Liked Songs, sem Radio, sem presença, com a velocidade à parte', () => {
  assert.match(ler('src/state/lyrics.ts'), /track\.source==='podcast'/);
  assert.match(ler('src/lib/guardarFaixa.ts'), /track\.source === 'podcast'\) return Promise\.resolve\(false\)/);
  const player = ler('src/state/player.ts');
  assert.match(player, /current\?\.source === 'podcast'\) return false;/);
  assert.match(player, /if \(faixa\.source === 'podcast'\) return corteDoEpisodio\(faixa\);/);
  assert.match(player, /velocidadeDosEpisodios\.gravar\(v\)/);
  assert.match(ler('src/lib/presenceSync.ts'), /source === 'podcast'/);
});
caso('os dois leitores tocam o mp3 sem o embed de recurso', () => {
  const ios = ler('src/components/YouTubePlayerView.tsx');
  assert.match(ios, /if \(track\.source === 'podcast'\) \{\s*const episodio = episodioConhecido/);
  assert.match(ios, /Um episódio de podcast \(9\/12\) não tem embed/);
  // 10/12: sem a espera do buffer, e quem pára sem dados volta a tocar antes dos vigias da pausa.
  assert.match(ios, /\{ desistir: \(\) => !alive\(\), semEsperarPeloBuffer: true \}/);
  assert.match(ios, /if \(!isPlaying && retomarOEpisodioEngasgado\(player\)\) return;\n\s+if \(!isPlaying\) recuperarSeParouAoArrancar\(\);/);
  assert.match(ios, /if \(aMeio\) voltarAEsperarPeloBuffer\(motor\);/, 'a espera só volta a meio');
  assert.match(ios, /jaDescarregou: downloadTriedRef\.current \|\| track\.source === 'podcast',/, 'o vigia não procura um ficheiro');
  assert.match(ios, /if \(parado\) retomarOEpisodioEngasgado\(player\);/, 'e empurra o motor que ficou parado');
  assert.match(ios, /fase: 'podcast',/, 'a falha vai para o relatório');
  const pc = ler('src/desktop/motorDeAudio.web.tsx');
  assert.match(pc, /if \(fonte === 'podcast'\)/);
  assert.match(pc, /caminhoDaFaixa\(id, t0, track\.source\)/);
  assert.match(pc, /Um episódio de podcast \(9\/12\) não tem IFrame/);
});
caso('o SQL tem marca, RLS nas duas tabelas, e a app instala os podcasts no arranque', () => {
  const sql = ler('supabase/podcasts.sql');
  assert.match(sql, /alter table public\.podcast_seguidos enable row level security/);
  assert.match(sql, /alter table public\.podcast_episodios enable row level security/);
  assert.match(ler('src/lib/migracoes.ts'), /ficheiro: 'podcasts\.sql'/);
  assert.match(ler('App.tsx'), /void instalarPodcasts\(\);/);
});
caso('as fichas Podcasts na pesquisa e na Library das duas plataformas', () => {
  assert.match(ler('src/lib/fichasDaBiblioteca.ts'), /\{ id: 'podcasts', rotulo: 'Podcasts' \}/);
  assert.match(ler('src/screens/SearchScreen.tsx'), /\{ id: 'podcasts', label: 'Podcasts' \}/);
  assert.match(ler('src/desktop/paginas/BibliotecaPages.web.tsx'), /\['podcasts', 'Podcasts'\]/);
  assert.match(ler('src/screens/PlaylistsScreen.tsx'), /<PodcastsDaBiblioteca /);
  assert.match(ler('src/navigation/RootNavigator.web.tsx'), /case 'podcast': page = <PodcastPage /);
  assert.match(ler('src/navigation/RootNavigator.tsx'), /<Stack\.Screen name="Podcast" /);
});

// O menu e o About de um episódio (9/12, feedback: "when clicking the … it says
// 'about this song' instead of about this podcast").
const contexto = (c: Partial<ContextoDoMenu>): ContextoDoMenu => ({
  plataforma: 'ios', onde: 'leitor', semRede: false, tocaSemRede: false, guardada: false,
  podeDescarregar: true, download: 'nenhum', temArtista: true, ...c,
});
caso('o menu de um episódio: "About this episode", e nada do que é de músicas', () => {
  const leitor = menuDaFaixa(contexto({ episodio: true }));
  assert.deepEqual(leitor.map((a) => a.rotulo), ['About this episode']);
  const lista = menuDaFaixa(contexto({ onde: 'lista', episodio: true, canal: 'PowerfulJRE', sugestao: true }));
  assert.deepEqual(lista.map((a) => a.id), ['tocar-agora', 'tocar-a-seguir', 'por-na-fila', 'sobre']);
  const pc = menuDaFaixa(contexto({ plataforma: 'pc', onde: 'barra', episodio: true }));
  assert.deepEqual(pc.map((a) => a.id), ['abrir-leitor']);
  // Uma música continua igual.
  assert.ok(menuDaFaixa(contexto({})).some((a) => a.rotulo === 'About this song'));
  assert.ok(menuDaFaixa(contexto({})).some((a) => a.id === 'guardar'));
});
caso('os quatro menus dizem quando é um episódio', () => {
  assert.match(ler('src/components/PlayerRoot.tsx'), /episodio: faixaDoLeitor\?\.source === 'podcast',/);
  assert.match(ler('src/components/TrackActionsSheet.tsx'), /episodio: track\.source === 'podcast',/);
  assert.match(ler('src/components/QueueSheet.tsx'), /episodio: selection\.track\.source === 'podcast',/);
  assert.match(ler('src/navigation/RootNavigator.web.tsx'), /episodio: trackMenu\.source === 'podcast',/);
});
caso('o About de um episódio é dele, nas duas plataformas, sem o hook das músicas', () => {
  const folha = ler('src/components/FolhaSobreAMusica.tsx');
  assert.match(folha, /titulo=\{faixa\?\.source === 'podcast' \? 'About this episode' : 'About this song'\}/);
  assert.match(folha, /faixa\.source === 'podcast'\n\s+\? <ConteudoDoEpisodio /);
  const ep = folha.slice(folha.indexOf('function ConteudoDoEpisodio'), folha.indexOf('function PontoNaBatida'));
  assert.doesNotMatch(ep, /useSobreAMusica/);
  const pc = ler('src/desktop/SobreAMusica.web.tsx');
  assert.match(pc, /props\.track\.source === 'podcast' \? <SobreOEpisodio track=\{props\.track\} \/> : <SobreDaMusica \{\.\.\.props\} \/>/);
  // No leitor do iPhone, o nome do podcast abre a página dele, não a de um artista.
  assert.match(ler('src/components/PlayerRoot.tsx'), /if \(current\?\.source === 'podcast'\) \{\n\s+const p = podcastDoEpisodio\(current\.sourceId\);/);
});

if (falhas) { console.error(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo bem');
