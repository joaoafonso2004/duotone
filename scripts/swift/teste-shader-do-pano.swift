import Foundation
import Metal

/**
 * O shader do pano do perfil compila-se no telemóvel, quando a app abre: um erro nele não parte a
 * build, e o perfil ficava com a capa de antes sem ninguém dar por isso. Aqui compila-se num Mac
 * do CI (`.github/workflows/swift-puro.yml`), com os mesmos estados do MotorDoPano.swift:
 *   swiftc -parse-as-library modules/duotone-pano/ios/ShaderDoPano.swift scripts/swift/teste-shader-do-pano.swift -o teste
 */
@main
struct TesteDoShader {
  static func main() throws {
    guard let gpu = MTLCreateSystemDefaultDevice() else { print("✗ este Mac não tem placa gráfica"); exit(2) }
    let fonte = CABECA_DO_PANO + "\n" + CORPO_DO_PANO + "\n" + PONTAS_DO_PANO
    let biblioteca: MTLLibrary
    do { biblioteca = try gpu.makeLibrary(source: fonte, options: nil) } catch { print("✗ \(error)"); exit(1) }
    for (vertice, fragmento) in [("chaoVertice", "chaoFragmento"), ("panoVertice", "panoFragmento")] {
      let d = MTLRenderPipelineDescriptor()
      d.vertexFunction = biblioteca.makeFunction(name: vertice)
      d.fragmentFunction = biblioteca.makeFunction(name: fragmento)
      guard d.vertexFunction != nil, d.fragmentFunction != nil else { print("✗ falta \(vertice) ou \(fragmento)"); exit(1) }
      d.rasterSampleCount = 4
      d.depthAttachmentPixelFormat = .depth32Float
      d.colorAttachments[0].pixelFormat = .bgra8Unorm
      do { _ = try gpu.makeRenderPipelineState(descriptor: d) } catch { print("✗ \(vertice): \(error)"); exit(1) }
    }
    let seda = MTLRenderPipelineDescriptor()
    seda.vertexFunction = biblioteca.makeFunction(name: "sedaVertice")
    seda.fragmentFunction = biblioteca.makeFunction(name: "sedaFragmento")
    seda.colorAttachments[0].pixelFormat = .bgra8Unorm
    do { _ = try gpu.makeRenderPipelineState(descriptor: seda) } catch { print("✗ a seda: \(error)"); exit(1) }
    let mistura = MTLRenderPipelineDescriptor()
    mistura.vertexFunction = biblioteca.makeFunction(name: "misturaVertice")
    mistura.fragmentFunction = biblioteca.makeFunction(name: "misturaFragmento")
    mistura.colorAttachments[0].pixelFormat = .bgra8Unorm
    do { _ = try gpu.makeRenderPipelineState(descriptor: mistura) } catch { print("✗ a capa e o vídeo: \(error)"); exit(1) }
    print("O shader do pano compila no Metal (\(gpu.name)).")
  }
}
