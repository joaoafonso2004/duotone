import AVFoundation
import CoreVideo
import Metal
import QuartzCore

/** O que o JavaScript pede: a lista só de imagem do vídeo, onde o som começou e quando. */
struct PedidoDeVideo: Equatable {
  var endereco: String?
  /** O segundo da música em que a pré-escuta começou. */
  var inicio: Double = 0
  /** Quando se começou a ouvir, em segundos do relógio da parede. */
  var comecou: Double = 0
  var corte: Double = 0
}

/** Um fotograma na placa gráfica. A referência do CoreVideo tem de viver enquanto a textura se usa. */
struct FotogramaDoVideo: @unchecked Sendable {
  let textura: MTLTexture
  let dono: CVMetalTexture
  var aspeto: Double { Double(textura.width) / Double(max(1, textura.height)) }
}

/**
 * O videoclipe do cartão do Discover (24/12): só a imagem, calada. O som é o da pré-escuta, que não
 * sabe disto e não espera por ele; o vídeo é que anda atrás do som. Os fotogramas saem para o Metal,
 * que os imprime no pano.
 */
@MainActor
final class VideoDoCartao {
  let pedido: PedidoDeVideo
  private let item: AVPlayerItem
  private let leitor: AVPlayer
  private let saida: AVPlayerItemVideoOutput
  private var estado: NSKeyValueObservation?
  private var cache: CVMetalTextureCache?
  private var aSaltar = false
  private var parado = false
  private var saltos = 0
  private var acertadoEm: CFTimeInterval = 0
  private var vistoEm: CFTimeInterval = 0
  private var movimento = MovimentoDoVideo()
  private(set) var veredicto = MovimentoDoVideo.Veredicto.porSaber
  /** Para o relatório: porque não apareceu. */
  private(set) var porque = "still image"

  init?(_ pedido: PedidoDeVideo, aparelho: MTLDevice) {
    guard let texto = pedido.endereco, let url = URL(string: texto) else { return nil }
    self.pedido = pedido
    let item = AVPlayerItem(url: url)
    item.preferredForwardBufferDuration = 4
    self.item = item
    saida = AVPlayerItemVideoOutput(pixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA),
      kCVPixelBufferMetalCompatibilityKey as String: true,
    ])
    let leitor = AVPlayer(playerItem: item)
    self.leitor = leitor
    leitor.isMuted = true
    // Nunca leva o som (ou a imagem) para uma coluna ou uma televisão, nem segura o ecrã aceso.
    leitor.allowsExternalPlayback = false
    leitor.preventsDisplaySleepDuringVideoPlayback = false
    // A app toca em segundo plano; isto não: escondida, nem descodifica nem descarrega.
    leitor.audiovisualBackgroundPlaybackPolicy = .pauses
    CVMetalTextureCacheCreate(kCFAllocatorDefault, nil, aparelho, nil, &cache)
    estado = item.observe(\.status, options: [.initial, .new]) { [weak self] _, _ in
      DispatchQueue.main.async { self?.mudou() }
    }
  }

  private func mudou() {
    // Sem rede ou com a lista recusada: diz-se já, e o cartão deixa de esperar por ele.
    if item.status == .failed, veredicto == .porSaber {
      porque = "failed: \((item.error as NSError?)?.code ?? 0)"
      veredicto = .parado
    }
    guard item.status == .readyToPlay, item.outputs.isEmpty else { return }
    // Num HLS, a saída só dá fotogramas se entrar depois de pronto.
    item.add(saida)
    saltar()
  }

  private var alvo: Double { pedido.inicio + max(0, Date().timeIntervalSince1970 - pedido.comecou) }

  private func saltar() {
    guard !aSaltar, saltos < 4 else { return }
    aSaltar = true
    saltos += 1
    let sitio = CMTime(seconds: alvo + 0.3, preferredTimescale: 600)
    item.seek(to: sitio, toleranceBefore: .zero, toleranceAfter: CMTime(seconds: 0.2, preferredTimescale: 600)) { [weak self] _ in
      DispatchQueue.main.async {
        guard let self = self, !self.parado else { return }
        self.aSaltar = false
        self.leitor.play()
      }
    }
  }

  /** O fotograma de agora, se houver um novo. */
  func fotograma() -> FotogramaDoVideo? {
    guard !item.outputs.isEmpty else { return nil }
    let agora = CACurrentMediaTime()
    acertar(agora)
    let quando = saida.itemTime(forHostTime: agora)
    guard saida.hasNewPixelBuffer(forItemTime: quando),
          let imagem = saida.copyPixelBuffer(forItemTime: quando, itemTimeForDisplay: nil), let cache = cache else { return nil }
    if veredicto == .porSaber, agora - vistoEm > 0.35 {
      vistoEm = agora
      veredicto = movimento.ver(Self.pontos(imagem))
    }
    var textura: CVMetalTexture?
    CVMetalTextureCacheCreateTextureFromImage(kCFAllocatorDefault, cache, imagem, nil, .bgra8Unorm,
      CVPixelBufferGetWidth(imagem), CVPixelBufferGetHeight(imagem), 0, &textura)
    guard let dono = textura, let boa = CVMetalTextureGetTexture(dono) else { return nil }
    return FotogramaDoVideo(textura: boa, dono: dono)
  }

  /** O vídeo atrás do som: calado, pode andar um pouco mais depressa sem se notar. */
  private func acertar(_ agora: CFTimeInterval) {
    guard agora - acertadoEm > 0.5, !aSaltar, leitor.timeControlStatus == .playing else { return }
    acertadoEm = agora
    let onde = item.currentTime().seconds
    guard onde.isFinite else { return }
    let acerto = acertoDoVideo(falta: alvo - onde)
    if acerto.saltar {
      saltar()
    } else if abs(Double(leitor.rate) - acerto.ritmo) > 0.004 {
      leitor.rate = Float(acerto.ritmo)
    }
  }

  func parar() {
    parado = true
    estado?.invalidate()
    estado = nil
    leitor.pause()
    leitor.replaceCurrentItem(with: nil)
  }

  /** A luz de 16 x 9 pontos da imagem, de 0 a 255. */
  private static func pontos(_ imagem: CVPixelBuffer) -> [Double] {
    guard CVPixelBufferLockBaseAddress(imagem, .readOnly) == kCVReturnSuccess else { return [] }
    defer { CVPixelBufferUnlockBaseAddress(imagem, .readOnly) }
    guard let base = CVPixelBufferGetBaseAddress(imagem) else { return [] }
    let largura = CVPixelBufferGetWidth(imagem)
    let altura = CVPixelBufferGetHeight(imagem)
    let linha = CVPixelBufferGetBytesPerRow(imagem)
    let bytes = base.assumingMemoryBound(to: UInt8.self)
    var fora: [Double] = []
    fora.reserveCapacity(144)
    for y in 0..<9 {
      for x in 0..<16 {
        let i = (y * 2 + 1) * altura / 18 * linha + (x * 2 + 1) * largura / 32 * 4
        fora.append(Double(bytes[i]) * 0.11 + Double(bytes[i + 1]) * 0.59 + Double(bytes[i + 2]) * 0.3)
      }
    }
    return fora
  }
}
