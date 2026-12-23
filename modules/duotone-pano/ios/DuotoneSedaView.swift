import ExpoModulesCore
import Metal
import QuartzCore
import UIKit

/**
 * Um corte liso da seda do perfil (23/12, `docs/seda-na-app-maquete.html`; o João: "Home só no topo" e
 * "Mini só à direita"). Por trás do topo da Home as pregas andam com o scroll; no mini leitor andam um
 * passo quando a música muda, e a cor passa à da capa nova.
 *
 * Só desenha quando muda: parado não custa nada. É tecido desfocado, por isso vai a meia resolução.
 */
final class DuotoneSedaView: ExpoView, DonoDoRelogio {
  private let tela = TelaDoPano()
  private lazy var relogio = RelogioDoPano(dono: self)
  private var grupo: GrupoDoPano?
  private var observador: NSKeyValueObservation?
  private weak var scrollLigado: UIScrollView?
  private var pecas: PecasDoPano?

  /** Falso: apaga-se para baixo (a Home). Verdadeiro: para a direita (o mini). */
  private var lado = false
  private var ativo = false
  private var cores: [Double] = [0.62, 0.62, 0.65, 0.2, 0.2, 0.22, 0.45, 0.45, 0.48]
  private var coresPedidas: [Double]?
  private var fase: Double?
  private var fasePedida: Double = 0
  private var jaSeViu = false
  private var parados = 0

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
    backgroundColor = .clear
    tela.isUserInteractionEnabled = false
    tela.backgroundColor = .clear
    tela.alpha = 0
    if let metal = tela.metal {
      metal.isOpaque = false
      metal.pixelFormat = .bgra8Unorm
      metal.colorspace = CGColorSpace(name: CGColorSpace.sRGB)
      metal.framebufferOnly = true
      metal.maximumDrawableCount = 2
    }
    addSubview(tela)
    NotificationCenter.default.addObserver(self, selector: #selector(voltou), name: UIApplication.willEnterForegroundNotification, object: nil)
    MotorDoPano.partilhado.pedir { [weak self] pecas in
      guard let self = self, let pecas = pecas else { return }
      self.pecas = pecas
      self.tela.metal?.device = pecas.aparelho
      self.setNeedsLayout()
    }
  }

  func definirGrupo(_ nome: String?) {
    guard let nome = nome else { return }
    let novo = GrupoDoPano.de(nome)
    guard novo !== grupo else { return }
    grupo = novo
    novo.seda = self
    ligarAoScroll()
  }

  func definirLado(_ novo: Bool) {
    lado = novo
    setNeedsLayout()
  }

  func definirCores(_ novas: [Double]?) {
    guard let novas = novas, novas.count == 9 else { return }
    if !jaSeViu { cores = novas }
    coresPedidas = novas
    acordar()
  }

  /** Quantas músicas passaram: cada uma leva o tecido mais um bocado. */
  func definirPasso(_ passo: Double) {
    fasePedida = passo * 0.9
    if fase == nil || UIAccessibility.isReduceMotionEnabled { fase = fasePedida }
    acordar()
  }

  func definirAtivo(_ novo: Bool) {
    guard novo != ativo else { return }
    ativo = novo
    if novo { acordar() } else { relogio.descansar() }
  }

  func ligarAoScroll() {
    let novo = grupo?.scroll
    guard novo !== scrollLigado else { return }
    observador?.invalidate()
    observador = nil
    scrollLigado = novo
    guard let scroll = novo else { return }
    observador = scroll.observe(\.contentOffset, options: [.new]) { [weak self] _, _ in
      MainActor.assumeIsolated { if let self = self, self.ativo, self.window != nil { self.setNeedsLayout() } }
    }
    setNeedsLayout()
  }

  private func acordar() {
    parados = 0
    setNeedsLayout()
    if window != nil && ativo { relogio.andar() }
  }

  func fotograma(passou: Double, seguido: Bool) {
    guard ativo, window != nil else {
      relogio.descansar()
      return
    }
    let dt = min(0.034, max(0.001, passou))
    var vivo = false
    if let pedidas = coresPedidas {
      let q = 1 - exp(-dt * 3.4)
      for i in 0..<9 where abs(pedidas[i] - cores[i]) > 0.002 {
        cores[i] += (pedidas[i] - cores[i]) * q
        vivo = true
      }
    }
    if let agora = fase, abs(fasePedida - agora) > 0.002 {
      fase = agora + (fasePedida - agora) * (1 - exp(-dt * 2.2))
      vivo = true
    }
    if vivo { setNeedsLayout() }
    parados = vivo ? 0 : parados + 1
    if parados > 3 { relogio.descansar() }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    guard bounds.width > 0, bounds.height > 0 else { return }
    if tela.frame != bounds { tela.frame = bounds }
    guard ativo || !jaSeViu else { return }
    desenhar()
  }

  private func desenhar() {
    guard let pecas = pecas, let metal = tela.metal, window != nil,
          UIApplication.shared.applicationState != .background else { return }
    let k = Double(bounds.width) / (lado ? 420 : FisicaDoPano.largura)
    let rolado = Double(scrollLigado?.contentOffset.y ?? 0) / k
    // Depois disto o topo da Home já saiu do ecrã, e quem o apaga é o JavaScript.
    if !lado && jaSeViu && rolado > 640 { return }
    let pontos: CGFloat = lado ? 2 : 1.5
    let tamanho = CGSize(width: (bounds.width * pontos).rounded(), height: (bounds.height * pontos).rounded())
    if metal.drawableSize != tamanho {
      metal.contentsScale = pontos
      metal.drawableSize = tamanho
    }
    guard let quadro = metal.nextDrawable(), let ordem = pecas.fila.makeCommandBuffer() else { return }
    let passe = MTLRenderPassDescriptor()
    passe.colorAttachments[0].texture = quadro.texture
    passe.colorAttachments[0].loadAction = .clear
    passe.colorAttachments[0].storeAction = .store
    passe.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
    guard let lapis = ordem.makeRenderCommandEncoder(descriptor: passe) else { return }
    let valores = valoresDaSeda(k: k, rolado: rolado)
    let bytes = valores.count * MemoryLayout<Float>.stride
    lapis.setRenderPipelineState(pecas.seda)
    lapis.setVertexBytes(valores, length: bytes, index: 1)
    lapis.setFragmentBytes(valores, length: bytes, index: 1)
    lapis.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
    lapis.endEncoding()
    ordem.present(quadro)
    ordem.commit()
    if !jaSeViu {
      jaSeViu = true
      UIView.animate(withDuration: 0.45) { self.tela.alpha = 1 }
    }
  }

  /** Os números do `sedaSolta` (ShaderDoPano.swift), pela ordem do `U`. `valoresDaSeda` em pano-referencia.ts. */
  private func valoresDaSeda(k: Double, rolado: Double) -> [Float] {
    let largura = Double(bounds.width) / k
    let altura = Double(bounds.height) / k
    var v = [Double](repeating: 0, count: 52)
    if lado {
      v[0] = fase ?? 0
      v[1] = -0.9
      v[2] = 0.8
      v[3] = 11
      v[7] = 0.34
      v[8] = 1
    } else {
      v[0] = 1.2 + rolado / 520
      v[1] = -0.42
      v[2] = 0.62
      v[3] = 13
      v[6] = rolado / 2600
      v[7] = 0.4
    }
    v[4] = largura
    v[5] = altura
    v[15] = 3
    v[19] = 1
    let maior = max(0.001, max(cores[0], cores[1], cores[2]))
    for i in 0..<3 {
      for c in 0..<3 { v[32 + i * 4 + c] = cores[i * 3 + c] }
      v[44 + i] = cores[i] / maior
    }
    return v.map { Float($0) }
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil { relogio.acabar() } else { acordar() }
  }

  @objc private func voltou() { acordar() }
}
