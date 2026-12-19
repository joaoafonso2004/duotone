// A presenca do Discord, em Node puro.
import assert from 'node:assert/strict';
import {
  LOGO_DA_DUOTONE, PAUSA_ATE_SAIR_MS, presencaDaFaixa, presencaMudou, segredoDiscordDaSessao, sessaoDoSegredoDiscord,
} from '../src/lib/presencaDoDiscord.ts';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { mudancaDeJam } = require('../electron/discord.cjs');
import type { Track } from '../src/types.ts';

const f = (extra: Partial<Track> = {}): Track => ({
  source: 'youtube', sourceId: 'abc123', title: 'Poster boy', artist: '2hollis',
  album: null, artworkUrl: 'https://i.ytimg.com/vi/abc123/mqdefault.jpg',
  durationSeconds: 180, ...extra,
});
const titulo = (t: Track) => t.title;
const artista = (t: Track) => t.artist ?? 'Unknown artist';
const aTocar = { aTocar: true, posicaoMs: 30_000, duracaoMs: 180_000, agora: 1_000_000 };
const sessao = '123e4567-e89b-42d3-a456-426614174000';

let falhas = 0;
function verificar(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}

verificar('sem faixa nao ha presenca -- e isso e uma resposta', () => {
  assert.equal(presencaDaFaixa(null, aTocar, titulo, artista), null);
});

verificar('o essencial: tipo "a ouvir", titulo e artista', () => {
  const p = presencaDaFaixa(f(), aTocar, titulo, artista)!;
  assert.equal(p.type, 2);
  assert.equal(p.details, 'Poster boy');
  assert.equal(p.state, '2hollis');
});

verificar('a capa entra pelo URL, sem carregar nada no portal, e o simbolo no canto', () => {
  const p = presencaDaFaixa(f(), aTocar, titulo, artista)!;
  assert.equal(p.assets?.large_image, 'https://i.ytimg.com/vi/abc123/mqdefault.jpg');
  // 8/12: sem logo, o Discord mostrava um "?".
  assert.equal(p.assets?.small_image, LOGO_DA_DUOTONE);
  assert.match(LOGO_DA_DUOTONE, /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/duotone\/main\/assets\/icon\.png$/);
});

verificar('capa http ou gigante nao entra, para nao deitar a presenca abaixo: fica o simbolo', () => {
  for (const artworkUrl of ['http://inseguro/x.jpg', 'https://x/' + 'a'.repeat(320)]) {
    const assets = presencaDaFaixa(f({ artworkUrl }), aTocar, titulo, artista)!.assets;
    assert.deepEqual(assets, { large_image: LOGO_DA_DUOTONE, large_text: 'Duotone' });
  }
});

verificar('a tocar leva barra; em pausa NAO leva', () => {
  const tocando = presencaDaFaixa(f(), aTocar, titulo, artista)!;
  assert.equal(tocando.timestamps?.start, 970, 'o inicio vai para o Discord em segundos Unix');
  assert.equal(tocando.timestamps?.end, 1_150, 'o fim vai para o Discord em segundos Unix');
  const parado = presencaDaFaixa(f(), { ...aTocar, aTocar: false }, titulo, artista)!;
  assert.equal(parado.timestamps, undefined, 'uma barra a andar com a musica parada e mentira');
});

verificar('Date.now nao pode virar uma data absurda no Discord', () => {
  const agoraRealista = Date.UTC(2026, 8, 10, 16, 0, 0);
  const p = presencaDaFaixa(f(), { ...aTocar, agora: agoraRealista }, titulo, artista)!;
  assert.ok((p.timestamps?.start ?? Infinity) < 10_000_000_000, 'timestamp tem de estar em segundos, nao ms');
});

verificar('sem duracao conhecida tambem nao ha barra', () => {
  const p = presencaDaFaixa(f(), { ...aTocar, duracaoMs: null }, titulo, artista)!;
  assert.equal(p.timestamps, undefined);
});

verificar('fora de um Jam nao ha botao nenhum, nem link para o YouTube', () => {
  // 27/9, Joao: so o "juntar-se" de um Jam, e esse e o nativo do Discord.
  const p = presencaDaFaixa(f(), aTocar, titulo, artista)!;
  assert.equal(p.buttons, undefined);
  assert.equal(p.secrets, undefined, 'e sem Jam nao ha juntar-se');
  assert.ok(!JSON.stringify(p).includes('youtube.com/watch'), 'nenhum link para o video');
});

verificar('um Jam publica party e segredo para o botao nativo Juntar-se', () => {
  const p = presencaDaFaixa(f(), aTocar, titulo, artista, { sessao, membros: 3 })!;
  assert.equal(p.type, 0, 'o Discord so cria convites para uma actividade jogavel');
  assert.deepEqual(p.party, { id: sessao, size: [3, 8] });
  assert.deepEqual(p.secrets, { join: `duotone-jam:${sessao}` });
  assert.equal(p.instance, true);
});

verificar('num Jam nao ha botao: o Discord recusa segredo e botoes juntos (5005)', () => {
  // Confirmado ao vivo a 10/9/2026: com os dois, o Discord responde
  // "secrets cannot currently be sent with buttons" e nao mostra NADA.
  const p = presencaDaFaixa(f(), aTocar, titulo, artista, { sessao, membros: 2 })!;
  assert.ok(p.secrets, 'o segredo e a razao de ser do Jam');
  assert.equal(p.buttons, undefined, 'com segredo, o botao deita a actividade inteira abaixo');
});

verificar('abrir um Jam a meio da faixa justifica reenviar', () => {
  const sozinho = presencaDaFaixa(f(), aTocar, titulo, artista);
  const emJam = presencaDaFaixa(f(), aTocar, titulo, artista, { sessao, membros: 1 });
  assert.equal(presencaMudou(sozinho, emJam), true, 'senao o Juntar-se so aparecia na faixa seguinte');
  assert.equal(presencaMudou(emJam, sozinho), true, 'e fechar o Jam tem de o tirar do perfil');
});

verificar('alguem entrar no Jam justifica reenviar, para o tamanho da sala', () => {
  const um = presencaDaFaixa(f(), aTocar, titulo, artista, { sessao, membros: 1 });
  const dois = presencaDaFaixa(f(), aTocar, titulo, artista, { sessao, membros: 2 });
  assert.equal(presencaMudou(um, dois), true);
  assert.equal(presencaMudou(dois, presencaDaFaixa(f(), aTocar, titulo, artista, { sessao, membros: 2 })), false);
});

verificar('entrar e sair de um Jam ultrapassa imediatamente o atraso do Discord', () => {
  const normal = presencaDaFaixa(f(), aTocar, titulo, artista);
  const jam = presencaDaFaixa(f(), aTocar, titulo, artista, { sessao, membros: 1 });
  assert.equal(mudancaDeJam(normal, jam), true, 'o Join não pode esperar 15 segundos');
  assert.equal(mudancaDeJam(jam, normal), true, 'o botão também sai já ao fechar o Jam');
  assert.equal(mudancaDeJam(normal, presencaDaFaixa(f(), aTocar, titulo, artista)), false);
  assert.equal(mudancaDeJam(jam, presencaDaFaixa(f(), aTocar, titulo, artista, { sessao, membros: 2 })), false,
    'alterar só o tamanho da sala continua sujeito ao limitador');
});

verificar('o segredo de Join e reversivel mas so aceita UUIDs da Duotone', () => {
  const segredo = segredoDiscordDaSessao(sessao)!;
  assert.equal(sessaoDoSegredoDiscord(segredo), sessao);
  assert.equal(segredoDiscordDaSessao('nao-e-uma-sessao'), null);
  assert.equal(sessaoDoSegredoDiscord('outra-app:' + sessao), null);
});

verificar('"Unknown artist" nao se mostra a ninguem', () => {
  const p = presencaDaFaixa(f({ artist: null }), aTocar, titulo, artista)!;
  assert.equal(p.state, undefined);
});

verificar('um titulo curto demais recusa a presenca em vez de a partir', () => {
  // O Discord exige dois caracteres no `details` e recusa a presenca inteira
  // se nao os tiver.
  assert.equal(presencaDaFaixa(f({ title: '7' }), aTocar, titulo, artista), null);
});

verificar('um titulo enorme e cortado a 128', () => {
  const p = presencaDaFaixa(f({ title: 'x'.repeat(400) }), aTocar, titulo, artista)!;
  assert.equal(p.details.length, 128);
});

verificar('a posicao sozinha NAO justifica reenviar', () => {
  const a = presencaDaFaixa(f(), aTocar, titulo, artista);
  // Um segundo depois, com a barra a andar: o fim e o mesmo.
  const b = presencaDaFaixa(f(), { ...aTocar, posicaoMs: 31_000, agora: 1_001_000 }, titulo, artista);
  assert.equal(presencaMudou(a, b), false, 'a barra anda sozinha do lado do Discord');
});

verificar('mudar de faixa justifica reenviar', () => {
  const a = presencaDaFaixa(f(), aTocar, titulo, artista);
  const b = presencaDaFaixa(f({ title: 'Outra', sourceId: 'zzz' }), aTocar, titulo, artista);
  assert.equal(presencaMudou(a, b), true);
});

verificar('passar a pausa justifica reenviar, para a barra desaparecer', () => {
  const a = presencaDaFaixa(f(), aTocar, titulo, artista);
  const b = presencaDaFaixa(f(), { ...aTocar, aTocar: false }, titulo, artista);
  assert.equal(presencaMudou(a, b), true);
});

// 19/12, o João: o perfil do zyn dizia "a ouvir" ha uma hora uma musica que ja nao tocava.
verificar('em pausa o cartao fica um minuto e depois sai; a musica carregada sem tocar nao aparece', () => {
  const pausa = (ha: number) => presencaDaFaixa(f(), { ...aTocar, aTocar: false, pausadaDesde: aTocar.agora - ha }, titulo, artista);
  assert.ok(pausa(5_000), 'uma pausa curta (ou a troca de faixa) nao tira o cartao');
  assert.equal(pausa(PAUSA_ATE_SAIR_MS), null);
  assert.equal(pausa(3_600_000), null);
  assert.equal(presencaDaFaixa(f(), { ...aTocar, aTocar: false, pausadaDesde: 0 }, titulo, artista), null);
  // A tocar, a pausa de antes nao conta.
  assert.ok(presencaDaFaixa(f(), { ...aTocar, pausadaDesde: 0 }, titulo, artista)?.timestamps);
  assert.equal(PAUSA_ATE_SAIR_MS, 60_000);
});

verificar('o hook volta a publicar no prazo da pausa, e comeca parado se nada toca', () => {
  const hook = require('node:fs').readFileSync('src/hooks/usePresencaDoDiscord.ts', 'utf8').replace(/\r\n/g, '\n');
  assert.match(hook, /let pausadaDesde: number \| null = usePlayer\.getState\(\)\.isPlaying \? null : 0;/);
  assert.match(hook, /if \(falta > 0\) prazo = setTimeout\(publicar, falta \+ 50\);/);
  assert.match(hook, /agora: Date\.now\(\),\n\s+pausadaDesde,/);
  assert.match(hook, /if \(prazo\) clearTimeout\(prazo\);\n\s+pararPlayer\(\);/);
});

verificar('parar a musica justifica limpar', () => {
  assert.equal(presencaMudou(presencaDaFaixa(f(), aTocar, titulo, artista), null), true);
  assert.equal(presencaMudou(null, null), false);
});

console.log(falhas === 0 ? '\n  Todos os casos passaram.\n' : `\n  ${falhas} falha(s).\n`);
process.exit(falhas === 0 ? 0 : 1);
