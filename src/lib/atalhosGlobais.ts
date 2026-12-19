/**
 * Os atalhos GLOBAIS do PC (os que valem com outra app à frente), do lado da
 * página (19/12, o passo B do PLANO-PC-2026-12-19): validar, normalizar,
 * converter a tecla carregada, os conflitos e o aviso do AltGr. É a mesma lógica
 * do `electron/atalhos.cjs`, que ficou com o Electron; no Tauri a página decide
 * aqui e manda à casca o atalho já feito (`desktop/src/atalhos.rs` só confirma
 * a ação e a tecla, regista e guarda). `scripts/test-atalhos-globais.ts` passa os
 * mesmos casos pelos dois.
 *
 * NENHUM vem posto (decisão do João a 24/9). As teclas de média (play/pausa,
 * seguinte, anterior do teclado) não são atalhos: vão pela sessão de média do
 * Windows, e pedi-las tirava a Duotone dos controlos do Windows.
 *
 * Puro e sem imports.
 */

/** As ações, numa lista fechada: a casca recusa outra. */
export const ACOES_GLOBAIS = [
  'tocar-pausa', 'seguinte', 'anterior', 'guardar',
  'volume-mais', 'volume-menos', 'avancar-10', 'recuar-10',
  'shuffle', 'repeat', 'pesquisar', 'mostrar-janela', 'mini-leitor',
] as const;
export type AcaoGlobal = (typeof ACOES_GLOBAIS)[number];

/** As que a casca faz sozinha; as outras chegam à página pelo `onAtalho`. */
export const DA_CASCA: readonly AcaoGlobal[] = ['mostrar-janela', 'mini-leitor'];

const MODIFICADORES = ['Ctrl', 'Alt', 'Shift', 'Super'] as const;
const SINONIMOS: Record<string, string | null> = {
  control: 'Ctrl', ctrl: 'Ctrl', commandorcontrol: 'Ctrl', cmdorctrl: 'Ctrl',
  alt: 'Alt', option: 'Alt', altgr: null,
  shift: 'Shift',
  super: 'Super', meta: 'Super', win: 'Super', windows: 'Super', command: 'Super', cmd: 'Super',
};

/** As teclas com nome e a pontuação que um atalho aceita (as mesmas do Rust, `atalhos.rs`). */
export const TECLAS_COM_NOME = [
  'Space', 'Tab', 'Backspace', 'Delete', 'Insert', 'Enter', 'Up', 'Down', 'Left', 'Right',
  'Home', 'End', 'PageUp', 'PageDown', 'Plus',
] as const;
export const PONTUACAO = [',', '.', '/', ';', "'", '[', ']', '\\', '-', '=', '`'] as const;
const NOMES_DE_TECLAS: Record<string, string | null> = { return: 'Enter', esc: null, escape: null, pageup: 'PageUp', pagedown: 'PageDown' };

/** A tecla principal, normalizada, ou `null` se não pode ser atalho. */
function normalizarTecla(bruta: string): string | null {
  const t = String(bruta || '').trim();
  if (!t) return null;
  if (/^[a-z]$/i.test(t)) return t.toUpperCase();
  if (/^[0-9]$/.test(t)) return t;
  const f = /^f([1-9]|1[0-9]|2[0-4])$/i.exec(t);
  if (f) return `F${f[1]}`;
  if ((PONTUACAO as readonly string[]).includes(t)) return t;
  const baixa = t.toLowerCase();
  if (baixa in NOMES_DE_TECLAS) return NOMES_DE_TECLAS[baixa];
  return TECLAS_COM_NOME.find((n) => n.toLowerCase() === baixa) ?? null;
}

/**
 * "shift+ctrl+p" → "Ctrl+Shift+P": os modificadores sempre pela mesma ordem, e
 * por isso dois atalhos escritos de maneiras diferentes reconhecem-se. `null`
 * se não é um atalho que se leia.
 */
export function normalizar(texto: unknown): string | null {
  if (typeof texto !== 'string' || texto.length > 60) return null;
  // "Plus" é a tecla +, porque o + separa as partes.
  const partes = texto.split('+').map((p) => p.trim()).filter(Boolean);
  if (!partes.length) return null;
  const mods = new Set<string>();
  let tecla: string | null = null;
  for (const p of partes) {
    const m = SINONIMOS[p.toLowerCase()];
    if (m === null) return null;
    if (m) { mods.add(m); continue; }
    if (tecla) return null;
    tecla = normalizarTecla(p);
    if (!tecla) return null;
  }
  if (!tecla) return null;
  return [...MODIFICADORES.filter((m) => mods.has(m)), tecla].join('+');
}

export type ErroDoAtalho = 'invalido' | 'sem-modificador' | 'acao-desconhecida' | 'em-uso-na-app' | 'em-uso-noutra-app';

/**
 * Pode ser um atalho GLOBAL? Apanha a tecla em todas as apps, por isso uma tecla
 * sozinha (ou só com Shift, que é escrever maiúsculas) roubava a escrita ao PC
 * inteiro. F13–F24 não existem em quase nenhum teclado e são o que as teclas
 * programáveis mandam: essas podem ir sozinhas.
 */
export function validar(texto: unknown): { ok: true; accelerator: string } | { ok: false; erro: ErroDoAtalho } {
  const a = normalizar(texto);
  if (!a) return { ok: false, erro: 'invalido' };
  const partes = a.split('+');
  const tecla = partes[partes.length - 1];
  const mods = partes.slice(0, -1);
  const soltaPermitida = /^F(1[3-9]|2[0-4])$/.test(tecla);
  if (!soltaPermitida && !mods.some((m) => m !== 'Shift')) return { ok: false, erro: 'sem-modificador' };
  return { ok: true, accelerator: a };
}

export type TeclaCarregada = { code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean };

const TECLAS_DO_CODE: Record<string, string> = {
  Space: 'Space', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert',
  Enter: 'Enter', NumpadEnter: 'Enter', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
  Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', NumpadAdd: 'Plus', NumpadSubtract: '-',
};

/**
 * O `keydown` → atalho. Pelo `code` (a posição da tecla) e não pelo `key`, que
 * com o Shift ou o AltGr já vem transformado ("!" em vez de "1"). `null`
 * enquanto só há modificadores carregados, ou numa tecla que não pode ser.
 */
export function doEvento(e: TeclaCarregada | null | undefined): string | null {
  if (!e || typeof e.code !== 'string') return null;
  const c = e.code;
  let m: RegExpExecArray | null;
  let tecla: string | null = null;
  if ((m = /^Key([A-Z])$/.exec(c))) tecla = m[1];
  else if ((m = /^Digit([0-9])$/.exec(c))) tecla = m[1];
  else if ((m = /^Numpad([0-9])$/.exec(c))) tecla = m[1];
  else if ((m = /^F([1-9]|1[0-9]|2[0-4])$/.exec(c))) tecla = `F${m[1]}`;
  else if ((m = /^Arrow(Up|Down|Left|Right)$/.exec(c))) tecla = m[1];
  else tecla = TECLAS_DO_CODE[c] ?? null;
  if (!tecla) return null;
  const mods: string[] = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Super');
  return [...mods, tecla].join('+');
}

/**
 * No Windows o AltGr chega como Ctrl+Alt. No teclado português, Ctrl+Alt+7 é a
 * `{`: um atalho global aí deixava de a escrever em todas as apps. Não se
 * proíbe, avisa-se.
 */
const ALTGR_PT: Record<string, string> = { 2: '@', 3: '£', 4: '§', 7: '{', 8: '[', 9: ']', 0: '}', E: '€', '=': '}' };
export function avisoDeAltGr(texto: unknown): string | null {
  const a = normalizar(texto);
  if (!a) return null;
  const partes = a.split('+');
  const mods = partes.slice(0, -1);
  if (mods.length !== 2 || mods[0] !== 'Ctrl' || mods[1] !== 'Alt') return null;
  return ALTGR_PT[partes[partes.length - 1]] ?? null;
}

export type MapaDeAtalhos = Partial<Record<AcaoGlobal, string>>;

const eAcao = (acao: unknown): acao is AcaoGlobal => (ACOES_GLOBAIS as readonly unknown[]).includes(acao);

/** O que está gravado → só as entradas válidas, de ações conhecidas, sem repetidos. */
export function lerAtalhos(guardado: unknown): MapaDeAtalhos {
  const saida: MapaDeAtalhos = {};
  if (!guardado || typeof guardado !== 'object') return saida;
  const usados = new Set<string>();
  for (const acao of ACOES_GLOBAIS) {
    const v = validar((guardado as Record<string, unknown>)[acao]);
    if (!v.ok || usados.has(v.accelerator)) continue;
    usados.add(v.accelerator);
    saida[acao] = v.accelerator;
  }
  return saida;
}

/** Que outra ação da app já usa este atalho (ou `null`). */
export function conflito(atalhos: MapaDeAtalhos | null | undefined, acao: string, texto: unknown): AcaoGlobal | null {
  const a = normalizar(texto);
  if (!a) return null;
  for (const [outra, usado] of Object.entries(atalhos ?? {})) {
    if (outra !== acao && usado === a) return outra as AcaoGlobal;
  }
  return null;
}

export type DefinicaoDoAtalho =
  | { ok: true; atalhos: MapaDeAtalhos; accelerator?: string }
  | { ok: false; erro: ErroDoAtalho; outra?: AcaoGlobal };

/** O novo mapa com este atalho (ou sem ele, com `null`/""), ou o erro. */
export function definir(atalhos: unknown, acao: string, texto: string | null): DefinicaoDoAtalho {
  if (!eAcao(acao)) return { ok: false, erro: 'acao-desconhecida' };
  const base = lerAtalhos(atalhos);
  if (texto === null || texto === '') {
    const semEste = { ...base };
    delete semEste[acao];
    return { ok: true, atalhos: semEste };
  }
  const v = validar(texto);
  if (!v.ok) return v;
  const outra = conflito(base, acao, v.accelerator);
  if (outra) return { ok: false, erro: 'em-uso-na-app', outra };
  return { ok: true, atalhos: { ...base, [acao]: v.accelerator }, accelerator: v.accelerator };
}
