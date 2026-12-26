// As falhas caladas (25/12): lib/falhasCaladas.ts, quem as regista, e as que se encontraram na revisão.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AMOSTRA_DO_SOM_MS, ENTRE_IGUAIS_MS, MAXIMO_POR_ABERTURA, SOM_PARADO_MS, deveMandar, vigiarOSom,
  type AmostraDoSom, type EstadoDoSom,
} from '../src/lib/falhasCaladas.ts';

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok    ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const base: AmostraDoSom = { agora: 0, faixa: 'youtube:a', aTocar: true, posicaoMs: 30_000, explicado: false, suspensaConta: true };
/** Passa as amostras uma a uma; devolve o que se disse. */
function correr(amostras: Partial<AmostraDoSom>[]) {
  let estado: EstadoDoSom | null = null;
  const dito: string[] = [];
  for (const a of amostras) {
    const r = vigiarOSom(estado, { ...base, ...a });
    estado = r.estado;
    if (r.parou) dito.push(`parou ${r.parou.segundos} ${r.parou.aMeio ? 'a meio' : 'no início'}${r.parou.suspensa ? ' suspensa' : ''}`);
    if (r.voltou) dito.push(`voltou ${r.voltou.segundos}`);
  }
  return dito;
}
const aCada = (n: number, f: (i: number) => Partial<AmostraDoSom>) => Array.from({ length: n }, (_, i) => ({ agora: i * AMOSTRA_DO_SOM_MS, ...f(i) }));

caso('uma música a andar não diz nada', () => {
  assert.deepEqual(correr(aCada(30, (i) => ({ posicaoMs: i * AMOSTRA_DO_SOM_MS }))), []);
});
caso('parada a meio diz-se uma vez, ao fim do limite, e outra quando volta', () => {
  const dito = correr([...aCada(8, () => ({})), { agora: 8 * AMOSTRA_DO_SOM_MS, posicaoMs: 45_000 }]);
  assert.deepEqual(dito, [`parou ${SOM_PARADO_MS / 1000} a meio`, 'voltou 160']);
});
caso('nos 0:00 é antes do primeiro som', () => {
  assert.deepEqual(correr(aCada(5, () => ({ posicaoMs: 0 }))), ['parou 60 no início']);
});
caso('em pausa, sem rede ou com um aviso à vista não conta', () => {
  assert.deepEqual(correr(aCada(8, () => ({ aTocar: false }))), []);
  assert.deepEqual(correr(aCada(8, () => ({ explicado: true }))), []);
  assert.deepEqual(correr(aCada(8, () => ({ faixa: null }))), []);
  assert.deepEqual(correr(aCada(8, (i) => ({ aTocar: i !== 2 && i !== 5 }))), [], 'uma pausa a meio recomeça a contagem');
});
caso('outra música recomeça a contagem', () => {
  assert.deepEqual(correr(aCada(9, (i) => ({ faixa: `youtube:${Math.floor(i / 3)}` }))), []);
});
caso('repetir a mesma música (a posição volta atrás) é andar', () => {
  assert.deepEqual(correr(aCada(12, (i) => ({ posicaoMs: (i % 2) * 20_000 }))), []);
});
caso('o PC que adormeceu não é uma falha; o iPhone suspenso a tocar é', () => {
  const sono = [{ agora: 0 }, { agora: 3_600_000 }];
  assert.deepEqual(correr(sono.map((a) => ({ ...a, suspensaConta: false }))), []);
  assert.deepEqual(correr(sono), ['parou 3600 a meio suspensa']);
});
caso('uma falha que se repete não enche a tabela', () => {
  assert.equal(deveMandar(undefined, 0, 0), true);
  assert.equal(deveMandar(0, 1, ENTRE_IGUAIS_MS - 1), false);
  assert.equal(deveMandar(0, 1, ENTRE_IGUAIS_MS), true);
  assert.equal(deveMandar(undefined, MAXIMO_POR_ABERTURA, 0), false);
});
caso('a vigia não corre em pausa, e não faz pedidos', () => {
  const v = ler('src/state/vigiaDoSom.ts');
  assert.match(v, /if \(s\.isPlaying\) relogio = setTimeout\(amostra, AMOSTRA_DO_SOM_MS\);/);
  assert.doesNotMatch(v, /setInterval|supabase|fetch\(/);
  assert.match(ler('App.tsx'), /\nvigiarOSomQueNaoAnda\(\);/);
});
caso('o registo só leva números e etiquetas', () => {
  for (const f of ['src/state/vigiaDoSom.ts', 'src/state/player.ts', 'src/state/ouvirJuntos.ts']) {
    for (const [chamada] of ler(f).matchAll(/registarFalhaCalada\([\s\S]*?\);/g)) assert.doesNotMatch(chamada, /title|titulo|artist\b|sourceId|\.name/, f);
  }
});
caso('o SQL deixa passar o evento, e o painel mostra-o', () => {
  const sql = ler('supabase/falhas-caladas.sql');
  assert.match(sql, /'jam_entrada_falhou', 'falha_calada'/);
  assert.match(sql, /nome in \('crash', 'erro_js', 'bloqueio', 'falha_calada'\)/);
  // O resto é igual ao que lá estava: nenhuma das duas perde nada ao ser redefinida.
  const corpo = (t: string, nome: string) => { const i = t.indexOf(`create or replace function public.${nome}(`); return t.slice(i, t.indexOf('$$;', i)); };
  assert.equal(corpo(sql, 'filtrar_eventos_de_fora').replace(", 'falha_calada'", ''), corpo(ler('supabase/caber-no-plano-gratis.sql'), 'filtrar_eventos_de_fora'));
  assert.equal(corpo(sql, 'painel_de_saude').replace(", 'falha_calada'", ''), corpo(ler('supabase/painel-de-saude.sql'), 'painel_de_saude'));
});

console.log('\no que a revisão encontrou');
caso('o iPhone só repete sozinho onde o fim não é de mais ninguém', () => {
  const v = ler('src/components/YouTubePlayerView.tsx');
  assert.match(v, /player\.loop = repeteEstaMusica\(\);\n  \}, \[player, repeatMode, pararNoFim, sessaoJam, aSeguirAlguem\]\);/);
  assert.doesNotMatch(v, /repeatMode === 'one'/, 'quem decide é o repeteEstaMusica');
});
caso('com o "End of song" o iPhone não prepara nem começa a seguinte', () => {
  const v = ler('src/components/YouTubePlayerView.tsx');
  // Preparar, começar, a descida sem seguinte pronta e o relatório (26/12).
  assert.equal(v.match(/st\.proximaFaixaParaOMotor\(\)/g)?.length, 4);
  assert.match(v, /terminarPassagem\(\);\n.*\n\s+if \(!usePlayer\.getState\(\)\.pararNoFimDaFaixa\) return;/);
});
caso('o modo carro diz a seguinte da sala', () => {
  const c = ler('src/components/ModoCarro.tsx');
  assert.match(c, /usePlayer\.getState\(\)\.proximaFaixa\(\)/);
  assert.doesNotMatch(c, /peekNextTrack/);
});
caso('uma mensagem que falhou segue quando a rede volta, só na conta dela', () => {
  const p = ler('src/state/porEnviar.ts');
  assert.match(p, /if \(s\.offline \|\| !p\.offline \|\| !falhadas\.size\) return;/);
  assert.match(p, /useAuth\.getState\(\)\.session\?\.user\.id === c\.conta/);
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam`); process.exit(1); }
console.log('\nAs falhas caladas passaram.');
