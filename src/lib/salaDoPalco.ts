import { corCaracteristica, luminancia, saturacao, type RGB } from './corDaCapa';

/**
 * A sala do Palco (8/12, a Home do PC, `docs/home-pc-palco-maquete.html`): o fundo
 * vivo da Home, pintado com as cores do que toca. Aqui só as contas, sem DOM: as três
 * cores que o shader mistura, quanto a sala escurece ao rolar e o tamanho do título.
 * O desenho vive em `desktop/SalaDoPalco.web.tsx`.
 *
 * **A Seda** (19/12, `docs/home-fundo-seda-maquete.html`, o João: "faz o cetim"): a
 * tinta deu lugar a uma fita larga de metal acetinado, com as cores da capa no brilho.
 *
 * **A batida só dobra, nunca pisca** (o João, à segunda maquete do Palco: o piscar "é
 * epilético"; e à da Seda: "parece q em 1 frame muda"). Desde 20/12 a Seda lê o mesmo que
 * a capa do Now Playing, a cada fotograma (a batida e os graves), e a pancada funda as
 * pregas e torce a fita; nenhuma conta mexe no brilho, e nenhuma pancada nasce ou some de
 * um fotograma para o outro (`passoDaPancada`). Sem música a tocar não há pancada. Desde
 * 21/12 é só o bombo (o João: "eu so queria que reagisse ao bass"): os pratos, o volume,
 * o andamento e a voz da manhã desse dia saíram.
 * Uma cor nova chega aos poucos (`PASSO_DA_COR` por fotograma a 30 fps, mais de um segundo).
 *
 * **Mais lisa e sem o rato** (19/12, `docs/seda-bordas-maquete.html`): a luz anda sozinha,
 * a tela desenha nos píxeis do ecrã e a 60 fps, e custa o mesmo que a de antes com música
 * (os píxeis do fundo não procuram a fita, e cada passo da procura é maior).
 */

/** As três cores da sala: a da capa (`viva`), o fundo (`base`) e o acento. */
export type PaletaDaSala = readonly [viva: RGB, base: RGB, acento: RGB];

/** Sem capa (ou uma capa sem cor que se leia): o aço da app, para a sala não ficar preta. */
export const PALETA_NEUTRA: PaletaDaSala = [
  { r: 150, g: 160, b: 180 },
  { r: 28, g: 30, b: 38 },
  { r: 96, g: 120, b: 150 },
];

/**
 * Os fotogramas por segundo (19/12, o João: "queria q estivesse a 60 fps"). Antes eram 30,
 * e 60 só com uma onda a passar; a Seda nova custa menos por píxel e vai a 60 sempre que a
 * janela tem foco (`fpsDaSala`). Até 21/12 descia a 30 com a Home rolada (o véu quase
 * cheio), e via-se (o João: "na home quando faço scroll fica a 30 fps a seda"): com o véu
 * todo a seda ainda está a 34 % do brilho, por baixo das prateleiras.
 */
export const FPS_DA_SALA = 60;
/** Com a janela sem foco: quem não olha não dá pela diferença. */
export const FPS_SEM_OLHAR = 30;
export function fpsDaSala(comFoco: boolean): number {
  return comFoco ? FPS_DA_SALA : FPS_SEM_OLHAR;
}
/**
 * De quantos em quantos refrescos do ecrã se desenha, para NUNCA ficar abaixo de `fps` (22/12).
 * Esperava-se 1000/60 ms e desenhava-se no refresco a seguir: certo a 60, 120 e 240 Hz, mas
 * a 165 Hz (o ecrã do João) dava 55 por segundo, a 144 dava 48 e a 75 dava 37. Agora arredonda
 * para cima: 82 a 165 Hz, 72 a 144, 75 a 75. Um refresco um nada mais lento (59,94) conta como 60.
 */
export function refrescosPorDesenho(periodo: number, fps: number): number {
  return Math.max(1, Math.floor((1000 / fps + 0.3) / Math.max(2, periodo)));
}
/** O ritmo a que os passos da cor foram afinados (o da sala até 19/12). */
const FPS_DO_PASSO = 30;
/** Quanto a cor anda para a nova a cada fotograma de 30 fps (~1,2 s até lá); a outros fps conta pelo tempo. */
export const PASSO_DA_COR = 0.08;
/** O passo de um fotograma de `dt` segundos, para a cor andar ao mesmo ritmo a 30 e a 60 fps. */
export const passoNoTempo = (passo: number, dt: number): number => 1 - Math.pow(1 - passo, dt * FPS_DO_PASSO);
/** Sair de uma capa: a cor espera um pouco, e de capa em capa desliza sem voltar ao meio. */
export const VOLTA_DA_COR_MS = 350;
/** O rato parado numa capa este tempo toca o refrão (o rato a passar não toca nada). */
export const ESPERA_DO_REFRAO_MS = 900;
// --- O tamanho da tela ------------------------------------------------------------
/**
 * Até 19/12 a tela desenhava a 3/4 da janela em píxeis CSS (até 1280) e o navegador
 * esticava-a 1,5 a 1,9 vezes: era o serrilhado da aresta (o João: "parece meio serrilhado
 * com pouca qualidade"). Agora desenha nos píxeis do ecrã, até este teto: a 1914×1032
 * custa o mesmo que a de antes a 1280×691 com música (medido na
 * `docs/seda-bordas-maquete.html`), e numa janela maior ficava mais cara.
 */
export const MAXIMO_DE_PIXEIS_DA_SALA = 1920 * 1080;
/** O menos a que a escala desce numa placa que não aguenta (`medirFotograma`). */
export const ESCALA_MINIMA_DA_SALA = 0.6;
/** O tamanho da tela para uma janela de `largura`×`altura` píxeis CSS. */
export function tamanhoDaSala(largura: number, altura: number, dpr: number, escala: number): { w: number; h: number } {
  const area = Math.max(1, largura * altura);
  const k = Math.min(dpr > 0 ? dpr : 1, Math.sqrt(MAXIMO_DE_PIXEIS_DA_SALA / area)) * escala;
  return { w: Math.max(1, Math.round(largura * k)), h: Math.max(1, Math.round(altura * k)) };
}

/**
 * A escala que se ajusta: com a placa a falhar o compasso, a tela desce um degrau; com
 * folga, volta a subir, devagar, e não volta logo ao degrau que falhou (a tela não fica a
 * mudar de tamanho a cada poucos segundos). Cada degrau é a mesma imagem, menos nítida.
 */
export type RitmoDaSala = { escala: number; vistos: number; falhas: number; calmos: number; falhou: number; desdeAFalha: number };
export const novoRitmo = (): RitmoDaSala => ({ escala: 1, vistos: 0, falhas: 0, calmos: 0, falhou: 2, desdeAFalha: 0 });
/** Os fotogramas de uma medição (cerca de um segundo). */
const FOTOGRAMAS_POR_MEDICAO = 60;
/** Segundos com folga antes de subir um degrau, e antes de tentar outra vez o que falhou. */
const CALMA_PARA_SUBIR = 8;
const ESPERA_DEPOIS_DA_FALHA = 60;
/**
 * Um fotograma desenhado `intervalo` ms depois do anterior, num ecrã que refresca a cada
 * `periodo` ms, a querer `fps`. Um intervalo maior do que o esperado (mais meio período) é
 * uma falha. Devolve true quando a escala muda.
 */
export function medirFotograma(r: RitmoDaSala, intervalo: number, periodo: number, fps: number): boolean {
  // Uma paragem longa (outra janela, o lixo do navegador) não é a placa.
  if (!(intervalo > 0) || intervalo > 250) return false;
  const p = Math.max(2, periodo);
  const esperado = refrescosPorDesenho(p, fps) * p;
  r.vistos++;
  if (intervalo > esperado + p * 0.5) r.falhas++;
  if (r.vistos < FOTOGRAMAS_POR_MEDICAO) return false;
  const quota = r.falhas / r.vistos;
  r.vistos = 0;
  r.falhas = 0;
  r.desdeAFalha++;
  const degrau = (e: number) => Math.round(e * 10) / 10;
  if (quota > 0.25) {
    r.calmos = 0;
    if (r.escala <= ESCALA_MINIMA_DA_SALA) return false;
    r.falhou = r.escala;
    r.desdeAFalha = 0;
    r.escala = Math.max(ESCALA_MINIMA_DA_SALA, degrau(r.escala - 0.1));
    return true;
  }
  r.calmos = quota === 0 ? r.calmos + 1 : 0;
  if (r.calmos < CALMA_PARA_SUBIR || r.escala >= 1) return false;
  const proxima = Math.min(1, degrau(r.escala + 0.1));
  if (proxima >= r.falhou && r.desdeAFalha < ESPERA_DEPOIS_DA_FALHA) return false;
  r.calmos = 0;
  r.escala = proxima;
  return true;
}

// --- A luz, o estúdio e a caixa (contas por fotograma, fora do shader) -------------
/**
 * Onde está a luz, de 0 a 1 em cada eixo (19/12, o João: o fundo "reage ao rato (nao
 * quero)"). Antes seguia o rato; agora anda sempre pelo caminho que fazia sem ele.
 */
export function luzDaSala(tempo: number): [number, number] {
  return [0.66 + Math.sin(tempo * 0.23) * 0.22, 0.66 + Math.sin(tempo * 0.31 + 1) * 0.14];
}
/** A inclinação da fita na cena (a mesma de sempre: `rot(-.42)` no shader). */
const INCLINACAO_DA_FITA = 0.42;
/**
 * O estúdio roda com a luz: a matriz (por colunas, para o `uniformMatrix3fv`) que leva uma
 * direção do referencial da fita para o do estúdio. São as contas que o shader fazia em
 * cada uma das nove amostras de cada píxel (desfazer a inclinação, e as duas rotações da luz).
 */
export function estudioDaLuz([lx, ly]: readonly [number, number]): Float32Array {
  const ax = (lx - 0.5) * 1.1;
  const ay = (ly - 0.5) * 0.3;
  const c0 = Math.cos(INCLINACAO_DA_FITA), s0 = Math.sin(INCLINACAO_DA_FITA);
  const c1 = Math.cos(ax), s1 = Math.sin(ax), c2 = Math.cos(ay), s2 = Math.sin(ay);
  const levar = (x: number, y: number, z: number): [number, number, number] => {
    [x, y] = [x * c0 - y * s0, x * s0 + y * c0];
    [x, z] = [x * c1 - z * s1, x * s1 + z * c1];
    [y, z] = [y * c2 - z * s2, y * s2 + z * c2];
    return [x, y, z];
  };
  return new Float32Array([...levar(1, 0, 0), ...levar(0, 1, 0), ...levar(0, 0, 1)]);
}
/**
 * Meio comprimento da fita. Era 6, e numa janela larga a ponta esquerda via-se a acabar em
 * baixo, à esquerda (19/12, o João: "dá pra ver o fim do fundo à esquerda"; em 1920×1031
 * só fica fora a partir de 7,5, e num 32:9 também a direita entra). Com 10 as duas pontas
 * ficam fora do ecrã até 4:1; 12 dá folga. O que se via entre −6 e 6 não muda.
 */
export const MEIA_FITA = 12;
/**
 * A caixa que envolve a fita no referencial dela (meias medidas), com a pancada: um raio
 * que não lhe toca fica com o fundo sem dar um passo. A fita tem meia largura 0,62; as
 * pregas e a torção somam-lhe 0,22 de lado e 0,35 de fundo, e a pancada funda as pregas
 * (`FUNDO_DA_PANCADA` por unidade).
 */
export function caixaDaSeda(pancada: number): [number, number, number] {
  const b = Math.min(PANCADA_MAXIMA, Math.max(0, pancada));
  const raio = 0.675 + 0.03;
  return [MEIA_FITA + 0.05, 0.22 + raio, 0.35 + FUNDO_DA_PANCADA * b + raio];
}

// --- A pancada da batida (20/12) -------------------------------------------------
/**
 * A Seda com o algoritmo da capa do Now Playing (20/12, o João: "consegues usar o mesmo
 * algoritmo do currently playing para o do home? só que para efeitos diferentes"). A
 * cada fotograma lê-se o que a capa lê: a batida (o envelope do detetor, que sobe num
 * instante e cai em 85 ms, já com a força do bombo) e os graves. Na capa isso parte a
 * imagem; na Seda só a forma: as pregas fundam e a fita torce. Até 21/12 os agudos davam-lhe
 * também um arrepio fino durante a pancada; saiu com o resto que não é o bombo.
 *
 * Até aqui cada bombo soltava uma onda que nascia à esquerda e só chegava ao meio do
 * ecrã um segundo depois, e os bombos a menos de 0,33 s uns dos outros perdiam-se: por
 * isso reagia "pior" do que a capa. Agora a pancada é já e em todo o lado.
 *
 * O envelope sobe num fotograma; levado tal e qual à forma seria o "muda num frame".
 * A pancada segue-o por uma mola amortecida (4 Hz, sem ressalto): sobe em ~100 ms a
 * começar devagar, e assenta em ~0,4 s. A mola conta pelo tempo, e dá o mesmo a 30,
 * 60 ou 144 fps.
 */
export const MOLA_DA_PANCADA_HZ = 4;
/** O ganho: um bombo forte (1) com graves cheios leva a pancada a ~1 no pico da mola. */
const GANHO_DA_PANCADA = 2.6;
/**
 * O teto: dois bombos colados (o "double kick") somam. Até 1,3 a marcha do shader nunca
 * atravessa a fita (`ESC`): no teto, medido em 400 mil pontos, o gradiente fica em 1,47 perto
 * dela (o passo de 0,6 aguenta 1,67) e em 1,87 longe, menos do que as ondas de antes (2,2).
 */
export const PANCADA_MAXIMA = 1.3;

/**
 * Quanto a pancada mexe na forma (21/12, o João na 9.0.2: "o efeito da seda ficou
 * demasiado forte, antes estava bem"). As ondas de antes dobravam só um bocado da fita
 * de cada vez (0,17 de fundo no meio da onda, a ~0,7 da força); a pancada dobra-a toda
 * ao mesmo tempo, e com 0,22 por unidade lia-se como um safanão. Fica a menos de metade:
 * a mesma batida, já e em todo o lado, com o peso das ondas. A pancada (0 a 1,3) não
 * muda; só o que ela faz à fita.
 */
export const FORCA_DA_PANCADA = 0.4;
/** O que um bombo quase inaudível ainda faz, ao pé de um forte. */
export const PANCADA_MINIMA = 0.2;
/** O fundo das pregas por unidade de pancada (eram 0,22). */
export const FUNDO_DA_PANCADA = 0.22 * FORCA_DA_PANCADA;
/** A torção a mais por unidade de pancada (eram 0,28). */
export const TORCAO_DA_PANCADA = 0.28 * FORCA_DA_PANCADA;

/** A mola: onde vai (`x`) e a que velocidade (`v`). */
export type Pancada = { x: number; v: number };
export const novaPancada = (): Pancada => ({ x: 0, v: 0 });

/**
 * Para onde a mola puxa: a batida da capa com a força dos graves (na capa é o mesmo,
 * `nivel × batida`). Sem batida, zero: entre bombos a seda volta à forma dela.
 *
 * `peso` (22/12, o João ainda a achava "demasiado sensível"): quão forte foi este bombo ao pé
 * do mais forte dos últimos segundos. A capa quer cada batida bem à vista e dá-lhes quase a
 * mesma força (0,82 a 1); na Seda, um bombo cinco vezes mais fraco mexia-a quase tanto como
 * um forte. Agora mexe-a menos de metade.
 */
export function alvoDaPancada(batida: number, graves: number, peso = 1): number {
  if (!(batida > 0)) return 0;
  return batida * (0.6 + 0.4 * limitar(graves || 0, 0, 1)) * (PANCADA_MINIMA + (1 - PANCADA_MINIMA) * limitar(peso, 0, 1));
}

/** A mola a andar `tempo` segundos para `a`, em sub-passos de 2 ms. */
function andarMola(p: Pancada, a: number, tempo: number): void {
  const w = 2 * Math.PI * MOLA_DA_PANCADA_HZ;
  let resto = tempo;
  while (resto > 1e-9) {
    const h = Math.min(0.002, resto);
    p.v += (w * w * (a - p.x) - 2 * w * p.v) * h;
    p.x += p.v * h;
    resto -= h;
  }
}

/**
 * Um passo da mola: devolve a pancada deste fotograma (0 a `PANCADA_MAXIMA`). A batida
 * lê-se uma vez por fotograma; puxar com ela o fotograma inteiro levava um fotograma
 * lento (um engasgo de 100 ms logo depois de um bombo) ao teto num salto, e a 1 fps (a
 * janela tapada) a pancada ia-se somando. Por isso só o último 1/30 s puxa com a batida
 * lida; o tempo antes dele passa sem ela (a batida de antes já caiu: dura 85 ms), até
 * meio segundo. A 30 fps ou mais é o fotograma inteiro, como sempre.
 */
export function passoDaPancada(p: Pancada, alvo: number, dt: number): number {
  const a = Math.max(0, alvo) * GANHO_DA_PANCADA;
  const tempo = Math.max(0, dt);
  andarMola(p, 0, Math.min(0.5, Math.max(0, tempo - 1 / 30)));
  andarMola(p, a, Math.min(1 / 30, tempo));
  // Em repouso, repouso mesmo: o shader não fica a receber um resto que treme.
  if (a === 0 && Math.abs(p.x) < 1e-3 && Math.abs(p.v) < 1e-2) { p.x = 0; p.v = 0; }
  return limitar(p.x, 0, PANCADA_MAXIMA);
}

type HSL = { h: number; s: number; l: number };

function paraHSL({ r, g, b }: RGB): HSL {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? ((G - B) / d + (G < B ? 6 : 0)) / 6 : max === G ? ((B - R) / d + 2) / 6 : ((R - G) / d + 4) / 6;
  return { h, s, l };
}

function deHSL({ h, s, l }: HSL): RGB {
  if (s === 0) { const v = Math.round(l * 255); return { r: v, g: v, b: v }; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const canal = (t: number) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return { r: Math.round(canal(h + 1 / 3) * 255), g: Math.round(canal(h) * 255), b: Math.round(canal(h - 1 / 3) * 255) };
}

const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** A distância entre dois tons, na roda (0 a 0,5). */
const distanciaDoTom = (a: number, b: number) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };

/**
 * As três cores de uma capa, a partir das células dela (a grelha 4x4 de
 * `lerCelulasDaCapa`, a mesma das outras cores da app).
 *
 * - **viva**: a cor característica (a célula mais saturada), num brilho que se vê
 *   sobre o preto sem queimar o branco do título;
 * - **base**: a cor da capa no escuro, que é o fundo da sala;
 * - **acento**: a célula de tom mais longe da viva, ou a viva rodada na roda quando a
 *   capa só tem um tom.
 *
 * Uma capa cinzenta dá uma sala cinzenta (é a cor dela); sem células, `null`, e quem
 * desenha fica na que tinha.
 */
export function paletaDaSala(celulas: readonly RGB[] | null | undefined): PaletaDaSala | null {
  if (!celulas || !celulas.length) return null;
  const lista = [...celulas];
  const crua = corCaracteristica(lista) ?? lista.reduce((a, c) => (luminancia(c) > luminancia(a) ? c : a));
  const v = paraHSL(crua);
  const comCor = v.s >= 0.12;
  const viva = deHSL({ h: v.h, s: comCor ? Math.max(v.s, 0.42) : v.s, l: limitar(v.l, 0.46, 0.62) });

  // O fundo: a célula do meio em luminância, no tom da viva se ela não tiver cor sua.
  const porLuz = [...lista].sort((a, b) => luminancia(a) - luminancia(b));
  const meio = paraHSL(porLuz[Math.floor((porLuz.length - 1) / 2)]!);
  const tomDoFundo = meio.s >= 0.15 ? meio.h : v.h;
  const base = deHSL({ h: tomDoFundo, s: comCor ? limitar(Math.max(meio.s, v.s * 0.6), 0.25, 0.7) : meio.s, l: limitar(meio.l, 0.14, 0.3) });

  // O acento: o tom mais longe da viva, entre as células com cor.
  let melhor: HSL | null = null;
  let melhorNota = 0;
  for (const c of lista) {
    if (saturacao(c) < 0.18) continue;
    const x = paraHSL(c);
    const nota = distanciaDoTom(x.h, v.h) * (0.4 + x.s);
    if (nota > melhorNota) { melhorNota = nota; melhor = x; }
  }
  const acento = melhor && distanciaDoTom(melhor.h, v.h) >= 0.06
    ? deHSL({ h: melhor.h, s: Math.max(melhor.s, 0.4), l: limitar(melhor.l, 0.42, 0.6) })
    : deHSL({ h: (v.h + 0.09) % 1, s: comCor ? Math.max(v.s, 0.42) : v.s, l: limitar(v.l + 0.06, 0.46, 0.66) });
  return [viva, base, acento];
}

/** As nove componentes da paleta, de 0 a 1, pela ordem dos `uniform` do shader. */
export function paraOShader(p: PaletaDaSala): number[] {
  return p.flatMap((c) => [c.r / 255, c.g / 255, c.b / 255]);
}

// --- A Seda na app toda (21/12) -----------------------------------------------------
/**
 * A Seda por trás de todas as páginas menos do Social (21/12, a B de
 * `docs/seda-app-toda-maquete.html`; o João: "mantem o layout das liked songs ... mas coloca a
 * seda como na maquete ... Quero o B"). Uma tela só, na janela: ao mudar de página não
 * recomeça, só o véu por cima dela muda. Só com "Now Playing colour: Whole window" (a de
 * origem); com "Page only" fica como estava (a Seda dentro da Home e do Discover).
 * No Now Playing é a Seda, menos com o fundo "Artist photo" ou o layout Cinema, que
 * continuam com a capa (ou a foto) na janela.
 */
export function sedaNaJanela(o: { janela: boolean; rota: string; leitorAberto: boolean; leitorComFotoOuCinema: boolean }): boolean {
  if (!o.janela) return false;
  if (o.leitorAberto) return !o.leitorComFotoOuCinema;
  return o.rota !== 'social';
}
/** O véu do Now Playing: a Seda quase inteira, por baixo da capa e da fila. */
export const VEU_DO_LEITOR = 0.15;
/** O véu das listas, para as linhas se lerem: o preto a 62 % por cima da Seda, como na maquete. */
export const VEU_DAS_LISTAS = 0.94;
/**
 * O véu de cada página, ou `null` onde a página o decide: a Home pelo rolar e o Discover
 * pelo dele. Inteira onde a música é o assunto (a Home, o Discover, o Now Playing); mais
 * escura nas listas e no resto (as playlists, a Library, um artista, as Definições).
 */
export function veuDaPagina(rota: string, leitorAberto: boolean): number | null {
  if (leitorAberto) return VEU_DO_LEITOR;
  if (rota === 'search' || rota === 'discover') return null;
  return VEU_DAS_LISTAS;
}

/**
 * Ao rolar (y em píxeis): o véu da sala (0 a 1, escurece para as prateleiras se lerem)
 * e o palco a apagar-se. O topo não ganha fundo (8/12): o rolo apaga-se antes dele.
 * O palco sobe com a página, sem se atrasar (22/12): com 35 % de atraso, a capa e os botões
 * meio apagados ficavam por baixo do "Made for you today".
 */
export function rolarDoPalco(y: number): { veu: number; heroi: number } {
  const k = Math.min(1, Math.max(0, y) / 300);
  return {
    veu: limitar(y / 420, 0, 1),
    heroi: limitar(1 - k * 1.1, 0, 1),
  };
}

/** A letra do título do palco: grande, e mais pequena num título comprido (uma linha só, ou duas). */
export function letraDoTitulo(titulo: string): number {
  const n = [...titulo].length;
  return n <= 16 ? 56 : n <= 26 ? 46 : n <= 40 ? 38 : 32;
}
