/**
 * Os botões pequenos do iPhone chegam aos 44 pt (23/12, auditoria M9).
 *
 * Lê o código: um `Pressable`/`Toque` só com um ícone ou só com um texto tem de dizer
 * que altura tem (`height`, `minHeight`, `padding`) ou aumentar a zona de toque com o
 * `hitSlop`. A conta é por baixo: a altura escrita, ou a do conteúdo mais o recheio, e
 * mais o `hitSlop` dos dois lados. Um cartão ou uma linha com mais do que isso dentro
 * não entra: já é maior do que um dedo.
 *
 * Um caso que não se consegue ler daqui leva o seu motivo em `EXCECOES`.
 *
 * Correr: node scripts/test-alvos-de-toque.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const MINIMO = 44;
/** Ficheiro → o que se aceita lá, com o motivo. */
const EXCECOES = {
  'src/components/Gaveta.tsx': ['cantoToque', 'o canto de redimensionar: 44 por fora, arrasta-se'],
};

const ficheiros = [];
const anda = (pasta) => {
  for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
    const f = path.join(pasta, e.name).replace(/\\/g, '/');
    if (e.isDirectory()) { if (!f.endsWith('/desktop')) anda(f); }
    else if (/\.tsx$/.test(f) && !/\.web\.tsx$/.test(f)) ficheiros.push(f);
  }
};
anda('src');

const TEMA = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
const numero = (n) => {
  if (!n) return undefined;
  if (ts.isNumericLiteral(n)) return Number(n.text);
  const m = /^spacing\.(\w+)$/.exec(n.getText());
  return m ? TEMA[m[1]] : undefined;
};
/** Junta as propriedades de um objeto de estilo ao que já se sabe. */
const juntar = (obj, para) => {
  for (const p of obj.properties) {
    if (ts.isPropertyAssignment(p)) { const v = numero(p.initializer); if (v !== undefined) para[p.name.getText()] = v; }
  }
  return para;
};

const maus = [];
let vistos = 0;
for (const f of ficheiros) {
  const fonte = fs.readFileSync(f, 'utf8');
  const sf = ts.createSourceFile(f, fonte, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const folhas = {};
  const lerFolhas = (n) => {
    if (ts.isCallExpression(n) && n.expression.getText() === 'StyleSheet.create' && n.arguments[0] && ts.isObjectLiteralExpression(n.arguments[0])) {
      for (const p of n.arguments[0].properties) if (ts.isPropertyAssignment(p) && ts.isObjectLiteralExpression(p.initializer)) folhas[p.name.getText()] = juntar(p.initializer, {});
    }
    ts.forEachChild(n, lerFolhas);
  };
  lerFolhas(sf);
  // Os estilos num ficheiro ao lado (`X.estilos.tsx`, o do leitor desde 30/12).
  const aoLado = f.replace(/\.tsx$/, '.estilos.tsx');
  if (fs.existsSync(aoLado)) lerFolhas(ts.createSourceFile(aoLado, fs.readFileSync(aoLado, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  /** Todos os objetos e nomes de folha dentro da expressão do estilo. */
  const estilo = (expr) => {
    const r = {};
    const v = (n) => {
      if (ts.isObjectLiteralExpression(n)) { juntar(n, r); return; }
      if (ts.isPropertyAccessExpression(n) && folhas[n.name.text]) Object.assign(r, folhas[n.name.text]);
      ts.forEachChild(n, v);
    };
    if (expr) v(expr);
    return r;
  };
  const visitar = (n) => {
    if (ts.isJsxElement(n) && /^(Pressable|Toque)$/.test(n.openingElement.tagName.getText())) {
      const at = {};
      let espalhado = false;
      for (const a of n.openingElement.attributes.properties) {
        if (ts.isJsxSpreadAttribute(a)) espalhado = true; else at[a.name.getText()] = a.initializer;
      }
      const corpo = n.children.map((c) => c.getText()).join('');
      const icones = (corpo.match(/<(Animated\.)?(Ionicons|SimboloCentrado)\b/g) ?? []).length;
      const textos = (corpo.match(/<(Animated\.)?Text\b/g) ?? []).length;
      const outros = (corpo.match(/<(?!\/|Ionicons|SimboloCentrado|Text\b|Animated\.Text|ActivityIndicator)[A-Za-z]/g) ?? []).length;
      const pequeno = !outros && ((icones <= 2 && textos <= 1 && icones + textos > 0));
      if (pequeno && !espalhado && (at.onPress || at.onLongPress)) {
        vistos += 1;
        const e = estilo(at.style);
        const slop = at.hitSlop?.expression;
        let folgaV = 0; let folgaH = 0;
        if (slop) {
          const u = numero(slop);
          if (u !== undefined) { folgaV = 2 * u; folgaH = 2 * u; }
          else if (ts.isObjectLiteralExpression(slop)) { const o = juntar(slop, {}); folgaV = (o.top ?? 0) + (o.bottom ?? 0); folgaH = (o.left ?? 0) + (o.right ?? 0); }
          else { folgaV = 100; folgaH = 100; } // uma constante: quem a escreveu fez a conta
        }
        const icone = Math.max(0, ...[...corpo.matchAll(/<(?:Ionicons|SimboloCentrado)[^>]*?size=\{(\d+)\}/g)].map((m) => Number(m[1])));
        const conteudo = Math.max(textos ? 18 : 0, icone || (icones ? 18 : 0));
        const recheioV = (e.paddingTop ?? e.paddingVertical ?? e.padding ?? 0) + (e.paddingBottom ?? e.paddingVertical ?? e.padding ?? 0);
        const recheioH = (e.paddingLeft ?? e.paddingHorizontal ?? e.padding ?? 0) + (e.paddingRight ?? e.paddingHorizontal ?? e.padding ?? 0);
        const alto = Math.max(e.height ?? 0, e.minHeight ?? 0, e.height ? 0 : conteudo + recheioV) + folgaV;
        // A largura só conta nos ícones sozinhos: a de um texto depende da palavra.
        const largo = textos || e.flex || e.alignSelf === 'stretch' ? 999 : Math.max(e.width ?? 0, e.minWidth ?? 0, e.width ? 0 : conteudo + recheioH) + folgaH;
        if (alto < MINIMO || largo < MINIMO) {
          const linha = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
          const [nome] = EXCECOES[f] ?? [];
          if (!nome || !(at.style?.getText() ?? '').includes(nome)) {
            maus.push(`${f}:${linha} ${largo < 900 ? `${largo}×` : ''}${alto} ${corpo.replace(/\s+/g, ' ').slice(0, 70)}`);
          }
        }
      }
    }
    ts.forEachChild(n, visitar);
  };
  visitar(sf);
}

if (vistos < 60) { console.error(`✗ só ${vistos} botões lidos: a leitura partiu-se`); process.exit(1); }
if (maus.length) { console.error(`✗ ${maus.length} botões com menos de ${MINIMO} pt para tocar:\n  ${maus.join('\n  ')}`); process.exit(1); }
console.log(`✓ ${vistos} botões pequenos, todos com ${MINIMO} pt ou mais para tocar`);
