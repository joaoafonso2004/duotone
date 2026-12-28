/**
 * A Live Activity do Duotone (26/11, item 8 do plano, a opção B): o que o cartão
 * diz, quando existe, e que o Swift dos dois lados fala do mesmo estado.
 *
 * O cartão em si só se vê no iPhone (uma build). Aqui confirma-se que sem Jam, sem
 * temporizador e sem passagem não há atividade, que os textos se traduzem, e que os
 * campos do JavaScript são os do Swift (a app e a extensão têm de ter o MESMO tipo).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  chaveDaAtividade, corDaPessoa, curtaDaLegenda, estadoDaAtividade, inicial, LIMITE_DA_CAPA, mudouAContagem, ondeEntraASeguinte, quandoComecaASeguinte, seguinteNoCarro,
  type EstadoDaAtividade,
} from '../src/lib/atividadeAoVivo.ts';
import { FR } from '../src/i18n/fr.ts';
import { criarTradutor } from '../src/i18n/motor.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const agora = 1_800_000_000_000;
const jam = {
  outros: [{ id: 'ana', nome: 'Ana' }, { id: 'rui', nome: 'Rui' }],
  ouvintes: 3,
  quemJuntou: { nome: 'Rui', souEu: false },
  anfitriao: { nome: 'Ana', souEu: false },
};

console.log('\nquando há atividade');
caso('sem Jam, sem temporizador e sem passagem: nenhuma (o ecrã bloqueado como era)', () => {
  assert.equal(estadoDaAtividade({ jam: null, temporizador: null, mistura: null }, agora), null);
  assert.equal(chaveDaAtividade(null), '');
});
caso('um temporizador ou uma passagem que já acabou não conta', () => {
  assert.equal(estadoDaAtividade({ jam: null, temporizador: { inicioMs: agora - 60_000, fimMs: agora - 1 }, mistura: null }, agora), null);
  assert.equal(estadoDaAtividade({ jam: null, temporizador: null, mistura: { para: 'X', legenda: null, cores: ['#111111', '#222222'], acabaEmMs: agora } }, agora), null);
});

console.log('\no que diz');
caso('a Jam: com quem, quem juntou a música, quantos ouvem, as caras', () => {
  const e = estadoDaAtividade({ jam, temporizador: null, mistura: null }, agora)!;
  assert.equal(e.jamTitulo, 'Jam with Ana and Rui');
  assert.equal(e.jamLinha, 'Rui added this song');
  assert.equal(e.jamOuvintes, '3 listening');
  assert.deepEqual(e.jamCaras, [`A${corDaPessoa('ana')}`, `R${corDaPessoa('rui')}`]);
  assert.equal(e.temporizadorTitulo, null); assert.equal(e.misturaTitulo, null);
  const sozinho = estadoDaAtividade({ jam: { outros: [], ouvintes: 1, quemJuntou: null, anfitriao: { nome: 'You', souEu: true } }, temporizador: null, mistura: null }, agora)!;
  assert.equal(sozinho.jamTitulo, 'Your Jam'); assert.equal(sozinho.jamLinha, "You're hosting"); assert.equal(sozinho.jamOuvintes, null);
  const muitos = estadoDaAtividade({ jam: { ...jam, outros: [...jam.outros, { id: 'eva', nome: 'Eva' }, { id: 'zé', nome: 'Zé' }] }, temporizador: null, mistura: null }, agora)!;
  assert.equal(muitos.jamTitulo, 'Jam with Ana, Rui and 2 more');
  assert.equal(muitos.jamCaras.length, 3, 'três caras no máximo');
});
caso('o temporizador: o intervalo em segundos (o iOS conta), ou no fim da música', () => {
  const e = estadoDaAtividade({ jam: null, temporizador: { inicioMs: agora - 30_000, fimMs: agora + 600_000 }, mistura: null }, agora)!;
  assert.equal(e.temporizadorTitulo, 'Music stops in');
  assert.equal(e.temporizadorLinha, 'Sleep timer');
  assert.equal(e.temporizadorInicio, Math.round((agora - 30_000) / 1000));
  assert.equal(e.temporizadorFim, Math.round((agora + 600_000) / 1000));
  assert.equal(e.velhaEmS, Math.round((agora + 600_000) / 1000 + 5));
  const fimDaFaixa = estadoDaAtividade({ jam: null, temporizador: { inicioMs: agora, fimMs: null }, mistura: null }, agora)!;
  assert.equal(fimDaFaixa.temporizadorTitulo, 'Music stops after this song');
  assert.equal(fimDaFaixa.temporizadorFim, null); assert.equal(fimDaFaixa.velhaEmS, null);
});
caso('a passagem do AutoMix: para onde, a legenda, o curto da ilha e as duas cores', () => {
  const e = estadoDaAtividade({ jam, temporizador: null, mistura: { para: 'Low Orbit', legenda: '124 → 128 BPM · 8A → 9A', cores: ['#4a6a8a', '#7a3b5a'], acabaEmMs: agora + 9000 } }, agora)!;
  assert.equal(e.misturaTitulo, 'Mixing into Low Orbit');
  assert.equal(e.misturaLinha, '124 → 128 BPM · 8A → 9A');
  assert.equal(e.misturaCurta, '124→128');
  assert.deepEqual(e.misturaCores, ['#4a6a8a', '#7a3b5a']);
  assert.ok(e.jamTitulo, 'a Jam fica por baixo');
  assert.equal(curtaDaLegenda('8A → 9A'), null);
  const semBpm = estadoDaAtividade({ jam: null, temporizador: null, mistura: { para: 'X', legenda: null, cores: ['#111111', '#222222'], acabaEmMs: agora + 1 } }, agora)!;
  assert.equal(semBpm.misturaCurta, 'AutoMix');
});
caso('as caras: a inicial maiúscula e a cor da pessoa, sempre a mesma', () => {
  assert.equal(inicial('  ana'), 'A'); assert.equal(inicial('élio'), 'É'); assert.equal(inicial(''), '?');
  assert.equal(corDaPessoa('ana'), corDaPessoa('ana'));
  assert.match(corDaPessoa('qualquer'), /^#[0-9a-f]{6}$/);
});

console.log('\nno carro');
const faixa = { tipo: 'faixa' as const, titulo: 'Low Orbit', artista: 'Hania Rani', juntou: null, capa: '/9j/4AAQSkZJRg==' };
caso('a seguinte: o título, o artista, a capa e o "Up next"', () => {
  const e = estadoDaAtividade({ jam: null, temporizador: null, mistura: null, seguinte: faixa }, agora)!;
  assert.ok(e, 'no carro há atividade mesmo sem mais nada');
  assert.equal(e.seguinteRotulo, 'Up next');
  assert.equal(e.seguinteTitulo, 'Low Orbit');
  assert.equal(e.seguinteLinha, 'Hania Rani');
  assert.equal(e.seguinteCapa, '/9j/4AAQSkZJRg==');
  assert.equal(e.velhaEmS, null, 'não se sabe quando acaba a música: não fica velha');
  assert.equal(e.jamTitulo, null); assert.equal(e.temporizadorTitulo, null); assert.equal(e.misturaTitulo, null);
});
caso('numa Jam diz quem a juntou, menos se fui eu', () => {
  const ana = estadoDaAtividade({ jam, temporizador: null, mistura: null, seguinte: { ...faixa, juntou: { nome: 'Ana', souEu: false } } }, agora)!;
  assert.equal(ana.seguinteLinha, 'Hania Rani · Added by Ana');
  assert.equal(ana.jamTitulo, 'Jam with Ana and Rui', 'a Jam fica');
  const eu = estadoDaAtividade({ jam, temporizador: null, mistura: null, seguinte: { ...faixa, juntou: { nome: 'You', souEu: true } } }, agora)!;
  assert.equal(eu.seguinteLinha, 'Hania Rani');
  const semArtista = estadoDaAtividade({ jam, temporizador: null, mistura: null, seguinte: { ...faixa, artista: null, juntou: { nome: 'Rui', souEu: false } } }, agora)!;
  assert.equal(semArtista.seguinteLinha, 'Added by Rui');
  const nada = estadoDaAtividade({ jam: null, temporizador: null, mistura: null, seguinte: { ...faixa, artista: null } }, agora)!;
  assert.equal(nada.seguinteLinha, null);
});
caso('sem seguinte diz porquê, e a atividade aguenta até sair do carro', () => {
  for (const [tipo, rotulo] of [['repetir', 'On repeat'], ['baralhar', 'Shuffle on'], ['nada', 'Nothing up next']] as const) {
    const e = estadoDaAtividade({ jam: null, temporizador: null, mistura: null, seguinte: { tipo } }, agora)!;
    assert.ok(e, tipo);
    assert.equal(e.seguinteRotulo, rotulo);
    assert.equal(e.seguinteTitulo, null); assert.equal(e.seguinteLinha, null); assert.equal(e.seguinteCapa, null);
  }
});
caso('a capa da seguinte (4/12): sem ela, nada; grande de mais para os 4 KB do iOS, nada', () => {
  assert.equal(estadoDaAtividade({ jam: null, temporizador: null, mistura: null, seguinte: { ...faixa, capa: null } }, agora)!.seguinteCapa, null);
  const cabe = 'A'.repeat(LIMITE_DA_CAPA);
  assert.equal(estadoDaAtividade({ jam: null, temporizador: null, mistura: null, seguinte: { ...faixa, capa: cabe } }, agora)!.seguinteCapa, cabe);
  assert.equal(estadoDaAtividade({ jam: null, temporizador: null, mistura: null, seguinte: { ...faixa, capa: cabe + 'A' } }, agora)!.seguinteCapa, null);
  // O estado inteiro, com a capa no limite e uma Jam, fica abaixo dos 4 KB.
  const cheio = estadoDaAtividade({ jam, temporizador: { inicioMs: agora, fimMs: agora + 60_000 }, mistura: null, seguinte: { ...faixa, capa: cabe, titulo: 'T'.repeat(80), artista: 'A'.repeat(80), juntou: { nome: 'N'.repeat(40), souEu: false }, comecaEmMs: agora + 90_000 } }, agora)!;
  assert.ok(Buffer.byteLength(JSON.stringify(cheio)) < 3800, `${Buffer.byteLength(JSON.stringify(cheio))} bytes`);
});
caso('a contagem até à seguinte (7/12): em segundos, e só com uma hora que ainda não passou', () => {
  const com = estadoDaAtividade({ jam: null, temporizador: null, mistura: null, seguinte: { ...faixa, comecaEmMs: agora + 102_400 } }, agora)!;
  assert.equal(com.seguinteEm, Math.round((agora + 102_400) / 1000));
  assert.equal(com.velhaEmS, null, 'a contagem não marca a atividade como velha');
  for (const comecaEmMs of [null, undefined, agora, agora - 5000]) {
    assert.equal(estadoDaAtividade({ jam: null, temporizador: null, mistura: null, seguinte: { ...faixa, comecaEmMs } }, agora)!.seguinteEm, null, String(comecaEmMs));
  }
  for (const tipo of ['repetir', 'baralhar', 'nada'] as const) {
    assert.equal(estadoDaAtividade({ jam: null, temporizador: null, mistura: null, seguinte: { tipo } }, agora)!.seguinteEm, null, tipo);
  }
});
caso('quando começa a seguinte: o fim da que toca, à velocidade dela; nada parada ou a carregar', () => {
  const base = { aTocar: true, aCarregar: false, posicaoMs: 60_000, posicaoEm: agora, fimMs: 200_000, velocidade: 1 };
  assert.equal(quandoComecaASeguinte(base), agora + 140_000);
  assert.equal(quandoComecaASeguinte({ ...base, velocidade: 2 }), agora + 70_000, 'a 2x acaba em metade do tempo');
  assert.equal(quandoComecaASeguinte({ ...base, velocidade: 0 }), agora + 140_000, 'velocidade desconhecida conta como 1x');
  assert.equal(quandoComecaASeguinte({ ...base, posicaoMs: 250_000 }), agora, 'passada do fim: já');
  assert.equal(quandoComecaASeguinte({ ...base, aTocar: false }), null, 'em pausa o iOS contava sozinho');
  assert.equal(quandoComecaASeguinte({ ...base, aCarregar: true }), null);
  assert.equal(quandoComecaASeguinte({ ...base, fimMs: null }), null);
  assert.equal(quandoComecaASeguinte({ ...base, fimMs: 0 }), null);
});
caso('onde entra a seguinte (11/12): o ponto do AutoMix, senão o fim menos a passagem', () => {
  // O AutoMix numa frase antes do fim: a contagem acaba quando a seguinte se ouve, e não dez segundos depois.
  assert.equal(ondeEntraASeguinte({ fimMs: 200_000, passagemMs: 8_000, planoMs: 186_500 }), 186_500);
  // Sem plano: a passagem suave do AutoMix (ou o crossfade) também começa antes do fim.
  assert.equal(ondeEntraASeguinte({ fimMs: 200_000, passagemMs: 8_000, planoMs: null }), 192_000);
  assert.equal(ondeEntraASeguinte({ fimMs: 200_000, passagemMs: 0, planoMs: null }), 200_000, 'sem passagem, o fim');
  assert.equal(ondeEntraASeguinte({ fimMs: 5_000, passagemMs: 8_000, planoMs: null }), 5_000, 'uma faixa mais curta do que a passagem');
  assert.equal(ondeEntraASeguinte({ fimMs: 200_000, passagemMs: 8_000, planoMs: 250_000 }), 192_000, 'um plano depois do fim não vale');
  assert.equal(ondeEntraASeguinte({ fimMs: 0, passagemMs: 8_000, planoMs: null }), null);
});
caso('a meio de uma passagem o carro mostra a de depois, sem contagem (11/12)', () => {
  const a = { sourceId: 'a' }, b = { sourceId: 'b' }, c = { sourceId: 'c' };
  const fila = [{ track: b }, { track: c }];
  assert.deepEqual(seguinteNoCarro(b, null, fila), { faixa: b, aEntrar: false }, 'sem passagem, a seguinte');
  assert.deepEqual(seguinteNoCarro(b, 'b', fila), { faixa: c, aEntrar: true }, 'a b já soa: a c');
  assert.deepEqual(seguinteNoCarro(b, 'x', fila), { faixa: b, aEntrar: false }, 'uma passagem antiga (a troca já se fez)');
  assert.deepEqual(seguinteNoCarro(b, 'b', [{ track: b }]), { faixa: null, aEntrar: true }, 'no fim da fila, nada');
  assert.deepEqual(seguinteNoCarro(null, 'b', fila), { faixa: null, aEntrar: false });
  void a;
});
caso('só uma mudança a sério manda outra atualização (3 s), e a pausa ou o recomeço sempre', () => {
  assert.equal(mudouAContagem(agora, agora + 400), false, 'os solavancos da posição');
  assert.equal(mudouAContagem(agora, agora + 2999), false);
  assert.equal(mudouAContagem(agora, agora + 3000), true, 'um salto na barra');
  assert.equal(mudouAContagem(agora, agora - 30_000), true);
  assert.equal(mudouAContagem(agora, null), true, 'a pausa');
  assert.equal(mudouAContagem(null, agora), true, 'o recomeço');
  assert.equal(mudouAContagem(null, null), false);
});
caso('fora do carro, nada da seguinte (e sem mais nada, nenhuma atividade)', () => {
  assert.equal(estadoDaAtividade({ jam: null, temporizador: null, mistura: null, seguinte: null }, agora), null);
  const e = estadoDaAtividade({ jam, temporizador: null, mistura: null }, agora)!;
  assert.equal(e.seguinteRotulo, null); assert.equal(e.seguinteTitulo, null); assert.equal(e.seguinteCapa, null);
});

console.log('\nem francês');
caso('os textos montados traduzem-se (os nomes e os títulos ficam)', () => {
  const t = criarTradutor(FR);
  const e = estadoDaAtividade({ jam, temporizador: { inicioMs: agora, fimMs: agora + 60_000 }, mistura: { para: 'Low Orbit', legenda: null, cores: ['#111111', '#222222'], acabaEmMs: agora + 1 } }, agora, t)!;
  assert.equal(e.jamTitulo, 'Jam avec Ana et Rui');
  assert.equal(e.jamLinha, 'Rui a ajouté ce titre');
  assert.equal(e.jamOuvintes, "3 à l'écoute");
  assert.equal(e.temporizadorTitulo, "La musique s'arrête dans");
  assert.equal(e.temporizadorLinha, 'Minuteur de veille');
  assert.equal(e.misturaTitulo, 'Enchaînement vers Low Orbit');
  assert.equal(t('Jam with Ana, Rui and 2 more'), 'Jam avec Ana, Rui et 2 autres');
  assert.equal(t('Your Jam'), 'Votre Jam');
  const carro = estadoDaAtividade({ jam: null, temporizador: null, mistura: null, seguinte: { ...faixa, juntou: { nome: 'Ana', souEu: false } } }, agora, t)!;
  assert.equal(carro.seguinteRotulo, 'À suivre');
  assert.equal(carro.seguinteTitulo, 'Low Orbit', 'o título da música não se traduz');
  assert.equal(carro.seguinteLinha, 'Hania Rani · Ajouté par Ana');
  for (const [tipo, rotulo] of [['repetir', 'En boucle'], ['baralhar', 'Aléatoire activé'], ['nada', 'Rien à suivre']] as const) {
    assert.equal(estadoDaAtividade({ jam: null, temporizador: null, mistura: null, seguinte: { tipo } }, agora, t)!.seguinteRotulo, rotulo);
  }
});

console.log('\no Swift');
caso('a app e a extensão têm o MESMO tipo, com os campos do JavaScript', () => {
  const doModulo = ler('modules/duotone-atividade/ios/DuotoneAtividadeAttributes.swift');
  const doAlvo = ler('targets/controlos/DuotoneAtividadeAttributes.swift');
  const corpo = (s: string) => s.slice(s.indexOf('struct DuotoneAtividadeAttributes'));
  assert.equal(corpo(doModulo), corpo(doAlvo), 'os dois tipos são iguais');
  const campos = [...corpo(doModulo).matchAll(/var (\w+): /g)].map((m) => m[1]).filter((c) => c !== 'nome');
  const doJs: (keyof EstadoDaAtividade)[] = [
    'jamTitulo', 'jamLinha', 'jamOuvintes', 'jamCaras', 'temporizadorTitulo', 'temporizadorLinha', 'temporizadorInicio',
    'temporizadorFim', 'misturaTitulo', 'misturaLinha', 'misturaCurta', 'misturaCores',
    'seguinteRotulo', 'seguinteTitulo', 'seguinteLinha', 'seguinteCapa', 'seguinteEm',
  ];
  assert.deepEqual(campos, doJs);
  const modulo = ler('modules/duotone-atividade/ios/DuotoneAtividadeModule.swift');
  for (const c of [...doJs, 'velhaEmS']) assert.match(modulo, new RegExp(`@Field var ${c}:`), c);
  // A vista no alvo dos botões, sem App Group, e a app diz ao iOS que tem atividades.
  assert.match(ler('targets/controlos/index.swift'), /AtividadeDoDuotone\(\)/);
  assert.doesNotMatch(ler('targets/controlos/expo-target.config.js'), /entitlements|appGroup|application-groups/);
  assert.match(ler('app.json'), /"NSSupportsLiveActivities": true/);
  // Começar só com a app à frente: a que falhou tenta-se quando ela volta.
  const gancho = ler('src/hooks/useAtividadeAoVivo.ts');
  assert.match(gancho, /a !== 'active' \|\| !falhou\.current/);
  assert.doesNotMatch(gancho, /setInterval/, 'nada corre por segundo');
  assert.match(ler('App.tsx'), /<AtividadeAoVivo \/>/);
  // No carro: o mesmo "carro" do equalizador, e a seguinte pela `proximaFaixa`, nunca a da fila crua.
  assert.match(gancho, /estaNoCarro\(saida, memoriaDosPresets\)/);
  assert.match(gancho, /\.proximaFaixa\(\)/);
  assert.doesNotMatch(gancho, /queue\[\w*queueIndex \+ 1\]/);
  // O cartão pequeno: o painel do CarPlay (iOS 26) e o relógio; antes do 18, como era.
  const vista = ler('targets/controlos/AtividadeDoDuotone.swift');
  assert.match(vista, /if #available\(iOS 18\.0, \*\) \{\n\s*return configuracao\.supplementalActivityFamilies\(\[\.small\]\)/);
  assert.match(vista, /@Environment\(\\\.activityFamily\)/);
  assert.match(vista, /case \.small:\n\s*CartaoPequeno/);
  // A seguinte com a capa (4/12), não o eclipse das cores, que no CarPlay saía preto.
  assert.equal((vista.match(/CapaDaSeguinte\(capa: estado\.seguinteCapa, lado: /g) ?? []).length, 3, 'o cartão, o pequeno e a ilha');
  assert.doesNotMatch(vista, /seguinteCores/);
  // O símbolo da ilha é o do ícone (22/12): dois discos com o meio vazio.
  assert.match(vista, /DoisDiscos\(\)\n\s+\.fill\([\s\S]*?FillStyle\(eoFill: true\)/);
  assert.match(vista, /Data\(base64Encoded: capa\), let imagem = UIImage\(data: dados\)/);
  assert.match(vista, /Image\(systemName: "music\.note"\)/, 'sem capa, a nota');
  const comandos = ler('modules/duotone-remote-commands/ios/DuotoneRemoteCommandsModule.swift');
  assert.match(comandos, /AsyncFunction\("capaPequena"\)/);
  assert.match(comandos, new RegExp(`texto\\.count <= ${LIMITE_DA_CAPA}`), 'o nativo e o JavaScript com o mesmo limite');
  assert.match(comandos, /self\.emMiniatura\(self\.semBarras\(imagem\)\)/, 'sem as barras do YouTube');
  assert.match(ler('modules/duotone-remote-commands/index.ts'), /typeof native\?\.capaPequena !== 'function'/, 'um binário anterior não a tem');
  assert.match(gancho, /capaPequena\(capasDaFaixaPartilhada\(faixa\)\)/);
  // A contagem (7/12): o iOS conta; a posição ouve-se fora do React, e só um salto a sério atualiza.
  assert.match(vista, /Text\(timerInterval: intervalo, countsDown: true\)/);
  assert.match(vista, /guard fim > agora else \{ return nil \}\n\s*return agora\.\.\.fim/, 'o intervalo nunca vai ao contrário');
  assert.equal((vista.match(/if let intervalo = intervaloDaSeguinte\(estado\)/g) ?? []).length, 3, 'o cartão, o pequeno e a ilha');
  assert.match(gancho, /usePlayer\.subscribe\(/);
  assert.match(gancho, /if \(!mudouAContagem\(ultimo, agora\)\) return;/);
  assert.match(gancho, /comecaEmMs: sessao \|\| aEntrar \? null : /, 'numa Jam, sem contagem');
  assert.match(gancho, /corteAoTocar\(c\)\?\.fimS/, 'o fim marcado à mão conta');
  // 11/12 (o Up next no carro preso a 0:00 com o crossfade e o AutoMix).
  assert.doesNotMatch(gancho, /s\.automix \? 0/, 'com o AutoMix também há passagem');
  assert.match(gancho, /duracaoDaPassagem\(\{ automix: s\.automix && temAutomixNativo, crossfadeSegundos:/, 'a mesma passagem do motor');
  assert.match(gancho, /const planoS = inicioDaSeguinte\(c\.sourceId, s\.proximaFaixa\(\)\?\.sourceId\);/);
  assert.match(gancho, /ouvirInicioDaSeguinte\(\(\) => reler\(usePlayer\.getState\(\)\)\)/, 'o plano chega depois: a contagem acerta-se');
  assert.match(gancho, /comecaEmMs: sessao \|\| aEntrar \? null : horaDaPassagem \?\? comecaASeguinte/);
  assert.match(gancho, /if \(AppState\.currentState !== 'active'\) \{ mandar\(\); return; \}/, 'escondida, sem temporizador');
  const motor = ler('src/components/YouTubePlayerView.tsx');
  assert.match(motor, /marcarInicioDaSeguinte\(plano \? \{ de, para, inicioS: plano\.inicioS \} : null\);/);
  assert.equal((motor.match(/marcarInicioDaSeguinte\(null\);/g) ?? []).length, 4, 'sem agendar, tarde de mais, o plano fora de horas, e a seguinte mudou');
  const saltar = ler('src/state/saltarASeguinte.ts');
  assert.match(saltar, /aPassar\.para\.sourceId === seguinte\.sourceId \? fila\[i \+ 1\] : fila\[i\]/, 'a meio da passagem sai a que o cartão mostra');
});

console.log('\no botão de saltar a seguinte (7/12)');
caso('o botão: só no iOS 17, fora de uma Jam, e o intent nos dois alvos com o mesmo nome e título', () => {
  const vista = ler('targets/controlos/AtividadeDoDuotone.swift');
  assert.match(vista, /if estado\.jamTitulo == nil \{\n\s*if #available\(iOS 17\.0, \*\) \{\n\s*Button\(intent: SaltarASeguinteNoDuotone\(\)\)/);
  assert.equal((vista.match(/BotaoDeSaltar\(estado: estado\)/g) ?? []).length, 1, 'só no cartão do ecrã bloqueado: no CarPlay não se toca');
  const doAlvo = ler('targets/controlos/SaltarASeguinte.swift');
  const daApp = ler('plugins/ios/AtalhosDoDuotone.swift');
  const declaracao = /@available\(iOS 17\.0, \*\)\npublic struct SaltarASeguinteNoDuotone: LiveActivityIntent \{\n\s*public static var title: LocalizedStringResource = "([^"]+)"/;
  const tituloDoAlvo = declaracao.exec(doAlvo)?.[1];
  assert.ok(tituloDoAlvo, 'a cópia do alvo dos botões');
  assert.equal(declaracao.exec(daApp)?.[1], tituloDoAlvo, 'a da app, com o mesmo título');
  assert.match(daApp, /PonteDeIntents\.partilhada\.enviar\(\.saltarSeguinte\)/, 'a da app é a que faz');
  assert.doesNotMatch(doAlvo, /PonteDeIntents/, 'a extensão não tem o leitor');
  // O leitor: a seguinte é a `proximaFaixa`, tirada pela posição no `upcomingQueue`; numa Jam, nada.
  const saltar = ler('src/state/saltarASeguinte.ts');
  assert.match(saltar, /\.proximaFaixa\(\)/);
  assert.match(saltar, /\.upcomingQueue\(\)/);
  assert.match(saltar, /useOuvirJuntos\.getState\(\)\.sessao\) return false/);
  assert.doesNotMatch(saltar, /queueIndex \+ 1/);
  assert.match(ler('src/components/PlayerRoot.tsx'), /accao === 'saltar-seguinte'\) saltarASeguinte\(\)/);
});

console.log(falhas ? `\n  ${falhas} caso(s) falharam.\n` : '\n  Todos os casos passaram.\n');
process.exit(falhas ? 1 : 0);
