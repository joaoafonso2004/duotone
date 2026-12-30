/** O que corre dentro do embed do YouTube (o último recurso do iPhone) e conta ao leitor o que se passa. */
export const BRIDGE_JS = `
(function () {
  if (window.__duotoneHooked) { return; }
  window.__duotoneHooked = true;
  function post(m){ if(window.ReactNativeWebView){ window.ReactNativeWebView.postMessage(JSON.stringify(m)); } }
  var attempts = 0;
  function hook(){
    // Deteta erros do embed do YouTube (vídeo indisponível, removido, privado, etc.)
    var errEl = document.querySelector('.ytp-error-content-wrap, .ytp-error, [class*="error"]');
    var errText = document.querySelector('.ytp-error-content-wrap-reason');
    if (errEl && errText && errText.textContent && errText.textContent.trim().length > 0) {
      post({ type:'unavailable', reason: errText.textContent.trim() });
      return;
    }
    var v = document.querySelector('video');
    if (!v) {
      attempts++;
      // Após ~8 segundos sem encontrar elemento <video>, o vídeo provavelmente não está disponível
      if (attempts > 20) { post({ type:'unavailable', reason:'no video element found' }); return; }
      setTimeout(hook, 400);
      return;
    }
    v.addEventListener('play', function(){ post({ type:'state', value:'playing' }); });
    v.addEventListener('pause', function(){ post({ type:'state', value:'paused' }); });
    v.addEventListener('ended', function(){ post({ type:'state', value:'ended' }); });
    v.addEventListener('error', function(){ post({ type:'unavailable', reason:'video element error' }); });
    setInterval(function(){
      var vv = document.querySelector('video');
      if (vv && vv.duration) { post({ type:'progress', position:(vv.currentTime||0)*1000, duration: vv.duration*1000 }); }
      // Verifica erros que aparecem depois do carregamento
      var lateErr = document.querySelector('.ytp-error-content-wrap-reason');
      if (lateErr && lateErr.textContent && lateErr.textContent.trim().length > 0) {
        post({ type:'unavailable', reason: lateErr.textContent.trim() });
      }
    }, 1000);
    window.__duotone = {
      play:  function(){ var vv=document.querySelector('video'); if(vv) vv.play(); },
      pause: function(){ var vv=document.querySelector('video'); if(vv) vv.pause(); },
      seek:  function(s){ var vv=document.querySelector('video'); if(vv) vv.currentTime=s; }
    };
    post({ type:'ready' });
  }
  hook();
})();
true;
`;
