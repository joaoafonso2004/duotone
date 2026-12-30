import Metal
import UIKit

/**
 * O que o pano precisa da placa gráfica e que se faz uma vez por arranque: compilar o shader, a malha e
 * os estados. Fora da thread principal; enquanto não está pronto, o perfil mostra-se sem o tecido.
 */
struct PecasDoPano {
  let aparelho: MTLDevice
  let fila: MTLCommandQueue
  let pano: MTLRenderPipelineState
  let chao: MTLRenderPipelineState
  /** A seda por trás da Home e no mini (`DuotoneSedaView`): um quadrado, sem malha nem profundidade. */
  let seda: MTLRenderPipelineState
  /** O que vai impresso no cartão do Discover: a capa e o videoclipe (`DuotonePanoCartaoView`). */
  let mistura: MTLRenderPipelineState
  let comProfundidade: MTLDepthStencilState
  let semProfundidade: MTLDepthStencilState
  let malha: MTLBuffer
  let indices: MTLBuffer
  let quantosIndices: Int
  let amostrador: MTLSamplerState
  /** Um ponto cinzento, até haver fotografia. */
  let vazia: MTLTexture

  static let amostras = 4
  private static let colunas = 96
  private static let linhas = 230

  enum Falha: Error { case semRecursos }

  static func montar(_ aparelho: MTLDevice, _ biblioteca: MTLLibrary) throws -> PecasDoPano {
    let chao = MTLRenderPipelineDescriptor()
    chao.vertexFunction = biblioteca.makeFunction(name: "chaoVertice")
    chao.fragmentFunction = biblioteca.makeFunction(name: "chaoFragmento")
    chao.rasterSampleCount = amostras
    chao.depthAttachmentPixelFormat = .depth32Float
    if let cor = chao.colorAttachments[0] {
      cor.pixelFormat = .bgra8Unorm
      cor.isBlendingEnabled = true
      cor.sourceRGBBlendFactor = .one
      cor.sourceAlphaBlendFactor = .one
      cor.destinationRGBBlendFactor = .oneMinusSourceAlpha
      cor.destinationAlphaBlendFactor = .oneMinusSourceAlpha
    }
    let pano = MTLRenderPipelineDescriptor()
    pano.vertexFunction = biblioteca.makeFunction(name: "panoVertice")
    pano.fragmentFunction = biblioteca.makeFunction(name: "panoFragmento")
    pano.rasterSampleCount = amostras
    pano.depthAttachmentPixelFormat = .depth32Float
    pano.colorAttachments[0]?.pixelFormat = .bgra8Unorm
    let seda = MTLRenderPipelineDescriptor()
    seda.vertexFunction = biblioteca.makeFunction(name: "sedaVertice")
    seda.fragmentFunction = biblioteca.makeFunction(name: "sedaFragmento")
    seda.colorAttachments[0]?.pixelFormat = .bgra8Unorm
    let mistura = MTLRenderPipelineDescriptor()
    mistura.vertexFunction = biblioteca.makeFunction(name: "misturaVertice")
    mistura.fragmentFunction = biblioteca.makeFunction(name: "misturaFragmento")
    mistura.colorAttachments[0]?.pixelFormat = .bgra8Unorm

    let com = MTLDepthStencilDescriptor()
    com.depthCompareFunction = .less
    com.isDepthWriteEnabled = true
    let sem = MTLDepthStencilDescriptor()
    sem.depthCompareFunction = .always
    sem.isDepthWriteEnabled = false

    let amostrador = MTLSamplerDescriptor()
    amostrador.minFilter = .linear
    amostrador.magFilter = .linear
    amostrador.mipFilter = .linear
    amostrador.sAddressMode = .clampToEdge
    amostrador.tAddressMode = .clampToEdge

    var pontos: [Float] = []
    pontos.reserveCapacity((colunas + 1) * (linhas + 1) * 2)
    for y in 0...linhas {
      for x in 0...colunas {
        pontos.append(Float(x) / Float(colunas))
        pontos.append(Float(y) / Float(linhas))
      }
    }
    var indices: [UInt16] = []
    indices.reserveCapacity(colunas * linhas * 6)
    for y in 0..<linhas {
      for x in 0..<colunas {
        let a = UInt16(y * (colunas + 1) + x)
        let b = a + UInt16(colunas + 1)
        indices.append(contentsOf: [a, b, a + 1, a + 1, b, b + 1])
      }
    }

    let ponto = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: 1, height: 1, mipmapped: false)
    ponto.usage = .shaderRead
    guard let fila = aparelho.makeCommandQueue(),
          let estadoCom = aparelho.makeDepthStencilState(descriptor: com),
          let estadoSem = aparelho.makeDepthStencilState(descriptor: sem),
          let estadoDaAmostra = aparelho.makeSamplerState(descriptor: amostrador),
          let malha = aparelho.makeBuffer(bytes: pontos, length: pontos.count * MemoryLayout<Float>.stride, options: .storageModeShared),
          let listaDeIndices = aparelho.makeBuffer(bytes: indices, length: indices.count * MemoryLayout<UInt16>.stride, options: .storageModeShared),
          let vazia = aparelho.makeTexture(descriptor: ponto)
    else { throw Falha.semRecursos }
    let cinza: [UInt8] = [40, 40, 40, 255]
    vazia.replace(region: MTLRegionMake2D(0, 0, 1, 1), mipmapLevel: 0, withBytes: cinza, bytesPerRow: 4)

    return PecasDoPano(
      aparelho: aparelho, fila: fila,
      pano: try aparelho.makeRenderPipelineState(descriptor: pano),
      chao: try aparelho.makeRenderPipelineState(descriptor: chao),
      seda: try aparelho.makeRenderPipelineState(descriptor: seda),
      mistura: try aparelho.makeRenderPipelineState(descriptor: mistura),
      comProfundidade: estadoCom, semProfundidade: estadoSem,
      malha: malha, indices: listaDeIndices, quantosIndices: indices.count,
      amostrador: estadoDaAmostra, vazia: vazia)
  }
}

/** Quem sabe pôr uma imagem na placa gráfica: o pano, e a capa em acrílico (30/12). */
protocol PlacaDeImagens {
  var aparelho: MTLDevice { get }
  var fila: MTLCommandQueue { get }
}
extension PecasDoPano: PlacaDeImagens {}

/** O lado maior de uma fotografia na placa gráfica: a capa grava-se com 1600, e a que se está a recortar aproxima-se. */
private let ladoMaximoDaImagem: CGFloat = 2400

extension PlacaDeImagens {
  /** As capas de uma playlist num quadrado: uma a encher, ou quatro (2x2), cada uma cortada ao centro. */
  func textura(de capas: [UIImage]) -> MTLTexture? {
    guard let primeira = capas.first else { return nil }
    let quatro = capas.count >= 4
    let lado: CGFloat = quatro ? 800 : min(1000, max(240, max(primeira.size.width, primeira.size.height) * primeira.scale))
    let formato = UIGraphicsImageRendererFormat()
    formato.scale = 1
    formato.opaque = true
    let junta = UIGraphicsImageRenderer(size: CGSize(width: lado, height: lado), format: formato).image { ctx in
      let q = quatro ? lado / 2 : lado
      for (i, capa) in capas.prefix(quatro ? 4 : 1).enumerated() {
        guard capa.size.width > 0, capa.size.height > 0 else { continue }
        let sitio = CGRect(x: CGFloat(i % 2) * q, y: CGFloat(i / 2) * q, width: q, height: q)
        let k = max(q / capa.size.width, q / capa.size.height)
        let w = capa.size.width * k
        let h = capa.size.height * k
        ctx.cgContext.saveGState()
        ctx.cgContext.clip(to: sitio)
        capa.draw(in: CGRect(x: sitio.midX - w / 2, y: sitio.midY - h / 2, width: w, height: h))
        ctx.cgContext.restoreGState()
      }
    }
    return textura(de: junta)
  }

  /** A fotografia na placa gráfica, com as versões pequenas (o avesso da seda lê uma). Pode correr fora da thread principal. */
  func textura(de imagem: UIImage) -> MTLTexture? {
    var direita = imagem
    if imagem.imageOrientation != .up {
      direita = UIGraphicsImageRenderer(size: imagem.size).image { _ in imagem.draw(at: .zero) }
    }
    guard let cg = direita.cgImage, cg.width > 0, cg.height > 0,
          let espaco = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
    let reduzir = min(1, ladoMaximoDaImagem / CGFloat(max(cg.width, cg.height)))
    let largura = max(1, Int((CGFloat(cg.width) * reduzir).rounded()))
    let altura = max(1, Int((CGFloat(cg.height) * reduzir).rounded()))
    let formato = CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
    guard let desenho = CGContext(data: nil, width: largura, height: altura, bitsPerComponent: 8, bytesPerRow: 0, space: espaco, bitmapInfo: formato) else { return nil }
    desenho.interpolationQuality = .high
    desenho.draw(cg, in: CGRect(x: 0, y: 0, width: largura, height: altura))
    guard let dados = desenho.data else { return nil }

    let descricao = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: largura, height: altura, mipmapped: true)
    descricao.usage = [.shaderRead, .renderTarget]
    guard let textura = aparelho.makeTexture(descriptor: descricao) else { return nil }
    textura.replace(region: MTLRegionMake2D(0, 0, largura, altura), mipmapLevel: 0, withBytes: dados, bytesPerRow: desenho.bytesPerRow)
    if textura.mipmapLevelCount > 1, let ordem = fila.makeCommandBuffer(), let copia = ordem.makeBlitCommandEncoder() {
      copia.generateMipmaps(for: textura)
      copia.endEncoding()
      ordem.commit()
      ordem.waitUntilCompleted()
    }
    return textura
  }
}

@MainActor
final class MotorDoPano {
  static let partilhado = MotorDoPano()

  private enum Estado {
    case parado
    case aPreparar
    case pronto(PecasDoPano)
    case falhou
  }
  private var estado = Estado.parado
  private var aEspera: [(PecasDoPano?) -> Void] = []

  /** Chama `feito` na thread principal: já, se estiver pronto. `nil`: este iPhone não consegue. */
  func pedir(_ feito: @escaping (PecasDoPano?) -> Void) {
    switch estado {
    case .pronto(let pecas): feito(pecas)
    case .falhou: feito(nil)
    case .aPreparar: aEspera.append(feito)
    case .parado:
      aEspera.append(feito)
      guard let aparelho = MTLCreateSystemDefaultDevice() else {
        acabar(nil)
        return
      }
      estado = .aPreparar
      aparelho.makeLibrary(source: CABECA_DO_PANO + "\n" + CORPO_DO_PANO + "\n" + PONTAS_DO_PANO, options: nil) { biblioteca, erro in
        if let erro = erro, biblioteca == nil { NSLog("DuotonePano: o shader não compilou: %@", String(describing: erro)) }
        let pecas = biblioteca.flatMap { try? PecasDoPano.montar(aparelho, $0) }
        DispatchQueue.main.async { MotorDoPano.partilhado.acabar(pecas) }
      }
    }
  }

  private func acabar(_ pecas: PecasDoPano?) {
    if let pecas = pecas { estado = .pronto(pecas) } else { estado = .falhou }
    let lista = aEspera
    aEspera = []
    for feito in lista { feito(pecas) }
  }
}
