const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

/**
 * O setter da velocidade só escreve no AVPlayer o que mudou.
 *
 * O módulo nativo aplica a taxa primeiro. O KVO do Expo adota o defaultRate
 * e passa por este setter; repetir `ref.rate = playbackRate` já com o valor
 * certo acrescentava outra escrita à mesma mudança, também com o EQ ligado.
 * A adoção do KVO fica intacta: mantém o valor do Expo e o AVPlayer em acordo.
 *
 * O package.json obriga só o expo-video a compilar da fonte. Sem isso o SDK
 * 57 usava um binário pré-compilado e esta proteção ficava fora do iPhone.
 * A CI confirma também que VideoPlayer.swift entrou nas fontes dos Pods.
 */
const before = `      if #available(iOS 16.0, tvOS 16.0, *) {
        ref.defaultRate = playbackRate
      }
      ref.rate = playbackRate`;
const after = `      // Duotone: KVO sync after playImmediately must not write the same rate again.
      if #available(iOS 16.0, tvOS 16.0, *) {
        if ref.defaultRate != playbackRate { ref.defaultRate = playbackRate }
      }
      if abs(ref.rate - playbackRate) > 0.001 { ref.rate = playbackRate }`;
const afterSemFolga = after.replace('abs(ref.rate - playbackRate) > 0.001', 'ref.rate != playbackRate');

const vigiaAntes = `    if #available(iOS 16.0, tvOS 16.0, *) {
      if player.defaultRate != playbackRate {
        // User changed the playback speed in the native controls. Update the desiredRate variable
        playbackRate = player.defaultRate
      }
    } else if newRate != 0 && newRate != playbackRate {`;
const vigiaDepois = `    if #available(iOS 16.0, tvOS 16.0, *) {
      // Duotone: speed belongs to modules/duotone-audio and there are no native
      // controls. Adopting defaultRate here put the previous speed back and
      // turned a pause into play (plugins/velocidade-expo-video.js).
    } else if newRate != 0 && newRate != playbackRate {`;

function trocar(text, antes, depois, nome) {
  if (text.includes(depois)) return text;
  if (text.split(antes).length !== 2) {
    throw new Error(`expo-video ${nome} changed. Review velocidade-expo-video before building iOS.`);
  }
  return text.replace(antes, depois);
}

function patchSpeedSetter(source) {
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  let text = source.replace(/\r\n/g, '\n');
  if (text.includes(afterSemFolga)) text = trocar(text, afterSemFolga, before, 'legacy speed setter');
  text = trocar(text, before, after, 'speed setter');
  // Desfazer o remendo antigo se o prebuild já o tinha aplicado no node_modules.
  // O KVO original é necessário; a proteção pertence ao setter que ele chama.
  if (text.includes(vigiaDepois)) text = trocar(text, vigiaDepois, vigiaAntes, 'legacy rate watcher');
  if (!text.includes(vigiaAntes)) throw new Error('expo-video rate watcher changed. Review velocidade-expo-video before building iOS.');
  return text.replace(/\n/g, newline);
}

/**
 * A sessão de áudio no modo de sempre, e não no de filmes (22/12, uma tentativa).
 *
 * Tocar na ilha da música não abria a Duotone (nem a app do YouTube), e a do Spotify
 * abre. O que as duas têm em comum é a sessão em `.moviePlayback`, que o expo-video
 * põe sempre. Aqui não há vídeo nem Picture in Picture, que é para o que ele serve.
 * A causa não está provada: só uma build no iPhone o diz. O `duotone-stream` pede o
 * mesmo modo, para não andarem os dois a trocá-lo.
 */
function patchAudioMode(source) {
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  let text = source.replace(/\r\n/g, '\n');
  text = trocar(text, 'audioSession.mode != .moviePlayback {', 'audioSession.mode != .default {', 'audio mode check');
  text = trocar(text, 'setCategory(.playback, mode: .moviePlayback,', 'setCategory(.playback, mode: .default,', 'audio mode');
  return text.replace(/\n/g, newline);
}

/**
 * O aviso da posição sem perguntas ao servidor de média (30/12: "voltou a encravar na
 * animação de abrir as músicas").
 *
 * A cada `timeUpdate` o expo-video lia `currentItem.currentDate()`, DUAS vezes, na thread
 * que desenha. É a hora de uma emissão em direto, que aqui não existe, e o `currentDate()`
 * espera pelo item: com ele a carregar são 80 a 300 ms com a app parada. Só se dava por
 * isso quando um aviso calhava na troca da música, a meio da folha a subir, e por isso o
 * bug ia e vinha sem ninguém lhe mexer: foi a causa de TODAS as aberturas presas da 9.5.0
 * à 9.6.6. O `bufferedPosition` do evento sai também: ninguém o lê (a propriedade fica).
 */
function patchTimeUpdates(source) {
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  let text = source.replace(/\r\n/g, '\n');
  text = trocar(text, 'guard let self, let player, let owner else {', 'guard let self, let player else {', 'time update guard');
  text = trocar(text, `        currentLiveTimestamp: owner.currentLiveTimestamp,
        currentOffsetFromLive: owner.currentOffsetFromLive,
        bufferedPosition: owner.bufferedPosition
`, `        // Duotone: currentDate() waits for a loading item on the main thread.
        currentLiveTimestamp: nil,
        currentOffsetFromLive: nil,
        bufferedPosition: -1
`, 'time update payload');
  return text.replace(/\n/g, newline);
}
module.exports = config => withDangerousMod(config, ['ios', async config => {
  const pkg = require.resolve('expo-video/package.json', { paths: [config.modRequest.projectRoot] });
  const file = path.join(path.dirname(pkg), 'ios', 'VideoPlayer.swift');
  const original = fs.readFileSync(file, 'utf8');
  const patched = patchSpeedSetter(original);
  if (patched !== original) fs.writeFileSync(file, patched);
  const gestor = path.join(path.dirname(file), 'VideoManager.swift');
  const antes = fs.readFileSync(gestor, 'utf8');
  const depois = patchAudioMode(antes);
  if (depois !== antes) fs.writeFileSync(gestor, depois);
  const vigia = path.join(path.dirname(file), 'VideoPlayerObserver.swift');
  const como = fs.readFileSync(vigia, 'utf8');
  const fica = patchTimeUpdates(como);
  if (fica !== como) fs.writeFileSync(vigia, fica);
  return config;
}]);
module.exports.patchSpeedSetter = patchSpeedSetter;
module.exports.patchAudioMode = patchAudioMode;
module.exports.patchTimeUpdates = patchTimeUpdates;
