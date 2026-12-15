/**
 * O vídeo da story do ano aos bocados (15/12): src/lib/juntarBocados.ts.
 *
 * Correr: node --experimental-strip-types scripts/test-juntar-bocados.ts
 */
import assert from 'node:assert/strict';
import { criarJuntador } from '../src/lib/juntarBocados.ts';

const ficheiros: { nome: string; partes: string[] }[] = [];
const partilhados: string[] = [];
const juntar = criarJuntador({
  abrir(nome) {
    const f = { nome, partes: [] as string[] };
    ficheiros.push(f);
    return { acrescentar: (b) => { f.partes.push(b); }, uri: `file:///cache/${nome}` };
  },
  partilhar: async (uri) => { partilhados.push(uri); },
});
const nome = 'your-2026-on-duotone.mp4';
const b64 = Buffer.from('um vídeo que não é vídeo nenhum, só para contar os bocados').toString('base64');
const bocados = [b64.slice(0, 16), b64.slice(16, 32), b64.slice(32)];

// pela ordem: junta e partilha no último
for (let i = 0; i < bocados.length; i++) await juntar({ id: 'a', i, n: bocados.length, dados: bocados[i], nome });
assert.equal(ficheiros.length, 1);
assert.equal(Buffer.from(ficheiros[0]!.partes.join(''), 'base64').toString(), 'um vídeo que não é vídeo nenhum, só para contar os bocados');
assert.deepEqual(partilhados, [`file:///cache/${nome}`]);

// fora de ordem: um erro, e os seguintes do mesmo vídeo calam-se (um aviso só)
await juntar({ id: 'b', i: 0, n: 3, dados: bocados[0], nome });
await assert.rejects(juntar({ id: 'b', i: 2, n: 3, dados: bocados[2], nome }));
await juntar({ id: 'b', i: 1, n: 3, dados: bocados[1], nome });
assert.equal(partilhados.length, 1, 'o vídeo estragado não se partilha');

// lixo: não é base64, ou não tem um tamanho múltiplo de 4
await assert.rejects(juntar({ id: 'c', i: 0, n: 1, dados: '<script>', nome }));
await assert.rejects(juntar({ id: 'd', i: 0, n: 1, dados: 'abc', nome }));
await assert.rejects(juntar({ id: 1, i: 0, n: 1, dados: 'abcd', nome }));

// um vídeo novo depois de um estragado começa do zero
await juntar({ id: 'e', i: 0, n: 1, dados: b64.slice(0, 16), nome });
assert.equal(partilhados.length, 2);

console.log('juntar bocados: ok');
