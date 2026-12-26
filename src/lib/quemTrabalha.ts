/**
 * Quem trabalha com a app aberta (22/12, os relatórios de bateria do João): os números diziam
 * QUANTO o JavaScript gasta (10% de um núcleo com a app parada, 500 a 960 MB alocados por
 * minuto) e nunca QUEM. Aqui contam-se, por ecrã e com ou sem música, os redesenhos do React,
 * os componentes que os começam e a memória que se aloca. Sai no relatório de reprodução.
 *
 * O React de produção avisa de cada desenho se houver um `__REACT_DEVTOOLS_GLOBAL_HOOK__`
 * antes de ele carregar (`instalarContadorDoReact`, a 1.ª linha do `index.ts`). Percorrem-se
 * só os ramos que mudaram, no máximo quatro vezes por segundo. Nada disto escreve nem pede à rede.
 */

type Fibra = { tag: number; flags: number; type: any; child: Fibra | null; sibling: Fibra | null; alternate: Fibra | null };

const ENTRE_LEITURAS_MS = 250;
const TETO_DE_FIBRAS = 1500;
/** Os que desenham com uma função ou uma classe: 0 função, 1 classe, 11 forwardRef, 15 memo. */
const DESENHAM = new Set([0, 1, 11, 15]);

const nomeDe = (f: Fibra): string => f.type?.displayName || f.type?.name || f.type?.render?.displayName || f.type?.render?.name || '?';

/** Os componentes que começaram este desenho: os mais de cima com trabalho feito. Os de dentro vão por arrasto. */
export function quemDesenhou(raiz: Fibra | null): string[] {
  const nomes: string[] = [];
  let vistas = 0;
  const descer = (f: Fibra) => {
    // O mesmo filho dos dois lados: o React não entrou aqui, e as marcas são de um desenho antigo.
    if (!f.alternate || f.child === f.alternate.child) return;
    for (let c = f.child; c && vistas < TETO_DE_FIBRAS; c = c.sibling) {
      vistas++;
      if (!c.alternate) continue;
      if (DESENHAM.has(c.tag) && (c.flags & 1)) nomes.push(nomeDe(c));
      else descer(c);
    }
  };
  if (raiz) descer(raiz);
  return nomes;
}

export type TrabalhoDoEcra = { ms: number; desenhos: number; mb: number; quem: Map<string, number> };
const porEcra = new Map<string, TrabalhoDoEcra>();
let agoraEm: TrabalhoDoEcra | null = null;
let ultimaLeitura = 0;

export function contarDesenho(raiz: { current: Fibra | null }, agora: number = Date.now()): void {
  const t = agoraEm;
  if (!t) return;
  t.desenhos++;
  if (agora - ultimaLeitura < ENTRE_LEITURAS_MS) return;
  ultimaLeitura = agora;
  for (const nome of new Set(quemDesenhou(raiz.current))) t.quem.set(nome, (t.quem.get(nome) ?? 0) + 1);
}

/** O ecrã de agora ('Search, idle'), ou nulo com a app escondida. */
export function trabalharEm(chave: string | null): void {
  if (!chave) { agoraEm = null; return; }
  let t = porEcra.get(chave);
  if (!t) porEcra.set(chave, t = { ms: 0, desenhos: 0, mb: 0, quem: new Map() });
  agoraEm = t;
}
export function juntarAoEcra(chave: string, ms: number, mb: number): void {
  const t = porEcra.get(chave);
  if (t) { t.ms += Math.max(0, ms); t.mb += Math.max(0, mb); }
}

/**
 * Quem quer saber o instante em que cada desenho acaba, e o dos efeitos dele (26/12, a
 * abertura do leitor: `state/medicaoDaAbertura.ts`). Um só ouvinte, e só enquanto mede.
 */
type OuvinteDeDesenhos = (fase: 'desenho' | 'efeitos', quem: () => string[], comEfeitos: boolean) => void;
/** As marcas com que o ReactFabric decide se um desenho tem efeitos por correr (`flushSpawnedWork`). */
const TEM_EFEITOS = 10256;
const temEfeitos = (f: any): boolean => (((f?.flags ?? 0) | (f?.subtreeFlags ?? 0)) & TEM_EFEITOS) !== 0;
let ouvinte: OuvinteDeDesenhos | null = null;
export function ouvirDesenhos(fn: OuvinteDeDesenhos | null): void { ouvinte = fn; }

export function instalarContadorDoReact(g: any = globalThis): boolean {
  // No PC não se mede, e com as ferramentas do React ligadas o gancho é delas.
  if (typeof g.document !== 'undefined' || g.__REACT_DEVTOOLS_GLOBAL_HOOK__) return false;
  g.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, isDisabled: false, renderers: new Map(),
    inject: () => 1,
    onCommitFiberRoot: (_id: number, raiz: any) => { ouvinte?.('desenho', () => quemDesenhou(raiz.current), temEfeitos(raiz.current)); contarDesenho(raiz); },
    onPostCommitFiberRoot() { ouvinte?.('efeitos', () => [], false); }, onCommitFiberUnmount() {}, onScheduleFiberRoot() {}, setStrictMode() {}, checkDCE() {},
  };
  return true;
}

/** Uma visita curta também entra se alocou muito: na 9.2.2 o grosso da memória estava em ecrãs de segundos. */
const MUITA_MEMORIA_MB = 150;
/** Os ecrãs com pelo menos meio minuto (ou muita memória), o que mais tempo teve primeiro. */
export function textoDeQuemTrabalha(ecras: ReadonlyMap<string, TrabalhoDoEcra> = porEcra): string[] {
  const linhas = [...ecras].filter(([, t]) => t.ms >= 30_000 || (t.ms >= 1000 && t.mb >= MUITA_MEMORIA_MB)).sort((a, b) => b[1].ms - a[1].ms).slice(0, 10).map(([chave, t]) => {
    const min = t.ms / 60_000;
    const quem = [...t.quem].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, v]) => `${n} ${v}`).join(', ');
    return `  ${chave}: ${min.toFixed(1)} min, ${Math.round(t.desenhos / min)} redraws/min, ${Math.round(t.mb / min)} MB/min${quem ? ` | ${quem}` : ''}`;
  });
  return linhas.length ? ['who works, by screen (redraws started by, sampled up to 4 times a second):', ...linhas] : [];
}
