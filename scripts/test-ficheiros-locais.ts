/**
 * "Your files" (24/12): as regras puras dos ficheiros da pessoa, a capa que é um nome na
 * base, e o que liga as duas plataformas. Não fala com o servidor nem com o Telegram.
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-ficheiros-locais.ts
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as F from '../src/lib/ficheirosLocais.ts';
import * as C from '../src/lib/capaLocal.ts';

const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const caso = (nome: string, fn: () => void) => { fn(); console.log(`  ok - ${nome}`); };
const f = (id: string, mais: Partial<F.FicheiroLocal> = {}): F.FicheiroLocal => ({
  id, sha256: id, titulo: `T ${id}`, artista: 'Zé', album: null, duracaoS: 10, bytes: 5, extensao: 'mp3',
  temCapa: false, criadoEm: 1, enviado: true, ...mais });
const s = (mais: Partial<F.SituacaoDosFicheiros> = {}): F.SituacaoDosFicheiros => ({ noDisco: {}, aEnviar: null, falhados: {}, aBaixar: {}, ...mais });

caso('o endereço do servidor, os formatos e os tetos são os mesmos no iPhone e no PC', () => {
  const rust = ler('desktop/src/ficheiros.rs');
  assert.equal(/pub const SERVIDOR: &str = "([^"]*)";/.exec(rust)?.[1], F.SERVIDOR_DOS_FICHEIROS);
  assert.match(F.SERVIDOR_DOS_FICHEIROS, /^(https:\/\/[\w.-]+)?$/, 'https e sem barra no fim');
  assert.deepEqual([.../EXTENSOES: \[&str; 7\] = \[([^\]]*)\]/.exec(rust)![1].matchAll(/"(\w+)"/g)].map((m) => m[1]), [...F.EXTENSOES]);
  assert.equal(Number(/MAXIMO_DE_BYTES: u64 = ([\d_]+)/.exec(rust)![1].replace(/_/g, '')), F.MAXIMO_DE_BYTES);
  assert.equal(Number(/MAXIMO_DA_CAPA: u64 = ([\d_]+)/.exec(rust)![1].replace(/_/g, '')), F.MAXIMO_DA_CAPA);
});
caso('sem servidor a aba não aparece', () => {
  assert.match(ler('src/lib/fichasDaBiblioteca.ts'), /SERVIDOR_DOS_FICHEIROS/);
});
caso('o id é o da base: 11 letras do base64url do sha256 da conta e do ficheiro', () => {
  for (const x of ['a', 'b', 'conta:abc']) {
    const d = createHash('sha256').update(x).digest();
    assert.equal(F.idDoFicheiro(new Uint8Array(d)), d.toString('base64url').slice(0, 11));
  }
});
caso('o que entra e o que não entra', () => {
  assert.equal(F.recusar('a.MP3', 10, true), null);
  assert.equal(F.recusar('a.ogg', 10, true), 'so-no-pc');
  assert.equal(F.recusar('a.ogg', 10, false), null);
  assert.equal(F.recusar('a.txt', 10, false), 'audio');
  assert.equal(F.recusar('a.flac', F.MAXIMO_DE_BYTES + 1, false), 'grande');
  assert.equal(F.recusar('a.flac', F.MAXIMO_DE_BYTES, false), null);
  assert.equal(F.recusar('a.wav', 0, false), 'vazio');
});
caso('o título de um ficheiro sem etiquetas', () => {
  assert.equal(F.tituloDoNome('C:\\x\\01 - Minha_música.mp3'), 'Minha música');
  assert.equal(F.tituloDoNome('99.mp3'), '99');
  assert.equal(F.tituloDoNome('1999 remix.mp3'), '1999 remix');
});
caso('o aviso depois de importar, inteiro e traduzido aos pedaços', () => {
  assert.deepEqual(F.avisoDaImportacao(3, []), { texto: '3 songs added.', mal: false });
  assert.deepEqual(F.avisoDaImportacao(1, ['grande', 'audio'], 1), { texto: "1 song added. One was already here. 2 weren't: one is over 20 MB, one isn't a supported audio file.", mal: true });
  assert.equal(F.avisoDaImportacao(0, []).texto, 'No songs added.');
  const pedacos: string[] = [];
  F.avisoDaImportacao(2, ['alac'], 2, (t) => { pedacos.push(t); return t; });
  assert.equal(pedacos.length, 4);
});
caso('o estado de cada música', () => {
  assert.equal(F.estadoDoFicheiro(f('a'), s()), 'nuvem');
  assert.equal(F.estadoDoFicheiro(f('a'), s({ aBaixar: { a: 0 } })), 'baixar');
  assert.equal(F.estadoDoFicheiro(f('a'), s({ noDisco: { a: 1 } })), 'aqui');
  assert.equal(F.estadoDoFicheiro(f('a', { daqui: true }), s({ noDisco: { a: 1 } })), 'ok');
  const novo = f('a', { enviado: false, daqui: true });
  assert.equal(F.estadoDoFicheiro(novo, s({ noDisco: { a: 1 } })), 'espera');
  assert.equal(F.estadoDoFicheiro(novo, s({ noDisco: { a: 1 }, aEnviar: 'a' })), 'enviar');
  assert.equal(F.estadoDoFicheiro(novo, s({ noDisco: { a: 1 }, falhados: { a: 1 } })), 'falhou');
});
caso('a fila de envio: a mais antiga primeiro, e uma que falhou não trava as outras', () => {
  const l = [f('c', { enviado: false, criadoEm: 3 }), f('b', { enviado: false, criadoEm: 2 }), f('a', { enviado: false, criadoEm: 1 })];
  const noDisco = { a: 1, b: 1, c: 1 };
  assert.equal(F.proximaAEnviar(l, s({ noDisco }))?.id, 'a');
  assert.equal(F.proximaAEnviar(l, s({ noDisco, falhados: { a: 1 } }))?.id, 'b');
  assert.equal(F.porEnviar(l, s({ noDisco, falhados: { a: 1 } })), 2);
  assert.equal(F.proximaAEnviar([f('a', { enviado: false, porRegistar: true })], s({ noDisco })), null);
});
caso('a que ainda sobe do outro aparelho não aparece aqui', () => {
  assert.deepEqual(F.visiveis([f('a', { enviado: false }), f('b')], {}).map((x) => x.id), ['b']);
});
caso('a lista da base manda: apagada lá, sai daqui; por registar, fica', () => {
  const r = F.juntarListas([f('a', { criadoEm: 5 })], [f('a', { daqui: true }), f('b'), f('c', { porRegistar: true, criadoEm: 9 })]);
  assert.deepEqual(r.lista.map((x) => x.id), ['c', 'a']);
  assert.equal(r.lista[1].daqui, true);
  assert.deepEqual(r.sairam, ['b']);
});
caso('quanto se espera antes de tentar outra vez', () => {
  assert.equal(F.esperaDoEnvio(9, 429, 12), 12_000);
  assert.equal(F.esperaDoEnvio(1, 413, null), null);
  assert.equal(F.esperaDoEnvio(1, 500, null), 4_000);
  assert.equal(F.esperaDoEnvio(1, 0, null), 4_000);
  assert.equal(F.esperaDoEnvio(4, 0, null), null);
});
caso('procurar sem acentos, em título, artista e álbum', () => {
  assert.equal(F.procurarNosFicheiros([f('a', { titulo: 'Canção', album: 'Verão' }), f('b')], 'cancao verao').length, 1);
});
caso('a capa é um nome no iPhone e na base, e um endereço no PC', () => {
  const id = 'abcdefghi_-', nome = C.nomeDaCapa(id), g = globalThis as any;
  assert.equal(C.capaDaqui(nome), nome);
  g.window = { duotoneDesktop: {} };
  assert.equal(C.capaDaqui(nome), `/ficheiros/capa/${id}`);
  assert.equal(C.capaParaABase(C.capaDaqui(nome)), nome);
  delete g.window;
  assert.equal(C.capaParaDesenhar(nome), null, 'sem a imagem no disco não se desenha um endereço que não existe');
  C.registarCapasLocais((x) => `file:///d/${x}.jpg`);
  assert.equal(C.capaParaDesenhar(nome), `file:///d/${id}.jpg`);
  assert.equal(C.capaParaDesenhar('https://x/y.jpg'), 'https://x/y.jpg');
  assert.deepEqual(C.propsComCapa({ a: 1, source: { uri: nome } }), { a: 1, source: { uri: `file:///d/${id}.jpg` } });
  const outras = { source: { uri: 'https://x/y.jpg' } };
  assert.equal(C.propsComCapa(outras), outras, 'as outras imagens não pagam nada');
});
caso('um ficheiro da pessoa nunca vai ao YouTube', () => {
  const ios = ler('src/components/YouTubePlayerView.tsx');
  assert.match(ios, /const irParaOEmbed = \([^)]*\) => \{\n    if \(track\.source === 'local'\) \{ largarOFicheiro\(\); return; \}/);
  assert.match(ios, /if \(track\.source === 'local'\) \{ largarOFicheiro\(\); return; \}\n\s*\n?/);
  assert.ok(ios.indexOf('await garantirNoDisco(id)') < ios.indexOf('// MODO OFFLINE / CACHE RÁPIDO:'));
});
caso('o iPhone aceita uma capa do telemóvel no ecrã bloqueado e nas cores', () => {
  const swift = ler('modules/duotone-remote-commands/ios/DuotoneRemoteCommandsModule.swift');
  assert.equal((swift.match(/respondeu\(resposta\)/g) ?? []).length, 3);
  assert.equal((swift.match(/statusCode == 200/g) ?? []).length, 1, 'só dentro do respondeu()');
});
caso('a sessão que o outro aparelho lê leva a capa pelo nome', () => {
  assert.match(ler('src/api/playerSessions.ts'), /track: comCapa\(snapshot\.track, capaParaABase\)/);
});
console.log('test-ficheiros-locais: tudo certo');
