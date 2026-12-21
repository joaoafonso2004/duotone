import assert from 'node:assert/strict';
import {
  achadoServe, aceitar, artistaDeVerdade, artistasCompativeis, escolher, mesmaVersao, titulosCasam, duracoesCasam, normalizar, versoesDoTitulo,
} from '../src/lib/catalogoDaFaixa.ts';
import { chaveDeArtista } from '../src/lib/artistName.ts';

const mesmaChave = (a: string, b: string) => !!chaveDeArtista(a) && chaveDeArtista(a) === chaveDeArtista(b);

// --- normalizar e casar títulos ---
assert.equal(normalizar('Hymn For The Weekend (Official Video)'), 'hymn for the weekend');
assert.equal(titulosCasam('BENZO [Official Audio]', 'BENZO'), true);
assert.equal(titulosCasam('Spiral', 'Spiral'), true);
// Curto de mais para se aceitar por conter: `Go` está dentro de milhares.
assert.equal(titulosCasam('Go', 'Go Crazy'), false);
assert.equal(titulosCasam('', 'Qualquer'), false);

// --- durações ---
assert.equal(duracoesCasam(212, 214), true, 'dois segundos ainda é a mesma gravação');
assert.equal(duracoesCasam(212, 230), false);
assert.equal(duracoesCasam(null, 212), false, 'sem duração não decide');
assert.equal(duracoesCasam(212, 0), false);

// --- o caminho seguro: o artista bate certo ---
const carti = { titulo: '@ MEH', artista: 'Playboi Carti', artistaFiavel: true, duracaoSegundos: 148 };
assert.equal(aceitar(carti, { titulo: '@ MEH', artista: 'Playboi Carti', duracao: 148 }, mesmaChave), 'artista');
// Artista diferente e sem duração: recusa.
assert.equal(aceitar(carti, { titulo: '@ MEH', artista: 'Outro Qualquer', duracao: null }, mesmaChave), null);

// --- A ARMADILHA MEDIDA: título genérico apanha a música mais famosa ---
// `Blac Youngsta · So What` dava `P!nk · So What` numa busca só por título.
const soWhat = { titulo: 'So What', artista: 'Blac Youngsta', artistaFiavel: false, duracaoSegundos: 180 };
assert.equal(aceitar(soWhat, { titulo: 'So What', artista: 'P!nk', duracao: 275 }, mesmaChave), null,
  'durações diferentes travam o título genérico');
// A mesma faixa, com a duração a bater: aí sim.
assert.equal(aceitar(soWhat, { titulo: 'So What', artista: 'Blac Youngsta', duracao: 181 }, mesmaChave), 'duracao');

// Sem artista de confiança, o título tem de ser EXACTO: conter não chega.
const semArtista = { titulo: 'Devil In A New Dress', artista: 'Release', artistaFiavel: false, duracaoSegundos: 232 };
assert.equal(aceitar(semArtista, { titulo: 'Devil In A New Dress', artista: 'Kanye West', duracao: 233 }, mesmaChave), 'duracao');
assert.equal(aceitar(semArtista, { titulo: 'Devil In A New Dress (Live)', artista: 'Kanye West', duracao: 999 }, mesmaChave), null);

// Sem duração nossa não há segunda prova, e o artista não é de confiança.
const semNada = { titulo: 'Broke Boys', artista: 'lowkeypatch', artistaFiavel: false, duracaoSegundos: null };
assert.equal(aceitar(semNada, { titulo: 'Broke Boys', artista: 'Drake', duracao: 200 }, mesmaChave), null,
  'sem prova nenhuma fica com o que já tinha');

// --- um artista que se sabe não se troca pela duração (21/12) ---
// O caso real: "Duplex" do canal "Isak - Topic" mostrava "Yung Wizze" na barra do PC,
// que tem uma música com o mesmo nome e quase a mesma duração.
const duplex = { titulo: 'Duplex', artista: 'Isak', artistaFiavel: false, artistaOficial: true, duracaoSegundos: 150 };
assert.equal(aceitar(duplex, { titulo: 'Duplex', artista: 'Yung Wizze', duracao: 151 }, mesmaChave), null,
  'o canal do próprio artista não perde o nome');
assert.equal(aceitar(duplex, { titulo: 'Duplex', artista: 'Isak', duracao: 151 }, mesmaChave), 'artista');
assert.equal(aceitar(duplex, { titulo: 'Duplex', artista: 'Isak & Yung Wizze', duracao: 151 }, mesmaChave), 'duracao',
  'o mesmo artista com um convidado ainda serve');
assert.equal(aceitar({ ...carti, titulo: 'Sky' }, { titulo: 'Sky', artista: 'Outro Qualquer', duracao: 148 }, mesmaChave), null,
  'um artista de confiança também não se troca pela duração');
assert.equal(aceitar({ ...duplex, artistaOficial: false }, { titulo: 'Duplex', artista: 'Yung Wizze', duracao: 151 }, mesmaChave), 'duracao',
  'sem artista sabido, a duração continua a salvar (o canal de quem fez upload)');
assert.equal(artistasCompativeis('Isak', 'Yung Wizze', mesmaChave), false);
assert.equal(artistasCompativeis('Isak', 'ISAK', mesmaChave), true);
assert.equal(artistasCompativeis('Isak', 'Isaksen', mesmaChave), false, 'por palavras inteiras');

// --- escolher percorre e devolve a prova ---
const escolhido = escolher(carti, [
  { titulo: 'Outra Coisa', artista: 'Playboi Carti', duracao: 148 },
  { titulo: '@ MEH', artista: 'Playboi Carti', duracao: 148 },
], mesmaChave);
assert.equal(escolhido?.candidato.artista, 'Playboi Carti');
assert.equal(escolhido?.prova, 'artista');
assert.equal(escolher(carti, [], mesmaChave), null);

// --- outra versão não é a mesma faixa (1/11) ---
// O caso real: a original "Fuera Del Planeta" (Eloy) virou o remix no Now Playing do PC,
// com "Remix" a fazer de artista. O título normalizado era igual e a duração batia.
const fuera = { titulo: 'Fuera Del Planeta', artista: 'Eloy', artistaFiavel: false, duracaoSegundos: 224 };
assert.equal(aceitar(fuera, { titulo: 'Fuera Del Planeta (Remix)', artista: 'Remix', duracao: 224 }, mesmaChave), null,
  'um remix não entra no lugar da original');
assert.equal(aceitar(fuera, { titulo: 'Fuera Del Planeta (Remix)', artista: 'Eloy', duracao: 224 }, mesmaChave), null,
  'nem com o artista certo');
assert.equal(aceitar(fuera, { titulo: 'Fuera Del Planeta', artista: 'Eloy', duracao: 225 }, mesmaChave), 'duracao');
// Ao contrário também: a versão que temos não vira a original.
assert.equal(aceitar({ ...fuera, titulo: 'Fuera Del Planeta (Remix)' }, { titulo: 'Fuera Del Planeta', artista: 'Eloy', duracao: 224 }, mesmaChave), null);
assert.equal(aceitar({ ...fuera, titulo: 'Fuera Del Planeta (Remix)' }, { titulo: 'Fuera Del Planeta (Remix)', artista: 'Eloy', duracao: 224 }, mesmaChave), 'duracao',
  'o remix que temos aceita o mesmo remix');
assert.deepEqual([...versoesDoTitulo('Song (Slowed + Reverb)')].sort(), ['reverb', 'slowed']);
assert.deepEqual([...versoesDoTitulo('Canção (Ao Vivo)')], ['live']);
assert.deepEqual([...versoesDoTitulo('Sped Up Version')], ['sped up']);
assert.equal(mesmaVersao('Live Your Life', 'Live Your Life'), true, 'uma palavra do nome nos dois lados não separa nada');
assert.equal(mesmaVersao('Song (Acoustic)', 'Song'), false);
assert.equal(mesmaVersao('Remixed', 'Remixed'), true);
assert.equal(versoesDoTitulo('Remixed').size, 0, 'por palavra inteira');
// Um artista que é uma etiqueta não é ninguém.
assert.equal(artistaDeVerdade('Remix'), false);
assert.equal(artistaDeVerdade('Various Artists'), false);
assert.equal(artistaDeVerdade('Eloy'), true);
assert.equal(aceitar(fuera, { titulo: 'Fuera Del Planeta', artista: 'Various Artists', duracao: 224 }, mesmaChave), null);
// O que já está guardado (na tabela partilhada) passa pela mesma regra ao mostrar-se.
assert.equal(achadoServe('Fuera Del Planeta', { titulo: 'Fuera Del Planeta (Remix)', artista: 'Remix' }), false);
assert.equal(achadoServe('Fuera Del Planeta', { titulo: 'Fuera del Planeta', artista: 'Eloy' }), true);
assert.equal(achadoServe('Fuera Del Planeta', {}), true, 'sem título nem artista não há nada a recusar');

console.log('Catálogo da faixa: título, duração, a recusa dos títulos genéricos e das outras versões passaram.');
