/**
 * Os podcasts (9/12, a A de docs/feedback-9-12-maquete.html): a lista de podcasts,
 * o feed, os ids dos episódios, as frases, os saltos e a velocidade
 * (src/lib/podcasts.ts), e as ligações que os fazem correr nas duas plataformas.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-podcasts.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  dataDoEpisodio, dataDoFeed, duracaoDoEpisodio, duracaoDoFeed, estadoDoEpisodio, faixaDoEpisodio, idDoEpisodio,
  legendaDoEpisodio, resumoDoEpisodio, lerFeed, lerFeedSemPrender, lerPesquisaDePodcasts, limitesDosItens, MAXIMO_DE_EPISODIOS, posicaoDoSalto, quantosNovos,
  SALTO_A_FRENTE_S, SALTO_ATRAS_S,
  rotuloDaVelocidade, semHtml, textoDosNovos, urlDaPesquisaDePodcasts, velocidadeSeguinte, type Episodio,
} from '../src/lib/podcasts.ts';
import {
  acaoDoEpisodio, capaComLado, capaNaLista, comImagens, filtrarEpisodios, imagensAPedir, lerImagensDosEpisodios, ligacaoDoPodcast, mesesDaLista,
} from '../src/lib/listaDeEpisodios.ts';
import { rotacoesDoAnel } from '../src/lib/anelDeProgresso.ts';
import { relogioDaFaixa } from '../src/lib/relogioDaFaixa.ts';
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
caso('as ligações coladas separam-se, e a lista mostra o resumo até à primeira (13/12)', () => {
  const jre = semHtml(`Joe sits down with Arman Tsarukyan, a professional mixed martial artist.

www.youtube.com/@ArmanTsarukyanOfficialwww.ufc.com/athlete/arman-tsarukyanwww.armanufc.com

Perplexity: ask anything at https://pplx.ai/rogan.`);
  assert.equal(jre, 'Joe sits down with Arman Tsarukyan, a professional mixed martial artist. www.youtube.com/@ArmanTsarukyanOfficial www.ufc.com/athlete/arman-tsarukyan www.armanufc.com Perplexity: ask anything at https://pplx.ai/rogan.');
  assert.equal(resumoDoEpisodio(jre), 'Joe sits down with Arman Tsarukyan, a professional mixed martial artist.');
  // Um endereço com outro lá dentro fica inteiro.
  assert.equal(semHtml('https://web.example/save/https://a.example/?u=https://b.example'), 'https://web.example/save/https://a.example/?u=https://b.example');
  assert.equal(semHtml('http://www.a.example'), 'http://www.a.example');
});
caso('sem ligações fica tudo, e uma ligação no meio da primeira frase não a corta', () => {
  assert.equal(resumoDoEpisodio('Só texto, sem nada.'), 'Só texto, sem nada.');
  assert.equal(resumoDoEpisodio('Notes at https://x.example/1 and a chat about reverb.'), 'Notes at and a chat about reverb.');
  assert.equal(resumoDoEpisodio('https://x.example'), '');
  assert.equal(resumoDoEpisodio(''), '');
});
caso('ao lado da barra, a partir de uma hora escreve-se com horas (13/12)', () => {
  assert.deepEqual([0, 59.9, 272, 3599, 3600, 8163, NaN].map(relogioDaFaixa), ['0:00', '0:59', '4:32', '59:59', '1:00:00', '2:16:03', '0:00']);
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
  assert.match(ios, /jaDescarregou: downloadTriedRef\.current \|\| track\.source === 'podcast' \|\| track\.source === 'local',/, 'o vigia não procura um ficheiro');
  // 13/12: com a espera do buffer, como o HLS. Desligá-la (10/12) não era a causa do 0:00.
  assert.doesNotMatch(ios, /semEsperarPeloBuffer/);
  assert.match(ios, /fase: 'podcast',/, 'a falha vai para o relatório');
  const pc = ler('src/desktop/motorDeAudio.web.tsx');
  assert.match(pc, /if \(fonte === 'podcast'\)/);
  assert.match(pc, /caminhoDaFaixa\(id, t0, track\.source\)/);
  assert.match(pc, /Um episódio de podcast \(9\/12\) não tem IFrame/);
});
caso('o leitor do iPhone monta o motor com um episódio (13/12: ficava em 0:00 para sempre)', () => {
  const raiz = ler('src/components/PlayerRoot.tsx');
  assert.match(raiz, /const tocaNoMotor = faixaDoLeitor\.source === 'youtube' \|\| faixaDoLeitor\.source === 'podcast' \|\| faixaDoLeitor\.source === 'local';/);
  const montado = raiz.split('\n').filter((l) => l.includes('<MotorDeSom '));
  assert.equal(montado.length, 1, 'um só sítio monta o motor');
  assert.match(montado[0], /\{tocaNoMotor && current && /, 'e a condição deixa passar os episódios');
  assert.doesNotMatch(raiz, /\bisYt\b/);
});
caso('um episódio que falha pára nele, com o "Try again" a pedi-lo outra vez (13/12)', () => {
  const ios = ler('src/components/YouTubePlayerView.tsx');
  const parar = ios.slice(ios.indexOf('const pararOEpisodio'), ios.indexOf('const irParaOEmbed'));
  assert.match(parar, /pararNaFalha\(frase\)/);
  // Os quatro sítios: sem rede ou desconhecido, a troca que falhou, o erro do motor, e 45 s sem nada.
  assert.equal(ios.split('pararOEpisodio(').length - 1, 4);
  const desistir = ios.slice(ios.indexOf("if (acao === 'desistir')"));
  assert.ok(desistir.indexOf('pararOEpisodio(') < desistir.indexOf('skipUnavailableTrack('), 'sem procurar uma cópia nem saltar');
});
caso('a voz de um episódio fica no tom dela a qualquer velocidade, nas duas (13/12), e as músicas com o "Keep original pitch" (20/12)', () => {
  const ios = ler('src/components/YouTubePlayerView.tsx');
  assert.match(ios, /const mantemTom = eEpisodio \|\| manterTomNasMusicas;/);
  assert.match(ios, /m\.preservesPitch = mantemTom;/);
  assert.match(ios, /definirTomDaVelocidade\(mantemTom\);/);
  assert.match(ios, /\}, \[mantemTom, motorA, motorB\]\);/);
  // 21/12: o módulo nativo vive mais do que o componente; ao montar, diz-se sempre.
  assert.match(ios, /const tomDaVozRef = useRef<boolean \| null>\(null\);/);
  const swift = ler('modules/duotone-audio/ios/DuotoneAudioModule.swift');
  const aplicar = swift.slice(swift.indexOf('Function("aplicarVelocidade")'), swift.indexOf('Function("estadoDaVelocidade")'));
  assert.ok(aplicar.indexOf('self.acertarOTom(item)') > -1 && aplicar.indexOf('self.acertarOTom(item)') < aplicar.indexOf('guard p.rate != 0'),
    'o algoritmo certo antes de qualquer mudança da taxa');
  const definir = swift.slice(swift.indexOf('Function("definirTomDaVelocidade")'), swift.indexOf('OnDestroy'));
  assert.match(definir, /self\.acertarOTom\(item\)/);
  assert.match(definir, /item\.seek\(to: item\.currentTime\(\), toleranceBefore: \.zero, toleranceAfter: \.zero/, 'a mudança ouve-se já, não na música seguinte');
  assert.match(definir, /abs\(self\.taxaDe\(p\) - 1\) > 0\.001/, 'a 1× não se corta nada');
  assert.match(swift, /texto \+= " tom=\\\(item\.audioTimePitchAlgorithm\.rawValue\)"/, 'o relatório diz o tom que o item tem');
  const pc = ler('src/desktop/motorDeAudio.web.tsx');
  assert.match(pc, /const mantemOTom = \(\): boolean => tocaUmEpisodio\(\) \|\| manterTomNasMusicas\(\);/);
  // Todos os sítios que mexem no tom: nenhum o escreve à mão. A que toca segue o episódio
  // ou a opção (os quatro de 13/12 e 14/12); as que entram, só a opção.
  const doTom = pc.split('\n').filter((l) => /preservesPitch = /.test(l));
  assert.equal(doTom.length, 8);
  for (const l of doTom) {
    assert.match(l, /preservesPitch = (v === ativa\(g(rafo!)?\) \? mantemOTom\(\) : manterTomNasMusicas\(\)|mantemOTom\(\)|manterTomNasMusicas\(\));/, l.trim());
  }
  assert.equal(doTom.filter((l) => /mantemOTom\(\)/.test(l)).length, 4);
  // A opção mudada a meio vale já na que toca.
  assert.match(pc, /\}, \[velocidade, manterTom, velocidadeDaJam, ritmoSeguido, abortarPassagem\]\);/);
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
  assert.match(ler('src/screens/SearchScreen.tsx'), /\{ id: 'podcasts', rotulo: 'Podcasts' \}/);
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
  // Partilhar já dá (13/12): a mensagem leva o que falta para o amigo o tocar.
  assert.deepEqual(leitor.map((a) => a.id), ['sobre', 'partilhar']);
  assert.ok(leitor.some((a) => a.rotulo === 'About this episode'));
  const lista = menuDaFaixa(contexto({ onde: 'lista', episodio: true, canal: 'PowerfulJRE', sugestao: true }));
  assert.deepEqual(lista.map((a) => a.id), ['tocar-agora', 'tocar-a-seguir', 'por-na-fila', 'sobre', 'partilhar']);
  const pc = menuDaFaixa(contexto({ plataforma: 'pc', onde: 'barra', episodio: true }));
  assert.deepEqual(pc.map((a) => a.id), ['abrir-leitor', 'partilhar']);
  // Uma música continua igual.
  assert.ok(menuDaFaixa(contexto({})).some((a) => a.rotulo === 'About this song'));
  assert.ok(menuDaFaixa(contexto({})).some((a) => a.id === 'guardar'));
});
caso('o ecrã bloqueado de um episódio salta, e o leitor do PC diz quanto (13/12)', () => {
  assert.match(ler('src/lib/comandosDeFaixa.ts'), /if \(s\.current\?\.source === 'podcast'\) return \[false, false\];/);
  const casca = ler('src/desktop/casca.web.tsx');
  assert.match(casca, /<IconeDoSalto segundos=\{SALTO_ATRAS_S\} atras cor=\{cor\} \/>/);
  assert.match(casca, /<IconeDoSalto segundos=\{SALTO_A_FRENTE_S\} cor=\{cor\} \/>/);
  // Um botão que não faz nada não se mostra: um episódio não entra nas Liked Songs.
  assert.match(casca, /\{eEpisodio \? null : <IconButton\n\s+name=\{coracao\.mostrada/);
});
caso('no leitor do iPhone, um episódio tem Share e Notes em vez do coração e do Lyrics (14/12)', () => {
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.match(leitor, /const noEpisodio = faixaVista\?\.source === 'podcast';/);
  const titulo = leitor.slice(leitor.indexOf('const enviarDoTitulo = ('), leitor.indexOf('const veu = veuDoLeitor'));
  const [doEpisodio, daMusica] = titulo.split('const coracaoDoTitulo = noEpisodio ? null : (');
  assert.match(doEpisodio, /abrirFolhaDoLeitor\('partilhar'\)/);
  assert.doesNotMatch(doEpisodio, /heart|saveCurrentToLibrary/);
  assert.match(daMusica, /<CoracaoDoLeitor[\s\S]*saveCurrentToLibrary/);
  const letras = leitor.slice(leitor.indexOf("case 'letras': return noEpisodio ? ("), leitor.indexOf("case 'temporizador': return"));
  const [notas, letra] = letras.split(') : (');
  assert.match(notas, /abrirFolhaDoLeitor\('sobre'\)[\s\S]*>Notes</);
  assert.doesNotMatch(notas, /setShowLyrics/);
  assert.match(letra, /setShowLyrics\(!showLyrics\)/);
  // O mini leitor sem coração, e nem os dois toques na capa nem outro caminho tentam guardar:
  // a base só aceita músicas (upsert_catalog_tracks), e dava "Couldn't update library.".
  assert.match(leitor, /\{faixaDoLeitor\.source === 'podcast' \? null : \(\n\s+<NaCorDoTema>\{\(theme\) => \(\n\s+<CoracaoDoLeitor[\s\S]{0,120}aoAlternar=\{saveCurrentToLibrary\}/);
  assert.equal(leitor.match(/\{gosta \? <DuploToqueParaGostar aoGostar=\{aoGostar\} \/> : null\}/g)?.length, 2);
  assert.match(leitor, /const saveCurrentToLibrary = async \(\) => \{[\s\S]{0,420}if \(current\.source === 'podcast'\) return;\n\s+const wasSaved/);
});
caso('o número do −15/+15 do iPhone fica no centro do círculo, por baixo da ponta da seta (17/12)', () => {
  // O círculo do `refresh` está 38/512 abaixo do centro do desenho; centrado na caixa,
  // o número tocava na seta (o print do feedback de 17/12). Desde 20/12 há um desenho só
  // (`DesenhoDoSalto`), para os do episódio e para os ±15 s de uma música.
  const leitor = ler('src/components/PlayerRoot.tsx');
  const estilos = ler('src/components/PlayerRoot.estilos.tsx');
  assert.match(estilos, /const DESCIDA_DO_NUMERO_DO_SALTO = LADO_DO_SALTO \* \(38 \/ 512\) \+ 1;/);
  assert.equal(leitor.match(/<Ionicons name="refresh" size=\{LADO_DO_SALTO\}/g)?.length, 1);
  assert.match(leitor, /function DesenhoDoSalto\([\s\S]{0,300}<Ionicons name="refresh" size=\{LADO_DO_SALTO\}[\s\S]{0,200}<Text style=\{\[styles\.numeroDoSalto, \{ color: cor \}\]\}>\{segundos\}<\/Text>/);
  assert.equal(leitor.match(/<DesenhoDoSalto segundos=/g)?.length, 4);
  assert.match(estilos, /numeroDoSalto: \{[^}]*transform: \[\{ translateY: DESCIDA_DO_NUMERO_DO_SALTO \}\]/);
});
caso('os saltos são de 15 s para os dois lados, e as músicas têm-nos com a opção (20/12)', () => {
  // "I kinda miss the fast forward 15s and go back 15s" (um amigo do João, 20/12).
  assert.equal(SALTO_ATRAS_S, 15);
  assert.equal(SALTO_A_FRENTE_S, 15);
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.match(leitor, /\{showRewindButton && !eEpisodio \? \([\s\S]{0,400}saltarNaFaixa\(-SALTO_ATRAS_S\)[\s\S]{0,400}saltarNaFaixa\(SALTO_A_FRENTE_S\)/);
  const casca = ler('src/desktop/casca.web.tsx');
  assert.match(casca, /\{p\.showRewindButton && !eEpisodio && <IconButton name="play-back" label=\{`Back \$\{SALTO_ATRAS_S\} seconds`\} onPress=\{\(\) => saltarNaFaixa\(-SALTO_ATRAS_S\)\}/);
  assert.match(casca, /\{p\.showRewindButton && !eEpisodio && <IconButton name="play-forward" label=\{`Forward \$\{SALTO_A_FRENTE_S\} seconds`\} onPress=\{\(\) => saltarNaFaixa\(SALTO_A_FRENTE_S\)\}/);
  // O ecrã bloqueado: os mesmos ±15 s, e não os ±10 s do expo-video.
  assert.match(leitor, /useEffect\(\(\) => addSkipListener\(SALTO_A_FRENTE_S, saltarNaFaixa\), \[\]\);/);
  const modulo = ler('modules/duotone-remote-commands/ios/DuotoneRemoteCommandsModule.swift');
  assert.match(modulo, /if !takeover && saltoS > 0 \{ instalarSaltos\(center\) \}/);
  assert.match(modulo, /center\.skipForwardCommand\.removeTarget\(nil\)[\s\S]{0,400}preferredIntervals = \[NSNumber\(value: segundos\)\]/);
  const ponte = ler('modules/duotone-remote-commands/index.ts');
  // Um binário anterior não tem a função: nem se ouve o evento.
  assert.match(ponte, /if \(typeof native\?\.setSaltos !== 'function'\) return \(\) => \{\};/);
});
caso('a página do podcast no iPhone procura nos episódios, como a do PC (17/12)', () => {
  const pagina = ler('src/screens/PodcastScreen.tsx');
  assert.match(pagina, /const \{ filtro, setFiltro, termo, setTermo, lista, aFiltrar \} = useListaDeEpisodios\(episodios\);/);
  assert.match(pagina, /<Input icon="search" placeholder="Search episodes"[^>]*value=\{termo\}\s+onChangeText=\{setTermo\}/);
  // A procurar, o cabeçalho grande sai com o cartão do último, e o último volta às linhas.
  assert.match(pagina, /ListHeaderComponent=\{procurando \? cabecalhoDaPesquisa : cabecalho\}/);
  assert.match(pagina, /aFiltrar \|\| procurando \? lista : lista\.slice\(1\)/);
  // O Cancel limpa o que se escreveu; a troca desliza; um toque numa linha não fecha só o teclado.
  assert.match(pagina, /const fecharPesquisa = \(\) => \{[\s\S]{0,120}setTermo\(''\);[\s\S]{0,140}setProcurando\(false\);/);
  assert.match(pagina, /useSemSalto\(procurando \? 'pesquisa' :/);
  assert.match(pagina, /keyboardShouldPersistTaps="handled"/);
});
caso('enviar um episódio: diz EPISODE e não oferece ouvir junto, que na Jam não dá (14/12)', () => {
  for (const f of ['src/components/ShareFriendSheet.tsx', 'src/components/ShareFriendSheet.web.tsx']) {
    assert.match(ler(f), /\{item\?\.source === 'podcast' \? '(EPISODE|Episode)' : '(SONG|Song)'\}/, f);
    assert.match(ler(f), /const podeOuvirJuntos = itemType === 'track' && !!item\?\.sourceId && item\.source !== 'podcast' && item\.source !== 'local';/, f);
  }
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

console.log('\na página: as imagens, os filtros e os meses (13/12, a A)');
const O_FEED = 'https://feeds.example/slow';
const MZ = 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/aa/bb/mza_1.jpg/';
const ep = (guid: string, mais: Partial<Episodio> = {}): Episodio => ({
  id: idDoEpisodio(O_FEED, guid), podcastId: '7', titulo: guid, descricao: '', url: `https://a.example/${guid}.mp3`, tipo: 'audio/mpeg',
  publicado: Date.UTC(2026, 11, 5, 12), duracaoS: 3600, capa: 'https://img.example/3000.jpg', ...mais,
});
const A_13 = Date.UTC(2026, 11, 13, 12);
caso('a lista de imagens casa com o feed pelo guid, e só aceita as que têm vários tamanhos', () => {
  const r = lerImagensDosEpisodios({ results: [
    { wrapperType: 'track', kind: 'podcast', artworkUrl600: `${MZ}600x600bb.jpg` },
    { wrapperType: 'podcastEpisode', episodeGuid: 'a', artworkUrl160: `${MZ}160x160bb.jpg`, artworkUrl600: `${MZ}600x600bb.jpg` },
    { wrapperType: 'podcastEpisode', episodeGuid: 'b', artworkUrl160: `${MZ}160x160bb.jpg` },
    { wrapperType: 'podcastEpisode', episodeGuid: 'c', artworkUrl600: 'https://img.example/c.jpg' },
    { wrapperType: 'podcastEpisode', artworkUrl600: `${MZ}600x600bb.jpg` },
  ] }, O_FEED);
  assert.deepEqual(r, { [idDoEpisodio(O_FEED, 'a')]: `${MZ}600x600bb.jpg`, [idDoEpisodio(O_FEED, 'b')]: `${MZ}600x600bb.jpg` });
  assert.deepEqual(lerImagensDosEpisodios(null, O_FEED), {});
  assert.deepEqual(lerImagensDosEpisodios({ results: 'x' }, O_FEED), {});
});
caso('numa linha nunca vai a imagem original do feed (618 KB cada uma)', () => {
  assert.equal(capaNaLista(`${MZ}600x600bb.jpg`, 'https://img.example/p.jpg', 120), `${MZ}120x120bb.jpg`);
  assert.equal(capaNaLista('https://img.example/3000.jpg', `${MZ}600x600bb.jpg`, 120), `${MZ}120x120bb.jpg`);
  assert.equal(capaNaLista('https://img.example/3000.jpg', null, 120), null);
  assert.equal(capaComLado('https://img.example/3000.jpg', 120), 'https://img.example/3000.jpg');
});
caso('as imagens entram nos episódios certos; sem nada de novo, a lista é a mesma', () => {
  const lista = [ep('a'), ep('b')];
  const com = comImagens(lista, { [lista[0].id]: `${MZ}600x600bb.jpg` });
  assert.equal(com[0].capa, `${MZ}600x600bb.jpg`);
  assert.equal(com[1], lista[1]);
  assert.equal(comImagens(com, { [lista[0].id]: `${MZ}600x600bb.jpg` }), com);
});
caso('pede-se a lista uma vez, depois só com um episódio novo ou no dia seguinte', () => {
  const com = ep('a', { capa: `${MZ}600x600bb.jpg` });
  const DIA = 86_400_000;
  assert.equal(imagensAPedir([ep('b')], null, A_13), 200);
  assert.equal(imagensAPedir([com], null, A_13), 0);
  assert.equal(imagensAPedir([ep('b', { publicado: A_13 - 30 * DIA })], A_13 - 1000, A_13), 0);
  assert.equal(imagensAPedir([ep('b', { publicado: A_13 - 1000 }), com], A_13 - 60_000, A_13), 25);
  assert.equal(imagensAPedir([ep('b', { publicado: A_13 - 30 * DIA })], A_13 - 2 * DIA, A_13), 25);
  // Uma funda que a lista não tinha não se volta a pedir; os que passam dos 200 nunca lá estão.
  assert.equal(imagensAPedir([...Array(30).fill(com), ep('fundo', { publicado: A_13 - 99 * DIA })], A_13 - 9 * DIA, A_13), 0);
  assert.equal(imagensAPedir([...Array(200).fill(com), ep('velho')], A_13 - 9 * DIA, A_13), 0);
});
caso('os filtros: por ouvir (a meio incluídos) e a meio', () => {
  const [a, b, c] = [ep('a'), ep('b'), ep('c')];
  const pos = { [b.id]: { posicaoS: 1200, duracaoS: 3600, acabado: false }, [c.id]: { posicaoS: 3600, duracaoS: 3600, acabado: true } };
  const lista = [a, b, c];
  assert.equal(filtrarEpisodios(lista, 'todos', '  ', pos), lista);
  assert.deepEqual(filtrarEpisodios(lista, 'por-ouvir', '', pos), [a, b]);
  assert.deepEqual(filtrarEpisodios(lista, 'a-meio', '', pos), [b]);
});
caso('a pesquisa vê o título e as notas, sem acentos nem maiúsculas, dentro do filtro', () => {
  const [a, b] = [ep('a', { titulo: 'O Atlântico' }), ep('b', { titulo: 'Outro', descricao: 'Com a Inês, sobre o atlantico.' })];
  assert.deepEqual(filtrarEpisodios([a, b], 'todos', 'ATLANTICO', {}), [a, b]);
  assert.deepEqual(filtrarEpisodios([a, b], 'todos', 'inês', {}), [b]);
  assert.deepEqual(filtrarEpisodios([a, b], 'a-meio', 'atlantico', { [b.id]: { posicaoS: 900, duracaoS: 3600, acabado: false } }), [b]);
});
caso('o mês escreve-se onde muda, com o ano se for outro', () => {
  const em = (ano: number, mes: number) => ep(`${ano}-${mes}`, { publicado: new Date(ano, mes, 10).getTime() });
  assert.deepEqual(mesesDaLista([em(2026, 11), em(2026, 11), ep('x', { publicado: null }), em(2026, 10), em(2025, 11)], A_13),
    ['December', null, null, 'November', 'December 2025']);
});
caso('o botão diz o que faz, e a ligação é a da página do podcast', () => {
  const meio = estadoDoEpisodio(1200, 3600, false), novo = estadoDoEpisodio(0, 3600, false), fim = estadoDoEpisodio(3600, 3600, true);
  assert.deepEqual([acaoDoEpisodio(meio, false), acaoDoEpisodio(meio, true), acaoDoEpisodio(novo, false), acaoDoEpisodio(fim, false)], ['Resume', 'Pause', 'Play', 'Play']);
  assert.equal(ligacaoDoPodcast('360084272'), 'https://podcasts.apple.com/podcast/id360084272');
  assert.equal(ligacaoDoPodcast('../x'), null);
});
caso('o anel do que já se ouviu: meia volta de cada lado', () => {
  assert.deepEqual(rotacoesDoAnel(0), { direita: null, esquerda: null });
  assert.deepEqual(rotacoesDoAnel(0.25), { direita: -45, esquerda: null });
  assert.deepEqual(rotacoesDoAnel(0.5), { direita: 45, esquerda: null });
  assert.deepEqual(rotacoesDoAnel(0.75), { direita: 45, esquerda: 135 });
  assert.deepEqual(rotacoesDoAnel(1), { direita: 45, esquerda: 225 });
  assert.deepEqual(rotacoesDoAnel(NaN), { direita: null, esquerda: null });
});
caso('na Jam, tocar ou pôr na fila um episódio diz porque não dá', () => {
  const c: ContextoDoMenu = { plataforma: 'ios', onde: 'lista', semRede: false, tocaSemRede: false, guardada: null, podeDescarregar: false, download: 'nenhum' as any, temArtista: true, emJam: true, episodio: true };
  const menu = menuDaFaixa(c);
  for (const id of ['tocar-agora', 'tocar-a-seguir', 'por-na-fila']) assert.equal(menu.find((a) => a.id === id)?.indisponivel, "Podcasts can't play in a Jam", id);
  assert.equal(menuDaFaixa({ ...c, emJam: false }).find((a) => a.id === 'por-na-fila')?.indisponivel, null);
  assert.match(ler('src/state/ouvirJuntos.ts'), /if \(track\.source === 'podcast'\) \{ avisarInfo\("Podcasts can't play in a Jam\."\); return; \}/);
});
caso('um episódio na fila guarda onde ficou e retoma como os da página', () => {
  const estado = ler('src/state/podcasts.ts');
  assert.match(estado, /if \(s\.queue !== antes\.queue\) registarOsDaFila\(s\.queue\);/);
  assert.match(estado, /if \(trocou && s\.current\?\.source === 'podcast' && s\.isPlaying\) entrarPelaFila\(s\.current\);/);
});

if (falhas) { console.error(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo bem');
