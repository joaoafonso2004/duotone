import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deveRetomar, ehAirPlay, ehInterna, saidaDesapareceu, type Saida } from '../src/lib/interrupcaoDeAudio.ts';

// O caso que motivou tudo isto: estava a tocar, um vídeo do Instagram roubou o
// áudio, acabou, e o iOS devolve-o a pedir a retoma.
assert.equal(deveRetomar({ tocavaAntes: true, oSistemaPede: true }), true);

// Outra app de MÚSICA ficou com o áudio: o iOS não pede retoma nenhuma, e
// voltar a tocar punha-nos por cima dela.
assert.equal(deveRetomar({ tocavaAntes: true, oSistemaPede: false }), false);

// A interrupção apanhou a música já em pausa: não há nada para devolver, e
// arrancar som que ninguém pediu é pior do que não fazer nada.
assert.equal(deveRetomar({ tocavaAntes: false, oSistemaPede: true }), false);

// Nenhuma das duas.
assert.equal(deveRetomar({ tocavaAntes: false, oSistemaPede: false }), false);

const airpodsMusica: Saida = { tipo: 'BluetoothA2DPOutput', nome: 'AirPods Pro' };
const airpodsChamada: Saida = { tipo: 'BluetoothHFP', nome: 'AirPods Pro' };
const altifalante: Saida = { tipo: 'Speaker', nome: 'Speaker' };
const auscultador: Saida = { tipo: 'Receiver', nome: 'Receiver' };
const fios: Saida = { tipo: 'Headphones', nome: 'Headphones' };

// REGRESSÃO (16/9): chamada com AirPods. O iOS troca de perfil a meio e diz
// que a saída anterior desapareceu; a música não voltava no fim da chamada.
assert.equal(deveRetomar({
  tocavaAntes: true, oSistemaPede: true,
  saidaAntes: airpodsMusica, saidaDepois: airpodsChamada, saidaRemovidaAMeio: true,
}), true);
assert.equal(deveRetomar({
  tocavaAntes: true, oSistemaPede: true,
  saidaAntes: airpodsChamada, saidaDepois: airpodsMusica, saidaRemovidaAMeio: true,
}), true);

// Chamada no altifalante ou no auscultador do telefone: volta ao altifalante.
assert.equal(deveRetomar({
  tocavaAntes: true, oSistemaPede: true, saidaAntes: altifalante, saidaDepois: auscultador,
}), true);
assert.equal(deveRetomar({
  tocavaAntes: true, oSistemaPede: true, saidaAntes: auscultador, saidaDepois: altifalante,
}), true);

// Os auscultadores ficaram sem bateria ou foram tirados durante a chamada:
// a música não pode ir para o altifalante.
assert.equal(deveRetomar({
  tocavaAntes: true, oSistemaPede: true,
  saidaAntes: airpodsMusica, saidaDepois: altifalante, saidaRemovidaAMeio: true,
}), false);
assert.equal(deveRetomar({
  tocavaAntes: true, oSistemaPede: true, saidaAntes: fios, saidaDepois: altifalante,
}), false);

// Pôr auscultadores durante a chamada não é razão para ficar calado.
assert.equal(deveRetomar({
  tocavaAntes: true, oSistemaPede: true, saidaAntes: altifalante, saidaDepois: fios,
}), true);

// Um binário antigo não traz as saídas: o aviso a meio continua a proteger.
assert.equal(deveRetomar({ tocavaAntes: true, oSistemaPede: true, saidaRemovidaAMeio: true }), false);
assert.equal(deveRetomar({
  tocavaAntes: true, oSistemaPede: true, saidaAntes: airpodsMusica, saidaRemovidaAMeio: true,
}), false);

// As saídas também não tiram as outras duas regras.
assert.equal(deveRetomar({
  tocavaAntes: true, oSistemaPede: false, saidaAntes: altifalante, saidaDepois: altifalante,
}), false);
assert.equal(deveRetomar({
  tocavaAntes: false, oSistemaPede: true, saidaAntes: altifalante, saidaDepois: altifalante,
}), false);

assert.equal(ehInterna(altifalante), true);
assert.equal(ehInterna(airpodsChamada), false);
assert.equal(ehInterna(null), false);

// Um HomePod (22/12): o iOS diz que a saída anterior desapareceu e o som continua lá.
const homepod: Saida = { tipo: 'AirPlay', nome: 'Living Room' };
assert.equal(ehAirPlay(homepod), true);
assert.equal(ehAirPlay(altifalante), false);
assert.equal(ehAirPlay(null), false);
assert.equal(saidaDesapareceu(homepod), false, 'ainda na coluna: não se tirou nada');
assert.equal(saidaDesapareceu(altifalante), true, 'uns auscultadores tirados continuam a pausar');
assert.equal(saidaDesapareceu(airpodsMusica), true);
assert.equal(saidaDesapareceu(null), true, 'um binário que não diz a saída fica como estava');
const raiz = readFileSync('src/components/PlayerRoot.tsx', 'utf8').replace(/\r\n/g, '\n');
const removida = raiz.slice(raiz.indexOf('addAudioOutputRemovedListener(() => {'));
assert.ok(removida.indexOf('saidaDesapareceu(agora)') < removida.indexOf('st.pausePlayback()'), 'pergunta-se antes de pausar');

// Para uma Apple TV vai só o som (26/12): o AVPlayer, de origem, deixa a TV tomar conta da faixa como um vídeo.
const motores = readFileSync('src/components/YouTubePlayerView.tsx', 'utf8').replace(/\r\n/g, '\n');
const configurar = motores.slice(motores.indexOf('const configurarMotor = '), motores.indexOf('const motorA = '));
assert.match(configurar, /p\.allowsExternalPlayback = false;/);
assert.match(motores, /const motorA = useVideoPlayer\(null, configurarMotor\);\n  const motorB = useVideoPlayer\(null, configurarMotor\);/, 'nos dois motores');
assert.match(readFileSync('src/components/PreEscutaDoRefrao.tsx', 'utf8'), /p\.allowsExternalPlayback = false;/, 'e na pré-escuta');

console.log('Interrupção de áudio: só se retoma o que estava a tocar, o sistema devolve, e sem mandar os AirPods perdidos para o altifalante.');
