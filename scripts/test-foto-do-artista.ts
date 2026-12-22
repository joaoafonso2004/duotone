// A foto de origem de um artista sem foto, e a que se escolhe (22/12, lib/fotoDoArtista.ts).
import assert from 'node:assert/strict';
import { ATE_FOTOS, imagensDosVideos, imagemDoVideo, juntarFotos, lerFotosEscolhidas, videoDaImagem, type VideoAchado } from '../src/lib/fotoDoArtista.ts';

const v = (id: string, titulo: string, canal: string, visualizacoes = ''): VideoAchado => ({ id, titulo, canal, visualizacoes });
// O Isak, tal como a pesquisa o deu a 22/12.
const isak = [
  v('tH4b1QLMsCA', 'ISAK x ZIGARRO x ARMANDO TELES x bapcat - CHEATING', 'bapcat', '254,944 views'),
  v('ZZRu7w7PxkE', 'Sergio Tacchini', 'Isak - Topic', '262,119 views'),
  v('Zk64ow_NVyw', 'Calipo De Cerveja', 'Isak - Topic', '373,700 views'),
  v('C7ArWGHQJHI', 'ISAK, ZIGARRO & ARMANDO TELES - BAR DA PRAIA', 'Lyrics da Tuga', '4,202 views'),
  v('-M114woAfqw', 'ISAK x ZIGARRO x ARMANDO TELES | bapcave sessions #24', 'bapcat', '175,960 views'),
];
const r = imagensDosVideos(isak, 'Isak', ['Sergio Tacchini', 'Calipo De Cerveja', 'Bar Da Praia']);
assert.equal(r.origem, 'tH4b1QLMsCA', 'o videoclipe, e não a sessão com letreiro nem o vídeo com a letra');
assert.deepEqual([...r.sugestoes].sort(), ['-M114woAfqw', 'C7ArWGHQJHI', 'tH4b1QLMsCA'].sort(), 'as três, e nenhuma capa');

// Só pelo nome é uma sugestão, mas nunca a de origem (outro com o mesmo nome).
const outro = imagensDosVideos([v('aaaaaaaaaaa', 'Isak - Ayahuasca (Official Video)', 'Isak', '9,000,000 views')], 'Isak', ['Bar Da Praia']);
assert.deepEqual(outro, { sugestoes: ['aaaaaaaaaaa'], origem: null });
// Um vídeo de outra pessoa nem aparece; e só capas e letras, nenhuma de origem.
assert.deepEqual(imagensDosVideos([v('bbbbbbbbbbb', 'Isak Danielson - Broken', 'Isak Danielson')], 'Isak', ['Broken']).sugestoes, []);
assert.equal(imagensDosVideos([v('ccccccccccc', 'Isak - Bar Da Praia (Lyrics)', 'Letras')], 'Isak', ['Bar Da Praia']).origem, null);
assert.deepEqual(imagensDosVideos(isak, '', []), { sugestoes: [], origem: null });

assert.equal(videoDaImagem(imagemDoVideo('tH4b1QLMsCA')), 'tH4b1QLMsCA');
assert.equal(videoDaImagem('https://i.ytimg.com/vi/tH4b1QLMsCA/hqdefault.jpg'), null, 'a 4:3 tem barras');

// O que vem da conta lê-se sem confiar nele.
const dono = '0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f';
const lidas = lerFotosEscolhidas({
  isak: { imagem: 'tH4b1QLMsCA', x: 0.4, y: -3, z: 99, em: 5 }, dave: { imagem: `${dono}/${dono}.jpg`, em: 6 }, tirada: { imagem: null, em: 7 },
  mau: { imagem: 'https://mau.example/x.jpg', em: 8 }, semData: { imagem: 'tH4b1QLMsCA' }, nada: null,
});
assert.deepEqual(Object.keys(lidas), ['isak', 'dave', 'tirada']);
assert.deepEqual(lidas.isak, { imagem: 'tH4b1QLMsCA', x: 0.4, y: 0, z: 3, em: 5 });
assert.deepEqual(lerFotosEscolhidas([1]), {});

// Dois aparelhos: por artista, a última escolha, por qualquer ordem; e o que se tirou não volta.
const f = (imagem: string | null, em: number) => ({ imagem, x: 0.5, y: 0.5, z: 1, em });
const pc = { isak: f('tH4b1QLMsCA', 10), dave: f('aaaaaaaaaaa', 30) }, tel = { isak: f(null, 20), dave: f('bbbbbbbbbbb', 5) };
assert.deepEqual(juntarFotos(pc, tel), juntarFotos(tel, pc));
assert.equal(juntarFotos(pc, tel).isak!.imagem, null);
assert.equal(juntarFotos(pc, tel).dave!.imagem, 'aaaaaaaaaaa');
const muitas = Object.fromEntries(Array.from({ length: ATE_FOTOS + 20 }, (_, i) => [`a${i}`, f(null, i)]));
assert.equal(Object.keys(juntarFotos(muitas, {})).length, ATE_FOTOS);
assert.ok(!juntarFotos(muitas, {}).a0, 'saem as mais antigas');
console.log('Foto do artista: o videoclipe de origem, nunca uma capa nem um homónimo; e a escolhida ganha nos dois aparelhos.');
