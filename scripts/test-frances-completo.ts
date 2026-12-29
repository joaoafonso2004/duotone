/**
 * O francês sem frases em inglês (23/12, auditoria M10).
 *
 * Lê os ecrãs e os componentes do iPhone e tira de lá o que se mostra: o texto escrito
 * dentro dos elementos, as props que são texto (`title`, `placeholder`,
 * `accessibilityLabel`…) e as frases dos avisos. Cada uma tem de sair diferente do
 * tradutor a sério, ou estar em `IGUAIS` (a palavra é a mesma em francês).
 *
 * Correr: node --experimental-strip-types scripts/test-frances-completo.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { FR } from '../src/i18n/fr.ts';
import { criarTradutor } from '../src/i18n/motor.ts';

const traduzir = criarTradutor(FR);

/** O que se escreve igual em francês, os nomes próprios, e os sinais. */
const IGUAIS = new Set<string>([
  'DUOTONE', 'Duotone', 'CarPlay', 'Bluetooth', 'iOS', 'Windows', 'Liquid Glass', 'Scrobbling', 'Social',
  'open.spotify.com/playlist/…', 'youtube.com/playlist?list=…', '{…} dB',
  'Zoom', 'RADIO', 'Radio', 'Message', 'Message…', 'Album', 'Albums', 'Tempo', 'Podcast', 'Podcasts', 'PODCAST', 'Photo', 'Pause',
  'Versions', 'Notes', 'Options', 'Minutes', 'Bio', 'Playlist', 'Playlists', 'PLAYLIST', 'Cache', 'Mix', 'Top',
  // Montadas em pedaços: as versões inteiras estão no dicionário.
  'New {…}', '{…} {…} in the background{…}', '{…} played {…} · {…}',
]);

const PROPS = new Set(['title', 'subtitle', 'titulo', 'subtitulo', 'frase', 'rotulo', 'label', 'nota', 'placeholder', 'corpo', 'texto',
  'accessibilityLabel', 'accessibilityHint', 'legenda']);
const AVISOS = new Set(['avisarErro', 'avisarFeito', 'avisarInfo', 'mensagemDeErro', 'setError', 'setErro', 'setInfo']);

const ficheiros: string[] = [];
const anda = (pasta: string) => {
  for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
    const f = path.join(pasta, e.name).replace(/\\/g, '/');
    if (e.isDirectory()) anda(f);
    else if (/\.tsx$/.test(f) && !/\.web\.tsx$/.test(f)) ficheiros.push(f);
  }
};
for (const p of ['src/components', 'src/screens', 'src/navigation']) anda(p);

const falta = new Map<string, string>();
let vistos = 0;
/** `valores`: as variáveis de um molde, primeiro como números e depois como texto. */
const ver = (f: string, pedacos: string[]) => {
  const experimentar = (v: string) => pedacos.join(v).replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const nu = experimentar('');
  if (!/[A-Za-z]{2}/.test(nu) || /^[a-z0-9-]+$/.test(nu)) return;
  vistos += 1;
  const mostrado = experimentar('{…}');
  if (IGUAIS.has(mostrado)) return;
  if (['7', 'Zzq'].some((v) => traduzir(experimentar(v)) !== experimentar(v))) return;
  if (!falta.has(mostrado)) falta.set(mostrado, f);
};
const texto = (f: string, n: ts.Node | undefined): void => {
  if (!n) return;
  if (ts.isJsxExpression(n)) return texto(f, n.expression);
  if (ts.isParenthesizedExpression(n)) return texto(f, n.expression);
  if (ts.isStringLiteralLike(n)) return ver(f, [n.text]);
  if (ts.isTemplateExpression(n)) return ver(f, [n.head.text, ...n.templateSpans.map((s) => s.literal.text)]);
  if (ts.isConditionalExpression(n)) { texto(f, n.whenTrue); texto(f, n.whenFalse); return; }
  if (ts.isBinaryExpression(n) && /^(\?\?|\|\||&&)$/.test(n.operatorToken.getText())) { texto(f, n.left); texto(f, n.right); }
};
for (const f of ficheiros) {
  const sf = ts.createSourceFile(f, fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const visitar = (n: ts.Node) => {
    if (ts.isJsxText(n)) {
      // As quebras de linha do JSX: cada linha aparada, juntas por um espaço.
      const t = n.text.split('\n').map((l) => l.trim()).filter(Boolean).join(' ');
      ver(f, [t]);
    } else if (ts.isJsxAttribute(n) && PROPS.has(n.name.getText())) texto(f, n.initializer);
    else if (ts.isJsxExpression(n) && n.parent && ts.isJsxElement(n.parent)) texto(f, n.expression);
    else if (ts.isPropertyAssignment(n) && /^(title|subtitle|label|rotulo|titulo)$/.test(n.name.getText())) texto(f, n.initializer);
    else if (ts.isCallExpression(n) && AVISOS.has(n.expression.getText())) n.arguments.forEach((a) => texto(f, a));
    ts.forEachChild(n, visitar);
  };
  visitar(sf);
}

if (vistos < 800) { console.error(`✗ só ${vistos} textos lidos: a leitura partiu-se`); process.exit(1); }
if (falta.size) {
  console.error(`✗ ${falta.size} textos sem francês (src/i18n/fr.ts, ou IGUAIS se for a mesma palavra):`);
  for (const [t, f] of falta) console.error(`  ${JSON.stringify(t)}  ${f}`);
  process.exit(1);
}
console.log(`✓ ${vistos} textos do iPhone, todos com francês`);
