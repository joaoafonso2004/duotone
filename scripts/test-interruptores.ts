/**
 * Os interruptores do iPhone (22/12): ligado é um cinzento, com a bola branca a ver-se.
 *
 * Era `true: colors.text` ou a cor do tema, que pode ser quase branca: a bola branca
 * desaparecia por cima. Aqui prende-se a cor e que ninguém volta a pôr outra à mão.
 *
 *   node --import ./scripts/registar-duplos.mjs --experimental-strip-types scripts/test-interruptores.ts
 */
import fs from 'node:fs';
import path from 'node:path';

let falhas = 0;
const verifica = (nome: string, ok: boolean, detalhe = '') => {
  console.log(`${ok ? '  ok  ' : 'FALHA '} ${nome}${ok || !detalhe ? '' : ` (${detalhe})`}`);
  if (!ok) falhas += 1;
};
const ler = (f: string) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

const tema = ler('src/theme/index.ts');
const cor = (nome: string) => new RegExp(`\\n  ${nome}: '(#[0-9A-Fa-f]{6})'`).exec(tema)?.[1] ?? '';
const luz = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contraste = (a: string, b: string) => {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const ligado = cor('interruptor');
verifica('a cor do interruptor ligado existe', ligado !== '');
verifica('a bola branca vê-se por cima do ligado (3 ou mais)', contraste('#FFFFFF', ligado) >= 3,
  contraste('#FFFFFF', ligado).toFixed(2));
verifica('ligado e desligado distinguem-se (3 ou mais)', contraste(ligado, cor('surfacePressed')) >= 3,
  contraste(ligado, cor('surfacePressed')).toFixed(2));

const ficheiros: string[] = [];
const anda = (pasta: string) => {
  for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
    const f = path.join(pasta, e.name);
    if (e.isDirectory()) anda(f);
    else if (/\.tsx$/.test(e.name) && !/\.web\.tsx$/.test(e.name)) ficheiros.push(f);
  }
};
anda('src');
let quantos = 0;
for (const f of ficheiros) {
  const fonte = ler(f);
  const n = (fonte.match(/<Switch\b/g) ?? []).length;
  if (!n) continue;
  quantos += n;
  const certos = (fonte.match(/trackColor=\{\{\s*false:\s*colors\.surfacePressed,\s*true:\s*colors\.interruptor\s*\}\}\s*thumbColor="#fff"/g) ?? []).length;
  verifica(`${f.replace(/\\/g, '/')}: os ${n} com a cor da app`, certos === n, `${certos} de ${n}`);
}
// Um só `Switch` do RN no iPhone, dentro da caixa que o centra (23/12, auditoria M3).
verifica('todos passam pelo Interruptor', quantos === 1, String(quantos));
verifica('a caixa centra-o na linha', /alignSelf: 'center'/.test(ler('src/components/Interruptor.tsx')));

if (falhas) { console.error(`\n${falhas} falha(s).`); process.exit(1); }
console.log('\nTudo certo.');
