// Corre depois do pod install: a proteção da velocidade tem de chegar ao IPA.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const raiz = new URL('../', import.meta.url);
const ler = file => fs.readFileSync(new URL(file, raiz), 'utf8');
const pacote = JSON.parse(ler('package.json'));
assert.ok(pacote.expo?.autolinking?.ios?.buildFromSource?.includes('expo-video'), 'ExpoVideo tem de compilar da fonte');
const fonte = ler('node_modules/expo-video/ios/VideoPlayer.swift');
assert.match(fonte, /if abs\(ref\.rate - playbackRate\) > 0\.001 \{ ref\.rate = playbackRate \}/, 'O prebuild não aplicou a proteção contra escritas repetidas');
assert.match(fonte, /playbackRate = player\.defaultRate/, 'A sincronização do KVO tem de continuar presente');
// O aviso da posição já não prende a thread que desenha (30/12): sem isto o leitor volta a encravar ao abrir.
const vigia = ler('node_modules/expo-video/ios/VideoPlayerObserver.swift');
assert.doesNotMatch(vigia, /owner\.(currentLiveTimestamp|currentOffsetFromLive|bufferedPosition)/, 'O prebuild não tirou o currentDate() do timeUpdate: o leitor volta a encravar ao abrir');
const pods = ler('ios/Pods/Pods.xcodeproj/project.pbxproj');
assert.match(pods, /VideoPlayer\.swift in Sources/, 'O projeto Pods não inclui VideoPlayer.swift: a proteção ficaria fora do IPA');
assert.match(pods, /VideoPlayerObserver\.swift in Sources/, 'O projeto Pods não inclui VideoPlayerObserver.swift: o leitor voltava a encravar ao abrir');
console.log('iOS: ExpoVideo compilado da fonte, velocidade sem escrita repetida e KVO preservado.');
