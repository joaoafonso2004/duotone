import AVFoundation
import CoreVideo
import Metal
import QuartzCore
import UIKit

/** O que o JavaScript pede: a lista só de imagem do vídeo, onde o som começou e quando. */
struct PedidoDeVideo: Equatable {
  var endereco: String?
  /** O segundo da música em que a pré-escuta começou. */
  var inicio: Double = 0
  /** Quando se começou a ouvir, em segundos do relógio da parede. 0: ainda não, e só se prepara. */
  var comecou: Double = 0
  var corte: Double = 0

  /** O mesmo bocado do mesmo vídeo: mudou só o começo do som, ou as barras. */
  func mesmoVideo(_ outro: PedidoDeVideo) -> Bool { endereco == outro.endereco && inicio == outro.inicio }
}

/** A luz da capa, em pequeno, para a comparar com o vídeo. */
struct LuzDaCapa: Sendable {
  let pontos: [UInt8]
  let largura: Int
  let altura: Int

  init?(_ imagem: UIImage) {
    guard imagem.size.width > 0, imagem.size.height > 0 else { return nil }
    let largura = 384
    let altura = max(1, Int((CGFloat(largura) * imagem.size.height / imagem.size.width).rounded()))
    var pontos = [UInt8](repeating: 0, count: largura * altura)
    let feito = pontos.withUnsafeMutableBytes { bytes -> Bool in
      guard let cg = imagem.cgImage, let desenho = CGContext(
        data: bytes.baseAddress, width: largura, height: altura, bitsPerComponent: 8, bytesPerRow: largura,
        space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return false }
      desenho.interpolationQuality = .medium
      desenho.draw(cg, in: CGRect(x: 0, y: 0, width: largura, height: altura))
      return true
    }
    guard feito else { return nil }
    self.pontos = pontos
    self.largura = largura
    self.altura = altura
  }

  func aspeto(_ corte: Double) -> Double { Double(largura) / (Double(altura) * (1 - 2 * min(0.3, max(0, corte)))) }

  func contornos(corte: Double, aspeto: Double) -> [Double] {
    contornosDaImagem(largura: largura, altura: altura, corte: corte, aspeto: aspeto) { x, y in Double(pontos[y * largura + x]) }
  }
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
 *
 * Abre-se ainda no cartão de trás (25/12, o João: "demoraram pra carregar", e a A de
 * `docs/discover-videos-maquete.html`): toca calado até se saber se serve, volta ao refrão e fica parado na
 * primeira imagem. Quando o som começa (`comecar`) só falta andar. Sem tempo de se preparar, faz tudo já
 * com o som, e a partir de `tarde` segundos fica a capa: trocar no fim era pior do que não trocar.
 */
@MainActor
final class VideoDoCartao {
  private(set) var pedido: PedidoDeVideo
  /** A capa do cartão e as barras dela, para saber se o vídeo a traz por cima. */
  var capa: LuzDaCapa? { didSet { contornosDaCapa = nil } }
  var corteDaCapa: Double = 0 { didSet { if corteDaCapa != oldValue { contornosDaCapa = nil } } }
  private var contornosDaCapa: (aspeto: Double, contornos: [Double])?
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
  static let tarde: Double = 8
  /** Uma preparação que não chega a imagem nenhuma não fica com o relógio aceso. */
  private static let prazoDePreparar: CFTimeInterval = 12
  private let abertoEm = CACurrentMediaTime()
  /** Parado no refrão: desde quando, a imagem que ficou da prova, e se já se tem a do refrão. */
  private var pousadoEm: CFTimeInterval = 0
  private var daProva: FotogramaDoVideo?
  private var pousado = false

  private var aSoar: Bool { pedido.comecou > 0 }
  /** Já se sabe se serve e, se serve, há uma imagem certa para mostrar. */
  var decidido: Bool { veredicto == .mexe ? aSoar || pousado : veredicto != .porSaber }
  var chegouTarde: Bool { aSoar && Date().timeIntervalSince1970 - pedido.comecou > Self.tarde }
  /** Parado à espera do som não precisa de ninguém a olhar para ele. */
  var precisaDoRelogio: Bool {
    if aSoar { return true }
    if veredicto == .mexe { return !pousado }
    return veredicto == .porSaber && CACurrentMediaTime() - abertoEm < Self.prazoDePreparar
  }

  init?(_ pedido: PedidoDeVideo, aparelho: MTLDevice) {
    guard let texto = pedido.endereco, let url = URL(string: texto) else { return nil }
    self.pedido = pedido
    let item = AVPlayerItem(url: url)
    // A preparar, só o preciso: pode nunca chegar à frente.
    item.preferredForwardBufferDuration = pedido.comecou > 0 ? 4 : 2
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

  private var alvo: Double { aSoar ? pedido.inicio + max(0, Date().timeIntervalSince1970 - pedido.comecou) : pedido.inicio }

  private func saltar() {
    guard !aSaltar, saltos < 4 else { return }
    aSaltar = true
    saltos += 1
    let sitio = CMTime(seconds: alvo + (aSoar ? 0.3 : 0), preferredTimescale: 600)
    item.seek(to: sitio, toleranceBefore: .zero, toleranceAfter: CMTime(seconds: 0.2, preferredTimescale: 600)) { [weak self] _ in
      DispatchQueue.main.async {
        guard let self = self, !self.parado else { return }
        self.aSaltar = false
        self.leitor.play()
      }
    }
  }

  /** O som começou (ou, a 0, calou-se antes de tempo). */
  func comecar(em quando: Double) {
    guard quando != pedido.comecou else { return }
    pedido.comecou = quando
    guard quando > 0 else {
      leitor.pause()
      if veredicto == .mexe { pousar() }
      return
    }
    saltos = 0
    acertadoEm = 0
    item.preferredForwardBufferDuration = 4
    // Por abrir, ou a meio de um salto: quem acabar isso põe-no a andar.
    if !aSaltar, !item.outputs.isEmpty { leitor.play() }
  }

  /** De volta ao refrão, parado, até haver som. */
  private func pousar() {
    leitor.pause()
    pousado = false
    pousadoEm = CACurrentMediaTime()
    aSaltar = true
    let sitio = CMTime(seconds: pedido.inicio, preferredTimescale: 600)
    item.seek(to: sitio, toleranceBefore: .zero, toleranceAfter: CMTime(seconds: 0.2, preferredTimescale: 600)) { [weak self] _ in
      DispatchQueue.main.async {
        guard let self = self, !self.parado else { return }
        self.aSaltar = false
        if self.aSoar { self.leitor.play() }
      }
    }
  }

  /** O fotograma de agora, se houver um novo. */
  func fotograma() -> FotogramaDoVideo? {
    guard !item.outputs.isEmpty else { return nil }
    let agora = CACurrentMediaTime()
    if aSoar {
      acertar(agora)
    } else if veredicto == .mexe {
      if pousado || aSaltar { return nil }
      guard let nova = imagemNova(agora) else {
        // Parado, nem sempre dá a imagem do salto: serve a da prova, que é logo ali.
        guard agora - pousadoEm > 0.8, let guardada = daProva else { return nil }
        pousado = true
        daProva = nil
        return guardada
      }
      pousado = true
      daProva = nil
      return nova
    }
    guard let nova = imagemNova(agora) else { return nil }
    if veredicto == .mexe, !aSoar {
      daProva = nova
      pousar()
      return nil
    }
    return nova
  }

  private func imagemNova(_ agora: CFTimeInterval) -> FotogramaDoVideo? {
    let quando = saida.itemTime(forHostTime: agora)
    guard saida.hasNewPixelBuffer(forItemTime: quando),
          let imagem = saida.copyPixelBuffer(forItemTime: quando, itemTimeForDisplay: nil), let cache = cache else { return nil }
    // A preparar sem a capa ainda lida, espera por ela: sem ela não se sabe se o vídeo a traz por cima.
    if veredicto == .porSaber, capa != nil || aSoar, agora - vistoEm > 0.35 {
      vistoEm = agora
      veredicto = movimento.ver(Self.pontos(imagem), parecido: parecido(imagem))
      if veredicto == .capaPorCima { porque = "cover on top" }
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

  /** Quanto da capa está nesta imagem, comparando só o que as duas têm em comum ao meio. */
  private func parecido(_ imagem: CVPixelBuffer) -> Double? {
    guard let capa = capa, CVPixelBufferLockBaseAddress(imagem, .readOnly) == kCVReturnSuccess else { return nil }
    defer { CVPixelBufferUnlockBaseAddress(imagem, .readOnly) }
    guard let base = CVPixelBufferGetBaseAddress(imagem) else { return nil }
    let largura = CVPixelBufferGetWidth(imagem)
    let altura = CVPixelBufferGetHeight(imagem)
    guard largura > 0, altura > 0 else { return nil }
    let linha = CVPixelBufferGetBytesPerRow(imagem)
    let bytes = base.assumingMemoryBound(to: UInt8.self)
    let doVideo = Double(largura) / (Double(altura) * (1 - 2 * min(0.3, max(0, pedido.corte))))
    let aspeto = min(doVideo, capa.aspeto(corteDaCapa))
    let dela: [Double]
    if let ja = contornosDaCapa, ja.aspeto == aspeto {
      dela = ja.contornos
    } else {
      dela = capa.contornos(corte: corteDaCapa, aspeto: aspeto)
      contornosDaCapa = (aspeto, dela)
    }
    let dele = contornosDaImagem(largura: largura, altura: altura, corte: pedido.corte, aspeto: aspeto) { x, y in
      let i = y * linha + x * 4
      return Double(bytes[i]) * 0.11 + Double(bytes[i + 1]) * 0.59 + Double(bytes[i + 2]) * 0.3
    }
    return semelhancaDosContornos(dela, dele)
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
