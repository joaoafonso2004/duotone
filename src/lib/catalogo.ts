/**
 * Ligar um nome escrito num título a um artista REAL de um catálogo de música,
 * e ordenar o que o catálogo devolve pelo gosto de quem está a ouvir.
 *
 * **O problema que isto resolve.** As recomendações encheram-se de música
 * bhojpuri vinda de um canal chamado "999 Music". O `999` anda colado ao Juice
 * WRLD nos títulos, o extractor tomou-o por nome de artista, a afinidade usou-o
 * como alvo de pesquisa, e o YouTube devolveu o catálogo inteiro desse canal.
 * Um alvo mau não dá uma recomendação má: dá doze.
 *
 * **A tentativa que se deitou fora.** A primeira correção foi uma lista de
 * palavras suspeitas — "music", "records", "tv" — e um teste ao número de
 * dígitos do nome. Isso é adivinhar pelos caracteres: rejeita o "Rap Nation"
 * mas deixa passar o próximo nome de canal que não leve nenhuma das palavras,
 * e um dia rejeita um artista a sério por ele ter "TV" no nome.
 *
 * **O que se faz em vez disso.** Pergunta-se a um catálogo de música se aquele
 * nome é um artista. E não se pergunta "existe?" — o "999 Music" até existe lá,
 * com zero fãs. Pergunta-se **quem se parece com ele**, que é a pergunta cuja
 * resposta separa mesmo as duas coisas:
 *
 * ```
 *   999 Music, 999 Hz Music, Rap Nation, NoCopyrightSounds,
 *   Lyrics, Various Artists, Vevo, Chill Vibes ......  0 semelhantes
 *   Juice WRLD, Dillaz, Amália Rodrigues, Slow J,
 *   Sam The Kid, Capitão Fausto, Xutos & Pontapés ...  20 semelhantes
 * ```
 *
 * Medido, não suposto (ver o cabeçalho de `api/catalogo.ts`). Um agregador não
 * tem vizinhança no grafo de co-escuta porque ninguém o ouve *ao lado* de nada:
 * é um sítio onde se despeja música, não um artista de quem se gosta. A defesa
 * deixa de ser uma lista de palavras e passa a ser uma propriedade do sinal.
 *
 * Lógica pura, sem rede — testável em Node puro (`scripts/test-catalogo.ts`).
 */

/** Um artista tal como o catálogo o conhece. */
export type ArtistaDoCatalogo = {
  id: number;
  nome: string;
  /** Quantas pessoas o seguem. Serve para desempatar homónimos, não para julgar. */
  fas: number;
};

/**
 * A chave por que se compara um nome escrito num título com um nome de catálogo.
 *
 * É mais tolerante do que a `chaveDeArtista` de propósito, e só para ESTA
 * comparação: aqui os dois lados referem-se à mesma pessoa e estão escritos por
 * fontes diferentes. O caso que obrigou a isto foi real — procurar
 * "Xutos e Pontapes" e o catálogo ter "Xutos & Pontapés": com uma chave estrita
 * não casavam, e a resolução caía num homónimo de 1732 fãs em vez da banda de
 * 70 mil. As palavras de ligação (`&`, `e`, `and`) e o `the` inicial caem, por
 * serem exactamente onde as duas grafias divergem.
 */
export function chaveDeCatalogo(nome: string): string {
  let base = (nome ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');
  // As letras de outro alfabeto no meio de um nome latino são enfeite (14/12): o
  // catálogo escreve "KoЯn", e a chave deitava o Я fora ("ko n"). A banda deixava
  // de casar com "KoRn", e a foto era a de um duo de 108 fãs chamado "Korn". Um
  // nome todo noutro alfabeto ("Кино", "米津玄師") fica como está. Antes das
  // minúsculas: o Ν grego parece um N, e o ν um v.
  if (/[A-Za-z]/.test(base)) base = base.replace(/[\u0370-\u03ff\u0400-\u04ff]/g, (l) => SOSIAS[l] ?? l);
  base = base
    .toLowerCase()
    .replace(/\$/g, 's')
    .replace(/[øæœßłđðþı]/g, (l) => LATINAS[l] ?? l)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  if (!base) return '';
  const palavras = base.split(' ').filter((p) => p && !LIGACOES.has(p));
  // Um nome que SÓ tem ligações ("The", "and") não fica vazio: nesse caso o
  // nome original é o que há, e apagá-lo faria casar tudo com tudo.
  return palavras.length > 0 ? palavras.join(' ') : base;
}

/** Palavras onde as duas grafias do mesmo nome costumam divergir. */
const LIGACOES = new Set(['e', 'and', 'the', 'y']);

/** Letras latinas que o NFKD não parte ("MØ", "Måneskin" já parte). */
const LATINAS: Record<string, string> = {
  ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i',
};

/**
 * As letras cirílicas e gregas que se usam como latinas num nome estilizado, pela
 * forma (o Я é um R ao contrário, o И um N, o Λ e o Δ um A).
 */
const SOSIAS: Record<string, string> = {
  А: 'A', В: 'B', Д: 'A', Е: 'E', Ё: 'E', З: '3', И: 'N', Й: 'N', К: 'K', Л: 'N', М: 'M', Н: 'H', О: 'O',
  П: 'N', Р: 'P', С: 'C', Т: 'T', У: 'Y', Ф: 'O', Х: 'X', Ш: 'W', Ь: 'B', Я: 'R', І: 'I', Ј: 'J', Ѕ: 'S',
  а: 'a', в: 'b', д: 'a', е: 'e', ё: 'e', и: 'n', й: 'n', к: 'k', м: 'm', н: 'h', о: 'o', п: 'n', р: 'p',
  с: 'c', т: 't', у: 'y', х: 'x', ш: 'w', ь: 'b', я: 'r', і: 'i', ј: 'j', ѕ: 's',
  Α: 'A', Β: 'B', Δ: 'A', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Λ: 'A', Μ: 'M', Ν: 'N', Ο: 'O', Π: 'N',
  Ρ: 'P', Σ: 'E', Τ: 'T', Υ: 'Y', Φ: 'O', Χ: 'X', Ω: 'W',
  α: 'a', β: 'b', γ: 'y', ε: 'e', η: 'n', ι: 'i', κ: 'k', μ: 'u', ν: 'v', ο: 'o', π: 'n', ρ: 'p',
  σ: 'o', ς: 'c', τ: 't', υ: 'u', φ: 'o', χ: 'x', ω: 'w',
};

/**
 * Os candidatos que podem ser o artista procurado, do mais provável ao menos.
 *
 * Não devolve um só: devolve uma ORDEM, e quem chama vai descendo até um deles
 * ter vizinhança. É essa a diferença entre perguntar "existe com este nome?" —
 * que o "999 Music" passa — e "é um artista?".
 *
 * A ordenação do próprio catálogo não serve para nada: procurar "Radiohead"
 * devolve em primeiro um homónimo de 502 fãs e só depois os Radiohead com
 * quatro milhões. Ordena-se por audiência, entre os que casam pelo nome.
 */
export function candidatosPlausiveis(
  procurado: string,
  candidatos: readonly ArtistaDoCatalogo[],
): ArtistaDoCatalogo[] {
  const alvo = chaveDeCatalogo(procurado);
  if (!alvo) return [];
  return candidatos
    .filter((c) => chaveDeCatalogo(c.nome) === alvo)
    .sort((a, b) => b.fas - a.fas);
}

/**
 * Quantas músicas da biblioteca se usam, no máximo, para provar QUEM é um
 * artista. Cada uma é uma pesquisa ao catálogo (em cache 30 dias); para-se na
 * primeira que prove.
 */
export const PROVAS_POR_ARTISTA = 4;

/**
 * Uma faixa do catálogo é a música da biblioteca que se usou como prova?
 *
 * Contém, e não igual: o catálogo escreve "NOSTYLIST" e a biblioteca pode ter
 * "NOSTYLIST (sped up)" já limpo para "NOSTYLIST", ou o contrário. Títulos de
 * menos de três letras só contam iguais -- "Sky" dentro de "Skyfall" seria uma
 * prova de nada.
 */
export function tituloProva(tituloDoCatalogo: string, prova: string): boolean {
  const a = chaveDeCatalogo(tituloDoCatalogo).replace(/ /g, '');
  const b = chaveDeCatalogo(prova).replace(/ /g, '');
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length < 3 || b.length < 3) return false;
  return a.includes(b) || b.includes(a);
}

/**
 * Qual dos homónimos é o artista que esta pessoa ouve: o que tem, no catálogo,
 * uma das músicas que ela guardou dele.
 *
 * **O nome não chega, e a audiência também não.** Escolher o homónimo com mais
 * fãs fazia do rapper "Cold" a banda de nu-metal Cold (Staind, Seether), do
 * canal "Ryan" um grupo de rock argentino e do canal "Timeless" um pop alemão
 * -- e o Smart Shuffle ia buscar os semelhantes DESSES (medido no Deezer a
 * 25/9). Os artistas a sério passam todos: a música deles está lá.
 *
 * `donos` são os ids de artista das faixas do catálogo que casaram com as
 * provas. Devolve os candidatos provados, por audiência; vazio quando nenhum o
 * é -- e aí o nome não serve de âncora.
 */
export function candidatosProvados(
  candidatos: readonly ArtistaDoCatalogo[],
  donos: ReadonlySet<number>,
): ArtistaDoCatalogo[] {
  return candidatos.filter((c) => donos.has(c.id));
}

/**
 * Sem prova nenhuma, um nome só serve se for inequívoco: um artista enorme e
 * os homónimos dele com nada. É o caso de quem só tem LEAKS de um artista
 * (músicas que o catálogo não tem, e que por isso não provam nada): "Juice
 * WRLD" tem 2,5 milhões de fãs e o homónimo 22. O rapper "Cold" (a banda tem
 * 27 mil) e o canal "Ryan" (3 mil) não passam. `candidatos` vem por audiência.
 */
export function candidatoInequivoco(
  candidatos: readonly ArtistaDoCatalogo[],
): ArtistaDoCatalogo | null {
  const [primeiro, segundo] = candidatos;
  if (!primeiro || primeiro.fas < FAS_DE_UM_NOME_INEQUIVOCO) return null;
  if (segundo && primeiro.fas < segundo.fas * VANTAGEM_DE_UM_NOME_INEQUIVOCO) return null;
  return primeiro;
}
export const FAS_DE_UM_NOME_INEQUIVOCO = 100_000;
export const VANTAGEM_DE_UM_NOME_INEQUIVOCO = 1000;

/**
 * Os semelhantes que o catálogo deu, reordenados pelo gosto de quem ouve.
 *
 * O catálogo sabe quem se parece com quem **em geral**; a biblioteca da pessoa
 * sabe do que ela gosta **em particular**. Nenhum dos dois chega sozinho: só o
 * catálogo dava a mesma lista a toda a gente, e só a biblioteca nunca saía dela
 * — que era o defeito de origem. Aqui o catálogo propõe e a afinidade escolhe.
 *
 * **Recebe uma lista POR ARTISTA de partida, e não uma só.** Isto foi um defeito
 * apanhado a correr a coisa de ponta a ponta: partindo de "Juice WRLD" e de
 * "Dillaz", as doze sugestões saíram todas do lado do Juice WRLD e nenhuma do
 * rap português. A razão não era musical — era que as duas listas vinham
 * coladas numa só, e quem estava na segunda metade herdava uma posição pior só
 * por ter sido acrescentado depois. Contando a posição DENTRO da lista de onde
 * veio, o primeiro semelhante do Dillaz compete com o primeiro do Juice WRLD.
 *
 * As duas parcelas ficam ambas entre 0 e 1 para que nenhuma possa esmagar a
 * outra: a escala da afinidade depende do tamanho da biblioteca, e em bruto
 * decidia sozinha.
 */
export function ordenarPorGosto(
  listas: readonly (readonly ArtistaDoCatalogo[])[],
  afinidade: ReadonlyMap<string, number>,
  excluir: ReadonlySet<string> = new Set(),
  chave: (nome: string) => string = chaveDeCatalogo,
): ArtistaDoCatalogo[] {
  return pontuarPorGosto(listas, afinidade, excluir, chave).map((x) => x.artista);
}

/** O mesmo que `ordenarPorGosto`, mas com as duas parcelas à vista: a escolha
 * final do Smart Shuffle precisa delas, e não só da ordem. */
export type ArtistaPontuadoNoCatalogo = {
  artista: ArtistaDoCatalogo;
  /** Posição na lista do catálogo, a contar de 0. */
  posicao: number;
  /** A parcela do gosto, 0 a 1. */
  gosto: number;
  /** Catálogo + gosto, 0 a 2. */
  pontos: number;
};

export function pontuarPorGosto(
  listas: readonly (readonly ArtistaDoCatalogo[])[],
  afinidade: ReadonlyMap<string, number>,
  excluir: ReadonlySet<string> = new Set(),
  chave: (nome: string) => string = chaveDeCatalogo,
): ArtistaPontuadoNoCatalogo[] {
  const maiorAfinidade = Math.max(0, ...afinidade.values());
  const melhor = new Map<string, ArtistaPontuadoNoCatalogo>();

  for (const lista of listas) {
    lista.forEach((a, i) => {
      const k = chave(a.nome);
      if (!k || excluir.has(k)) return;
      const doCatalogo = (lista.length - i) / lista.length;
      const bruta = afinidade.get(k) ?? 0;
      const doGosto = maiorAfinidade > 0 ? bruta / maiorAfinidade : 0;
      const pontos = doCatalogo + doGosto;
      // Aparecer nas listas de dois artistas diferentes não soma: vale a
      // melhor posição. Somar premiava quem é semelhante de toda a gente.
      const actual = melhor.get(k);
      if (!actual || pontos > actual.pontos) {
        melhor.set(k, { artista: a, posicao: i, gosto: doGosto, pontos });
      }
    });
  }

  return [...melhor.values()].sort((a, b) => b.pontos - a.pontos);
}

/**
 * Como repartir N lugares por vários artistas de partida, na proporção do que
 * cada um é ouvido — mas sem deixar nenhum de fora.
 *
 * **O pedido que obrigou a isto**, nas palavras dele: *"se eu tenho ouvido mais
 * juice wrld deve aparecer mais juice wrld, se eu tiver ouvido mais angelcore,
 * deve aparecer mais angelcore, mas mantendo um pouco de tudo"*. Antes cada
 * artista de partida contribuía o mesmo, e uma prateleira de doze era seis de
 * cada — o que ele ouve a dobrar aparecia na mesma medida do resto.
 *
 * As duas metades da frase puxam para lados opostos e ambas contam: a
 * proporção dá o "mais do que ouves mais", e o **mínimo de um lugar** dá o
 * "um pouco de tudo". O mínimo ganha quando não há lugares para todos — mais
 * vale ouvir menos de cada um do que perder um lado inteiro do gosto.
 *
 * Reparte pelo maior resto: distribuir por arredondamento de cada parcela
 * perde ou inventa lugares conforme os restos calharem.
 */
export function repartir(pesos: readonly number[], total: number): number[] {
  const n = pesos.length;
  if (n === 0 || total <= 0) return new Array(n).fill(0);
  // Menos lugares do que artistas: fica um para cada, pela ordem do peso, e os
  // últimos ficam a zero. Nunca se corta um artista para dar dois a outro.
  if (total <= n) {
    const ordem = pesos.map((p, i) => ({ i, p })).sort((a, b) => b.p - a.p);
    const saida = new Array(n).fill(0);
    for (let k = 0; k < total; k++) saida[ordem[k].i] = 1;
    return saida;
  }

  const soma = pesos.reduce((s, p) => s + Math.max(p, 0), 0);
  // Sem pesos que digam alguma coisa, reparte-se por igual.
  const exactos = soma > 0
    ? pesos.map((p) => (Math.max(p, 0) / soma) * total)
    : pesos.map(() => total / n);

  // O mínimo de um lugar é o "um pouco de tudo", e tem de sair de algum lado:
  // tira-se a quem tem de sobra, e não do total, senão a conta deixa de fechar.
  const saida = exactos.map((e) => Math.max(1, Math.floor(e)));
  let sobra = total - saida.reduce((s, v) => s + v, 0);

  // Sobraram lugares: vão para os maiores restos.
  const restos = exactos
    .map((e, i) => ({ i, resto: e - Math.floor(e) }))
    .sort((a, b) => b.resto - a.resto);
  for (let k = 0; sobra > 0; k++, sobra--) saida[restos[k % n].i] += 1;

  // Faltam lugares (os mínimos comeram mais do que havia): tira-se a quem tem
  // mais, e nunca abaixo de um.
  while (sobra < 0) {
    let maior = 0;
    for (let i = 1; i < n; i++) if (saida[i] > saida[maior]) maior = i;
    if (saida[maior] <= 1) break;
    saida[maior] -= 1;
    sobra += 1;
  }
  return saida;
}

/**
 * A imagem vazia do catálogo: um artista sem foto vem com um URL na mesma, com
 * o identificador da imagem em branco (`.../images/artist//1000x1000-...`), ou
 * com o hash de um ficheiro vazio (`d41d8cd9...`, o MD5 de nada). As duas dão
 * a silhueta cinzenta por defeito, que parecia a página sem foto (30/9, a do
 * Dave Blunts). Mostrá-la era trocar a foto do canal por um quadrado cinzento.
 */
/**
 * A mesma foto do catálogo noutro tamanho (23/10): o endereço diz
 * ".../1000x1000-000000-80-0-0.jpg", e uma grelha de círculos de 120 pt não
 * precisa de mil píxeis. O que não tiver esse formato fica como veio.
 */
export function fotoNoTamanho(url: string, lado: number): string {
  return url.replace(/\/\d+x\d+-(\d{6}-\d+-\d+-\d+\.jpg)$/, `/${lado}x${lado}-$1`);
}

export function eFotoVazia(url: unknown): boolean {
  return typeof url !== 'string' || !url.trim()
    || /\/images\/artist\/(\/|d41d8cd98f00b204e9800998ecf8427e\/)/.test(url);
}

type ArtistaComFoto = {
  id?: unknown; name?: unknown; nb_fan?: unknown; picture_xl?: unknown; picture_big?: unknown; picture_medium?: unknown;
};

/** A foto de UM artista do catálogo, a maior que houver; a silhueta vazia não conta. */
export function fotoDoCatalogo(a: ArtistaComFoto | null | undefined): string | null {
  for (const url of [a?.picture_xl, a?.picture_big, a?.picture_medium]) if (!eFotoVazia(url)) return url as string;
  return null;
}

/**
 * Quem é o artista, pela música (14/12): entre as faixas de uma pesquisa do
 * catálogo, o dono da que tem o título da biblioteca e o mesmo nome. É assim que
 * o "KoRn" das músicas chega à banda "KoЯn", e a "Eve" do "Kaikai Kitan" à Eve
 * japonesa e não à rapper com mais fãs. Um dono com outro nome não serve: o
 * "Release" que tinha uma música do Kanye mostrava a cara dele.
 */
export function donoDaMusica(
  faixas: readonly { title?: unknown; artist?: ArtistaComFoto | null }[],
  nome: string,
  titulo: string,
): (ArtistaComFoto & { id: number }) | null {
  const alvo = chaveDeCatalogo(nome);
  if (!alvo) return null;
  for (const f of faixas) {
    const a = f?.artist;
    if (!a || typeof a.id !== 'number' || typeof a.name !== 'string') continue;
    if (chaveDeCatalogo(a.name) === alvo && tituloProva(typeof f.title === 'string' ? f.title : '', titulo)) {
      return a as ArtistaComFoto & { id: number };
    }
  }
  return null;
}

/**
 * A foto decidida: `forte` quando se sabe QUEM é (pela música, ou por um nome
 * inequívoco); fraca quando só o nome a deu, e volta a decidir-se quando houver
 * músicas para provar.
 */
export type FotoDecidida = { url: string | null; forte: boolean; id?: number };

/**
 * A foto sem músicas que provem quem é (14/12): os artistas da Home e do
 * Discover que não estão na biblioteca, ou a biblioteca ainda por ler.
 *
 * - Um nome inequívoco (`candidatoInequivoco`): a foto dele, forte.
 * - Um só artista com este nome no catálogo: a dele, fraca.
 * - Vários, sem um que se imponha: nenhuma. Era aqui que entrava a cara de um
 *   desconhecido; a capa do próprio artista nunca está errada.
 *
 * A foto é a DESSE artista: se ele não tiver, não se vai buscar a de outro.
 */
export function fotoSemProvas(resultados: readonly ArtistaComFoto[], nome: string): FotoDecidida {
  const alvo = chaveDeCatalogo(nome);
  if (!alvo) return { url: null, forte: false };
  const iguais = resultados
    .filter((a) => typeof a?.name === 'string' && typeof a?.id === 'number' && chaveDeCatalogo(a.name) === alvo)
    .sort((a, b) => (Number(b?.nb_fan) || 0) - (Number(a?.nb_fan) || 0));
  const inequivoco = candidatoInequivoco(iguais.map((a) => ({ id: a.id as number, nome: a.name as string, fas: Number(a.nb_fan) || 0 })));
  if (inequivoco) return { url: fotoDoCatalogo(iguais[0]), forte: true, id: inequivoco.id };
  if (iguais.length === 1) return { url: fotoDoCatalogo(iguais[0]), forte: false, id: iguais[0]!.id as number };
  return { url: null, forte: false };
}
