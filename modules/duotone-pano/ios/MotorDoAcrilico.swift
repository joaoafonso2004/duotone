import Metal
import UIKit

/**
 * O que a capa em acrílico precisa da placa gráfica (30/12), uma vez por arranque e fora da thread
 * principal. Só se faz com a opção ligada e o leitor já aberto: quem não a usa não paga nada.
 */
struct PecasDoAcrilico: PlacaDeImagens {
  let aparelho: MTLDevice
  let fila: MTLCommandQueue
  let relevo: MTLRenderPipelineState
  let seda: MTLRenderPipelineState
  let bloco: MTLRenderPipelineState
  let comProfundidade: MTLDepthStencilState
  let amostrador: MTLSamplerState
  /** O relevo da seda, refeito a cada imagem em que ela se vê. */
  let alturas: MTLTexture
  /** Um ponto preto: a capa seguinte e o aviso, enquanto não os há. */
  let vazia: MTLTexture
  let malhaDoBloco: MTLBuffer
  let indicesDoBloco: MTLBuffer
  let quantosDoBloco: Int
  let malhaDaSeda: MTLBuffer
  let indicesDaSeda: MTLBuffer
  let quantosDaSeda: Int

  static let amostras = 4
  private static let ladoDoRelevo = 384

  enum Falha: Error { case semRecursos }

  static func montar(_ aparelho: MTLDevice, _ biblioteca: MTLLibrary) throws -> PecasDoAcrilico {
    let relevo = MTLRenderPipelineDescriptor()
    relevo.vertexFunction = biblioteca.makeFunction(name: "relevoVertice")
    relevo.fragmentFunction = biblioteca.makeFunction(name: "relevoFragmento")
    relevo.colorAttachments[0]?.pixelFormat = .r16Float

    func solido(_ vertice: String, _ fragmento: String) -> MTLRenderPipelineDescriptor {
      let d = MTLRenderPipelineDescriptor()
      d.vertexFunction = biblioteca.makeFunction(name: vertice)
      d.fragmentFunction = biblioteca.makeFunction(name: fragmento)
      d.rasterSampleCount = amostras
      d.depthAttachmentPixelFormat = .depth32Float
      d.colorAttachments[0]?.pixelFormat = .bgra8Unorm
      return d
    }

    let com = MTLDepthStencilDescriptor()
    com.depthCompareFunction = .less
    com.isDepthWriteEnabled = true
    let amostrador = MTLSamplerDescriptor()
    amostrador.minFilter = .linear
    amostrador.magFilter = .linear
    amostrador.mipFilter = .linear
    amostrador.maxAnisotropy = 4
    amostrador.sAddressMode = .clampToEdge
    amostrador.tAddressMode = .clampToEdge

    let alturas = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .r16Float, width: ladoDoRelevo, height: ladoDoRelevo, mipmapped: false)
    alturas.usage = [.shaderRead, .renderTarget]
    alturas.storageMode = .private
    let ponto = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: 1, height: 1, mipmapped: false)
    ponto.usage = .shaderRead

    let bloco = MalhaDoAcrilico.bloco()
    let seda = MalhaDoAcrilico.seda()
    func guardar(_ pontos: [Float]) -> MTLBuffer? {
      aparelho.makeBuffer(bytes: pontos, length: pontos.count * MemoryLayout<Float>.stride, options: .storageModeShared)
    }
    func guardarIndices(_ indices: [UInt16]) -> MTLBuffer? {
      aparelho.makeBuffer(bytes: indices, length: indices.count * MemoryLayout<UInt16>.stride, options: .storageModeShared)
    }
    guard let fila = aparelho.makeCommandQueue(),
          let estadoCom = aparelho.makeDepthStencilState(descriptor: com),
          let estadoDaAmostra = aparelho.makeSamplerState(descriptor: amostrador),
          let texturaDasAlturas = aparelho.makeTexture(descriptor: alturas),
          let vazia = aparelho.makeTexture(descriptor: ponto),
          let malhaDoBloco = guardar(bloco.pontos), let indicesDoBloco = guardarIndices(bloco.indices),
          let malhaDaSeda = guardar(seda.pontos), let indicesDaSeda = guardarIndices(seda.indices)
    else { throw Falha.semRecursos }
    let preto: [UInt8] = [0, 0, 0, 255]
    vazia.replace(region: MTLRegionMake2D(0, 0, 1, 1), mipmapLevel: 0, withBytes: preto, bytesPerRow: 4)

    return PecasDoAcrilico(
      aparelho: aparelho, fila: fila,
      relevo: try aparelho.makeRenderPipelineState(descriptor: relevo),
      seda: try aparelho.makeRenderPipelineState(descriptor: solido("sedaDoVersoVertice", "sedaDoVersoFragmento")),
      bloco: try aparelho.makeRenderPipelineState(descriptor: solido("blocoVertice", "blocoFragmento")),
      comProfundidade: estadoCom, amostrador: estadoDaAmostra, alturas: texturaDasAlturas, vazia: vazia,
      malhaDoBloco: malhaDoBloco, indicesDoBloco: indicesDoBloco, quantosDoBloco: bloco.indices.count,
      malhaDaSeda: malhaDaSeda, indicesDaSeda: indicesDaSeda, quantosDaSeda: seda.indices.count)
  }

  /** O aviso que se lê impresso na seda: branco sobre preto, no sítio dele. */
  func letras(_ texto: String) -> MTLTexture? {
    let lado: CGFloat = 1024
    let formato = UIGraphicsImageRendererFormat()
    formato.scale = 1
    formato.opaque = true
    let imagem = UIGraphicsImageRenderer(size: CGSize(width: lado, height: lado), format: formato).image { ctx in
      UIColor.black.setFill()
      ctx.fill(CGRect(x: 0, y: 0, width: lado, height: lado))
      let k = lado / 343
      let letra = UIFont.systemFont(ofSize: 14 * k, weight: .semibold)
      let escrito = NSAttributedString(string: texto, attributes: [.font: letra, .foregroundColor: UIColor.white])
      let largura = min(escrito.size().width, 300 * k)
      escrito.draw(in: CGRect(x: (lado - largura) / 2, y: 316 * k - letra.ascender, width: largura + 1, height: letra.lineHeight * 1.2))
    }
    return textura(de: imagem)
  }
}

@MainActor
final class MotorDoAcrilico {
  static let partilhado = MotorDoAcrilico()

  private enum Estado {
    case parado
    case aPreparar
    case pronto(PecasDoAcrilico)
    case falhou
  }
  private var estado = Estado.parado
  private var aEspera: [(PecasDoAcrilico?) -> Void] = []

  /** Chama `feito` na thread principal: já, se estiver pronto. `nil`: este iPhone não consegue. */
  func pedir(_ feito: @escaping (PecasDoAcrilico?) -> Void) {
    switch estado {
    case .pronto(let pecas): feito(pecas)
    case .falhou: feito(nil)
    case .aPreparar: aEspera.append(feito)
    case .parado:
      aEspera.append(feito)
      estado = .aPreparar
      DispatchQueue.global(qos: .userInitiated).async {
        guard let aparelho = MTLCreateSystemDefaultDevice() else {
          DispatchQueue.main.async { MotorDoAcrilico.partilhado.acabar(nil) }
          return
        }
        aparelho.makeLibrary(source: CABECA_DO_ACRILICO + "\n" + CORPO_DO_ACRILICO + "\n" + PONTAS_DO_ACRILICO, options: nil) { biblioteca, erro in
          if let erro = erro, biblioteca == nil { NSLog("DuotonePano: o shader do acrílico não compilou: %@", String(describing: erro)) }
          let pecas = biblioteca.flatMap { try? PecasDoAcrilico.montar(aparelho, $0) }
          DispatchQueue.main.async { MotorDoAcrilico.partilhado.acabar(pecas) }
        }
      }
    }
  }

  private func acabar(_ pecas: PecasDoAcrilico?) {
    if let pecas = pecas { estado = .pronto(pecas) } else { estado = .falhou }
    let lista = aEspera
    aEspera = []
    for feito in lista { feito(pecas) }
  }
}
