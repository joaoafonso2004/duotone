import {
  candidatosPlausiveis,
  chaveDeCatalogo,
  eFotoVazia,
  donoDaMusica, fotoDoCatalogo, fotoSemProvas,
  repartir,
  type ArtistaDoCatalogo,
} from '../src/lib/catalogo.ts';

let mau = 0;
const check = (rotulo: string, ok: boolean, extra = '') => {
  if (!ok) mau++;
  console.log(`  ${ok ? 'ok   ' : 'FALHA'} ${rotulo}${extra ? '  -> ' + extra : ''}`);
};
const eq = (rotulo: string, veio: unknown, esperado: unknown) =>
  check(rotulo, veio === esperado, veio === esperado ? '' : `esperado "${esperado}", veio "${veio}"`);

const a = (id: number, nome: string, fas: number): ArtistaDoCatalogo => ({ id, nome, fas });

console.log('\na chave com que se casa um nome a um artista do catalogo');
// O caso real que obrigou a esta chave existir: procurar "Xutos e Pontapes" e
// o catalogo ter "Xutos & Pontapes". Com uma chave estrita nao casavam.
eq('o & e o e sao a mesma coisa',
  chaveDeCatalogo('Xutos & Pontapés'), chaveDeCatalogo('Xutos e Pontapes'));
eq('o "and" tambem', chaveDeCatalogo('Simon and Garfunkel'), chaveDeCatalogo('Simon & Garfunkel'));
eq('o "the" inicial nao conta', chaveDeCatalogo('The Weeknd'), chaveDeCatalogo('Weeknd'));
eq('maiusculas nao contam', chaveDeCatalogo('JUICE WRLD'), chaveDeCatalogo('Juice Wrld'));
eq('acentos nao contam',
  chaveDeCatalogo('Amália Rodrigues'), chaveDeCatalogo('Amalia Rodrigues'));
eq('o $ e um s', chaveDeCatalogo('A$AP Rocky'), chaveDeCatalogo('ASAP Rocky'));
eq('a virgula nao parte o nome',
  chaveDeCatalogo('Tyler, The Creator'), 'tyler creator');
// E o que NAO pode fundir-se: dois artistas diferentes ficam diferentes.
check('artistas diferentes continuam diferentes',
  chaveDeCatalogo('Lil Peep') !== chaveDeCatalogo('Lil Pump'));
check('um nome que so tem ligacoes nao fica vazio', chaveDeCatalogo('The The') !== '');
eq('nome vazio da chave vazia', chaveDeCatalogo('   '), '');

console.log('\nqual dos homonimos e o artista');
// Real: procurar "Radiohead" no Deezer devolve PRIMEIRO um homonimo de 502
// fas, e so depois os Radiohead com quatro milhoes. A ordem do catalogo nao
// serve; a audiencia serve.
const radio = candidatosPlausiveis('Radiohead', [
  a(1, 'Radiohead', 502),
  a(2, 'Radiohead', 4082648),
  a(3, 'DJ Radiohead', 63),
]);
eq('escolhe o de mais audiencia entre os que casam', radio[0]?.id, 2);
check('quem nao casa pelo nome nao entra', !radio.some((x) => x.id === 3));
eq('e devolve os dois, por ordem', radio.length, 2);

// Real: os Xutos verdadeiros (70 mil fas) so casam se o & e o e forem iguais.
const xutos = candidatosPlausiveis('Xutos e Pontapes', [
  a(1, 'Xutos & Pontapés', 70291),
  a(2, 'Xutos E Pontapes', 1732),
  a(3, 'Tim (Xutos e Pontapés)', 58),
  a(4, 'Xutos & Pontapés, Orquestra Filarmónica Portuguesa', 8),
]);
eq('a banda verdadeira vem a frente do homonimo', xutos[0]?.id, 1);
eq('e as participacoes ficam de fora', xutos.length, 2);

eq('sem candidatos nao rebenta', candidatosPlausiveis('Seja Quem For', []).length, 0);
eq('procurar por nada nao casa com nada',
  candidatosPlausiveis('', [a(1, 'Qualquer', 10)]).length, 0);
check('nenhum casa -> nenhum sai',
  candidatosPlausiveis('Juice WRLD', [a(1, 'Lil Peep', 999999)]).length === 0);

console.log('\ncomo se repartem os lugares da prateleira');
const soma = (a: number[]) => a.reduce((x, y) => x + y, 0);
// O pedido dele: "se eu tenho ouvido mais juice wrld deve aparecer mais
// juice wrld ... mas mantendo um pouco de tudo". Antes cada artista de
// partida contribuia o mesmo, e uma prateleira de doze era seis de cada.
const doze = repartir([9, 3], 12);
eq('reparte 12 entre 9 e 3 na proporcao', doze.join(), '9,3');
eq('e nao perde nem inventa lugares', soma(doze), 12);
check('quem ele ouve mais leva mais', doze[0] > doze[1], doze.join());

// A outra metade da frase. Sem minimo, o de peso 1 num universo de 100
// levava zero e um lado inteiro do gosto desaparecia da prateleira.
const esmagado = repartir([100, 1], 12);
check('quem ele ouve pouco leva sempre pelo menos um', esmagado[1] >= 1, esmagado.join());
eq('e o total continua certo', soma(esmagado), 12);

// Menos lugares do que artistas: um a cada, pela ordem do peso.
const apertado = repartir([5, 3, 1], 2);
eq('com menos lugares que artistas nao se corta ninguem para dar dois a outro',
  apertado.join(), '1,1,0');
eq('total certo mesmo apertado', soma(apertado), 2);

eq('um artista so leva tudo', repartir([7], 12).join(), '12');
eq('sem artistas nao rebenta', repartir([], 12).length, 0);
eq('sem lugares da tudo a zero', repartir([5, 5], 0).join(), '0,0');
// Pesos todos a zero nao podem partir a conta.
eq('sem pesos reparte por igual', repartir([0, 0, 0], 9).join(), '3,3,3');
// Os minimos podem pedir mais do que ha: a conta tem de fechar na mesma.
const muitos = repartir([10, 1, 1, 1, 1], 6);
eq('com muitos artistas e poucos lugares o total fecha', soma(muitos), 6);
check('e ninguem fica a zero quando ha lugares para todos',
  muitos.every((x) => x >= 1), muitos.join());

// A foto do artista (27/9): só um homónimo exato, o de mais fãs, e nunca a imagem vazia.
const VAZIA = 'https://e-cdns-images.dzcdn.net/images/artist//1000x1000-000000-80-0-0.jpg';
const COM = (id: string) => `https://e-cdns-images.dzcdn.net/images/artist/${id}/1000x1000-000000-80-0-0.jpg`;
check('a imagem vazia do catálogo não conta como foto', eFotoVazia(VAZIA) && eFotoVazia(null) && eFotoVazia(''));
check('uma imagem a sério conta', !eFotoVazia(COM('abc123')));
check('o hash de um ficheiro vazio também é a silhueta por defeito (30/9)', eFotoVazia(COM('d41d8cd98f00b204e9800998ecf8427e')));
// Sem músicas que provem quem é (14/12): um nome sem dúvidas é forte, o único com o
// nome é fraco, e vários sem um que se imponha não dão foto nenhuma.
const ARTISTA = (id: number, name: string, nb_fan: number, foto: string) => ({ id, name, nb_fan, picture_xl: foto });
eq('um nome sem dúvidas: a foto dele, forte',
  JSON.stringify(fotoSemProvas([ARTISTA(1, 'KoЯn', 2600000, COM('banda')), ARTISTA(2, 'Korn', 108, COM('duo'))], 'KoRn')),
  JSON.stringify({ url: COM('banda'), forte: true, id: 1 }));
eq('o único com este nome: a dele, fraca',
  JSON.stringify(fotoSemProvas([ARTISTA(3, 'nate sib', 5000, COM('nate'))], 'Nate Sib')),
  JSON.stringify({ url: COM('nate'), forte: false, id: 3 }));
eq('dois homónimos sem um que se imponha: nenhuma (era aqui que entrava a cara de outro)',
  fotoSemProvas([ARTISTA(4, 'Ghost', 1000000, COM('a')), ARTISTA(5, 'Ghost', 20000, COM('b'))], 'Ghost').url, null);
eq('um nome só parecido não serve',
  fotoSemProvas([ARTISTA(6, 'Nate Sibley Band', 90000, COM('outro'))], 'nate sib').url, null);
eq('o artista sem foto não vai buscar a de outro',
  fotoSemProvas([{ id: 7, name: 'Nate Sib', nb_fan: 9_000_000, picture_xl: VAZIA, picture_big: VAZIA }, ARTISTA(8, 'Nate Sib', 10, COM('b'))], 'Nate Sib').url, null);
eq('sem resultados, sem foto', fotoSemProvas([], '2hollis').url, null);
eq('a foto de um artista: a maior que não seja a silhueta',
  fotoDoCatalogo({ picture_xl: VAZIA, picture_big: COM('big') }), COM('big'));

// Quem é, pela música: o dono da faixa com o título e o mesmo nome.
const FAIXAS = [
  { title: 'Freak On a Leash (Remastered)', artist: ARTISTA(1327, 'KoЯn', 2600000, COM('banda')) },
  { title: 'Devil In A New Dress', artist: ARTISTA(230, 'Kanye West', 9000000, COM('kanye')) },
];
eq('o "KoRn" das músicas é a "KoЯn" do catálogo', donoDaMusica(FAIXAS, 'KoRn', 'Freak On a Leash')?.id, 1327);
eq('a música de outro nome não prova nada (o "Release" com o Kanye)', donoDaMusica(FAIXAS, 'Release', 'Devil In A New Dress'), null);
eq('outra música do mesmo nome também não', donoDaMusica(FAIXAS, 'KoRn', 'Blind'), null);

// As letras de outro alfabeto num nome latino são enfeite; um nome todo noutro alfabeto não.
eq('o Я de "KoЯn" é um R', chaveDeCatalogo('KoЯn'), 'korn');
eq('o Λ de "ΛVICII" é um A', chaveDeCatalogo('ΛVICII'), 'avicii');
eq('o Ø de "MØ" é um O', chaveDeCatalogo('MØ'), 'mo');
eq('"JAŸ-Z" é "JAY-Z"', chaveDeCatalogo('JAŸ-Z'), chaveDeCatalogo('JAY-Z'));
eq('"Кино" fica com as letras dele', chaveDeCatalogo('Кино'), 'кино');
eq('"米津玄師" também (era vazio, e casava com todos os outros nomes vazios)', chaveDeCatalogo('米津玄師'), '米津玄師');
check('dois nomes japoneses diferentes já não são o mesmo', chaveDeCatalogo('米津玄師') !== chaveDeCatalogo('宇多田ヒカル'));

console.log(mau === 0 ? '\n  Todos os casos passaram.\n' : `\n  ${mau} caso(s) a falhar.\n`);
process.exit(mau === 0 ? 0 : 1);
