/**
 * Glitch equalizer — a DETECAO. De onde vem o "ritmo" a que a capa reage.
 *
 * O player do desktop e o IFrame oficial do YouTube: o audio toca dentro de um
 * frame de outra origem e nao ha nenhum `<audio>` nosso para ligar a um
 * AnalyserNode. A unica via e pedir o som ao proprio Electron.
 *
 * `navigator.mediaDevices.getDisplayMedia()` chega aqui ao
 * `setDisplayMediaRequestHandler` do processo principal (electron/main.cjs),
 * que devolve o WebFrameMain do YouTube no campo `audio` com
 * `enableLocalEcho: true` — captura so daquele frame, e o som CONTINUA a sair
 * pelas colunas. Nada disto precisa de PO Token nem de desligar a webSecurity.
 *
 * DUAS CADEIAS A PARTIR DA MESMA FONTE, e nao se misturam:
 *
 *   visual   -> analyser com suavizacao. Mede a forca grave de cada ataque.
 *   detecao  -> dois passa-baixos a 100 Hz -> analyser com smoothingTimeConstant=0 (21/12)
 *               -> RMS no dominio do tempo -> diferencas positivas -> limiar
 *               adaptativo.
 *
 * A suavizacao do analyser e uma media entre fotogramas: e exatamente ela que
 * faz o efeito chegar DEPOIS da batida. Por isso a cadeia de detecao nao pode
 * ter nenhuma, e por isso sao duas e nao uma.
 *
 * E DOIS RELOGIOS, pela mesma razao. A cadeia visual vem no laco de desenho,
 * que e limitado para a app nao aquecer; a de detecao tem o seu, mais fino,
 * onde nenhum ataque lhe escapa por entre dois quadros (PASSO_DETECAO_MS).
 *
 * O andamento (S3, `lib/compasso.ts`) sai dos mesmos ataques: nao ha outra analise,
 * so a lembranca de quando foram os ultimos.
 */
import { andamentoDosAtaques } from '../../lib/compasso';

export type EstadoCaptura =
  /** Ainda nao se pediu nada. */
  | 'inativa'
  /** Pedido feito, a espera do Electron. */
  | 'a-pedir'
  /** A analisar som. */
  | 'ativa'
  /** Sem permissao, ou sem suporte. O efeito degrada para estatico. */
  | 'indisponivel';

export type Captura = {
  /** Energia grave 0..1 para o shader; chamar por fotograma. */
  nivel(): number;
  /** Envelope 0..1 do ultimo ataque. Vive no relogio do detetor, por isso
   * pode ler-se a qualquer momento e em qualquer ordem. */
  batida(agoraMs?: number): number;
  /** Presenca 0..1 de pratos, hats e transientes altos. Nao dispara sozinho. */
  agudos(): number;
  /** O peso 0..1 do ultimo ataque: quao forte foi ao pe do mais forte dos ultimos ~20 s.
   * So a Seda o usa; a capa quer todas as batidas bem a vista. */
  peso(): number;
  /** O andamento dos ultimos ataques, se ja se puder acreditar nele. */
  andamento(): { bpm: number; confianca: number } | null;
  /** O ultimo ataque: quando (relogio do `performance.now()`) e com que forca (0,82 a 1).
   * A Seda da Home (19/12) solta uma onda por cada um que ainda nao viu. */
  ultimoAtaque(): { ms: number; forca: number } | null;
  /** Os 256 bins suavizados que desenham as linhas do equalizador. O array e
   * sempre o mesmo: quem chama pode envia-lo para a GPU sem alocar. */
  espetro(): Uint8Array;
  estado(): EstadoCaptura;
  /** Suspende/retoma o AudioContext sem perder a captura. */
  definirAtiva(ativa: boolean): void;
  /** Se está querida a andar (o último `definirAtiva`). A partilha confere-o a cada leitura. */
  querida(): boolean;
  /** Esquece os ataques e o andamento, mas fica com o som: uma música nova (11/11). */
  recomecar(): void;
  /** Já não volta: a pista acabou, ou a falha não foi de falta de um gesto. */
  terminou(): boolean;
  parar(): void;
};

/** Quanto tempo o pico de uma batida demora a esmorecer. Curto de proposito:
 * o efeito e uma pancada, nao uma respiracao. */
const DECAIMENTO_S = 0.085;
/** Janela normal que impede contar duas vezes a cauda do mesmo bombo. */
const INTERVALO_NORMAL_MS = 145;
/** Ritmos densos podem ter ataques separados por menos de 145 ms. Só se abre
 * esta janela curta para um transiente claramente acima do limiar, para nao
 * voltar a introduzir o tremor constante entre batidas. */
const INTERVALO_RAPIDO_MS = 72;
/**
 * O limiar adaptativo: a média do fluxo mais isto vezes o desvio (21/12; eram 1,6).
 * Com o filtro novo e o portão do som inteiro, 1,9 mantém todos os bombos na simulação
 * e corta quase todos os ataques que não o são (o João: "às vezes parece demasiado sensível").
 */
const DESVIOS_DO_LIMIAR = 1.9;
/** Dentro da janela curta (dois bombos colados), o ataque tem de ser o dobro do limiar (eram 1,24). */
const FORCA_DO_ATAQUE_RAPIDO = 2;
/**
 * Só é bombo se a subida dos graves for pelo menos esta parte do som inteiro (21/12). Uma voz
 * que mal toca nos graves faz subir um nada a banda baixa, e o limiar adaptativo, que só vê
 * a banda, achava que era um bombo; ao lado do som inteiro esse nada fica nada.
 */
const PARTE_DO_SOM_INTEIRO = 0.08;
/** O corte da banda do bombo (21/12): dois passa-baixos de Butterworth, 24 dB por oitava. */
const CORTE_DO_BOMBO_HZ = 100;
/** Q de Butterworth no Web Audio: nos passa-baixos o Q vem em dB (1/√2 = −3,01 dB). */
const Q_BUTTERWORTH_DB = -3.01;
/**
 * Só o mudo fica sem compensação (21/12, o João: "devia ser constante mesmo com o volume,
 * só desativaria se estivesse mute"). Até aqui era 0,02: abaixo de ~32 % da barra (que vai
 * a -50 dB) o efeito não era desfeito e enfraquecia com o volume. O som é em vírgula
 * flutuante, e desfazer -50 dB não perde nada.
 */
const VOLUME_MINIMO = 1e-4;
/**
 * Depois de o volume mudar, o tempo em que o salto do som não conta como ataque. O ganho
 * fino da barra (o nó `margem`) chega até 60 ms depois do `<audio>` e numa rampa de 20 ms.
 */
const VOLUME_ASSENTA_MS = 150;
/**
 * O relogio do detetor, independente do laco de desenho.
 *
 * A janela do analisador sao 1024 amostras: 21 ms a 48 kHz. Enquanto a
 * detecao corria dentro do laco de desenho -- limitado a 30 fps desde o
 * fd99a32, para a app aquecer menos -- cada leitura ficava a 33 ms da
 * anterior, e 12 ms de som NUNCA chegavam a ser olhados: 36% da musica. Um
 * ataque que caisse nesse buraco nao vinha tarde, nao vinha de todo, e quanto
 * mais seco e mais rapido o bombo mais vezes calhava. Era o "skip" dos
 * andamentos rapidos, e piorava quando a rAF estolava a desenhar o shader.
 *
 * 5 ms e menos de um quarto da janela: nao fica som por olhar.
 */
const PASSO_DETECAO_MS = 5;
/** Uma janela de ~1 s de fluxo para o limiar adaptativo, medida em TEMPO e
 * nao em quadros. Os 30 quadros de antes so valiam 1 s porque o laco estava
 * preso a 30 fps; num ecra de 144 Hz valiam 0,2 s, e o limiar passava a
 * adaptar-se dentro da propria batida -- cada bombo escondia o seguinte. */
const JANELA_MS = 1000;
const JANELA = Math.round(JANELA_MS / PASSO_DETECAO_MS);
/** Sem esta historia nao ha media nem desvio com significado: os mesmos ~0,4 s
 * que os 12 quadros de antes valiam. */
const AQUECIMENTO = Math.round(400 / PASSO_DETECAO_MS);
/** Quanto o som do bombo ainda cresce depois de o ataque se dar (22/12). */
const ATAQUE_A_CRESCER_MS = 60;
/** O mais alto recente esquece-se com uma constante de 20 s: uma parte mais calma volta a ter pancada. */
const ESQUECER_O_MAIS_ALTO = Math.exp(-PASSO_DETECAO_MS / 20_000);
/** Os ultimos ataques, uns 30 s de musica, para o andamento. */
const ATAQUES_GUARDADOS = 64;
/** Um silencio maior do que isto (uma pausa, uma ponte) desencontra a grelha: recomeca-se. */
const SILENCIO_QUE_RECOMECA_MS = 3000;

/**
 * Na casca do Tauri o motor ainda não existe (a app abriu já no Now Playing e nada tocou).
 * Volta-se a tentar daqui a pouco, sem ir ao `getDisplayMedia` (20/12): no WebView2 isso
 * falhava de vez, e a capa ficava sem som até à música seguinte.
 */
const SEM_MOTOR = 'SemMotor';
/** De quanto em quanto tempo se volta a procurar o motor. */
const ESPERA_PELO_MOTOR_MS = 1000;

/** Uma linha no registo da casca do Tauri (`duotone.log`): o que a batida fez (21/12). */
function registar(texto: string): void {
  try { (window as any).__TAURI_INTERNALS__?.invoke('registo_da_pagina', { texto: `batida: ${texto}` }); } catch { /* sem casca */ }
}

/**
 * De onde vem o som. Na casca do Tauri, desde 21/12, o próprio grafo do motor, no
 * contexto dele (`tomadaDoSom`, em motorDeAudio.web.tsx): sem cópia da pista, sem um
 * segundo AudioContext e sem suspender nem retomar nada (o João, 21/12: os efeitos só
 * reagiam à primeira música, e ao mudar ficavam desligados, a capa e a Seda). Fora
 * dela, um fluxo: o do motor de uma versão de antes, ou a captura do ecrã.
 */
type Fonte =
  | { tipo: 'motor'; ctx: AudioContext; saida: AudioNode; volume?: () => number }
  | { tipo: 'fluxo'; stream: MediaStream };

async function pedirFonte(): Promise<Fonte> {
  const motor = (window as any).__duotoneMotor;
  const tomada = typeof motor?.tomadaDoSom === 'function' ? motor.tomadaDoSom() : null;
  if (tomada?.ctx && tomada?.saida) {
    return { tipo: 'motor', ctx: tomada.ctx, saida: tomada.saida, volume: typeof tomada.volume === 'function' ? tomada.volume : undefined };
  }
  return { tipo: 'fluxo', stream: await pedirFluxo() };
}

async function pedirFluxo(): Promise<MediaStream> {
  // Na casca Tauri o som vem do próprio motor só de áudio (21/11), sem captura
  // do ecrã e sem esperar por um gesto (`fluxoDoSom` no motorDeAudio.web.tsx).
  const doMotor = (window as any).__duotoneMotor?.fluxoDoSom?.() as MediaStream | undefined;
  if (doMotor?.getAudioTracks().length) return doMotor;
  if ((window as any).__TAURI_INTERNALS__) throw Object.assign(new Error('o motor ainda não arrancou'), { name: SEM_MOTOR });
  const md = navigator.mediaDevices as any;
  if (!md?.getDisplayMedia) throw new Error('sem getDisplayMedia');
  // So queremos som. Ha ambientes em que o getDisplayMedia recusa um pedido
  // sem video (a especificacao exige-o), por isso ha segunda tentativa — e as
  // pistas de video, se vierem, morrem ja a seguir.
  let stream: MediaStream;
  try {
    stream = await md.getDisplayMedia({ audio: true, video: false });
  } catch (e: any) {
    if (e?.name === 'NotAllowedError') throw e;
    stream = await md.getDisplayMedia({ audio: true, video: true });
  }
  for (const pista of stream.getVideoTracks()) {
    pista.stop();
    stream.removeTrack(pista);
  }
  if (!stream.getAudioTracks().length) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error('captura sem pista de audio');
  }
  return stream;
}

/**
 * Comeca a captura e devolve JA o handle — `nivel()` da 0 enquanto o pedido
 * nao resolve, e a capa fica limpa. Nada neste caminho pode bloquear a pagina.
 *
 * O `getDisplayMedia` exige ativacao do utilizador. Navegar para o Now Playing
 * e um clique, por isso o pedido imediato costuma passar; quando nao passa (a
 * app abriu ja neste ecra, ou a sessao foi restaurada), arma-se um ouvinte de
 * um so disparo no proximo clique ou tecla. E invisivel para quem usa.
 */
export function iniciarCaptura(aoMudarEstado?: (e: EstadoCaptura) => void): Captura {
  let estado: EstadoCaptura = 'inativa';
  let parado = false;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  /** O contexto é desta captura (o fluxo) ou do motor (que nunca se suspende nem fecha daqui). */
  let proprio = false;
  /** O nó de onde se lê: para desligar dele a compensação ao parar. */
  let entrada: AudioNode | null = null;
  /**
   * Desfaz o volume da app (21/12, o João: "o quão alto está o volume influencia a
   * intensidade do efeito"). O volume entra no `<audio>`, antes do grafo, e no fundo da barra
   * também no ganho fino (a `margem`, antes da tomada): o motor dá os dois juntos. Sem isto,
   * o mesmo bombo dava metade do efeito com metade do volume. O efeito segue a música, não o
   * botão; só o mudo o cala.
   */
  let compensa: GainNode | null = null;
  let lerVolume: (() => number) | null = null;
  let volumeVisto = 1;
  let volumeAssentaAte = 0;
  /** O som inteiro (o analisador visual no domínio do tempo), para o portão do bombo. */
  let tempoTotal: Float32Array | null = null;
  /** Desde quando o detetor só lê silêncio exato com a captura querida (para o registo). */
  let mudoDesde = 0;
  let mudoRegistado = false;
  let visual: AnalyserNode | null = null;
  let detecao: AnalyserNode | null = null;
  let tempo: Float32Array | null = null;
  // O renderer recebe sempre 256 texels. O analisador usa uma FFT maior para
  // separar os graves em mais bins; `getByteFrequencyData` preenche apenas os
  // 256 valores deste buffer, sem alocar nada no caminho por fotograma.
  const espetro = new Uint8Array(256);

  const fluxos = new Float32Array(JANELA);
  const ataques: number[] = [];
  let escritos = 0;
  let cursor = 0;
  let rmsAnterior = 0;
  // O envelope guarda-se como amplitude + instante, e calcula-se na leitura.
  // Antes decaia a cada passagem pelo laco de desenho, o que o prendia ao
  // ritmo dos quadros; assim vale o mesmo para quem o leia e quando o leia.
  let picoAmplitude = 0;
  let picoMs = 0;
  /** O peso do último bombo (22/12): quão alto foi abaixo dos 100 Hz, e o mais alto dos últimos ~20 s. */
  let rmsDoAtaque = 0;
  let rmsMaisAlto = 0;
  let energia = 0;
  let energiaAguda = 0;
  let ultimaBatidaMs = 0;
  let ultimaForca = 0;
  let relogio: ReturnType<typeof setInterval> | null = null;
  let desejadaAtiva = true;
  let desarmarGesto: (() => void) | null = null;
  let esperaPeloMotor: ReturnType<typeof setTimeout> | null = null;
  let definitivo = false;
  let ultimaRetoma = 0;

  const envelope = (agoraMs: number) => {
    if (!picoAmplitude) return 0;
    const v = picoAmplitude * Math.exp(-Math.max(0, agoraMs - picoMs) / 1000 / DECAIMENTO_S);
    // A exponencial nunca chega matematicamente a zero. Sem este corte o
    // shader continuava a receber um valor minusculo e parecia tremer entre
    // batidas, precisamente quando devia estar completamente quieto.
    return v < 0.055 ? 0 : v;
  };

  /**
   * Um passo do detetor. Corre no relogio proprio, nunca no laco de desenho.
   * A afinacao e a mesma de sempre -- limiar, janelas, amplitudes; o que muda
   * e so a frequencia com que o som e olhado.
   */
  const passoDeDetecao = (agoraMs: number) => {
    if (!desejadaAtiva || estado !== 'ativa' || !detecao || !tempo) return;
    // Querida a andar mas suspensa por fora (o Windows a trocar a saída de som, 20/12): o
    // analisador ficava com o último quadro para sempre e nenhum bombo chegava. Retoma-se,
    // no máximo uma vez por segundo.
    if (proprio && ctx && ctx.state === 'suspended' && agoraMs - ultimaRetoma > 1000) {
      ultimaRetoma = agoraMs;
      void ctx.resume().catch(() => {});
    }

    if (lerVolume && compensa) {
      let v = 1;
      try { v = lerVolume(); } catch { /* sem motor */ }
      if (Number.isFinite(v) && Math.abs(v - volumeVisto) > 1e-3) {
        volumeVisto = v;
        compensa.gain.value = v >= VOLUME_MINIMO ? 1 / v : 1;
        volumeAssentaAte = agoraMs + VOLUME_ASSENTA_MS;
      }
    }

    // --- cadeia de detecao: RMS no dominio do tempo ------------------------
    detecao.getFloatTimeDomainData(tempo as any);
    let soma = 0;
    for (let i = 0; i < tempo.length; i++) soma += tempo[i] * tempo[i];
    const rms = Math.sqrt(soma / tempo.length);
    // Silêncio exato muito tempo seguido (uma pausa também o dá): uma linha no registo,
    // uma vez, com o que se precisa para ver se a música tocava e o som não chegava.
    if (rms === 0) {
      if (!mudoDesde) mudoDesde = agoraMs;
      else if (!mudoRegistado && agoraMs - mudoDesde > 10_000) {
        mudoRegistado = true;
        registar(`10 s de silêncio exato (${proprio ? 'fluxo' : 'motor'}, contexto ${ctx?.state ?? '-'}${stream ? `, pista ${stream.getAudioTracks()[0]?.readyState ?? '-'}` : ''})`);
      }
    } else {
      if (mudoRegistado) registar('o som voltou');
      mudoDesde = 0;
      mudoRegistado = false;
    }

    // Quão forte foi este bombo ao pé dos da mesma música. O ataque dá-se logo na primeira
    // subida; o som ainda cresce umas dezenas de ms, e é esse máximo que conta.
    if (agoraMs >= volumeAssentaAte) {
      rmsMaisAlto = Math.max(rms, rmsMaisAlto * ESQUECER_O_MAIS_ALTO);
      if (ultimaBatidaMs && agoraMs - ultimaBatidaMs <= ATAQUE_A_CRESCER_MS) rmsDoAtaque = Math.max(rmsDoAtaque, rms);
    }

    // O som inteiro, para o portão: quanto da subida é graves de verdade.
    let rmsTotal = 0;
    if (visual && tempoTotal) {
      visual.getFloatTimeDomainData(tempoTotal as any);
      let somaTotal = 0;
      for (let i = 0; i < tempoTotal.length; i++) somaTotal += tempoTotal[i] * tempoTotal[i];
      rmsTotal = Math.sqrt(somaTotal / tempoTotal.length);
    }

    // So as diferencas POSITIVAS: o que interessa e o ataque, nao a queda. Com o volume a
    // assentar, o salto é do botão e não da música: não conta, nem para o limiar.
    const fluxo = agoraMs < volumeAssentaAte ? 0 : Math.max(0, rms - rmsAnterior);
    rmsAnterior = rms;

    // Limiar adaptativo: media + 1.6 desvios da janela ANTERIOR. Incluir o
    // ataque atual no proprio limiar abafava precisamente sequencias rapidas
    // e regulares: cada kick tornava o seguinte mais dificil de detetar. Um
    // limiar fixo continuaria a funcionar numa musica e a falhar noutra, por
    // isso preserva-se a adaptacao ao volume da faixa.
    let media = 0;
    for (let i = 0; i < escritos; i++) media += fluxos[i];
    media /= escritos || 1;
    let variancia = 0;
    for (let i = 0; i < escritos; i++) {
      const d = fluxos[i] - media;
      variancia += d * d;
    }
    const desvio = Math.sqrt(variancia / (escritos || 1));
    const limiar = media + DESVIOS_DO_LIMIAR * desvio + 2e-4;

    const pico = envelope(agoraMs);
    const desdeUltima = agoraMs - ultimaBatidaMs;
    const passouJanelaNormal = desdeUltima > INTERVALO_NORMAL_MS;
    // Dentro da janela curta exige-se um ataque 24% mais forte e que o
    // envelope anterior ja tenha descido. Isto acompanha double-kicks e
    // drops acelerados sem confundir a ressonancia do mesmo kick com outro.
    const ataqueRapidoSeparado = desdeUltima > INTERVALO_RAPIDO_MS
      && fluxo > limiar * FORCA_DO_ATAQUE_RAPIDO
      && pico < 0.55;

    if (escritos >= AQUECIMENTO && rms > 0.008 && fluxo > limiar && fluxo > PARTE_DO_SOM_INTEIRO * rmsTotal
      && (passouJanelaNormal || ataqueRapidoSeparado)) {
      if (desdeUltima > SILENCIO_QUE_RECOMECA_MS) ataques.length = 0;
      ataques.push(agoraMs);
      if (ataques.length > ATAQUES_GUARDADOS) ataques.shift();
      ultimaBatidaMs = agoraMs;
      rmsDoAtaque = rms;
      const excesso = Math.min(1, (fluxo - limiar) / (limiar + 1e-6));
      // O detetor ja foi medido contra batidas reais; aqui nao se muda o
      // limiar, apenas a amplitude VISUAL. Mesmo um ataque pouco acima do
      // limiar tem de se ler inequivocamente na capa.
      ultimaForca = 0.82 + 0.18 * excesso;
      picoAmplitude = Math.max(pico, ultimaForca);
      picoMs = agoraMs;
    }

    // So depois da decisao e que o passo atual entra no historico.
    fluxos[cursor] = fluxo;
    cursor = (cursor + 1) % JANELA;
    if (escritos < JANELA) escritos++;
  };

  const ligarRelogio = () => {
    if (relogio !== null) return;
    relogio = setInterval(() => passoDeDetecao(performance.now()), PASSO_DETECAO_MS);
  };
  const desligarRelogio = () => {
    if (relogio === null) return;
    clearInterval(relogio);
    relogio = null;
  };

  const mudar = (e: EstadoCaptura) => {
    if (estado === e) return;
    estado = e;
    aoMudarEstado?.(e);
  };

  const montar = (f: Fonte) => {
    if (f.tipo === 'motor') {
      ctx = f.ctx;
      proprio = false;
      entrada = f.saida;
      lerVolume = f.volume ?? null;
    } else {
      stream = f.stream;
      ctx = new AudioContext();
      proprio = true;
      entrada = ctx.createMediaStreamSource(f.stream);
    }
    compensa = ctx.createGain();
    compensa.gain.value = 1;
    volumeVisto = 1;
    entrada.connect(compensa);
    const fonte: AudioNode = compensa;

    visual = ctx.createAnalyser();
    visual.fftSize = 1024;
    visual.smoothingTimeConstant = 0.68;
    fonte.connect(visual);

    // Abaixo dos 100 Hz, a 24 dB por oitava: o bombo e a fundamental do baixo (21/12). O
    // passa-banda de antes (150 Hz, Q 1,1) deixava passar a voz quase inteira (a 250 Hz
    // perdia só 3 dB) e cortava 8 dB ao bombo nos 60 Hz: a voz disparava a capa e a Seda.
    const passaBanda = ctx.createBiquadFilter();
    passaBanda.type = 'lowpass';
    passaBanda.frequency.value = CORTE_DO_BOMBO_HZ;
    passaBanda.Q.value = Q_BUTTERWORTH_DB;
    const segundoCorte = ctx.createBiquadFilter();
    segundoCorte.type = 'lowpass';
    segundoCorte.frequency.value = CORTE_DO_BOMBO_HZ;
    segundoCorte.Q.value = Q_BUTTERWORTH_DB;
    tempoTotal = new Float32Array(visual.fftSize);

    detecao = ctx.createAnalyser();
    detecao.fftSize = 1024;
    detecao.smoothingTimeConstant = 0;
    fonte.connect(passaBanda);
    passaBanda.connect(segundoCorte);
    segundoCorte.connect(detecao);

    // NENHUM dos dois vai ao `ctx.destination`: o som ja sai pelas colunas
    // atraves do `enableLocalEcho`. Ligar aqui era ouvi-lo duas vezes.
    tempo = new Float32Array(detecao.fftSize);
    // A pista morre se a captura for revogada por fora (fim do frame, o
    // utilizador a parar a partilha). Sem isto ficava a devolver zeros para
    // sempre e ninguem sabia porque.
    stream?.getAudioTracks()[0]?.addEventListener('ended', () => { definitivo = true; registar('a pista acabou'); mudar('indisponivel'); });
    mudar('ativa');
    registar(`ligada ao ${proprio ? 'fluxo' : 'motor'} (contexto ${ctx.state})`);
    if (!desejadaAtiva) { if (proprio) void ctx.suspend().catch(() => {}); }
    else ligarRelogio();
  };

  const tentar = async () => {
    if (parado || estado === 'ativa') return;
    mudar('a-pedir');
    try {
      const f = await pedirFonte();
      if (parado) {
        if (f.tipo === 'fluxo') f.stream.getTracks().forEach((t) => t.stop());
        return;
      }
      montar(f);
    } catch (e: any) {
      if (parado) return;
      if (e?.name === SEM_MOTOR) {
        // Ainda não há motor: não é uma falha, é cedo. Fica a pedir, sem gesto e sem ecrã.
        esperaPeloMotor = setTimeout(() => { esperaPeloMotor = null; void tentar(); }, ESPERA_PELO_MOTOR_MS);
        return;
      }
      mudar('indisponivel');
      registar(`sem som (${e?.name ?? 'erro'}: ${String((e as Error | undefined)?.["message"] ?? e).slice(0, 120)})`);
      // Falta de ativacao do utilizador: volta-se a tentar no proximo gesto.
      // Qualquer outra falha (sem suporte, sem handler no main) e definitiva.
      const semGesto = e?.name === 'InvalidStateError' || e?.name === 'NotAllowedError';
      if (semGesto && !desarmarGesto) armarGesto();
      else if (!semGesto) { definitivo = true; console.warn('[glitch] sem captura de audio:', e); }
    }
  };

  function armarGesto() {
    const uma = () => {
      desarmar();
      void tentar();
    };
    const desarmar = () => {
      window.removeEventListener('pointerdown', uma);
      window.removeEventListener('keydown', uma);
      desarmarGesto = null;
    };
    window.addEventListener('pointerdown', uma);
    window.addEventListener('keydown', uma);
    desarmarGesto = desarmar;
  }

  void tentar();

  return {
    estado: () => estado,
    nivel() {
      // A DETECAO ja nao vive aqui: corre no relogio proprio. Isto e so a
      // cadeia visual, e essa pode continuar a vir no ritmo do desenho.
      if (!desejadaAtiva || estado !== 'ativa' || !visual) return 0;

      // --- cadeia visual: energia suavizada ---------------------------------
      visual.getByteFrequencyData(espetro as any);
      // A energia que move continuamente o shader vem sobretudo dos graves.
      // Com a FFT de 1024 conseguimos isolar 45-260 Hz (bombo + baixo) sem a
      // voz e os pratos esconderem a relação entre imagem e música.
      const hzPorBin = (ctx?.sampleRate ?? 48000) / visual.fftSize;
      const graveInicio = Math.max(1, Math.floor(45 / hzPorBin));
      const graveFim = Math.min(espetro.length, Math.ceil(260 / hzPorBin));
      let totalGrave = 0;
      for (let i = graveInicio; i < graveFim; i++) totalGrave += espetro[i];
      const grave = totalGrave / (Math.max(1, graveFim - graveInicio) * 255);

      // Uma pequena parcela do corpo geral impede que o efeito morra em
      // músicas sem subgrave, mas a leitura continua claramente bass-first.
      let totalCorpo = 0;
      const binsCorpo = Math.floor(espetro.length * 0.5);
      for (let i = 0; i < binsCorpo; i++) totalCorpo += espetro[i];
      const corpo = totalCorpo / (binsCorpo * 255);
      energia = Math.min(1, grave * 0.82 + corpo * 0.18);

      // 3,2-10 kHz: pratos, hi-hats e o ataque mais brilhante da percussao.
      // Usa RMS espectral para um transiente estreito nao desaparecer numa
      // media de muitos bins. Este valor nunca cria movimento por si proprio;
      // apenas muda a textura visual quando o detetor grave abre uma batida.
      const agudoInicio = Math.max(graveFim, Math.floor(3200 / hzPorBin));
      const agudoFim = Math.min(espetro.length, Math.ceil(10000 / hzPorBin));
      let quadradosAgudos = 0;
      for (let i = agudoInicio; i < agudoFim; i++) {
        quadradosAgudos += espetro[i] * espetro[i];
      }
      const rmsAgudo = Math.sqrt(quadradosAgudos / Math.max(1, agudoFim - agudoInicio)) / 255;
      energiaAguda = Math.max(0, Math.min(1, (rmsAgudo - 0.045) / 0.32));

      // No Pen e a media suavizada que comanda continuamente o efeito. A
      // batida segue separada para o shader poder dar-lhe um ataque claro sem
      // transformar a energia de fundo numa sucessao de picos indistintos.
      return energia;
    },
    batida: (agoraMs = performance.now()) => envelope(agoraMs),
    agudos: () => energiaAguda,
    peso: () => (rmsMaisAlto > 0 ? Math.min(1, rmsDoAtaque / rmsMaisAlto) : 1),
    andamento: () => andamentoDosAtaques(ataques),
    ultimoAtaque: () => (ultimaBatidaMs ? { ms: ultimaBatidaMs, forca: ultimaForca } : null),
    espetro: () => espetro,
    definirAtiva(ativa) {
      desejadaAtiva=ativa;
      // Sair do ecra para o detetor tambem: um relogio de 5 ms a olhar para um
      // contexto suspenso era trabalho continuo para ninguem ver.
      if(ativa&&estado==='ativa')ligarRelogio();else desligarRelogio();
      // O contexto do motor é o da música: suspendê-lo calava-a. Só o próprio (o fluxo).
      if(!ctx||!proprio)return;
      void (ativa?ctx.resume():ctx.suspend()).catch(()=>{});
    },
    querida: () => desejadaAtiva,
    recomecar() {
      fluxos.fill(0);
      escritos = 0;
      cursor = 0;
      rmsAnterior = 0;
      ataques.length = 0;
      picoAmplitude = 0;
      picoMs = 0;
      rmsDoAtaque = 0;
      rmsMaisAlto = 0;
      energia = 0;
      energiaAguda = 0;
      ultimaBatidaMs = 0;
      ultimaForca = 0;
    },
    terminou: () => parado || definitivo,
    parar() {
      parado = true;
      desligarRelogio();
      desarmarGesto?.();
      if (esperaPeloMotor !== null) { clearTimeout(esperaPeloMotor); esperaPeloMotor = null; }
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      if (proprio) {
        // Fechar o contexto liberta o thread de audio. Deixa-lo aberto era
        // manter uma captura viva para ninguem ver — que e precisamente o que
        // "desligado" tem de evitar.
        void ctx?.close().catch(() => {});
      } else {
        // O do motor fica (é o da música): só saem os nossos nós.
        try { if (compensa) entrada?.disconnect(compensa); } catch { /* já desligado */ }
      }
      ctx = null;
      entrada = compensa = null;
      lerVolume = null;
      tempoTotal = null;
      visual = detecao = null;
      mudar('inativa');
    },
  };
}

/**
 * Uma captura para a app inteira (11/11, o João: "às vezes o efeito reativo ao
 * som não funciona e só funciona quando clico no bloco 3D").
 *
 * Cada capa (`GlitchArtwork`) pedia a sua, e largava-a ao desmontar: a cada
 * música nova, e a cada capa refeita (a capa 3D remonta por música). O
 * `getDisplayMedia` só passa com um gesto da pessoa, e uma música que começa
 * sozinha não tem gesto: o pedido falhava e o efeito ficava parado até ao
 * próximo clique. Por isso o clique na capa "o arranjava".
 *
 * Agora quem pede recebe a mesma captura enquanto ela viver. Largada por todos,
 * fica suspensa uns segundos (o tempo de a capa seguinte a pedir) e depois pára
 * de vez, como antes: "desligado" continua a desligar.
 *
 * **Quem pede acorda-a** (20/12, o João: a capa do Now Playing "freezada" e a Seda da
 * Home e do Discover sem reagir). A captura largada por todos fica suspensa; até aqui,
 * pedi-la outra vez dentro da folga devolvia-a suspensa, e só a capa a acordava (com o
 * seu `definirAtiva`). A Seda larga-a a cada pausa e pede-a outra vez ao tocar, por
 * isso uma pausa curta, ou vir do Now Playing, deixava-a muda até se largar mais de
 * 15 s. Agora `pedirCaptura` acorda-a sempre (com a janela à vista), e a visibilidade
 * da janela vive aqui, uma vez para todos.
 *
 * **Quem a tem fica com ela** (20/12). Quem pede recebe uma fachada que dura enquanto a
 * partilha durar: se a captura de dentro morrer (a pista acabou, a casca recusou), a
 * próxima leitura arranja outra (no máximo uma tentativa a cada `NOVA_TENTATIVA_MS`, e
 * só com o motor do Tauri: no navegador seria abrir a escolha de partilhar o ecrã).
 * Antes, quem a tinha ficava com uma captura morta até remontar.
 *
 * **Uma música nova esquece os ataques** (`chave`, a música de quem pede): quando a
 * captura estava largada, ou quando quem pede traz outra música. Até aqui cada pedido
 * esquecia, e a Seda a voltar de uma pausa apagava o andamento que a capa ia medindo.
 */
const FOLGA_ANTES_DE_PARAR_MS = 15_000;
const NOVA_TENTATIVA_MS = 3000;
type Partilhada = {
  interna: Captura;
  fachada: Captura;
  donos: number;
  adeus: ReturnType<typeof setTimeout> | null;
  chave: string | null;
  trocadaEm: number;
};
let partilhada: Partilhada | null = null;

const escondida = (): boolean => typeof document !== 'undefined' && document.hidden === true;
const temMotor = (): boolean => typeof window !== 'undefined'
  && (typeof (window as any).__duotoneMotor?.tomadaDoSom === 'function' || typeof (window as any).__duotoneMotor?.fluxoDoSom === 'function');

/** Uma captura nova no lugar da de dentro, já acordada (ou não, com a janela escondida). */
function trocarInterna(p: Partilhada): void {
  p.interna.parar();
  p.interna = iniciarCaptura();
  p.trocadaEm = performance.now();
  p.interna.definirAtiva(!escondida());
}

/** A captura de dentro, viva: a que morreu dá lugar a outra (só com o motor, e sem pressa). */
function viva(p: Partilhada): Captura {
  if (partilhada === p && p.donos > 0 && p.interna.terminou() && temMotor()
    && performance.now() - p.trocadaEm >= NOVA_TENTATIVA_MS) trocarInterna(p);
  // Quem lê tem-na: se a de dentro ficou largada (uma conta de donos trocada, uma
  // janela que voltou sem o evento), acorda-a aqui, em vez de ficar desligada.
  if (partilhada === p && p.donos > 0 && !escondida() && !p.interna.terminou() && !p.interna.querida()) {
    registar('acordada por quem a lia');
    p.interna.definirAtiva(true);
  }
  return p.interna;
}

function criarFachada(p: Partilhada): Captura {
  return {
    nivel: () => viva(p).nivel(),
    batida: (agoraMs) => viva(p).batida(agoraMs),
    agudos: () => viva(p).agudos(),
    peso: () => viva(p).peso(),
    andamento: () => viva(p).andamento(),
    ultimoAtaque: () => viva(p).ultimoAtaque(),
    espetro: () => viva(p).espetro(),
    estado: () => viva(p).estado(),
    definirAtiva: (ativa) => viva(p).definirAtiva(ativa),
    querida: () => viva(p).querida(),
    recomecar: () => viva(p).recomecar(),
    // A fachada só acaba com a partilha.
    terminou: () => partilhada !== p,
    parar() {
      if (partilhada === p) {
        if (p.adeus) clearTimeout(p.adeus);
        partilhada = null;
      }
      p.interna.parar();
    },
  };
}

if (typeof document !== 'undefined') {
  // A janela escondida suspende a captura de todos; à vista, acorda-a se alguém a tem.
  document.addEventListener('visibilitychange', () => {
    const p = partilhada;
    if (p && p.donos > 0) p.interna.definirAtiva(!document.hidden);
  });
}

export function pedirCaptura(chave?: string): Captura {
  const p = partilhada;
  if (p) {
    if (p.adeus) { clearTimeout(p.adeus); p.adeus = null; }
    const estavaLargada = p.donos === 0;
    p.donos++;
    if (p.interna.terminou()) trocarInterna(p);
    else {
      const outraMusica = chave !== undefined && p.chave !== null && chave !== p.chave;
      if (estavaLargada || outraMusica) p.interna.recomecar();
      p.interna.definirAtiva(!escondida());
    }
    if (chave !== undefined) p.chave = chave;
    return p.fachada;
  }
  const nova: Partilhada = { interna: iniciarCaptura(), fachada: null as unknown as Captura, donos: 1, adeus: null, chave: chave ?? null, trocadaEm: performance.now() };
  nova.fachada = criarFachada(nova);
  nova.interna.definirAtiva(!escondida());
  partilhada = nova;
  return nova.fachada;
}

export function largarCaptura(captura: Captura): void {
  const p = partilhada;
  if (!p || p.fachada !== captura) { captura.parar(); return; }
  p.donos = Math.max(0, p.donos - 1);
  if (p.donos > 0) return;
  p.interna.definirAtiva(false);
  p.adeus = setTimeout(() => {
    if (partilhada !== p || p.donos > 0) return;
    p.interna.parar();
    partilhada = null;
  }, FOLGA_ANTES_DE_PARAR_MS);
}
