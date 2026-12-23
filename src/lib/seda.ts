/**
 * Os botões de seda (22/12, `docs/metal-e-seda-maquete.html`; o João: "adorei os botoes
 * cortados de seda quero esses de origem"): cada botão que não toca música é um corte do
 * tecido que passa por trás da app. O metal continua a ser só do som.
 *
 * A cor é a do que toca quando o acento é "Follow the cover"; com o Steel é um cinzento
 * neutro. Aqui vive o que as duas plataformas partilham; o tecido do PC é ao vivo
 * (`desktop/sedaDosBotoes.web.ts`) e o do iPhone são imagens (`scripts/gerar-seda.mjs`).
 */
import type { PaletaDaSala } from './salaDoPalco';

/** Como se mostra que um botão está ligado, sem contorno (o João: "nao gostei do outline"). */
export type SedaLigada = 'luz' | 'cetim';
export const SEDAS_LIGADAS: readonly SedaLigada[] = ['luz', 'cetim'];
/** A luz por trás do tecido, a de origem. */
export const LIGADA_DE_ORIGEM: SedaLigada = 'luz';
export const NOMES_DA_SEDA_LIGADA: Record<SedaLigada, string> = { luz: 'Backlit', cetim: 'Light satin' };
export const lerSedaLigada = (v: unknown): SedaLigada => (SEDAS_LIGADAS.includes(v as SedaLigada) ? v as SedaLigada : LIGADA_DE_ORIGEM);

/** O tecido sem a cor da capa: cinzento, sem azul nenhum. */
export const TECIDO_NEUTRO: PaletaDaSala = [
  { r: 142, g: 143, b: 147 },
  { r: 78, g: 79, b: 83 },
  { r: 112, g: 113, b: 117 },
];

type Cor = PaletaDaSala[number];
const vezes = (c: Cor, k: number): Cor => ({ r: c.r * k, g: c.g * k, b: c.b * k });

/**
 * As três cores do tecido de um botão. Mais escuras do que as da Seda do fundo, para a letra
 * branca se ler em qualquer capa; o lado claro (o "Light satin") quase não tem cor.
 */
export function coresDoTecido(p: PaletaDaSala, claro = false): PaletaDaSala {
  if (claro) return [p[0], p[1], p[2]].map((c) => ({ r: c.r * 0.5 + 118, g: c.g * 0.5 + 118, b: c.b * 0.5 + 118 })) as unknown as PaletaDaSala;
  return [vezes(p[0], 0.5), p[1], vezes(p[2], 0.55)];
}

/** A cor da lâmpada por trás de um botão ligado: a viva da capa, puxada para o branco. */
export function luzDoLigado(p: PaletaDaSala): string {
  const m = (c: number) => Math.round(c + (255 - c) * 0.42);
  return `rgb(${m(p[0].r)},${m(p[0].g)},${m(p[0].b)})`;
}

/** A fita do iPhone em píxeis, e o instante da Seda em que se fez (`scripts/gerar-seda.mjs`). */
export const FITA_DO_IPHONE = { largura: 1080, altura: 180, tempo: 21 } as const;
/** O mesmo tecido no topo de uma janela (o "Enjoying Duotone?", 22/12): dois píxeis por ponto. */
export const TECIDO_DA_JANELA = { largura: 800, altura: 420, tempo: 30 } as const;

/**
 * Que pedaço da fita leva um botão, em pontos: a altura dela dá quatro quintos de fita, e
 * `corte` (de 0 a 1) escolhe onde, para dois botões lado a lado não saírem iguais. Fica-se
 * pela primeira metade, que é onde a cor da capa bate. A largura é a mínima: um botão mais
 * comprido estica a fita (`right: 0`), e não fica nenhuma ponta sem tecido.
 */
export function pedacoDaFita(altura: number, corte: number): { largura: number; altura: number; esquerda: number; cima: number } {
  const alta = altura / 0.8;
  const larga = alta * (FITA_DO_IPHONE.largura / FITA_DO_IPHONE.altura);
  return { largura: larga, altura: alta, esquerda: -(larga - alta) * 0.45 * Math.min(1, Math.max(0, corte)), cima: -alta * 0.1 };
}

/** O corpo do tecido na `cor.png` cheia, de 0 a 255, com a cor do meio neutra (`scripts/gerar-seda.mjs`). */
export const CORPO_CHEIO = 170;
/** A cor do meio com que a fita cinzenta se fez. */
const MEIO_DA_FITA = 0.31 * 255;

/**
 * A cor com que se pinta o corpo do tecido (22/12). A fita do iPhone é cinzenta e só levava as
 * duas luzes da capa; num corte com as cores de uma fotografia (um perfil, um disco), quase tudo
 * ficava cinzento. No PC é a segunda cor da paleta que o pinta, e isto faz a mesma conta. Nem
 * escura de mais (o tecido sumia-se) nem clara de mais (a letra é branca).
 */
export function corDoCorpo(p: PaletaDaSala): Cor {
  const c = p[1], l = Math.max(1, c.r * 0.3 + c.g * 0.59 + c.b * 0.11);
  // Um tom quase preto não se puxa mais de três vezes e meia (saía uma cor que a foto não tem):
  // o que falta até se ver o tecido é cinzento.
  const k = Math.min(3.5, Math.min(96, Math.max(58, l)) / l), falta = Math.max(0, 58 - l * k);
  const v = (x: number) => Math.min(255, (x * k + falta) * (CORPO_CHEIO / MEIO_DA_FITA));
  return { r: v(c.r), g: v(c.g), b: v(c.b) };
}

/** O corte de um botão, tirado do nome dele: sempre o mesmo, e diferente do vizinho. */
export function corteDoNome(nome: string): number {
  let h = 7;
  for (let i = 0; i < nome.length; i++) h = (h * 31 + nome.charCodeAt(i)) % 997;
  return h / 996;
}

/**
 * O mesmo tecido, visto de perto: a câmara chega-se à fita, que passa a encher a tela, e as
 * pregas ficam mais fundas para se verem em 40 píxeis de altura. O teste confirma que cada
 * troca encontra a sua linha (`test-seda.ts`).
 */
export const TROCAS_DO_TECIDO: readonly (readonly [string, string])[] = [
  ['vec3 ro=vec3(-1.95,-.6,7.7)', 'vec3 ro=vec3(-.2,-.1,3.8)'],
  ['ro.xy*=rot(-.42);rd.xy*=rot(-.42);', 'ro.xy*=rot(-.16);rd.xy*=rot(-.16);'],
  ['col*=smoothstep(-.05,.42,uv.y);', ''],
  ['uTint,.3)*.5*exp', 'uTint,.3)*.24*exp'],
  ['uC1*1.15', 'uC1*.95'],
  ['const float LW=.62;', 'const float LW=3.;'],
  ['uTint,uCaixa;', 'uTint;'],
  ['(-uCaixa-ro)*inv,tb=(uCaixa-ro)*inv', '(-vec3(12.,3.6,1.6)-ro)*inv,tb=(vec3(12.,3.6,1.6)-ro)*inv'],
  ['p.yz*=rot(p.x*.5+t*1.1+.6+', 'p.yz*=rot(.05+.16*sin(p.x*.45+t*.9)+0.*'],
  ['p.z-=.045*sin(p.y*5.+p.x*1.1-uT*.9);', 'p.z-=.15*sin(p.y*2.8+p.x*2.3-uT*.4)+.02*sin(p.y*5.5+p.x*1.9+uT*.3);'],
];

// --- O fio do Smart shuffle (22/12, `docs/smart-shuffle-maquete.html`, a opção B) -------
/**
 * O João: "nao quero que mude completamente ... quero uma animaçao a entrar em fio tecido!".
 * O tecido é o mesmo do Shuffle, com as mesmas pregas: por cima dele, um fio claro em cada
 * quatro (como as músicas novas na lista) entra na trama da esquerda para a direita. Quem o
 * mostra desenha as duas fitas no mesmo instante, e só descobre a segunda.
 */
const FIM_DO_TECIDO = 'return aresta(c,n,rd,q,px);';
/** O shader do tecido já com a trama. `claro` é o do "Light satin", em que o fio tem de escurecer. */
export function comFio(fs: string, claro = false): string {
  if (!fs.includes(FIM_DO_TECIDO)) throw new Error('o shader da Seda mudou: o fio não tem onde entrar');
  return fs.replace(FIM_DO_TECIDO, `{float fu=(q.y+q.x*.46)*4.6,fk=floor(fu+.5),fd=abs(fu-fk),fw=max(.055,4.6*px*.75),fi=1.-smoothstep(fw*.45,fw,fd);
   float corre=pow(.5+.5*sin((q.x-uT*.42+fk*1.9)*1.25),9.);vec3 lu=mix(uC3/max(max(uC3.r,uC3.g),max(uC3.b,.05)),vec3(1.),.5);
   if(mod(fk,4.)<.5)c=mix(c,${claro ? 'uC3*(.10+.5*corre)' : 'lu*(.26+1.5*corre)'},fi);else c*=1.-fi*${claro ? '.10' : '.30'};}
  ${FIM_DO_TECIDO}`);
}
/** A cor do fio claro: a terceira da capa, a meio caminho do branco (a mesma conta do shader). */
export function corDoFio(p: PaletaDaSala): string {
  const c = p[2], m = Math.max(c.r, c.g, c.b, 1);
  const v = (x: number) => Math.round((x / m * 0.5 + 0.5) * 255);
  return `rgb(${v(c.r)},${v(c.g)},${v(c.b)})`;
}
/** Quanto leva o fio a entrar e a sair (ms), e a curva dele nas duas plataformas. */
export const FIO_A_ENTRAR_MS = 1150, FIO_A_SAIR_MS = 650;
export const CURVA_DO_FIO = [0.35, 0.05, 0.2, 1] as const;
export const CURVA_DO_FIO_EM_CSS = `cubic-bezier(${CURVA_DO_FIO.join(',')})`;

/** Quanto o tecido do iPhone anda quando se carrega nele (pontos), e quanto leva a assentar. */
export const TOQUE_NA_SEDA = { tecido: 7, luz: -11, folga: 14, carregarMs: 220, assentarMs: 950 } as const;

/**
 * A cor da seta nova do símbolo do Smart shuffle (o leitor e a fila, onde não cabe tecido):
 * a cor da capa que mais se afasta da principal, clareada para se ler; numa capa de um tom só, a
 * principal clareada; sem cor nenhuma, um cinzento do meio. No cetim claro escurece-se.
 */
export function corDaSetaNova(p: PaletaDaSala, noCetim = false): string {
  const tom = (c: Cor): number | null => {
    const M = Math.max(c.r, c.g, c.b), d = M - Math.min(c.r, c.g, c.b);
    if (d < 14) return null;
    return ((M === c.r ? (c.g - c.b) / d : M === c.g ? 2 + (c.b - c.r) / d : 4 + (c.r - c.g) / d) * 60 + 360) % 360;
  };
  const t0 = tom(p[0]);
  const longe = (c: Cor): number => {
    const t = tom(c);
    if (t === null || t0 === null) return 0;
    const x = Math.abs(t - t0);
    return Math.min(x, 360 - x);
  };
  const outra = longe(p[1]) > longe(p[2]) ? p[1] : p[2];
  const escolhida = longe(outra) > 24 ? outra : t0 === null ? null : p[0];
  if (!escolhida) return noCetim ? 'rgb(98,99,106)' : 'rgb(158,160,168)';
  const k = 205 / Math.max(escolhida.r, escolhida.g, escolhida.b, 1);
  const v = (x: number) => Math.round(x * k + ((noCetim ? 0 : 255) - x * k) * (noCetim ? 0.52 : 0.4));
  return `rgb(${v(escolhida.r)},${v(escolhida.g)},${v(escolhida.b)})`;
}

/** O símbolo do shuffle do Ionicons (512 × 512) em duas metades: a que fica e a seta nova. */
export const SETA_DO_SHUFFLE = 'M400 304l48 48-48 48M64 160h85.19a80 80 0 0166.56 35.62l80.5 120.76A80 80 0 00362.81 352H416';
export const SETA_NOVA_DO_SHUFFLE = 'M400 112l48 48-48 48M64 352h85.19a80 80 0 0066.56-35.62L230 295M416 160h-53.19a80 80 0 00-66.56 35.62L282 217';

/**
 * Uma fotografia quase sem cor dá seda prateada (22/12). A `paletaDaSala` puxa pela saturação, e
 * num preto a menor diferença entre os três canais conta como muita: uma fotografia a preto e
 * branco dava um tecido verde. Aqui mede-se a cor que lá está mesmo (a célula com mais).
 */
export function comACorQueHa(p: PaletaDaSala, celulas: readonly { r: number; g: number; b: number }[] | null | undefined): PaletaDaSala {
  if (!celulas?.length) return p;
  const maior = Math.max(...celulas.map((c) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)));
  const t = Math.min(1, Math.max(0, (maior - 8) / 20)), q = t * t * (3 - 2 * t);
  if (q === 1) return p;
  return p.map((c) => {
    const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11, v = (x: number) => l + (x - l) * q;
    return { r: v(c.r), g: v(c.g), b: v(c.b) };
  }) as unknown as PaletaDaSala;
}

/**
 * As cores da seda de um perfil (22/12, o João: "que o cortado de seda tenha as cores do
 * background de cada perfil"): as da fotografia, menos vivas, porque o tecido fica encostado a
 * ela e a paleta da Seda puxa pela cor mais viva que lá houver.
 */
export function coresDoPerfil(p: PaletaDaSala): PaletaDaSala {
  return p.map((c) => {
    const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11, v = (x: number) => x + (l - x) * 0.38;
    return { r: v(c.r), g: v(c.g), b: v(c.b) };
  }) as unknown as PaletaDaSala;
}

/** O tecido em luz: o que o Metal ilumina, e não a cor do ecrã. */
const EM_LUZ = 1.85;
const emLuz = (c: Cor, brilho: number): PaletaDaSala => {
  const M = Math.max(c.r, c.g, c.b, 1), luz = [c.r, c.g, c.b].map((x) => (x / M) ** EM_LUZ);
  const de = (k: number): Cor => ({ r: luz[0]! * k * brilho * 255, g: luz[1]! * k * brilho * 255, b: luz[2]! * k * brilho * 255 });
  return [de(0.88), de(0.42), de(0.62)];
};
/** O tecido do tema (o da Home e do mini, `useTheme().tecido`) para a seda nativa: a mesma cor viva, como luz. */
export const tecidoEmLuz = (paleta: PaletaDaSala): PaletaDaSala => emLuz(paleta[0], 1);

/**
 * As cores do tecido de uma página que é o próprio pano (o artista e as playlists, 23/12). O João, na
 * maquete: "o exemplo que deste a cor da seda não combina bem". Era um castanho rosado ao lado de um
 * casaco vermelho, por duas razões: a paleta da Seda leva um segundo tom qualquer que haja na
 * fotografia, e os valores dela são os do ecrã, que tratados como luz saem lavados.
 *
 * Aqui o tecido é de uma cor só, a que a fotografia tem mais: cada célula vota no tom dela com a cor
 * que tem, e ganha o tom com mais votos à volta. Entra já como luz (`EM_LUZ`), que é o que lhe dá o
 * fundo, e uma fotografia escura dá um tecido mais escuro. Quase sem cor, dá seda prateada.
 */
export function coresDaFoto(celulas: readonly Cor[] | null | undefined): PaletaDaSala {
  const lista = celulas?.length ? celulas : null;
  if (!lista) return TECIDO_NEUTRO;
  const tons = lista.map((c) => {
    const M = Math.max(c.r, c.g, c.b), d = M - Math.min(c.r, c.g, c.b);
    const tom = d < 1 ? 0 : (((M === c.r ? (c.g - c.b) / d : M === c.g ? 2 + (c.b - c.r) / d : 4 + (c.r - c.g) / d) + 6) % 6) / 6;
    return { c, tom, peso: (d / 255) ** 1.5 };
  });
  const perto = (a: number, b: number) => { const x = Math.abs(a - b); return Math.max(0, 1 - Math.min(x, 1 - x) / 0.09); };
  let melhor = tons[0]!, votos = -1;
  for (const t of tons) {
    const v = tons.reduce((s, o) => s + o.peso * perto(t.tom, o.tom), 0) * (0.6 + t.peso ** 0.5);
    if (v > votos) { votos = v; melhor = t; }
  }
  // A cor média do tom que ganhou, com mais voz para quem tem mais cor.
  let r = 0, g = 0, b = 0, soma = 0, claro = 0;
  for (const t of tons) {
    const p = t.peso * perto(melhor.tom, t.tom);
    r += t.c.r * p; g += t.c.g * p; b += t.c.b * p; soma += p;
    claro += (t.c.r * 0.3 + t.c.g * 0.59 + t.c.b * 0.11) / 255 / tons.length;
  }
  const cor = soma > 0 ? { r: r / soma, g: g / soma, b: b / soma } : melhor.c;
  // As células são médias, e uma média perde cor: devolve-se-lhe a que o branco do fundo tirou, menos numa fotografia quase cinzenta.
  const M = Math.max(cor.r, cor.g, cor.b, 1), d = M - Math.min(cor.r, cor.g, cor.b);
  // Dois pontos vermelhos numa fotografia a preto e branco não a tornam vermelha: conta quanto dela tem a cor.
  const parte = Math.min(1, Math.max(0, (soma / tons.length - 0.007) / 0.012));
  const q = Math.min(1, Math.max(0, (d - 8) / 26)) * parte, puxa = q * q * (3 - 2 * q) * Math.min(1.6, 1 + 0.85 * (1 - d / M));
  const forte = { r: Math.max(0, M - (M - cor.r) * puxa), g: Math.max(0, M - (M - cor.g) * puxa), b: Math.max(0, M - (M - cor.b) * puxa) };
  // Uma fotografia escura dá um tecido mais escuro.
  return emLuz(forte, Math.min(1, Math.max(0.62, 0.55 + claro * 1.1)));
}
