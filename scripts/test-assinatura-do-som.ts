/**
 * "What's playing?" (7/12): a assinatura do som (src/lib/assinaturaDoSom.ts), o
 * pedido e a resposta do serviço, e como o iPhone ouve (o módulo do microfone, a
 * sessão de áudio, a folha e o botão da pesquisa).
 *
 * A 7/12 a assinatura de 12 s de uma música guardada no PC foi ao serviço uma vez e
 * voltou com a música certa. A impressão digital abaixo (`ASSINATURA_FIXA`) é a de
 * um som sintético com esse mesmo código: se mudar, o algoritmo mudou, e o serviço
 * pode deixar de reconhecer sem dar erro nenhum. Só se atualiza depois de voltar a
 * confirmar com uma música a sério.
 *
 * Correr: node --experimental-strip-types scripts/test-assinatura-do-som.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  Banda, bandaDe, codificarAssinatura, crc32, deBase64ParaSom, gerarAssinatura, lerResposta, paraBase64,
  pedidoDoReconhecimento, SEGUNDOS_A_GRAVAR, TAXA_HZ, uuidQualquer, type Assinatura,
} from '../src/lib/assinaturaDoSom.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e: any) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.message}`); }
}

/** Um som que muda: notas que trocam a cada 250 ms, com harmónicos e ruído de semente fixa. */
function somSintetico(segundos: number): Int16Array {
  const n = Math.floor(TAXA_HZ * segundos);
  const som = new Int16Array(n);
  let semente = 12345;
  const aleatorio = () => { semente = (semente * 1103515245 + 12345) & 0x7fffffff; return semente / 0x7fffffff; };
  const notas = [330, 392, 440, 523, 587, 659, 784, 880, 1046, 1318, 1568, 2093, 2637, 3136, 4186];
  for (let i = 0; i < n; i++) {
    const t = i / TAXA_HZ;
    const f = notas[Math.floor(t * 4) % notas.length];
    const g = notas[(Math.floor(t * 4) * 7 + 3) % notas.length];
    const v = 0.35 * Math.sin(2 * Math.PI * f * t) + 0.2 * Math.sin(2 * Math.PI * g * t) + 0.1 * Math.sin(4 * Math.PI * f * t) + 0.05 * (aleatorio() - 0.5);
    som[i] = Math.max(-32768, Math.min(32767, Math.round(v * 20000)));
  }
  return som;
}

/** Lê o binário de volta (o `decode_from_binary` do SongRec), para conferir o formato. */
function descodificar(bytes: Uint8Array): { amostrasMais: number; taxaId: number; picos: Map<number, { passo: number; magnitude: number; bin: number }[]> } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(v.getUint32(0, true), 0xcafe2580, 'magic1');
  assert.equal(v.getUint32(4, true), crc32(bytes, 8), 'crc32 do resto');
  assert.equal(v.getUint32(8, true), bytes.length - 48, 'tamanho sem cabeçalho');
  assert.equal(v.getUint32(12, true), 0x94119c00, 'magic2');
  assert.equal(v.getUint32(44, true), (15 << 19) + 0x40000, 'valor fixo');
  assert.equal(v.getUint32(48, true), 0x40000000);
  assert.equal(v.getUint32(52, true), bytes.length - 48);
  const picos = new Map<number, { passo: number; magnitude: number; bin: number }[]>();
  let o = 56;
  while (o < bytes.length) {
    const banda = v.getUint32(o, true) - 0x60030040;
    const tamanho = v.getUint32(o + 4, true);
    o += 8;
    const fim = o + tamanho;
    const lista: { passo: number; magnitude: number; bin: number }[] = [];
    let passo = 0;
    while (o < fim) {
      let d = bytes[o];
      if (d === 0xff) { passo = v.getUint32(o + 1, true); o += 5; d = bytes[o]; }
      passo += d;
      lista.push({ passo, magnitude: v.getUint16(o + 1, true), bin: v.getUint16(o + 3, true) });
      o += 5;
    }
    o = fim + ((4 - (tamanho % 4)) % 4);
    picos.set(banda, lista);
  }
  return { amostrasMais: v.getUint32(40, true), taxaId: v.getUint32(28, true) >>> 27, picos };
}

/** Fixada a 7/12 (ver o cabeçalho). */
const ASSINATURA_FIXA = 0xb116746a;

const som = somSintetico(SEGUNDOS_A_GRAVAR);
const assinatura = gerarAssinatura(som);
const binario = codificarAssinatura(assinatura);

console.log('\na assinatura');
caso('12 s dão picos nas quatro bandas, por ordem de passo', () => {
  assert.equal(assinatura.amostras, TAXA_HZ * SEGUNDOS_A_GRAVAR);
  assert.deepEqual([...assinatura.picos.keys()].sort(), [0, 1, 2, 3]);
  for (const lista of assinatura.picos.values()) {
    assert.ok(lista.length > 0);
    for (let i = 1; i < lista.length; i++) assert.ok(lista[i].passo >= lista[i - 1].passo, 'por ordem');
    for (const p of lista) {
      assert.ok(Number.isInteger(p.magnitude) && p.magnitude >= 0 && p.magnitude <= 65535);
      assert.ok(Number.isInteger(p.bin) && p.bin >= 640 && p.bin <= 65535);
    }
  }
});
caso('silêncio não dá picos', () => {
  const vazia = gerarAssinatura(new Int16Array(TAXA_HZ * 3));
  assert.equal([...vazia.picos.values()].reduce((n, l) => n + l.length, 0), 0);
});
caso('as bandas são as do formato (o `as i32` trunca)', () => {
  assert.equal(bandaDe(249.9), null);
  assert.equal(bandaDe(250), Banda.B250_520);
  assert.equal(bandaDe(519.99), Banda.B250_520);
  assert.equal(bandaDe(520), Banda.B520_1450);
  assert.equal(bandaDe(1450), Banda.B1450_3500);
  assert.equal(bandaDe(3500), Banda.B3500_5500);
  assert.equal(bandaDe(5500.9), Banda.B3500_5500);
  assert.equal(bandaDe(5501), null);
});
caso('o binário lê-se de volta igual (cabeçalho, CRC, saltos de 255 passos, alinhamento)', () => {
  const lido = descodificar(binario);
  assert.equal(lido.taxaId, 3, '16 kHz é o 3');
  assert.equal(lido.amostrasMais, assinatura.amostras + Math.trunc(TAXA_HZ * 0.24));
  assert.deepEqual([...lido.picos.keys()], [...assinatura.picos.keys()].sort((a, b) => a - b));
  for (const [banda, lista] of assinatura.picos) assert.deepEqual(lido.picos.get(banda), lista);
  assert.equal(binario.length % 4, 0);
});
caso('um salto de mais de 255 passos vai como 0xff e o passo inteiro', () => {
  const a: Assinatura = { taxaHz: TAXA_HZ, amostras: 1000, picos: new Map([[Banda.B520_1450, [{ passo: 3, magnitude: 7000, bin: 5000 }, { passo: 400, magnitude: 7100, bin: 5100 }]]]) };
  const b = codificarAssinatura(a);
  assert.deepEqual([...b.slice(64, 64 + 15)], [3, 0x58, 0x1b, 0x88, 0x13, 0xff, 0x90, 0x01, 0, 0, 0, 0xbc, 0x1b, 0xec, 0x13]);
  assert.deepEqual(descodificar(b).picos.get(Banda.B520_1450), a.picos.get(Banda.B520_1450));
});
caso('a impressão digital do som sintético não mudou', () => {
  const atual = crc32(binario);
  if (ASSINATURA_FIXA === 0) throw new Error(`por fixar: 0x${atual.toString(16).padStart(8, '0')}`);
  assert.equal(atual, ASSINATURA_FIXA, 'o algoritmo mudou: confirmar com uma música a sério antes de atualizar');
});
caso('o CRC é o IEEE de sempre', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

console.log('\no som que vem do módulo');
caso('base64 de inteiros de 16 bits little-endian, ida e volta', () => {
  const amostras = Int16Array.from([0, 1, -1, 32767, -32768, 1234, -4321]);
  const bytes = new Uint8Array(amostras.buffer.slice(0));
  assert.deepEqual([...deBase64ParaSom(paraBase64(bytes))], [...amostras]);
  assert.equal(paraBase64(new TextEncoder().encode('Man')), 'TWFu');
  assert.equal(paraBase64(new TextEncoder().encode('Ma')), 'TWE=');
  assert.equal(paraBase64(new TextEncoder().encode('M')), 'TQ==');
});

console.log('\no pedido e a resposta');
caso('o pedido leva a assinatura e um sítio fixo (nunca onde a pessoa está)', () => {
  const { url, corpo } = pedidoDoReconhecimento(assinatura, 1_765_000_000_000, 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE');
  assert.ok(url.startsWith('https://amp.shazam.com/discovery/v5/en/US/android/-/tag/AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee?'));
  const j = JSON.parse(corpo);
  assert.deepEqual(j.geolocation, { altitude: 300, latitude: 45, longitude: 2 });
  assert.equal(j.timezone, 'Europe/Paris');
  assert.equal(j.signature.samplems, SEGUNDOS_A_GRAVAR * 1000);
  assert.equal(j.signature.timestamp, 1_765_000_000_000 >>> 0);
  assert.equal(j.signature.uri, `data:audio/vnd.shazam.sig;base64,${paraBase64(binario)}`);
});
caso('a resposta: título, artista e capa; sem correspondência, nada', () => {
  assert.deepEqual(lerResposta({ matches: [{ id: '1' }], track: { title: ' how u feel? ', subtitle: 'Destroy Lonely', images: { coverart: 'https://x/a.jpg', coverarthq: 'https://x/b.jpg' } } }),
    { titulo: 'how u feel?', artista: 'Destroy Lonely', capa: 'https://x/b.jpg' });
  assert.deepEqual(lerResposta({ matches: [{}], track: { title: 'T', subtitle: 'A', images: { coverart: 'http://inseguro' } } }), { titulo: 'T', artista: 'A', capa: null });
  for (const r of [null, {}, { matches: [] }, { matches: [], track: { title: 'T' } }, { matches: [{}] }, { matches: [{}], track: { title: '' } }]) {
    assert.equal(lerResposta(r), null);
  }
});
caso('os UUID são v4', () => {
  assert.match(uuidQualquer(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

console.log('\no iPhone');
caso('o módulo é opcional e o botão só aparece com ele e com rede', () => {
  assert.match(ler('modules/duotone-escuta/index.ts'), /requireOptionalNativeModule<Nativo>\('DuotoneEscuta'\)/);
  assert.match(ler('src/state/reconhecerMusica.ts'), /return haEscuta\(\) && !useConnectivity\.getState\(\)\.offline;/);
  // Desde 20/12 o ouvido vive dentro do campo da pesquisa, enquanto não se escreve.
  assert.match(ler('src/screens/SearchScreen.tsx'), /right=\{!query && podeReconhecer\(\) \? \(/);
  assert.match(ler('app.json'), /"NSMicrophoneUsageDescription": "Duotone listens for a few seconds to find the song playing around you\."/);
  // O crash de 8/12: o "microphonePermission": false do expo-image-picker APAGAVA esta chave
  // do Info.plist no prebuild, e o iOS mata a app que pede o microfone sem ela. Nenhum
  // plugin a pode tirar; o do expo-image-picker escreve a mesma frase.
  assert.doesNotMatch(ler('app.json'), /"(?:microphonePermission|recordAudioAndroid|NSMicrophoneUsageDescription)":\s*false/);
  assert.match(ler('app.json'), /"microphonePermission": "Duotone listens for a few seconds to find the song playing around you\."/);
  const escuta = ler('modules/duotone-escuta/ios/DuotoneEscutaModule.swift');
  assert.equal(escuta.match(/guard temDescricaoDoMicrofone\(\) else/g)?.length, 2, 'pedir e ouvir recusam sem a frase, em vez de rebentar');
});
caso('a sessão de áudio volta à de antes, e os auscultadores Bluetooth não passam a microfone', () => {
  const swift = ler('modules/duotone-escuta/ios/DuotoneEscutaModule.swift');
  assert.match(swift, /anterior = \(sessao\.category, sessao\.mode, sessao\.categoryOptions\)/);
  assert.match(swift, /try\? sessao\.setCategory\(anterior\.0, mode: anterior\.1, options: anterior\.2\)/);
  assert.match(swift, /setCategory\(\.playAndRecord, mode: \.default, options: \[\.defaultToSpeaker, \.allowBluetoothA2DP, \.mixWithOthers\]\)/,
    'sem o .allowBluetooth (HFP), que punha a música em som de chamada');
  assert.match(swift, /sampleRate: 16000, channels: 1/);
  // Responde sempre uma vez: cheia, prazo, cancelada ou falhou.
  assert.match(swift, /if jaEstava \{ return \}/);
});
caso('a música do Duotone pausa para ouvir e volta ao fechar (fora de uma Jam)', () => {
  const estado = ler('src/state/reconhecerMusica.ts');
  assert.match(estado, /if \(p\.isPlaying && !useOuvirJuntos\.getState\(\)\.sessao\) \{\n\s+retomarAoFechar = true;/);
  assert.match(estado, /const retomar = retomarAoFechar && !tocouOutra;/);
  // A música encontrada no catálogo pelo resolvedor com confiança das prateleiras.
  assert.match(estado, /procurarNoYouTube\(\{ titulo: musica\.titulo, artista: musica\.artista, duracaoS: null \}\)/);
});
caso('a interface não nomeia o serviço, e tem o francês', () => {
  const folha = ler('src/components/FolhaDoReconhecimento.tsx');
  for (const [, frase] of folha.matchAll(/(?:label|titulo)="([^"]+)"|>([^<>{}\n]+)</g)) {
    if (frase) assert.doesNotMatch(frase, /shazam|youtube/i, frase);
  }
  assert.doesNotMatch(folha.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, ''), /Shazam|YouTube/);
  const fr = ler('src/i18n/fr.ts');
  for (const chave of ["What's playing?", 'Listening…', 'Hold your phone near the music.', "This exact song isn't in Duotone yet.", 'No match',
    "Couldn't listen", "Try again closer to the music, or when it's louder.", 'Microphone is off',
    'Allow Duotone to use the microphone to find songs around you.', 'Open Settings', 'Find the song playing around you']) {
    assert.ok(fr.includes(`"${chave}":`), `falta em fr.ts: ${chave}`);
  }
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam`); process.exit(1); }
console.log('\nAssinatura do som: todos os casos passaram.');
