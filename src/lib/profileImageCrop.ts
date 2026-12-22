/**
 * As formas das imagens do perfil, e o recorte que as produz.
 *
 * O envio, a moldura do editor E o cabeçalho do perfil partilham o mesmo
 * rácio. Isto não é detalhe: se o cabeçalho mostrar noutra forma, corta a
 * imagem uma segunda vez por cima do recorte, e o resultado é uma ampliação
 * enorme de uma fatia — foi o que aconteceu com uma foto vertical enquanto a
 * capa foi 8:3 e o cabeçalho a mostrava mais alta.
 */

/**
 * A capa. Era 8:3 — tão panorâmica que num telemóvel dava uma tira de 146px
 * e obrigava o cabeçalho a cortá-la outra vez para ela se ver. A 3:2 cabe
 * inteira num cabeçalho com altura decente (390 de largura dão 260) e o
 * telemóvel deixa de precisar de segundo corte.
 */
export const RACIO_DA_CAPA = 3 / 2;

/** Largura com que a capa é gravada; a altura sai do rácio. */
export const LARGURA_DA_CAPA = 1600;

/** O lado com que a fotografia de perfil é gravada. */
export const LARGURA_DO_AVATAR = 512;

/** A fotografia de perfil: quadrada, porque aparece dentro de um círculo. */
export const RACIO_DO_AVATAR = 1;

/**
 * Onde pôr uma imagem AINDA POR RECORTAR para ela se ver como se ficasse.
 *
 * São dois passos encadeados, e é por os separar que o preview mentia:
 *   1. o recorte que vai ser gravado, dado o ponto focal;
 *   2. esse recorte a preencher a caixa do cabeçalho, que nem sempre tem o
 *      mesmo formato — no telemóvel tem o rácio do recorte e enche-a exacta,
 *      no PC é uma faixa mais larga e ainda corta em cima e em baixo.
 *
 * Devolve a medida e o deslocamento da imagem inteira dentro da caixa, para
 * o preview poder mostrar o resultado sem gravar nada.
 */
export function enquadrarPreVisualizacao(
  largura:number,altura:number,racio:number,x:number,y:number,caixaW:number,caixaH:number,zoom=1,
) {
  const recorte=imageCrop(largura,altura,racio,x,y,zoom);
  // `cover`: a escala é a maior das duas, para não sobrar caixa por preencher.
  const escala=Math.max(caixaW/recorte.width,caixaH/recorte.height);
  return {
    width:largura*escala,
    height:altura*escala,
    left:(caixaW-recorte.width*escala)/2-recorte.originX*escala,
    top:(caixaH-recorte.height*escala)/2-recorte.originY*escala,
  };
}

/**
 * O zoom da moldura.
 *
 * `1` é o recorte de ÁREA MÁXIMA -- exatamente o que existia antes de haver
 * zoom, por isso nada muda para quem não lhe toca.
 *
 * Acima de 1 o recorte encolhe, e é isso que abre espaço para andar nos DOIS
 * eixos. Com o recorte máximo há sempre um eixo sem folga nenhuma: numa foto
 * vertical o recorte come a largura toda e só sobra ajuste vertical, que era a
 * queixa. Não era um defeito do arrasto -- era não haver para onde ir.
 */
export const ZOOM_MINIMO = 1;

/** Passado daqui já não se enquadra nada: esfrega-se o nariz na fotografia. */
export const ZOOM_MAXIMO = 4;

/**
 * Quanto se tolera ampliar para lá da resolução de saída.
 *
 * O recorte é sempre esticado até à largura de saída, por isso aproximar é
 * aumentar uma ampliação que muitas vezes já existe. A 1,5x, nestes tamanhos,
 * ainda não se lê como suja.
 */
const AMPLIACAO_TOLERADA = 1.5;

/**
 * Até onde vale a pena deixar aproximar ESTA imagem.
 *
 * O teto não pode ser só um número fixo: numa fotografia de telemóvel de 4000px
 * há muito por onde aproximar, e numa captura de ecrã com a largura da saída
 * não há nada -- aproximar só ampliaria pixéis. Sai daqui um teto por imagem, e
 * quando ele dá 1 é porque essa fotografia não tem resolução para mais.
 */
export function zoomMaximo(
  largura:number,altura:number,racio:number,larguraDeSaida:number,
): number {
  if(!(largura>0)||!(altura>0)||!(racio>0)||!(larguraDeSaida>0)) return ZOOM_MINIMO;
  const recorteMaximo=Math.min(largura,altura*racio);
  const porResolucao=(recorteMaximo*AMPLIACAO_TOLERADA)/larguraDeSaida;
  return Math.max(ZOOM_MINIMO,Math.min(ZOOM_MAXIMO,porResolucao));
}

/**
 * Recorte proporcional, com ponto focal limitado ao espaço disponível.
 *
 * Os dois lados são divididos pelo MESMO fator, e é isso que mantém o rácio:
 * saem os dois da mesma restrição. O píxel de guarda impede um recorte de zero
 * num zoom absurdo com uma imagem minúscula.
 */
export function imageCrop(width:number,height:number,ratio:number,x=0.5,y=0.5,zoom=1) {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0) throw new Error('Invalid image.');
  const z=Number.isFinite(zoom)&&zoom>ZOOM_MINIMO?zoom:ZOOM_MINIMO;
  const w=Math.max(1,Math.floor(Math.min(width,height*ratio)/z));
  const h=Math.max(1,Math.floor(Math.min(height,width/ratio)/z));
  return {originX:Math.round((width-w)*Math.max(0,Math.min(1,x))),originY:Math.round((height-h)*Math.max(0,Math.min(1,y))),width:w,height:h};
}

/**
 * O mesmo recorte em partes da fotografia (o centro e o tamanho, de 0 a 1), sem arredondar a píxeis: é
 * o que se desenha enquanto o dedo mexe (`modules/duotone-pano` e a cara no Edit profile do iPhone).
 */
export function recorteEmPartes(width:number,height:number,ratio:number,x=0.5,y=0.5,zoom=1):[number,number,number,number] {
  if(!(width>0)||!(height>0)) return [0.5,0.5,1,1];
  const z=Math.max(ZOOM_MINIMO,zoom);
  const w=Math.min(1,(height*ratio)/width)/z, h=Math.min(1,width/ratio/height)/z;
  const foco=(f:number)=>Math.max(0,Math.min(1,f));
  return [foco(x)*(1-w)+w/2,foco(y)*(1-h)+h/2,w,h];
}

/**
 * Para onde é que o ponto focal vai quando se arrasta o dedo (ou o rato).
 *
 * Arrastar move a IMAGEM, não a moldura: puxar para a direita traz para a
 * vista o que estava à esquerda. Daí o sinal negativo — o recorte anda ao
 * contrário do dedo.
 *
 * `livre` é quanto espaço existe para andar nesse eixo, em píxeis da imagem
 * original. Quando é zero a imagem já encaixa certa nessa direção e não há
 * nada para ajustar: devolve-se o valor que lá estava, em vez de dividir por
 * zero e ficar com NaN.
 */
export function arrastarFoco(
  focoActual:number,
  deslocamentoNoEcra:number,
  escala:number,
  livre:number,
): number {
  if(livre<=0||!Number.isFinite(escala)||escala<=0||!Number.isFinite(deslocamentoNoEcra)) return focoActual;
  const emPixeisDaImagem=deslocamentoNoEcra/escala;
  const novo=focoActual-emPixeisDaImagem/livre;
  return Math.max(0,Math.min(1,novo));
}

/**
 * A capa JÁ GRAVADA a cobrir uma caixa, sem deformar e encostada ao topo.
 *
 * Existe para o telemóvel e o PC mostrarem a mesma parte da fotografia. Antes
 * o telemóvel punha a capa numa caixa com o rácio do recorte -- mais baixa do
 * que o cabeçalho, por isso a foto acabava a meio e as vinheta caíam sobre o
 * fundo liso -- e o PC preenchia o cabeçalho cortando ao CENTRO, o que mostrava
 * outra zona da imagem.
 *
 * O topo é a âncora de propósito: é onde está o que a pessoa enquadrou, e o
 * resto do cabeçalho (avatar, nome, biografia) vem por cima do fundo.
 *
 * Cobre sempre: a caixa larga transborda por baixo, a caixa alta transborda
 * pelos lados, e nunca fica margem à vista.
 */
export function enquadrarCapa(
  caixaLargura: number,
  caixaAltura: number,
  racio: number = RACIO_DA_CAPA,
): { largura: number; altura: number; left: number; top: number } {
  if (!(caixaLargura > 0) || !(caixaAltura > 0) || !(racio > 0)) {
    return { largura: 0, altura: 0, left: 0, top: 0 };
  }
  const largura = Math.max(caixaLargura, caixaAltura * racio);
  const altura = largura / racio;
  return { largura, altura, left: (caixaLargura - largura) / 2, top: 0 };
}

/**
 * **A capa não acaba: dissolve-se** (7/10, variante B de `docs/perfil-capa.html`).
 * Com a variante A a fotografia escurecia até ao preto e ficava um espaço preto
 * por baixo dela, à volta do nome ("continuo a não gostar do espaço preto",
 * João). Agora são três camadas:
 *
 *  1. Por trás de tudo, o AMBIENTE: a mesma fotografia muito desfocada e
 *     escura, que vai da capa até `EXTENSAO_DO_AMBIENTE` abaixo dela (a
 *     "Song of the moment") e acaba no fundo da página (`degradeDaCorDaCapa`).
 *  2. A fotografia nítida, que a partir de `DISSOLVE_DESDE` da altura fica
 *     transparente (uma máscara, `DissolverEmBaixo`) e deixa ver o ambiente --
 *     a mesma fotografia, desfocada: não há aresta, a nitidez é que se perde.
 *  3. Um véu leve no topo (`veuDoTopo`), só para as horas e os botões se lerem.
 *
 * O ambiente acaba em fundo OPACO antes do fim da caixa dele: o desfoque
 * transborda da imagem, e o corte do `overflow:'hidden'` cai sobre cor lisa.
 */
export const DISSOLVE_DESDE = 0.56;
/** Até onde a cor da capa desce, abaixo dela (11/10: era o ambiente desfocado, 330). */
export const EXTENSAO_DO_AMBIENTE = 520;

type Degrade = { cores: readonly [string, string, ...string[]]; paragens: readonly [number, number, ...number[]] };
const veu = (a: number) => `rgba(6,6,8,${a})`;

/** O escurecimento do topo da capa, para as horas e os botões. */
export function veuDoTopo(): Degrade {
  return { cores: [veu(0.42), veu(0)], paragens: [0, 0.2] };
}

/**
 * A cor da capa a descer pela página (11/10, variante A de
 * `docs/perfil-topo.html`), numa caixa com a capa (`alturaDaCapa`) mais a
 * extensão: cheia por trás da capa (é ela que se vê quando a fotografia se
 * dissolve), e a apagar-se devagar até ficar transparente sobre o fundo da
 * app. Sem aresta: nem com a fotografia, nem com a página.
 */
export function degradeDaCorDaCapa(alturaDaCapa: number, corHex: string): Degrade {
  const total = Math.max(1, alturaDaCapa + EXTENSAO_DO_AMBIENTE);
  const capa = Math.min(0.9, Math.max(0.1, alturaDaCapa / total));
  const m = /^#?([0-9a-f]{6})$/i.exec(corHex.trim());
  const v = m ? parseInt(m[1]!, 16) : 0x0a0a0f;
  const cor = (a: number) => `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
  const depois = (f: number) => capa + (1 - capa) * f;
  return {
    cores: [cor(1), cor(0.92), cor(0.6), cor(0.32), cor(0.12), cor(0)],
    paragens: [0, capa, depois(0.3), depois(0.55), depois(0.8), 1],
  };
}

/** O que a caixa da capa tem a mais do que a fotografia, no telemóvel: onde ela se dissolve no ambiente. */
export const FOLGA_DA_CAPA = 40;

/**
 * A altura da capa no telemóvel (5/10): a fotografia INTEIRA (a 3:2 que se
 * escolhe no editor) mais a folga onde o degradê acaba. Era 220 pt fixos para
 * uma fotografia de 260-293 pt, e o fundo dela ficava cortado.
 */
export function alturaDaCapaNoTelemovel(largura: number): number {
  if (!(largura > 0)) return 0;
  return Math.round(largura / RACIO_DA_CAPA + FOLGA_DA_CAPA);
}

/**
 * A altura do cabeçalho do perfil no PC.
 *
 * No telemóvel a caixa é alta e estreita, por isso a capa cabe lá de alto a
 * baixo: vê-se a fotografia toda. No PC a altura era fixa e a largura crescia
 * com a janela, e a conta é impiedosa -- com o recorte a 3:2, uma caixa de
 * 1100x370 mostra metade da fotografia, uma de 1660 mostra um terço, e em ecrã
 * grande sobra uma faixa de 23%. Era isso que fazia o fundo mudar conforme o
 * tamanho da janela e nunca ficar bem em ecrã completo.
 *
 * A correção é a altura acompanhar a largura: com a proporção da CAIXA fixa, a
 * fração da fotografia que se vê deixa de depender do tamanho da janela.
 *
 * Os limites existem pelas duas pontas. O mínimo é o que o conteúdo precisa --
 * avatar, nome, biografia e botões. O máximo impede um cabeçalho que come o
 * ecrã todo num monitor grande, e por isso é também uma fração da altura da
 * janela e não só um número.
 */
export const RACIO_DO_CABECALHO_NO_PC = 3;
export const ALTURA_MINIMA_DO_CABECALHO = 320;
export const ALTURA_MAXIMA_DO_CABECALHO = 560;
/** Um cabeçalho não pode ser quase a janela toda. */
export const FRACAO_MAXIMA_DA_JANELA = 0.52;

export function alturaDoCabecalhoNoPc(largura: number, alturaDaJanela: number): number {
  if (!(largura > 0)) return ALTURA_MINIMA_DO_CABECALHO;
  const tectoDaJanela = alturaDaJanela > 0
    ? Math.max(ALTURA_MINIMA_DO_CABECALHO, alturaDaJanela * FRACAO_MAXIMA_DA_JANELA)
    : ALTURA_MAXIMA_DO_CABECALHO;
  const maximo = Math.min(ALTURA_MAXIMA_DO_CABECALHO, tectoDaJanela);
  return Math.round(Math.min(maximo, Math.max(ALTURA_MINIMA_DO_CABECALHO, largura / RACIO_DO_CABECALHO_NO_PC)));
}
