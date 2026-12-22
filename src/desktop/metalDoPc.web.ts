/**
 * O metal dos plays no PC (22/12, `lib/metal.ts`): pinta o metal escolhido uma vez e
 * entrega-o ao CSS em variáveis no `:root`. Quem o usa são as regras do
 * `DiscoDeMetal.web.ts` (os discos e as pílulas), por isso mudar de metal nas Definições
 * muda todos os botões no mesmo instante, sem um React a redesenhar.
 *
 * Pinta-se aqui e não vem em ficheiro porque a janela tem a escala que o Windows der
 * (100, 125, 150 %…): com pelo menos 2 píxeis por ponto os riscos ficam nítidos em todas.
 * Custa uns 20 ms, uma vez por metal. As duas janelas (a principal e o mini leitor) são
 * documentos diferentes com a mesma preferência: o mini ouve-a mudar pelo `storage`.
 */
import {
  BISEL_DA_PILULA, CORRIDA_DA_PILULA, lerMetal, PARAGENS_DO_BISEL, pintarDisco, pintarFaceDaPilula, pintarLuzDaPilula, TINTA_DO_METAL,
  type Metal, type Pixeis,
} from '../lib/metal';
import { rodarReflexo } from './DiscoDeMetal.web';

/** A chave da preferência (`setMetalDosBotoes`, lib/prefs.ts): no PC o AsyncStorage é o localStorage. */
export const CHAVE_DO_METAL = 'pref:metalDosBotoes';

/** Os dois desenhos do disco, em pontos: o da barra (e os mais pequenos) e o dos grandes (`metal-g`). */
const PEQUENO = 36, GRANDE = 64;
const PILULA = { largura: 160, altura: 42 };

export function metalGuardado(): Metal {
  try { return lerMetal(localStorage.getItem(CHAVE_DO_METAL)); } catch { return lerMetal(null); }
}

function imagem(p: Pixeis): string {
  const c = document.createElement('canvas');
  c.width = p.largura; c.height = p.altura;
  const g = c.getContext('2d');
  if (!g) throw new Error('sem canvas');
  const d = g.createImageData(p.largura, p.altura);
  d.data.set(p.dados);
  g.putImageData(d, 0, 0);
  return `url(${c.toDataURL('image/png')})`;
}

const pintados = new Map<Metal, Record<string, string>>();
function pintar(metal: Metal): Record<string, string> {
  const feito = pintados.get(metal);
  if (feito) return feito;
  const escala = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));
  const p = pintarDisco(metal, PEQUENO, escala), g = pintarDisco(metal, GRANDE, escala);
  const novo = {
    '--metal-disco': imagem(p.corpo), '--metal-luz': imagem(p.luz),
    '--metal-disco-g': imagem(g.corpo), '--metal-luz-g': imagem(g.luz),
    '--metal-face': imagem(pintarFaceDaPilula(metal, PILULA.largura, PILULA.altura, escala)),
    '--metal-luz-da-face': imagem(pintarLuzDaPilula(metal, PILULA.largura, PILULA.altura, escala)),
  };
  pintados.set(metal, novo);
  return novo;
}

/** Põe o metal na página. Sem canvas ficam os degradês das regras, e as tintas certas. */
export function aplicarMetal(metal: Metal): void {
  const s = document.documentElement.style;
  const t = TINTA_DO_METAL[metal], b = BISEL_DA_PILULA[metal];
  s.setProperty('--metal-tinta', t.cor);
  s.setProperty('--metal-gravado', t.gravado);
  s.setProperty('--metal-contagem', t.contagem);
  s.setProperty('--metal-fundo', t.fundo);
  s.setProperty('--metal-bisel', `linear-gradient(180deg, ${b.map((c, i) => `${c} ${PARAGENS_DO_BISEL[i]! * 100}%`).join(', ')})`);
  s.setProperty('--metal-polido', `linear-gradient(180deg, ${t.polido[0]} 0%, ${t.polido[1]} 48%, ${t.polido[2]} 100%)`);
  try {
    for (const [nome, valor] of Object.entries(pintar(metal))) s.setProperty(nome, valor);
  } catch { /* ficam os degradês */ }
}

/**
 * A luz muda de sítio quando se carrega. O play da barra, do palco, do modo limpo e do mini
 * leitor rodam-na pelo estado (`rodarReflexo`, na pausa e no play); os que não têm pausa
 * (`metal-toque`) dão um quarto de volta a cada clique, e numa pílula ela corre para o lado.
 * Um só ouvinte para todos, também com o teclado (o Enter dispara um `click`).
 */
function aoCarregar(e: Event): void {
  const alvo = e.target instanceof Element ? e.target : null;
  const pilula = alvo?.closest<HTMLElement>('[data-dt~="pilula-metal"]');
  if (pilula) {
    const longe = `${CORRIDA_DA_PILULA * 100}%`;
    pilula.style.setProperty('--corrida', pilula.style.getPropertyValue('--corrida') === longe ? '0%' : longe);
    return;
  }
  const disco = alvo?.closest('[data-dt~="metal-toque"]');
  if (disco) rodarReflexo(disco.querySelector<HTMLElement>('[data-dt~="reflexo"]'), true);
}

/** Ao arrancar, uma vez por documento. */
export function arrancarMetal(): void {
  aplicarMetal(metalGuardado());
  document.addEventListener('click', aoCarregar, true);
  // Só chega às OUTRAS janelas: é assim que o mini leitor muda com as Definições abertas.
  window.addEventListener('storage', (e) => { if (e.key === CHAVE_DO_METAL) aplicarMetal(metalGuardado()); });
}
