import AVFoundation
import ExpoModulesCore

/**
 * Ouvir a música que toca à volta (7/12): uns segundos do microfone, em mono a
 * 16 kHz e inteiros de 16 bits, que o JavaScript transforma na assinatura do som
 * (`src/lib/assinaturaDoSom.ts`) e manda ao serviço que a reconhece.
 *
 * ## A sessão de áudio
 *
 * A app vive em `.playback` (o expo-video põe-na assim). Para ouvir o microfone a
 * sessão passa a `.playAndRecord` só enquanto se grava, e volta EXATAMENTE à de
 * antes (categoria, modo e opções) no fim, haja o que houver: uma gravação
 * cancelada, uma falha, o prazo. O JavaScript pausa a música antes de chamar
 * isto (senão o microfone ouvia o próprio Duotone) e retoma-a depois.
 *
 * Sem `.allowBluetooth` de propósito: com ele uns auscultadores Bluetooth passam
 * a microfone em HFP (som de chamada, e a música cai de qualidade). Assim o
 * microfone é o do iPhone e a saída continua A2DP.
 */
/// Sem o `NSMicrophoneUsageDescription` no Info.plist o iOS MATA a app que pede o
/// microfone (o crash de 8/12: o `"microphonePermission": false` do expo-image-picker
/// apagava-o no prebuild). Sem ele, recusa-se: a folha diz que o microfone está desligado.
private func temDescricaoDoMicrofone() -> Bool {
  let texto = Bundle.main.object(forInfoDictionaryKey: "NSMicrophoneUsageDescription") as? String
  return !(texto ?? "").isEmpty
}

public class DuotoneEscutaModule: Module {
  private var gravacao: Gravacao?

  public func definition() -> ModuleDefinition {
    Name("DuotoneEscuta")

    /// "granted", "denied" ou "undetermined".
    Function("estadoDoMicrofone") { () -> String in
      if #available(iOS 17.0, *) {
        switch AVAudioApplication.shared.recordPermission {
        case .granted: return "granted"
        case .denied: return "denied"
        default: return "undetermined"
        }
      }
      switch AVAudioSession.sharedInstance().recordPermission {
      case .granted: return "granted"
      case .denied: return "denied"
      default: return "undetermined"
      }
    }

    AsyncFunction("pedirMicrofone") { (promise: Promise) in
      guard temDescricaoDoMicrofone() else { promise.resolve(false); return }
      if #available(iOS 17.0, *) {
        AVAudioApplication.requestRecordPermission { sim in promise.resolve(sim) }
      } else {
        AVAudioSession.sharedInstance().requestRecordPermission { sim in promise.resolve(sim) }
      }
    }

    /// Grava `segundos` e devolve o som em base64 (inteiros de 16 bits, little-endian).
    AsyncFunction("ouvir") { (segundos: Double, promise: Promise) in
      self.gravacao?.terminar(motivo: .cancelada)
      guard temDescricaoDoMicrofone() else {
        promise.reject("ERR_ESCUTA", "No microphone permission text in this build")
        return
      }
      let nova = Gravacao(segundos: max(1, min(segundos, 20)), promise: promise) { [weak self] g in
        if self?.gravacao === g { self?.gravacao = nil }
      }
      self.gravacao = nova
      nova.comecar()
    }.runOnQueue(.main)

    Function("parar") {
      self.gravacao?.terminar(motivo: .cancelada)
    }

    OnDestroy {
      self.gravacao?.terminar(motivo: .cancelada)
    }
  }
}

final class Gravacao {
  enum Motivo { case cheia, prazo, cancelada, falhou(String) }

  private let motor = AVAudioEngine()
  private let alvo = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: true)!
  private var conversor: AVAudioConverter?
  private let segundos: Double
  private let precisa: Int
  private var dados = Data()
  private var promise: Promise?
  private var terminada = false
  private var comTap = false
  private let aoAcabar: (Gravacao) -> Void
  /// A sessão de antes, para voltar a ela.
  private var anterior: (AVAudioSession.Category, AVAudioSession.Mode, AVAudioSession.CategoryOptions)?
  /// Tudo o que mexe em `dados`, `terminada` e na promessa passa por aqui (o tap corre noutra thread).
  private let fila = DispatchQueue(label: "duotone.escuta")

  init(segundos: Double, promise: Promise, aoAcabar: @escaping (Gravacao) -> Void) {
    self.segundos = segundos
    self.precisa = Int(16000 * segundos) * 2
    self.promise = promise
    self.aoAcabar = aoAcabar
    dados.reserveCapacity(precisa)
  }

  func comecar() {
    let sessao = AVAudioSession.sharedInstance()
    anterior = (sessao.category, sessao.mode, sessao.categoryOptions)
    do {
      try sessao.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP, .mixWithOthers])
      try sessao.setActive(true)
      let entrada = motor.inputNode
      let formato = entrada.outputFormat(forBus: 0)
      guard formato.sampleRate > 0, formato.channelCount > 0, let conversor = AVAudioConverter(from: formato, to: alvo) else {
        terminar(motivo: .falhou("No microphone input"))
        return
      }
      self.conversor = conversor
      entrada.installTap(onBus: 0, bufferSize: 4096, format: formato) { [weak self] buffer, _ in
        self?.receber(buffer)
      }
      comTap = true
      motor.prepare()
      try motor.start()
    } catch {
      terminar(motivo: .falhou(error.localizedDescription))
      return
    }
    // O prazo: o que houver ao fim de mais uns segundos (um microfone que arranca devagar).
    DispatchQueue.main.asyncAfter(deadline: .now() + segundos + 4) { [weak self] in
      self?.terminar(motivo: .prazo)
    }
  }

  private func receber(_ buffer: AVAudioPCMBuffer) {
    guard let conversor else { return }
    let razao = alvo.sampleRate / buffer.format.sampleRate
    let capacidade = AVAudioFrameCount(Double(buffer.frameLength) * razao) + 32
    guard let saida = AVAudioPCMBuffer(pcmFormat: alvo, frameCapacity: capacidade) else { return }
    var entregue = false
    var erro: NSError?
    // `.noDataNow` (e não o fim do fluxo): o conversor guarda o estado entre blocos,
    // e a reamostragem não tem costuras.
    conversor.convert(to: saida, error: &erro) { _, estado in
      if entregue {
        estado.pointee = .noDataNow
        return nil
      }
      entregue = true
      estado.pointee = .haveData
      return buffer
    }
    guard erro == nil, saida.frameLength > 0, let canal = saida.int16ChannelData else { return }
    let bocado = Data(bytes: canal[0], count: Int(saida.frameLength) * 2)
    fila.async { [weak self] in
      guard let self, !self.terminada else { return }
      self.dados.append(bocado)
      if self.dados.count >= self.precisa {
        DispatchQueue.main.async { self.terminar(motivo: .cheia) }
      }
    }
  }

  /// Pára, volta à sessão de antes e responde. Só a primeira chamada conta.
  func terminar(motivo: Motivo) {
    let jaEstava: Bool = fila.sync {
      let antes = terminada
      terminada = true
      return antes
    }
    if jaEstava { return }

    if comTap { motor.inputNode.removeTap(onBus: 0) }
    motor.stop()
    if let anterior {
      let sessao = AVAudioSession.sharedInstance()
      try? sessao.setCategory(anterior.0, mode: anterior.1, options: anterior.2)
      try? sessao.setActive(true)
    }

    let som: Data = fila.sync { dados.count > precisa ? dados.prefix(precisa) : dados }
    let resposta = promise
    promise = nil
    switch motivo {
    case .cheia, .prazo:
      // Com menos de 3 s não há assinatura que sirva.
      if som.count >= 16000 * 3 * 2 {
        resposta?.resolve(som.base64EncodedString())
      } else {
        resposta?.reject("ERR_ESCUTA_CURTA", "The microphone didn't pick up enough sound")
      }
    case .cancelada:
      resposta?.reject("ERR_ESCUTA_CANCELADA", "Cancelled")
    case .falhou(let texto):
      resposta?.reject("ERR_ESCUTA", texto)
    }
    aoAcabar(self)
  }
}
