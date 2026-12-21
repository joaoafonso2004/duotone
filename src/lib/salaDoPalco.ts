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
 * a capa do Now Playing, a cada fotograma (a batida, os graves e os agudos), e a pancada
 * funda as pregas e torce a fita; nenhuma conta mexe no brilho, e nenhuma pancada nasce
 * ou some de um fotograma para o outro (`passoDaPancada`). Sem música a tocar não há
 * pancada.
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
 * e 60 só com uma onda a passar; a Seda nova custa menos por píxel e vai a 60 sempre que
 * se vê (`fpsDaSala`).
 */
export const FPS_DA_SALA = 60;
/** Com a janela sem foco, ou a Home rolada até a seda quase não se ver: quem não olha não dá pela diferença. */
export const FPS_SEM_OLHAR = 30;
/** O véu a partir do qual a seda conta como "quase não se vê" (a 1 fica a 34 % do brilho). */
export const VEU_SEM_OLHAR = 0.95;
export function fpsDaSala(comFoco: boolean, veu: number): number {
  return comFoco && veu < VEU_SEM_OLHAR ? FPS_DA_SALA : FPS_SEM_OLHAR;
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
  const esperado = Math.max(1, Math.ceil((1000 / fps - 2) / p)) * p;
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
 * (0,22 por unidade) e põe-lhe o arrepio (no máximo 0,04 por unidade).
 */
export function caixaDaSeda(pancada: number, r?: Pick<Reacoes, 'respira' | 'pratos' | 'voz'>): [number, number, number] {
  const b = Math.min(PANCADA_MAXIMA, Math.max(0, pancada));
  // As reações de 21/12: a respiração alarga as pregas, a voz levanta a fita e os pratos
  // somam o tremor fino.
  const respira = r ? limitar(r.respira, RESPIRA_MINIMA, RESPIRA_MAXIMA) : 1;
  const voz = r ? limitar(r.voz, 0, 1) : 0;
  const pratos = r ? limitar(r.pratos, 0, 1) : 0;
  const raio = 0.675 + ARREPIO_DA_PANCADA * b + CETIM_DOS_PRATOS * pratos + 0.03;
  return [MEIA_FITA + 0.05, 0.22 * respira + BALANCO_DA_VOZ * voz + raio, 0.35 * respira + FUNDO_DA_PANCADA * b + raio];
}

// --- A pancada da batida (20/12) -------------------------------------------------
/**
 * A Seda com o algoritmo da capa do Now Playing (20/12, o João: "consegues usar o mesmo
 * algoritmo do currently playing para o do home? só que para efeitos diferentes"). A
 * cada fotograma lê-se o que a capa lê: a batida (o envelope do detetor, que sobe num
 * instante e cai em 85 ms, já com a força do bombo), os graves e os agudos. Na capa isso
 * parte a imagem; na Seda só a forma: as pregas fundam, a fita torce, e os agudos dão-lhe
 * um arrepio fino só durante a pancada (como as riscas da capa, que só vêm com a batida).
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
/** O fundo das pregas por unidade de pancada (eram 0,22). */
export const FUNDO_DA_PANCADA = 0.22 * FORCA_DA_PANCADA;
/** A torção a mais por unidade de pancada (eram 0,28). */
export const TORCAO_DA_PANCADA = 0.28 * FORCA_DA_PANCADA;
/** O arrepio dos agudos por unidade (eram 0,04). */
export const ARREPIO_DA_PANCADA = 0.04 * FORCA_DA_PANCADA;

/** A mola: onde vai (`x`) e a que velocidade (`v`). */
export type Pancada = { x: number; v: number };
export const novaPancada = (): Pancada => ({ x: 0, v: 0 });

/**
 * Para onde a mola puxa: a batida da capa com a força dos graves (na capa é o mesmo,
 * `nivel × batida`). Sem batida, zero: entre bombos a seda volta à forma dela.
 */
export function alvoDaPancada(batida: number, graves: number): number {
  if (!(batida > 0)) return 0;
  return batida * (0.6 + 0.4 * limitar(graves || 0, 0, 1));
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

/** O arrepio fino: os agudos, só durante a pancada e na medida dela. */
export const arrepioDaPancada = (pancada: number, agudos: number): number =>
  limitar(pancada, 0, PANCADA_MAXIMA) * limitar(agudos || 0, 0, 1);

// --- As reações da Seda (21/12) -----------------------------------------------------
/**
 * A Seda a ouvir mais do que o bombo (21/12, o João escolheu-os na maquete
 * `docs/seda-reacoes-maquete.html`: "faz estes"). Além da pancada:
 * - **o Cetim** (os pratos): um tremor fino enquanto há pratos e hi-hats (os `agudos`);
 * - **a Respiração** (o volume da música, não o do botão): nas partes altas as pregas
 *   alargam e, nas calmas, assentam;
 * - **o Passo** (o andamento): com o BPM sabido, a fita avança aos passos, um por tempo,
 *   a abrandar no fim de cada um; sem ele, anda como sempre;
 * - **o Balanço** (os médios, onde está a voz): enquanto se canta, a fita levanta-se numa
 *   curva larga que balança; calada, assenta.
 * Ficaram de fora a onda da caixa e a tensão do drop. Tudo só na forma (`dobrar`), nunca
 * no brilho. Sem música, cada uma volta a zero (a respiração a 1): a Seda de sempre.
 * Medido como a pancada (3 milhões de pontos): com tudo no máximo, o gradiente da distância
 * fica em ~1,45, e o passo de 0,6 aguenta 1,67.
 */
export const RESPIRA_MINIMA = 0.75;
export const RESPIRA_MAXIMA = 1.25;
/** Quanto a voz levanta a fita (em unidades da cena). */
export const BALANCO_DA_VOZ = 0.3;
/** O tremor fino dos pratos (em unidades da cena). */
export const CETIM_DOS_PRATOS = 0.016;
/** O andar de sempre, por segundo (era `uT*.2` no shader). */
export const FLUXO_LIVRE = 0.2;
/** O que a fita avança por tempo da música, com o Passo: uma ondulação a cada 8 compassos. */
export const FLUXO_POR_TEMPO = (2 * Math.PI) / 32;

export type Reacoes = {
  /** O andar das ondas (o `t` do `dobrar`). */
  fluxo: number;
  /** A fase da música em tempos (o Passo). */
  fase: number;
  /** O último ataque visto. */
  ataqueVisto: number;
  /** Quantos ataques seguidos caíram longe de um tempo (três mudam a fase de vez). */
  foraDeFase: number;
  respira: number;
  /** O volume suavizado e o mais alto recente, para a respiração ser relativa à música. */
  volume: number;
  volumePico: number;
  pratos: number;
  voz: number;
  /** O mais baixo e o mais alto recentes dos médios. */
  mediosMin: number;
  mediosMax: number;
  /** A fase do balanço: só anda enquanto há voz. */
  vozFase: number;
};

export const novasReacoes = (fluxo = 4): Reacoes => ({
  fluxo, fase: 0, ataqueVisto: 0, foraDeFase: 0, respira: 1, volume: 0, volumePico: 0, pratos: 0, voz: 0, mediosMin: 1, mediosMax: 0, vozFase: 0,
});

/** O que se ouve num fotograma; `null` sem música (ou sem o som do motor). */
export type Ouvido = {
  volume: number;
  medios: number;
  agudos: number;
  /** O andamento do detetor, se já se acredita nele. */
  bpm: number | null;
  /** O último ataque (ms do `performance.now()`), para acertar a fase. */
  ataqueMs: number | null;
};

/** Ir de `atual` para `alvo` com uma constante de tempo para subir e outra para descer. */
function seguir(atual: number, alvo: number, dt: number, subir: number, descer: number): number {
  return atual + (alvo - atual) * (1 - Math.exp(-Math.max(0, dt) / (alvo > atual ? subir : descer)));
}

/** O passo dentro de um tempo: avança no começo e abranda até parar aos 60 %. */
export const passoDoTempo = (f: number): number => Math.floor(f) + (1 - Math.pow(1 - Math.min(1, (f - Math.floor(f)) / 0.6), 3));

/** A respiração: o volume relativo ao mais alto dos últimos ~20 s, entre 0,75 e 1,25. */
export function passoDaRespiracao(r: Reacoes, volume: number | null, dt: number): number {
  if (volume == null) {
    r.volume = seguir(r.volume, 0, dt, 0.5, 1.5);
    r.respira = seguir(r.respira, 1, dt, 0.4, 0.8);
    return r.respira;
  }
  r.volume = seguir(r.volume, Math.max(0, volume), dt, 0.5, 1.5);
  r.volumePico = Math.max(r.volume, r.volumePico * Math.exp(-Math.max(0, dt) / 20), 0.02);
  const relativo = limitar(r.volume / r.volumePico, 0, 1);
  r.respira = seguir(r.respira, RESPIRA_MINIMA + (RESPIRA_MAXIMA - RESPIRA_MINIMA) * relativo, dt, 0.4, 0.8);
  return r.respira;
}

/** O balanço: os médios entre o mais baixo e o mais alto recentes (~30 s), e a fase só anda com voz. */
export function passoDoBalanco(r: Reacoes, medios: number | null, dt: number): number {
  let alvo = 0;
  if (medios != null) {
    const m = limitar(medios, 0, 1);
    const k = 1 - Math.exp(-Math.max(0, dt) / 30);
    r.mediosMin = m < r.mediosMin ? m : r.mediosMin + (m - r.mediosMin) * k;
    r.mediosMax = m > r.mediosMax ? m : r.mediosMax + (m - r.mediosMax) * k;
    const faixa = r.mediosMax - r.mediosMin;
    alvo = faixa > 0.04 ? limitar((m - r.mediosMin) / faixa, 0, 1) : 0;
  }
  r.voz = seguir(r.voz, alvo, dt, 0.25, 0.9);
  r.vozFase += Math.max(0, dt) * 1.1 * r.voz;
  return r.voz;
}

/** O cetim: os agudos (pratos e hi-hats), a subir depressa e a descer devagar. */
export function passoDoCetim(r: Reacoes, agudos: number | null, dt: number): number {
  r.pratos = seguir(r.pratos, agudos == null ? 0 : limitar(agudos, 0, 1), dt, 0.15, 0.6);
  return r.pratos;
}

/**
 * O passo: com o andamento, a fita avança `FLUXO_POR_TEMPO` (vezes a respiração) por tempo,
 * aos passos; um ataque perto de um tempo puxa a fase para ele (metade do erro), e um solto
 * no contratempo não mexe. Três seguidos longe de um tempo (a fita arrancou desencontrada,
 * ou a música mudou) mudam a fase de vez para o último. Sem andamento, o andar de sempre.
 */
export function passoDoFluxo(r: Reacoes, bpm: number | null, ataqueMs: number | null, dt: number): number {
  const tempo = Math.max(0, dt);
  if (!bpm || !(bpm > 0)) {
    r.fluxo += tempo * FLUXO_LIVRE;
    return r.fluxo;
  }
  if (ataqueMs != null && ataqueMs !== r.ataqueVisto) {
    r.ataqueVisto = ataqueMs;
    const erro = Math.round(r.fase) - r.fase;
    if (Math.abs(erro) < 0.2) { r.fase += erro * 0.5; r.foraDeFase = 0; }
    else if (++r.foraDeFase >= 3) { r.fase += erro; r.foraDeFase = 0; }
  }
  const antes = passoDoTempo(r.fase);
  r.fase += (tempo * bpm) / 60;
  r.fluxo += (passoDoTempo(r.fase) - antes) * FLUXO_POR_TEMPO * r.respira;
  return r.fluxo;
}

/** Um fotograma das quatro reações novas (a pancada anda à parte). */
export function passoDasReacoes(r: Reacoes, ouvido: Ouvido | null, dt: number): void {
  passoDaRespiracao(r, ouvido ? ouvido.volume : null, dt);
  passoDoBalanco(r, ouvido ? ouvido.medios : null, dt);
  passoDoCetim(r, ouvido ? ouvido.agudos : null, dt);
  passoDoFluxo(r, ouvido ? ouvido.bpm : null, ouvido ? ouvido.ataqueMs : null, dt);
}

/** Parada (Still ou o Reduce Motion): a forma de sempre, e a fita não anda. */
export function reacoesEmRepouso(r: Reacoes): void {
  r.respira = 1; r.volume = 0; r.pratos = 0; r.voz = 0;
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

/**
 * Ao rolar (y em píxeis): o véu da sala (0 a 1, escurece para as prateleiras se lerem)
 * e o palco a apagar-se. O topo não ganha fundo (8/12): o rolo apaga-se antes dele.
 */
export function rolarDoPalco(y: number): { veu: number; heroi: number; subida: number } {
  const k = Math.min(1, Math.max(0, y) / 300);
  return {
    veu: limitar(y / 420, 0, 1),
    heroi: limitar(1 - k * 1.1, 0, 1),
    subida: Math.max(0, y) * 0.35,
  };
}

/** A letra do título do palco: grande, e mais pequena num título comprido (uma linha só, ou duas). */
export function letraDoTitulo(titulo: string): number {
  const n = [...titulo].length;
  return n <= 16 ? 56 : n <= 26 ? 46 : n <= 40 ? 38 : 32;
}
