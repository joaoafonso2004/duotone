import AVFoundation
import ExpoModulesCore
import ExpoVideo
import Foundation
import UIKit

/**
 * Tocar enquanto descarrega.
 *
 * O download e decidido no JS (`transmitirAudio`, em src/lib/youtubeCache.ts):
 * e la que vivem as renovacoes depois de um 403, o encolher dos bocados, a fila
 * e o cancelamento, todos testados. Os bocados vao para um `.part` a medida que
 * chegam, e este modulo serve esse ficheiro ao AVPlayer enquanto ele cresce.
 *
 * A entrada no expo-video e publica: o `VideoAssetTransportRegistry` deixa um
 * modulo de fora dar o `AVAssetResourceLoaderDelegate` de um esquema proprio
 * (`duotone-stream://`) antes de o asset comecar a carregar. Nao se mexe no
 * codigo do expo-video, e o Now Playing, o segundo plano e o EQ (que vive no
 * item) continuam a ser os de sempre.
 *
 * A correcao da duracao (mp4Fixer) ja vem feita do JS: o que chega ao disco e
 * exatamente o que o AVPlayer le. A excecao e o fim do ficheiro (`chegou`,
 * 20/12), servido cru antes de o JS la chegar: num m4a do YouTube o fim e o
 * meio de um `mdat`, que o fixer nunca muda.
 *
 * Desde a 9.0.1 os bocados vem do download nativo (`duotone-download`), varios
 * de cada vez, e o JS so diz a esta sessao o que ja esta no disco.
 */
public class DuotoneStreamModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DuotoneStream")

    OnCreate {
      VideoAssetTransportRegistry.registerProvider(DuotoneStreamProvider.shared)
    }

    /** Abre uma sessao sobre o `.part` e devolve a uri a dar ao motor. */
    Function("abrir") { (sessao: String, caminho: String, total: Int) throws -> String in
      let url = URL(string: caminho)
      let ficheiro = (url?.isFileURL ?? false) ? url! : URL(fileURLWithPath: caminho)
      let nova = try DuotoneStreamSession(id: sessao, ficheiro: ficheiro, total: Int64(total))
      DuotoneStreamSessoes.shared.guardar(nova)
      return "\(DuotoneStreamProvider.esquema)://audio/\(sessao).m4a"
    }

    Function("cresceu") { (sessao: String, disponiveis: Int) in
      guard let aberta = DuotoneStreamSessoes.shared.obter(sessao) else { return }
      aberta.cresceu(Int64(disponiveis))
    }

    /** Um pedaco [inicio, fim) ja esta no disco, antes de o resto ate ele chegar (o fim do ficheiro, 20/12). */
    Function("chegou") { (sessao: String, inicio: Int, fim: Int) in
      guard let aberta = DuotoneStreamSessoes.shared.obter(sessao) else { return }
      aberta.chegou(Int64(inicio), Int64(fim))
    }

    Function("concluir") { (sessao: String) in
      guard let aberta = DuotoneStreamSessoes.shared.obter(sessao) else { return }
      aberta.concluir()
    }

    Function("fechar") { (sessao: String) in
      guard let aberta = DuotoneStreamSessoes.shared.remover(sessao) else { return }
      aberta.fechar()
    }

    /** O que o AVPlayer pediu e o que se lhe deu, em JSON, para o relatorio. */
    Function("diagnostico") { (sessao: String) -> String in
      guard let aberta = DuotoneStreamSessoes.shared.obter(sessao) else { return "" }
      return aberta.diagnostico()
    }

    /** A app acordada ate a musica soar (21/12, ver `AcordadaNoArranque`). */
    AsyncFunction("segurarArranque") { () -> Bool in
      return AcordadaNoArranque.shared.segurar()
    }.runOnQueue(AcordadaNoArranque.fila)

    AsyncFunction("largarArranque") { () in
      AcordadaNoArranque.shared.largar()
    }.runOnQueue(AcordadaNoArranque.fila)
  }
}

/**
 * A app acordada enquanto uma musica arranca (21/12, o Joao: carregava numa
 * musica, bloqueava logo o telemovel e ela so comecava quando voltava a abrir).
 *
 * Antes de o som sair, o iOS nao ve a app a tocar e suspende-a uns segundos
 * depois de o ecra apagar: o download, este delegate e o JS paravam. Uma tarefa
 * de segundo plano da-lhe o tempo de arrancar (cerca de 30 s); quando o som
 * sai, e o modo de audio que a mantem viva. Uma de cada vez.
 *
 * Tudo na `fila` dela, e nunca na thread principal (24/12): ligar a sessao de audio e
 * o motor espera pelo processo de audio do iOS, e isso prendia o ecra ~60 ms a meio da
 * abertura do leitor (o `stuck in` do relatorio da build 940b3b45). O fim do prazo chega
 * na principal e o iOS conta que a tarefa acabe ali: por isso o trinco.
 * O JS larga-a antes do prazo (src/lib/acordadaNoArranque.ts); se nao largar,
 * o fim do prazo larga-a aqui, para o iOS nao matar a app.
 *
 * So a tarefa nao chegou (21/12, na 9.0.2): com o ecra bloqueado o stream
 * descarregava em 1 a 4 s, mas o AVPlayer nao comecava ate a app voltar a
 * frente. O iOS nao deixa uma app que nao esta a tocar comecar a tocar escondida.
 * Por isso, desde o toque (com a app a frente) ate o som sair, a sessao de audio
 * fica ativa e um motor toca silencio: escondida, a app ja esta a tocar, e o
 * AVPlayer entra por cima. A categoria e a do expo-video (playback, default,
 * sem misturar), para ele nao a voltar a mudar. Nunca se desativa a sessao aqui:
 * a seguir e a musica que a usa.
 */
final class AcordadaNoArranque {
  static let shared = AcordadaNoArranque()
  static let fila = DispatchQueue(label: "duotone.acordada", qos: .userInitiated)
  /** So guarda a `tarefa`; o motor e da `fila`. */
  private let trinco = NSLock()
  private var tarefa: UIBackgroundTaskIdentifier = .invalid
  private var motor: AVAudioEngine?
  private var no: AVAudioPlayerNode?

  /** Na `fila`. A tarefa primeiro: e ela que da tempo ao resto. */
  func segurar() -> Bool {
    trinco.lock()
    let jaHa = tarefa != .invalid
    trinco.unlock()
    if !jaHa {
      let nova = UIApplication.shared.beginBackgroundTask(withName: "duotone-arranque") { [weak self] in
        // Na thread principal, com o iOS a espera: a tarefa acaba ja, o motor a seguir.
        self?.acabarTarefa()
        AcordadaNoArranque.fila.async { self?.desligarSilencio() }
      }
      trinco.lock()
      tarefa = nova
      trinco.unlock()
    }
    ligarSilencio()
    trinco.lock()
    defer { trinco.unlock() }
    return tarefa != .invalid
  }

  /** Na `fila`. */
  func largar() {
    desligarSilencio()
    acabarTarefa()
  }

  private func acabarTarefa() {
    trinco.lock()
    let id = tarefa
    tarefa = .invalid
    trinco.unlock()
    if id != .invalid { UIApplication.shared.endBackgroundTask(id) }
  }

  private func ligarSilencio() {
    if motor != nil { return }
    let sessao = AVAudioSession.sharedInstance()
    // Numa coluna AirPlay nao (22/12, HomePods que paravam no fim de cada musica): este
    // motor abria la um segundo som mesmo antes de o AVPlayer comecar a musica seguinte,
    // e a coluna so recebe um de cada vez. Fica a tarefa, como na 9.0.2.
    if sessao.currentRoute.outputs.contains(where: { $0.portType == .airPlay }) { return }
    do {
      let opcoes = sessao.categoryOptions.subtracting([.mixWithOthers, .duckOthers])
      if sessao.category != .playback || sessao.mode != .default || sessao.categoryOptions != opcoes {
        try sessao.setCategory(.playback, mode: .default, options: opcoes)
      }
      try sessao.setActive(true)
      guard let formato = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 2),
            let bocado = AVAudioPCMBuffer(pcmFormat: formato, frameCapacity: 4410) else { return }
      bocado.frameLength = 4410
      if let canais = bocado.floatChannelData {
        for c in 0..<Int(formato.channelCount) {
          canais[c].update(repeating: 0, count: Int(bocado.frameLength))
        }
      }
      let motor = AVAudioEngine()
      let no = AVAudioPlayerNode()
      motor.attach(no)
      motor.connect(no, to: motor.mainMixerNode, format: formato)
      motor.prepare()
      try motor.start()
      no.scheduleBuffer(bocado, at: nil, options: .loops, completionHandler: nil)
      no.play()
      self.motor = motor
      self.no = no
    } catch {
      // Sem silencio fica a tarefa: o mesmo que a 9.0.2, nunca pior.
      desligarSilencio()
    }
  }

  private func desligarSilencio() {
    no?.stop()
    motor?.stop()
    no = nil
    motor = nil
  }
}

/** Da o delegate a quem pedir uma uri `duotone-stream://audio/<sessao>.m4a`. */
final class DuotoneStreamProvider: VideoAssetTransportProvider {
  static let shared = DuotoneStreamProvider()
  static let esquema = "duotone-stream"

  let identifier = "duotone.stream"
  let priority = 100

  func makeLoadPlan(for source: VideoAssetSourceDescriptor) -> VideoAssetLoadPlan? {
    guard source.url.scheme == DuotoneStreamProvider.esquema else {
      return nil
    }
    let id = source.url.deletingPathExtension().lastPathComponent
    // Sem sessao o asset falha a carregar, e o JS cai no ficheiro.
    guard let sessao = DuotoneStreamSessoes.shared.obter(id) else {
      return nil
    }
    return VideoAssetLoadPlan(
      assetURL: source.url,
      reportedContentTypeHint: .progressive,
      resourceLoaderDelegate: sessao,
      resourceLoaderQueue: sessao.fila,
      retainedObjects: [sessao]
    )
  }
}

/** As sessoes abertas. Poucas: o JS fecha-as ao trocar de faixa. */
final class DuotoneStreamSessoes {
  static let shared = DuotoneStreamSessoes()

  /** Mais do que isto so pode ser uma sessao esquecida: a mais velha sai. */
  private let maximo = 8
  private let trinco = NSLock()
  private var porId: [String: DuotoneStreamSession] = [:]
  private var ordem: [String] = []

  func guardar(_ sessao: DuotoneStreamSession) {
    var velhas: [DuotoneStreamSession] = []
    trinco.lock()
    porId[sessao.id] = sessao
    ordem.removeAll { $0 == sessao.id }
    ordem.append(sessao.id)
    while ordem.count > maximo {
      let id = ordem.removeFirst()
      if let velha = porId.removeValue(forKey: id) {
        velhas.append(velha)
      }
    }
    trinco.unlock()
    velhas.forEach { $0.fechar() }
  }

  func obter(_ id: String) -> DuotoneStreamSession? {
    trinco.lock()
    defer { trinco.unlock() }
    return porId[id]
  }

  func remover(_ id: String) -> DuotoneStreamSession? {
    trinco.lock()
    defer { trinco.unlock() }
    ordem.removeAll { $0 == id }
    return porId.removeValue(forKey: id)
  }
}
