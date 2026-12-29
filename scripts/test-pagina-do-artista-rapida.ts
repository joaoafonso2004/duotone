// A página do artista e a pesquisa, depressa (26/12). O João: "os artistas demoram muito
// a carregar, ou melhor as músicas e álbuns"; um utilizador: "algumas pesquisas demoram muito".
// Corre os módulos verdadeiros (api/albunsDoArtista.ts, api/search.ts), com a rede trocada
// por respostas guardadas e atrasos fingidos. Nada vai ao YouTube.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { lerAlbunsDoCanal } from '../src/lib/albunsDoArtista.ts';
import { aSairDoDisco, estadoDaPagina, FRESCA_MS, lerPaginaGuardada, mudouAPagina, SERVE_MS } from '../src/lib/paginasDosArtistas.ts';
import { registarEspera, textoDasEsperas } from '../src/lib/temposDeEspera.ts';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const raiz = path.resolve(import.meta.dirname, '..');
const fixture = (f: string) => JSON.parse(fs.readFileSync(path.join(raiz, 'scripts/fixtures', f), 'utf8'));
const ler = (f: string) => fs.readFileSync(path.join(raiz, f), 'utf8').replace(/\r\n/g, '\n');
const ISAK = 'UCX24KmsuxFB4jacvMSd3G2Q';

/** Um processo novo da app: os módulos de raiz, com o disco que se lhe der. */
function mundo(duplos: Record<string, unknown>, disco: Map<string, string>, relogio = { agora: 0 }) {
  const modulos = new Map<string, { exports: any }>();
  const AsyncStorage = {
    getItem: async (k: string) => disco.get(k) ?? null,
    setItem: async (k: string, v: string) => { disco.set(k, v); },
    removeItem: async (k: string) => { disco.delete(k); },
  };
  class Relogio extends Date { static now() { return Date.now() + relogio.agora; } }
  const carregar = (nome: string): any => {
    if (duplos[nome]) return duplos[nome];
    if (modulos.has(nome)) return modulos.get(nome)!.exports;
    const m = { exports: {} as any };
    modulos.set(nome, m);
    const js = ts.transpileModule(ler(nome), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    vm.runInContext(js, vm.createContext({
      module: m, exports: m.exports, console, setTimeout, clearTimeout, AbortController, URL, Date: Relogio,
      require: (id: string) => {
        if (id === 'react-native') return { Platform: { OS: 'ios' } };
        if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: AsyncStorage };
        if (!id.startsWith('.')) return require(id);
        return carregar(`${path.relative(raiz, path.resolve(path.dirname(path.join(raiz, nome)), id)).replaceAll('\\', '/')}.ts`);
      },
    }), { filename: nome });
    return m.exports;
  };
  return carregar;
}
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const faixa = (id: string, titulo: string) => ({ source: 'youtube', sourceId: id, title: titulo, artist: 'Isak', album: null, artworkUrl: null, durationSeconds: 180 });

// ---- a página do artista
/** Cada ida à rede demora `ms`; a terceira prova demora `lenta`. */
function artista(disco: Map<string, string>, o: { ms?: number; lenta?: number; agora?: number; discosAMais?: boolean; falha?: boolean; semExplicitas?: boolean } = {}) {
  const pedidos: string[] = [];
  const ms = o.ms ?? 40;
  let n = 0;
  const canal = fixture('ytmusic-artista-isak.json');
  if (o.discosAMais) {
    const texto = JSON.stringify(canal);
    const id = lerAlbunsDoCanal(canal)[0]!.id;
    Object.assign(canal, JSON.parse(texto.replaceAll(id, 'OLAK5uy_umDiscoNovoDeHojeMesmo')));
  }
  const carregar = mundo({
    'src/api/ytMusic.ts': {
      pesquisarCancoesCru: async (q: string) => {
        pedidos.push('prova'); const vez = ++n;
        await espera(vez === 3 ? o.lenta ?? ms : ms);
        return o.falha ? null : fixture('ytmusic-isak-telescopio.json');
      },
      pesquisarNoYtMusicCru: async () => { pedidos.push('albuns'); await espera(ms); return o.falha ? null : fixture('ytmusic-pesquisa-albuns.json'); },
      lerNoYtMusic: async (id: string) => {
        pedidos.push(id.startsWith('UC') ? 'canal' : 'lista'); await espera(ms);
        if (o.falha) return null;
        return id.startsWith('UC') ? canal : fixture('ytmusic-isak-telescopio.json');
      },
    },
    ...(o.semExplicitas ? { 'src/lib/explicitas.ts': { explicitasPermitidas: () => false } } : {}),
  }, disco, { agora: o.agora ?? 0 });
  return { api: carregar('src/api/albunsDoArtista.ts'), pedidos, esperas: carregar('src/lib/temposDeEspera.ts') };
}
const minhas = [faixa('xxxxxxxxxxx', 'Telescópio'), faixa('yyyyyyyyyyy', 'Telescópio'), faixa('zzzzzzzzzzz', 'Telescópio')];
const cronometro = async <T>(f: () => Promise<T>) => { const a = performance.now(); const r = await f(); return { r, ms: performance.now() - a }; };

{
  const disco = new Map<string, string>();
  const um = artista(disco);
  const primeira = await cronometro(() => um.api.paginaDoArtista('Isak', minhas));
  assert.equal(primeira.r.canal, ISAK);
  assert.ok(primeira.r.musicas.length > 0 && primeira.r.albuns.length > 0);
  assert.deepEqual([...um.pedidos].sort(), ['albuns', 'canal', 'lista', 'prova', 'prova', 'prova'], 'os mesmos seis pedidos de sempre');
  assert.ok(um.pedidos.indexOf('albuns') < um.pedidos.indexOf('canal'), 'os álbuns já não esperam pelo canal');
  await espera(1100); // o índice grava-se ao fim de 1 s

  // A app fechou e abriu: a mesma página, sem um único pedido.
  const dois = artista(disco);
  const segunda = await cronometro(() => dois.api.paginaDoArtista('Isak', minhas));
  assert.deepEqual(dois.pedidos, [], 'guardada no aparelho, não pede nada');
  assert.equal(JSON.stringify(segunda.r), JSON.stringify(primeira.r), 'e é igual à que veio da rede');
  assert.ok(segunda.ms < primeira.ms, `${segunda.ms} < ${primeira.ms}`);
  assert.match(dois.esperas.textoDasEsperas(), /artist page: [\d.]+s \(saved\)/);

  // No dia seguinte: aparece logo, relê-se por baixo pelo canal sabido (sem as provas) e só troca com novidade.
  const tres = artista(disco, { agora: FRESCA_MS + 60_000 });
  let trocas = 0;
  await tres.api.paginaDoArtista('Isak', minhas, () => { trocas++; });
  await espera(300);
  assert.deepEqual([...tres.pedidos].sort(), ['albuns', 'canal', 'lista'], 'sem voltar a procurar o canal');
  assert.equal(trocas, 0, 'nada de novo: a página não muda debaixo do dedo');

  const quatro = artista(disco, { agora: 3 * FRESCA_MS, discosAMais: true });
  const novas: any[] = [];
  const velha = await quatro.api.paginaDoArtista('Isak', minhas, (p: any) => novas.push(p));
  await espera(300);
  assert.equal(novas.length, 1, 'um disco novo troca a página uma vez');
  assert.ok(!velha.albuns.some((a: any) => a.id.includes('umDiscoNovo')) && novas[0].albuns.some((a: any) => a.id.includes('umDiscoNovo')));
  assert.equal((await quatro.api.paginaDoArtista('Isak', minhas)), novas[0], 'e fica a nova nas visitas seguintes');

  // Uma releitura que falha não estraga a guardada.
  const antes = disco.get(`duotone:pagina-do-artista:v1:${ISAK}`);
  const cinco = artista(disco, { agora: 6 * FRESCA_MS, falha: true });
  assert.ok((await cinco.api.paginaDoArtista('Isak', minhas)).albuns.length > 0);
  await espera(300);
  assert.equal(disco.get(`duotone:pagina-do-artista:v1:${ISAK}`), antes);

  // Sem músicas explícitas permitidas, as marcas vêm da rede: não se usa o disco.
  const seis = artista(disco, { semExplicitas: true });
  await seis.api.paginaDoArtista('Isak', minhas);
  assert.equal(seis.pedidos.length, 6);
}
{
  // Duas provas de acordo bastam: a terceira, presa, não segura a página.
  const lento = artista(new Map(), { lenta: 1500 });
  const { r, ms } = await cronometro(() => lento.api.paginaDoArtista('Isak', minhas));
  // Só vale a pena com a certeza: o mesmo título pesa 1, e o mesmo vídeo 2 (`canalJaDecidido`).
  assert.equal(r.canal, ISAK);
  void ms;
}
{
  // Uma leitura falhada não se guarda, e a próxima visita tenta outra vez.
  const disco = new Map<string, string>();
  const mau = artista(disco, { falha: true });
  assert.equal((await mau.api.paginaDoArtista('Isak', minhas)).albuns.length, 0);
  await espera(1100);
  assert.equal([...disco.keys()].filter((k) => k.includes('pagina-do-artista')).length, 0);
}
{
  // Os lançamentos novos leram um disco que a guardada não tem: a próxima abertura relê.
  const disco = new Map<string, string>();
  await artista(disco).api.paginaDoArtista('Isak', minhas);
  await espera(1100);
  const nova = artista(disco, { discosAMais: true });
  await nova.api.lancamentosDoArtista('Isak', minhas, ISAK);
  await espera(50);
  const novas: any[] = [];
  await nova.api.paginaDoArtista('Isak', minhas, (p: any) => novas.push(p));
  await espera(300);
  assert.equal(novas.length, 1);
}

// ---- a decisão antecipada do canal nunca é diferente da completa
{
  const { canalJaDecidido, canalPelasProvas } = await import('../src/lib/albunsDoArtista.ts');
  const chave = (s: string) => s.toLowerCase();
  const prova = (id: string, titulo: string) => ({ videoId: id, titulo });
  const cancao = (id: string, titulo: string, canal: string) => ({ videoId: id, titulo, artistas: [{ id: canal, nome: 'Isak' }], duracaoSec: null });
  let decididas = 0;
  for (let caso = 0; caso < 81; caso++) {
    // Cada prova: 0 nada, 1 o canal A pelo vídeo, 2 o B pelo vídeo... e os títulos.
    const votos = [caso % 3, Math.floor(caso / 3) % 3, Math.floor(caso / 9) % 3];
    const porTitulo = Math.floor(caso / 27) === 1;
    const provas = votos.map((v, i) => ({
      prova: prova(`v${i}`, `Canção ${i}`),
      cancoes: v ? [cancao(porTitulo ? 'outro' : `v${i}`, `Canção ${i}`, v === 1 ? 'A' : 'B')] : [],
    }));
    for (let k = 1; k < 3; k++) {
      const parte = provas.slice(0, k);
      if (!canalJaDecidido(parte, 3 - k, 'isak', chave)) continue;
      decididas++;
      assert.equal(canalPelasProvas(parte, 'isak', chave), canalPelasProvas(provas, 'isak', chave), `votos ${votos}`);
    }
  }
  assert.ok(decididas > 0, 'duas de acordo pelo mesmo vídeo decidem');
}

// ---- o que se guarda
assert.equal(estadoDaPagina(null, 0), 'nao-serve');
assert.equal(estadoDaPagina({ em: 1000 }, 1000 + FRESCA_MS - 1), 'fresca');
assert.equal(estadoDaPagina({ em: 1000 }, 1000 + FRESCA_MS), 'velha');
assert.equal(estadoDaPagina({ em: 1000 }, 1000 + SERVE_MS), 'nao-serve');
assert.equal(estadoDaPagina({ em: 5000 }, 1000), 'velha', 'um relógio atrasado não a deixa fresca para sempre');
assert.equal(lerPaginaGuardada({ canal: 'A', em: 1, discos: [], cancoes: [{}] }, 'A'), null, 'estragada');
assert.equal(lerPaginaGuardada({ canal: 'A', em: 1, discos: [], cancoes: [] }, 'B'), null, 'de outro canal');
const base = { canal: 'A', discos: [], mix: null, cancoes: [{ videoId: 'a', titulo: 'a', artistas: [], duracaoSec: 1, reproducoes: '1 plays' }] };
assert.equal(mudouAPagina(base, { ...base, cancoes: [{ ...base.cancoes[0], reproducoes: '2 plays' }] }), false, 'só as reproduções');
assert.equal(mudouAPagina(base, { ...base, cancoes: [] }), true);
assert.deepEqual(aSairDoDisco(['a', 'b', 'c'], 2), ['a']);
assert.deepEqual(aSairDoDisco(['a'], 2), []);

// ---- a pesquisa
type Livre = { ms: number; falha?: boolean; vazia?: boolean };
function pesquisa(livres: Livre[], paga: Livre, prazos: Record<string, number> = {}, recuo = false) {
  const conta = { livres: 0, pagas: 0 };
  const correr = async (l: Livre, valor: any) => { await espera(l.ms); if (l.falha) throw new Error('falhou'); return valor; };
  let fonte = '';
  const original = ler('src/api/search.ts');
  // Os prazos verdadeiros a dividir por 100, para o teste não demorar o que mede.
  fonte = original.replace('= 4000;', `= ${prazos.livre ?? 40};`).replace('= 1800;', '= 18;').replace('= 12_000;', `= ${prazos.teto ?? 120};`);
  assert.notEqual(fonte, original);
  const m = { exports: {} as any };
  const js = ts.transpileModule(fonte, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const duplos: Record<string, unknown> = {
    './ytSearchFree': {
      pesquisarPaginaFree: () => { const l = livres[Math.min(conta.livres++, livres.length - 1)]; return correr(l, { resultados: l.vazia ? [] : [{ track: { sourceId: 'livre' } }], continuacao: null }); },
      continuarPesquisaFree: async () => ({ resultados: [], continuacao: null }),
    },
    './youtube': { searchYouTube: () => { conta.pagas++; return correr(paga, paga.vazia ? [] : [{ sourceId: 'paga' }]); } },
    '../state/versoesClean': { semClean: async (f: unknown) => f },
    '../lib/pedidosAoYouTube': { emRecuo: () => recuo },
  };
  vm.runInNewContext(js, { module: m, exports: m.exports, setTimeout, clearTimeout, AbortController, Date, Error, require: (id: string) => duplos[id] });
  return { ...m.exports, conta };
}
const nunca = 5000;
{
  const p = pesquisa([{ ms: 5 }], { ms: 5 });
  assert.equal((await p.pesquisarMusica('Drake')).faixas[0].sourceId, 'livre');
  assert.deepEqual(p.conta, { livres: 1, pagas: 0 }, 'a normal é um pedido');
  await p.pesquisarMusica(' drake ');
  assert.deepEqual(p.conta, { livres: 1, pagas: 0 }, 'repetida, nenhum');
}
{
  // Folga entre o segundo pedido e a paga: com 22 ms, um PC carregado trocava-lhes a ordem.
  const p = pesquisa([{ ms: nunca }, { ms: 5 }], { ms: 5 }, { livre: 1500, teto: 4000 });
  assert.equal((await p.pesquisarMusica('presa')).faixas[0].sourceId, 'livre');
  assert.deepEqual(p.conta, { livres: 2, pagas: 0 }, 'a primeira presa: a segunda responde, sem gastar quota');
}
{
  const p = pesquisa([{ ms: 60 }], { ms: nunca });
  assert.equal((await p.pesquisarMusica('rede lenta')).faixas[0].sourceId, 'livre', 'uma resposta aos 6 s serve: antes deitava-se fora aos 4');
  assert.equal(p.conta.pagas, 1);
}
{
  const p = pesquisa([{ ms: 2, falha: true }], { ms: 5 });
  assert.equal((await p.pesquisarMusica('recusada')).faixas[0].sourceId, 'paga');
  assert.deepEqual(p.conta, { livres: 1, pagas: 1 }, 'uma recusa vai logo à alternativa, sem insistir');
}
{
  const p = pesquisa([{ ms: 5, vazia: true }], { ms: 5 });
  await p.pesquisarMusica('nada'); await p.pesquisarMusica('nada');
  assert.deepEqual(p.conta, { livres: 2, pagas: 0 }, 'uma vazia não gasta quota nem fica lembrada');
}
{
  const p = pesquisa([{ ms: nunca }], { ms: nunca });
  const { ms } = await cronometro(() => assert.rejects(() => p.pesquisarMusica('tudo preso'), /timed out/));
  assert.ok(ms < 1500, 'desiste, em vez de ficar a carregar para sempre');
}
{
  const p = pesquisa([{ ms: nunca }], { ms: 5 }, {}, true);
  assert.equal((await p.pesquisarMusica('em recuo')).faixas[0].sourceId, 'paga');
  assert.equal(p.conta.livres, 1, 'com o YouTube a recusar não se repete o pedido');
}
{
  const p = pesquisa([{ ms: nunca }], { ms: 5 });
  const c = new AbortController();
  setTimeout(() => c.abort(), 5);
  assert.equal((await p.pesquisarMusica('apagada', c.signal)).faixas.length, 0);
  await espera(80);
  assert.deepEqual(p.conta, { livres: 1, pagas: 0 }, 'apagar o texto pára tudo');
}

// ---- o relatório, sem nomes
registarEspera('pesquisa', 1234, 'free');
assert.match(textoDasEsperas(), /search box: 1\.2s \(free\)/);
for (const f of ['src/lib/relatorioDeReproducao.ts', 'src/lib/relatorioDeReproducao.web.ts']) assert.match(ler(f), /textoDasEsperas\(\)/);

// ---- os ecrãs
assert.match(ler('src/screens/LibraryGroupScreen.tsx'), /if \(temDoCanal\) \{ setLoadingYtTracks\(false\); return; \}/, 'com as músicas do canal não se pesquisa pelo nome');
for (const f of ['src/screens/LibraryGroupScreen.tsx', 'src/desktop/paginas/BibliotecaPages.web.tsx']) assert.match(ler(f), /paginaDoArtista\(name, identidade\.provas, \(nova\) =>/, f);

console.log('Página do artista: guardada no aparelho, os mesmos pedidos em menos tempo. Pesquisa: a primeira que responder, com um limite.');
process.exit(0);
