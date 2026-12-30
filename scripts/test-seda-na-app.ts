/**
 * A seda do perfil no artista, nas playlists, na Home e no mini leitor, e o separador New da Home
 * (23/12, `docs/seda-na-app-maquete.html`). O desenho vê-se com `scripts/ensaio-do-pano.mjs`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAPA_NO_PANO, lugaresDaPagina } from '../src/lib/panoDoPerfil.ts';
import { coresDaFoto, TECIDO_NEUTRO, tecidoEmLuz } from '../src/lib/seda.ts';
import { outrosMaisComo, semRepetirNoNovo } from '../src/lib/homeViva.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// --- As medidas, em todos os iPhones ---
for (const [largura, topo] of [[375, 20], [375, 50], [390, 47], [393, 59], [402, 62], [430, 59], [440, 62]] as const) {
  const l = lugaresDaPagina(largura, topo), k = largura / 440, onde = `${largura}/${topo}`;
  assert.ok(l.medidas.fim > topo + 8 + 40, `${onde}: a barra de pano cobre os botões`);
  assert.ok(l.nomeY > 391 * k + 6, `${onde}: o nome fica abaixo da fita`);
  assert.ok(l.capa.y + l.capa.lado < 330 * k, `${onde}: a capa fica toda no tecido`);
  assert.ok(Math.abs(l.capa.x * 2 + l.capa.lado - largura) < 0.01, `${onde}: a capa ao centro`);
  assert.ok(l.fundoDaFoto < l.nomeY && l.alturaDaFoto > l.fundoDaFoto, `${onde}: a fotografia de trás acaba antes do nome`);
}
// A capa impressa no Metal é a mesma da que está por trás: senão via-se saltar quando o tecido desenrola.
const shader = ler('modules/duotone-pano/ios/ShaderDoPano.swift');
assert.ok(shader.includes(`(a - float2(${CAPA_NO_PANO.x}.0, ${CAPA_NO_PANO.y}.0)) / ${CAPA_NO_PANO.lado}.0`), 'o sítio da capa');
assert.ok(shader.includes(`float2(220.0, ${CAPA_NO_PANO.y + CAPA_NO_PANO.lado / 2}.0)`), 'e o centro dela');

// --- A cor combina com a fotografia (o João: "a cor da seda não combina bem") ---
const cel = (n: number, r: number, g: number, b: number) => Array.from({ length: n }, () => ({ r, g, b }));
const casaco = coresDaFoto([...cel(50, 225, 222, 218), ...cel(14, 170, 30, 34)])[0]!;
assert.ok(casaco.r > casaco.g * 2 && casaco.r > casaco.b * 2, 'um casaco vermelho numa parede branca dá vermelho, e não castanho');
const pretoEBranco = coresDaFoto([...cel(63, 120, 120, 121), ...cel(1, 190, 40, 40)])[0]!;
assert.ok(Math.max(pretoEBranco.r, pretoEBranco.g, pretoEBranco.b) - Math.min(pretoEBranco.r, pretoEBranco.g, pretoEBranco.b) < 24, 'um ponto vermelho não torna vermelha uma fotografia a preto e branco');
assert.equal(coresDaFoto(null), TECIDO_NEUTRO);
const cinza = tecidoEmLuz(TECIDO_NEUTRO)[0]!;
assert.ok(Math.abs(cinza.r - cinza.b) < 14, 'com o Steel, a Home fica cinzenta');

// --- As páginas ---
const pano = ler('src/components/PanoDaPagina.tsx');
assert.match(pano, /TEM_PANO_NA_PAGINA = PANO_NA_APP && !!PanoNativo && !!SeguidorDoPano/, 'um binário de antes fica com os topos de antes');
assert.match(ler('modules/duotone-pano/index.ts'), /PANO_NA_APP: boolean = Number\(nativo\?\.versao \?\? 0\) >= 3/);
assert.match(ler('modules/duotone-pano/ios/DuotonePanoModule.swift'), /"versao"[\s\S]{0,40}[4-9]/);
assert.match(pano, /ativo=\{ativo && !noAr\}/, 'com a capa a voar não desenha');
assert.doesNotMatch(pano, /setInterval|requestAnimationFrame/);
const artista = ler('src/screens/LibraryGroupScreen.tsx');
assert.match(artista, /const comPano = type === 'artist' && TEM_PANO_NA_PAGINA && !panoFalhou;/);
assert.match(artista, /ativo=\{emFoco\} aoFalhar=\{\(\) => setPanoFalhou\(true\)\}/, 'se falhar, volta ao topo de antes');
const playlist = ler('src/screens/PlaylistDetailScreen.tsx');
assert.match(playlist, /puxado=\{editMode \|\| procurarAberto \? ENROLADO : 0\}/, 'a pesquisar e a editar enrola-se');
assert.match(playlist, /capas=\{capasDaPlaylist\}/, 'a capa vai impressa no tecido');

assert.match(playlist, /tapada: panoAberto \|\| procurarAberto \|\| !capasDoVoo,/, 'a capa não aparece antes de a seda descer');

assert.match(ler('src/screens/LibraryGroupScreen.tsx'), /comVoo\] = useState\(\(\) => !!dadosDoVoo\(route\.params\.voo\)\?\.capa\)/);
assert.match(ler('src/components/SeccoesDoArtista.tsx'), /opacity: comVoo \? 1 : 0/, 'a fotografia do artista também só chega com a seda');

// --- A Home e o mini ---
const seda = ler('src/components/SedaDaApp.tsx');
assert.match(seda, /useTheme\(\(s\) => s\.tecidoPorTras\)/, 'a cor é a do tema: a da capa com "follow cover"');
assert.match(seda, /<SedaNativa lado /, 'no mini vem da direita');
const home = ler('src/screens/SearchScreen.tsx');
assert.match(home, /<SedaDaHome grupo=\{grupoDaSeda\} rolagem=\{cab\.rolagem\} recuo=\{recuo\} \{\.\.\.sedaNaPesquisa\} \/>/);
assert.match(home, /fundoDaBarra=\{<SedaDaHome /, 'a barra opaca não corta a seda');
assert.match(ler('src/components/PlayerRoot.tsx'), /<SedaDoMini ativo=\{!!current && !shouldHide && !aberto\} \/>/);

// A pesquisa em vidro (26/12): sem a seda por trás, o vidro do campo ficava preto.
assert.match(home, /naPesquisa: deVidro \? SEDA_NA_PESQUISA : 0/, 'sem o Liquid Glass, a pesquisa fica como estava');
assert.equal(home.match(/\{\.\.\.sedaNaPesquisa\}/g)?.length, 2, 'a de trás e a da barra: a barra é opaca');
assert.match(home, /<CampoDeVidro aVista=\{emPesquisa\}>/);
const campoDeVidro = ler('src/components/CampoDeVidro.tsx');
assert.match(campoDeVidro, /if \(!deVidro\) return <>\{children\}<\/>;/);
assert.match(campoDeVidro, /setTimeout\(\(\) => setEntrou\(true\), CAMPO_JA_ENTROU_MS\)/, 'o vidro só se forma com o campo já opaco');
assert.match(ler('modules/duotone-pano/ios/DuotoneSedaView.swift'), /if barra && !pesquisa && jaSeViu && rolado <= 0 \{ return \}/, 'no topo da Home, a da barra também se desenha');
assert.match(ler('modules/duotone-pano/ios/DuotonePanoModule.swift'), /Prop\("pesquisa"\)/);

// O scroll da Home nunca espera pelo tecido (23/12, o João: "só laga quando estou no topo da home").
const vistaDaSeda = ler('modules/duotone-pano/ios/DuotoneSedaView.swift');
const [aVista, oDesenho] = vistaDaSeda.split('private struct DesenhoDaSeda') as [string, string];
assert.doesNotMatch(aVista, /\.nextDrawable\(\)/, 'pedir a imagem ao ecrã pode esperar: nunca na thread principal');
assert.match(oDesenho, /\.nextDrawable\(\)/);
assert.match(aVista, /fila\.async/);
assert.match(aVista, /maximumDrawableCount = 3/);
assert.match(home, /fundoDaBarra=\{<SedaDaHome barra /, 'a da barra não desenha no topo, onde não se vê');
assert.match(ler('modules/duotone-pano/ios/DuotonePanoModule.swift'), /Prop\("barra"\)/);

// --- O New ---
const novas: Record<string, string[]> = { a: ['1', '2', '3', '4', '5'], b: ['1', '2', '3', '6', '7', '8', '9'], c: ['10', '11'], d: ['20', '21', '22', '23'] };
const outros = outrosMaisComo(['a', 'b', 'c', 'd'].map((chave) => ({ chave, nome: chave.toUpperCase() })), (k) => novas[k]!, (t) => t, { artista: 'a', faixas: novas.a! });
assert.deepEqual(outros, [{ artista: 'B', faixas: ['6', '7', '8', '9'] }, { artista: 'D', faixas: ['20', '21', '22', '23'] }], 'os outros artistas, sem repetir e sem os que ficam curtos');
assert.deepEqual(semRepetirNoNovo(['x', 'y', 'z'], { x: ['1', '2', '3', '4'], y: ['4', '3', '5', '6', '7'], z: ['7', '8', '9', '10', '11'] }, (t) => t),
  { x: ['1', '2', '3', '4'], y: [], z: ['7', '8', '9', '10', '11'] }, 'uma prateleira curta sai, e o que ela tinha fica livre');
assert.match(home, /\{ficha === 'novo' \? oNovo\(\) : null\}/);
assert.match(home, /avisarInfo\('Nothing newer right now\.'/);
const fr = ler('src/i18n/fr.ts');
for (const k of ['Fresh finds', 'Not heard yet', 'From the artists you play most lately', 'Find more music', 'Nothing newer right now.', 'New songs arrive every day.']) assert.ok(fr.includes(`"${k}":`), k);

console.log('ok  a seda na app e o separador New');
