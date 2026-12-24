// A ponte `window.duotoneDesktop` da casca Tauri: o mesmo contrato do
// `electron/preload.cjs` (tipos em `src/desktop/electron.d.ts`), sobre o
// `invoke` do Tauri. Corre em TODOS os frames (wry >= 0.51), por isso só se monta
// no frame principal e na origem da app; noutro frame (o do YouTube) não faz nada,
// e a ACL do Tauri recusa-lhe os comandos na mesma.
//
// O que ainda não existe na casca fica DE FORA (undefined): o renderer usa a ponte
// com `?.` e trata a falta como "não há". Cada fase acrescenta o seu bocado.
// O `scripts/test-ponte-tauri.mjs` confere que cada chave daqui existe no preload.
(() => {
  if (window.top !== window || location.origin !== '__ORIGEM__' || window.duotoneDesktop) return;
  const invoke = (comando, args) => window.__TAURI_INTERNALS__.invoke(comando, args);
  // Os pedidos de rede (F3): um erro do Rust chega como texto; a página espera um Error.
  const pedir = (comando, args) => invoke(comando, args).catch((e) => { throw new Error(String(e)); });
  const ouvintes = new Map();
  const ouvir = (nome, f) => {
    if (!ouvintes.has(nome)) ouvintes.set(nome, new Set());
    ouvintes.get(nome).add(f);
    return () => ouvintes.get(nome).delete(f);
  };
  // O Rust chama isto (webview.eval) para entregar um acontecimento à página.
  Object.defineProperty(window, '__duotoneEvento', {
    value: (nome, dados) => { for (const f of ouvintes.get(nome) || []) { try { f(dados); } catch (e) { console.error(e); } } },
  });

  // A visibilidade da janela vem do Rust (prova P3: o WebView2 diz sempre "visible"
  // com a janela escondida). O que a app já faz com o `visibilitychange` (parar o
  // glitch, aliviar a memória, espaçar sincronizações) passa a obedecer.
  let visibilidade = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibilidade });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => visibilidade !== 'visible' });
  ouvir('janela:visibilidade', (estado) => {
    const nova = estado === 'visible' ? 'visible' : 'hidden';
    if (nova === visibilidade) return;
    visibilidade = nova;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  // Outra janela cobre esta toda (22/12): só o desenho para (src/desktop/aVista.web.ts).
  ouvir('janela:tapada', (sim) => document.dispatchEvent(new CustomEvent('duotone:tapada', { detail: sim === true })));

  // F5, os controlos de média do Windows (desktop/src/sessao.rs): as ações chegam ao
  // Rust e voltam aqui. A página liga-as no navigator.mediaSession (o RootNavigator);
  // a ponte guarda-as para as chamar, porque a sessão do WebView2 está desligada.
  const acoesDeMedia = new Map();
  const ms = navigator.mediaSession;
  if (ms && typeof ms.setActionHandler === 'function') {
    const ligar = ms.setActionHandler.bind(ms);
    ms.setActionHandler = (acao, f) => {
      acoesDeMedia.set(acao, typeof f === 'function' ? f : null);
      try { ligar(acao, f); } catch (e) { /* uma ação que o WebView2 não conhece */ }
    };
  }
  ouvir('media:acao', (d) => {
    const f = d && acoesDeMedia.get(d.acao);
    if (f) f({ action: d.acao, seekTime: typeof d.segundos === 'number' ? d.segundos : undefined });
  });

  // Os atalhos globais (desktop/src/atalhos.rs, 19/12): só na Duotone, nunca na Preview
  // (as duas lado a lado roubavam as teclas uma à outra). Por substituir, sem eles.
  const comAtalhos = '__ATALHOS_GLOBAIS__' === 'sim';

  const ponte = {
    platform: 'win32',
    // O Discord (desktop/src/discord.rs): de volta a 8/12 só com a presença, "A ouvir"
    // com a capa e o símbolo (o Discord mostrava "Jogando Duotone" com um "?").
    discordApplicationId: '1547625164328538133',
    definirPresencaNoDiscord: (clientId, actividade) => invoke('discord_presenca', { clientId, actividade }).catch(() => false),
    // O "Participar" de um Jam (21/12, de volta; tirado a 22/11). A casca guarda cada
    // segredo até a página o tirar (podia chegar com ela no login ou a carregar) e
    // avisa quando chega outro. Com isto a página manda o Jam no cartão.
    onDiscordJoin: (listener) => {
      const tirar = () => pedir('discord_tirar_juncoes', {})
        .then((lista) => { for (const s of Array.isArray(lista) ? lista : []) if (typeof s === 'string') listener(s); })
        .catch(() => {});
      tirar();
      return ouvir('discord:juntar', tirar);
    },
    // F5, o arranque com o Windows (desktop/src/arranque.rs). Na Preview nunca se liga sozinho.
    getStartup: () => invoke('arranque_ler'),
    setStartup: (enabled, mode) => pedir('arranque_definir', { enabled, mode }),
    lerSaude: () => invoke('saude_ler'),
    // F5, a barra de tarefas (desktop/src/barra.rs): os botões da miniatura e a lista de saltos.
    onAtalho: (listener) => ouvir('atalho', (acao) => listener(String(acao))),
    // Os atalhos globais: a página valida e manda o atalho já feito (lib/atalhosGlobais.ts);
    // a casca regista-o e guarda-o. As mesmas respostas do Electron.
    lerAtalhos: comAtalhos ? () => pedir('atalhos_ler', {}) : undefined,
    definirAtalho: comAtalhos ? (acao, tecla) => pedir('atalhos_definir', { acao: String(acao), accelerator: tecla && typeof tecla.accelerator === 'string' ? tecla.accelerator : null }) : undefined,
    aGravarAtalho: comAtalhos ? (sim) => pedir('atalhos_a_gravar', { sim: !!sim }) : undefined,
    estadoDaBarra: (estado) => { pedir('barra_estado', { estado }).catch(() => {}); },
    tirarAcaoDaBarra: () => pedir('barra_tirar_acao', {}),
    onAcaoDaBarra: (listener) => ouvir('barra:acao', () => listener()),
    // F5, o F11 e o Esc do modo limpo, vistos pela casca (desktop/src/webview.rs).
    onTeclaDoModoLimpo: (listener) => ouvir('modo-limpo:tecla', (tecla) => listener(String(tecla))),
    // F5, as mensagens (desktop/src/notificacoes.rs): o toast com clique, o número na barra e o piscar.
    notifyMessage: (message) => { pedir('notificacao_mensagem', { mensagem: message }).catch(() => {}); },
    setUnreadMessages: (count, attention) => { pedir('notificacao_por_ler', { count, attention }).catch(() => {}); },
    onNotificationClick: (listener) => ouvir('notificacao:abrir', (conversa) => listener(conversa)),
    // F8: a memória e o CPU da casca e dos processos do WebView2, para o relatório.
    lerRecursos: () => pedir('diagnostico_recursos', {}),
    segundosSemInteracao: () => invoke('segundos_sem_interacao'),
    minimize: () => { void invoke('janela_minimizar'); },
    toggleMaximize: () => { void invoke('janela_alternar_maximizar'); },
    close: () => { void invoke('janela_fechar'); },
    getCloseToTray: () => invoke('fechar_para_tabuleiro_ler'),
    setCloseToTray: (enabled) => invoke('fechar_para_tabuleiro_definir', { enabled: enabled === true }),
    isMaximized: () => invoke('janela_maximizada'),
    onMaximizedChange: (listener) => ouvir('janela:maximizada', (v) => listener(Boolean(v))),
    // F3: os pedidos sem CORS (desktop/src/rede.rs), com as validações do main.cjs.
    pesquisarNoYouTube: (pedido) => pedir('yt_pesquisa', { pedido }),
    pesquisarCancoes: (pedido) => pedir('ytmusic_pesquisa', { pedido }),
    lerMixDoYouTube: (pedido) => pedir('yt_mix', { pedido }),
    lerRefraoDoYouTube: (pedido) => pedir('yt_refrao', { pedido }),
    lerArtistaDoYtMusic: (pedido) => pedir('ytmusic_artista', { pedido }),
    lerCanalDoYouTube: (pedido) => pedir('yt_canal', { pedido }),
    lerRadioDoYtMusic: (pedido) => pedir('ytmusic_radio', { pedido }),
    lerFichasDoYtMusic: (pedido) => pedir('ytmusic_fichas', { pedido }),
    lerLetraDoYtMusic: (pedido) => pedir('ytmusic_letra', { pedido }),
    pedirAoCatalogo: (caminho) => pedir('catalogo_pedir', { caminho }),
    pedirAoSupabase: (pedido) => pedir('supabase_pedir', { pedido }),
    lerEmbedDoSpotify: (id) => pedir('spotify_embed', { id }),
    // F7, a conta do Spotify pelo leitor web (desktop/src/spotify.rs). O sp_dc e o
    // token ficam no Rust: aqui só chegam as respostas.
    spotifyLigado: () => pedir('spotify_ligado', {}),
    entrarNoSpotify: () => pedir('spotify_entrar', {}),
    sairDoSpotify: () => pedir('spotify_sair', {}).then(() => undefined),
    consultarOSpotify: (nome, variaveis) => pedir('spotify_consultar', { nome, variaveis }),
    lerPlaylistDaApple: (url) => pedir('apple_playlist', { url }),
    resolverLinkDoDeezer: (url) => pedir('deezer_link', { url }),
    // A partilha da Lyra (3/12): só o código ou o id; o endereço monta-se no Rust.
    lerPartilhaDaLyra: (pedido) => pedir('lyra_partilha', { pedido }),
    // F4, só no Tauri (decidido a 21/11): o motor só de áudio.
    // O resolvedor (ytstream.ts) fala com o InnerTube por aqui; o áudio serve-se em /audio/<id>.
    pedirAoInnerTube: (url, corpo, cabecalhos) => pedir('innertube_pedir', { url, corpo, cabecalhos }),
    sondarAudio: (url) => pedir('googlevideo_sondar', { url }),
    aquecerLigacoes: () => pedir('innertube_aquecer', {}),
    // O EQ e o tom vivem no grafo do motor só de áudio (MotorDeAudio.web.tsx),
    // que se regista em window.__duotoneMotor. Com o IFrame de recurso a tocar
    // não há onde os pôr no Tauri (não se injeta no frame do YouTube): diz-se a verdade.
    aplicarEqualizador: (ajuste) => (window.__duotoneMotor ? window.__duotoneMotor.aplicarEqualizador(ajuste) : Promise.resolve({ ok: false, porque: 'sem motor só de áudio' })),
    naoEsticarOTempo: () => (window.__duotoneMotor ? window.__duotoneMotor.naoEsticarOTempo() : Promise.resolve({ ok: false, porque: 'sem motor só de áudio' })),
    registarAudio: (id, url, tamanho, mime) => pedir('audio_registar', { id, url, tamanho, mime }),
    // O googlevideo recusou o URL desta música e a casca espera por outro (audio.rs, 14/12).
    onAudioRecusado: (listener) => ouvir('audio:recusado', (id) => listener(String(id))),
    // Os podcasts (9/12, podcasts.rs): a página dá o termo, o id do podcast e o mp3 do feed.
    pesquisarPodcasts: (termo) => pedir('podcast_pesquisa', { termo }),
    lerFeedDoPodcast: (id) => pedir('podcast_feed', { id }),
    registarEpisodio: (id, podcast, url) => pedir('podcast_registar', { id, podcast, url }),
    // F6, o mini leitor (desktop/src/mini.rs): esta janela publica o resumo e recebe os comandos.
    alternarMiniLeitor: () => { pedir('mini_alternar', {}).catch(() => {}); },
    miniLeitorAberto: () => pedir('mini_esta_aberto', {}),
    onMiniLeitorAberto: (listener) => ouvir('mini:aberto', (v) => listener(Boolean(v))),
    publicarNoMiniLeitor: (resumo) => { pedir('mini_estado', { resumo }).catch(() => {}); },
    onComandoDoMiniLeitor: (listener) => ouvir('mini:comando', (c) => listener(c)),
    miniLeitorNoModoLimpo: (ligado) => { pedir('mini_modo_limpo', { ligado: ligado === true }).catch(() => {}); },
    // O ecrã ambiente (25/11, desktop/src/ambiente.rs): como está a janela, e o ecrã
    // inteiro sem gesto do utilizador e sem roubar o foco a quem trabalha noutra janela.
    estadoDoAmbiente: () => pedir('ambiente_ler', {}),
    ecraAmbiente: (ligado) => pedir('ambiente_ecra', { ligado: ligado === true }).then(() => undefined),
    // O vidro do Windows (1/12, desktop/src/vidro.rs): Off, Mica ou Acrylic.
    estadoDoVidro: () => pedir('vidro_ler', {}),
    definirVidro: (efeito) => pedir('vidro_definir', { efeito: String(efeito) }),
    reiniciarParaOVidro: () => pedir('vidro_reiniciar', {}).then(() => undefined),
    // O papel de parede (13/12), para o Mica que a app pinta quando o Windows não pinta o dele.
    papelDoWindows: () => pedir('vidro_papel', {}),
    // O 1.º bocado buscado antes do clique (o rato parado em cima da música).
    adiantarAudio: (id, url, tamanho, mime) => pedir('audio_adiantar', { id, url, tamanho, mime }),
    audioNaCache: (id) => pedir('audio_na_cache', { id }),
    // Ouvir sem rede (25/11): os downloads pedidos, numa pasta que a poda não toca.
    descarregarAudio: (id, url, tamanho, mime) => pedir('audio_descarregar', { id, url: url ?? null, tamanho: tamanho ?? null, mime: mime ?? null }),
    cancelarDownloadDeAudio: (id) => pedir('audio_cancelar_download', { id }),
    tirarDownloadDeAudio: (id) => pedir('audio_tirar_download', { id }),
    audioNoDisco: () => pedir('audio_no_disco', {}),
    // Os ficheiros da pessoa (24/12, desktop/src/ficheiros.rs): importar, enviar e descarregar.
    entradaDeFicheiro: (id, extensao, capa, bytes) => pedir('ficheiro_entrada', { id, extensao, capa, bytes }),
    ficheirosNoDisco: () => pedir('ficheiros_no_disco', {}),
    tirarFicheiro: (id, tudo) => pedir('ficheiro_tirar', { id, tudo: tudo === true }),
    enviarFicheiro: (id, capa, sessao) => pedir('ficheiro_enviar', { id, capa: capa === true, sessao }),
    baixarFicheiro: (id, extensao, bytes, sessao) => pedir('ficheiro_baixar', { id, extensao, bytes, sessao }),
    apagarFicheiro: (id, sessao) => pedir('ficheiro_apagar', { id, sessao }),
    onAvancoDoFicheiro: (listener) => ouvir('ficheiro:avanco', listener),
    aliviarMemoria: () => {},
    // O crossfade do IFrame de recurso pede para o Chromium não estrangular os
    // temporizadores com a janela escondida (o setBackgroundThrottling do Electron).
    // Na casca em Tauri nada os estrangula: o Tauri não avisa o WebView2 quando
    // esconde a janela (P3: 6 min no tabuleiro, temporizadores de 100 ms intactos).
    // Se um dia a casca o avisar (para poupar memória), isto tem de passar a fazer algo.
    naoEstrangular: () => {},
    definirSessaoDeMedia: (sessao) => pedir('sessao_de_media_definir', { sessao }),
    // F9, as atualizações (desktop/src/atualizacao.rs): de onde e o quê decide a casca.
    // A Preview só aceita o canal dela; sem ele no versions.json, está sempre atual.
    instalarAtualizacao: () => pedir('atualizacao_instalar', {}),
    atualizacaoAutomatica: true,
    // A entrada do versions.json desta identidade (canal.rs): a página lê-a para o
    // aviso de versão (lib/updates.ts). Sem isto a Preview lia a da Duotone e, com a
    // 6.2.0 obrigatória, ficava presa no "Update required" (22/11).
    canalDasAtualizacoes: '__CANAL_DAS_ATUALIZACOES__',
    procurarAtualizacao: () => pedir('atualizacao_procurar', {}),
    descargaDaAtualizacao: () => pedir('atualizacao_descarga', {}),
    onDescargaDaAtualizacao: (listener) => ouvir('atualizacao:descarga', (d) => listener(d && typeof d === 'object'
      ? { versao: String(d.versao), fracao: Math.max(0, Math.min(1, Number(d.fracao) || 0)) } : null)),
    onProgressoDaAtualizacao: (listener) => ouvir('atualizacao:progresso', (p) => listener(Math.max(0, Math.min(1, Number(p) || 0)))),
  };
  Object.defineProperty(window, 'duotoneDesktop', { value: Object.freeze(ponte) });
})();
