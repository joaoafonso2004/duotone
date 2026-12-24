import ExpoModulesCore
import Metal
import QuartzCore
import UIKit
import UIKit.UIGestureRecognizerSubclass

/** As medidas do perfil neste ecrã, em pontos: ver `medidasDoPano` em src/lib/panoDoPerfil.ts. */
struct MedidasDoPano: Record {
  /** Onde o tecido enrolado acaba, em cima. */
  @Field var fim: Double = 112
  @Field var caraX: Double = 24
  @Field var caraY: Double = 318
  @Field var caraLado: Double = 90
  @Field var barraX: Double = 20
  @Field var barraY: Double = 59
  @Field var barraLado: Double = 42
}

/** O que liga o pano às peças que o seguem (a cara, o nome da barra) e ao scroll da página. */
@MainActor
final class GrupoDoPano {
  private static let todos = NSMapTable<NSString, GrupoDoPano>.strongToWeakObjects()

  static func de(_ nome: String) -> GrupoDoPano {
    if let ja = todos.object(forKey: nome as NSString) { return ja }
    let novo = GrupoDoPano()
    todos.setObject(novo, forKey: nome as NSString)
    return novo
  }

  weak var pano: DuotonePanoView?
  weak var seda: DuotoneSedaView?
  let seguidores = NSHashTable<DuotonePanoSeguidorView>.weakObjects()
  weak var scroll: UIScrollView? {
    didSet {
      guard scroll !== oldValue else { return }
      pano?.ligarAoScroll()
      seda?.ligarAoScroll()
    }
  }
}

/** Um toque que só diz onde foi: desiste logo, e não atrasa nem rouba nada aos gestos da página. */
final class ToqueNoPano: UIGestureRecognizer {
  var aoTocar: ((ToqueNoPano) -> Void)?

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    super.touchesBegan(touches, with: event)
    aoTocar?(self)
    state = .failed
  }
}

@MainActor
protocol DonoDoRelogio: AnyObject {
  func fotograma(passou: Double, seguido: Bool)
}

/** O relógio do ecrã, sem prender a vista. */
@MainActor
final class RelogioDoPano: NSObject {
  private weak var dono: DonoDoRelogio?
  private var link: CADisplayLink?
  private var ultimo: CFTimeInterval = 0
  /** O tempo entre dois fotogramas do ecrã, em ms (8,3 num ProMotion). */
  private(set) var periodoMs: Double = 1000.0 / 60.0

  /**
   * Só um videoclipe a passar (24/12): 60 voltas por segundo chegam para 30 imagens, e a 120 era a thread
   * principal a acordar o dobro das vezes para nada. Com o dedo ou o tecido a mexer volta aos 120.
   */
  var sereno = false {
    didSet { if sereno != oldValue { link?.preferredFrameRateRange = ritmo } }
  }
  private var ritmo: CAFrameRateRange {
    sereno ? CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60) : CAFrameRateRange(minimum: 60, maximum: 120, preferred: 120)
  }

  init(dono: DonoDoRelogio) { self.dono = dono }

  func andar() {
    if let link = link {
      if link.isPaused { ultimo = 0; link.isPaused = false }
      return
    }
    let novo = CADisplayLink(target: self, selector: #selector(tique(_:)))
    // 120 onde os há, e nunca menos de 60. O iOS baixa sozinho em poupança de energia.
    novo.preferredFrameRateRange = ritmo
    novo.add(to: .main, forMode: .common)
    ultimo = 0
    link = novo
  }

  func descansar() { link?.isPaused = true }

  func acabar() {
    link?.invalidate()
    link = nil
  }

  @objc private func tique(_ l: CADisplayLink) {
    guard let dono = dono else { acabar(); return }
    let periodo = l.targetTimestamp - l.timestamp
    if periodo > 0 { periodoMs = periodo * 1000 }
    let passou = ultimo > 0 ? l.timestamp - ultimo : periodo
    let seguido = ultimo > 0
    ultimo = l.timestamp
    dono.fotograma(passou: passou, seguido: seguido)
  }
}

/** A tela do Metal. */
final class TelaDoPano: UIView {
  override class var layerClass: AnyClass { CAMetalLayer.self }
  var metal: CAMetalLayer? { layer as? CAMetalLayer }
}

/**
 * A fotografia do perfil em tecido (22/12, o João escolheu-a em `docs/perfil-tecido-maquete.html`).
 *
 * **A 60 fotogramas, e a 120 onde os há.** O que rola é do UIKit, e o pano tem de estar no mesmo sítio
 * no mesmo fotograma: por isso lê o `contentOffset` da `UIScrollView` diretamente (nunca pelo
 * JavaScript), desenha no `layoutSubviews`, que corre uma vez por fotograma e já com o scroll desse
 * fotograma, e entrega o desenho na mesma transação (`presentsWithTransaction`). A cara e o nome da
 * barra mexem-se na mesma volta.
 *
 * Parado, não desenha: o relógio pára. Se a placa gráfica não chegar para os 60 (um iPhone velho,
 * quente), baixa a resolução do tecido um degrau, sempre a meio de um movimento, onde não se nota.
 */
final class DuotonePanoView: ExpoView, DonoDoRelogio {
  /** Este iPhone não consegue desenhar o pano: o JavaScript volta à capa de antes. */
  let onFalhou = EventDispatcher()
  /** Ao sair do perfil: quantos fotogramas, quantos falharam, e o que custou cada um. */
  let onMedida = EventDispatcher()

  private enum Fase {
    /** Enrolado em cima, à espera da fotografia (e de se ver o ecrã). */
    case enrolado
    case aDesenrolar(Double)
    case aEnrolar(Double)
    case aberto
  }

  private let tela = TelaDoPano()
  private lazy var relogio = RelogioDoPano(dono: self)
  private var grupo: GrupoDoPano?
  private var observador: NSKeyValueObservation?
  private weak var scrollLigado: UIScrollView?
  private var toque: ToqueNoPano?

  private var pecas: PecasDoPano?
  private var foto: MTLTexture?
  private var fotoSeguinte: MTLTexture?
  private var pedidoDaFoto = 0
  /** O último pedido que já chegou (ou falhou): enquanto for outro, há uma fotografia a caminho. */
  private var fotoServida = 0
  private var multipla: MTLTexture?
  private var profundidade: MTLTexture?

  private var fisica = FisicaDoPano()
  private var fase = Fase.enrolado
  /** O que falta desenrolar, somado ao que se rolou. */
  private var porDesenrolar = TemposDoPano.enrolado
  /** Quanto da fotografia se adivinha no avesso: apaga-se à volta de uma troca. */
  private var adivinha: Double = 0
  private var medidas = MedidasDoPano()
  /** O Edit profile abre por cima do perfil: o tecido já lá está, e não volta a desenrolar. */
  var jaAberto = false
  /** O recorte que se vê, na fotografia que se vê; o pedido espera pela dela. */
  private var recorte = DuotonePanoView.inteira
  /** A frente do pano é seda, com a capa impressa (as playlists), em vez de uma fotografia a toda a largura. */
  private var deSeda = false
  private var deSedaPedida = false
  /** A seda leva mais da cor: o artista e as playlists. */
  var viva = false { didSet { if viva != oldValue { pedirDesenho() } } }
  private var recortePedido = DuotonePanoView.inteira
  private static let inteira: [Double] = [0.5, 0.5, 1, 1]
  private var puxadoPedido: Double = 0
  private var mola = MolaDoPano()
  private var cores: [Double] = [0.62, 0.62, 0.65, 0.2, 0.2, 0.22, 0.45, 0.45, 0.48]
  private var coresPedidas: [Double]?
  private(set) var ativo = false
  private var houveScroll = false
  private var porDesenhar = true
  private var jaSeViu = false
  private var parados = 0

  private static let niveis: [(escala: CGFloat, fios: Float)] = [(3, 4), (2.5, 3), (2, 3), (1.5, 2)]
  private var nivel = 0
  private var janelaDeMs: [Double] = []
  private var fotogramas = 0
  private var falhados = 0
  private var somaDosMs: Double = 0
  private var contadosMs = 0

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
    clipsToBounds = false
    backgroundColor = .clear
    tela.isUserInteractionEnabled = false
    tela.backgroundColor = .clear
    tela.alpha = 0
    if let metal = tela.metal {
      metal.isOpaque = false
      metal.pixelFormat = .bgra8Unorm
      metal.colorspace = CGColorSpace(name: CGColorSpace.sRGB)
      metal.framebufferOnly = true
      // O desenho entra na mesma transação que o scroll: sem isto, o tecido ia um fotograma atrás do texto.
      metal.presentsWithTransaction = true
      metal.maximumDrawableCount = 3
    }
    addSubview(tela)
    NotificationCenter.default.addObserver(self, selector: #selector(voltou), name: UIApplication.willEnterForegroundNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(mudouOMovimento), name: UIAccessibility.reduceMotionStatusDidChangeNotification, object: nil)
    fisica.calmo = UIAccessibility.isReduceMotionEnabled
    fisica.pousar(em: porDesenrolar)
    MotorDoPano.partilhado.pedir { [weak self] pecas in self?.receber(pecas) }
  }

  // MARK: - O que o JavaScript dá

  func definirGrupo(_ nome: String) {
    let novo = GrupoDoPano.de(nome)
    guard novo !== grupo else { return }
    grupo = novo
    novo.pano = self
    ligarAoScroll()
    pedirDesenho()
  }

  func definirMedidas(_ novas: MedidasDoPano) {
    medidas = novas
    pedirDesenho()
  }

  /** As três cores da seda, de 0 a 1. As primeiras entram já; as outras acendem-se. */
  func definirCores(_ novas: [Double]?) {
    guard let novas = novas, novas.count == 9 else { return }
    if coresPedidas == nil && !jaSeViu { cores = novas }
    coresPedidas = novas
    pedirDesenho()
  }

  /** O centro e o tamanho do que se vê, de 0 a 1 na fotografia. */
  func definirRecorte(_ novo: [Double]?) {
    guard let novo = novo, novo.count == 4, novo[2] > 0, novo[3] > 0 else {
      recortePedido = Self.inteira
      return
    }
    recortePedido = novo
  }

  /** Depois de todas as props: com outra fotografia a caminho, o recorte é dela, e entra com ela. */
  func acertarRecorte() {
    guard pedidoDaFoto == fotoServida, fotoSeguinte == nil, recorte != recortePedido else { return }
    recorte = recortePedido
    pedirDesenho()
  }

  /** Quanto o tecido desenrola além do que se rolou, em pontos da maquete: vai lá numa mola. */
  func definirPuxado(_ novo: Double) {
    guard novo != puxadoPedido else { return }
    puxadoPedido = novo
    pedirDesenho()
  }

  /** As capas da playlist: uma, ou as quatro do mosaico. Juntam-se num quadrado, que vai impresso no tecido. */
  func definirCapas(_ imagens: [UIImage]?) {
    guard let imagens = imagens else { return }
    deSedaPedida = true
    guard !imagens.isEmpty else {
      pedidoDaFoto += 1
      fotoServida = pedidoDaFoto
      return
    }
    guard let pecas = pecas else {
      capasAEspera = imagens
      return
    }
    receberImagem { pecas.textura(de: imagens) }
  }
  private var capasAEspera: [UIImage]?

  func definirAtivo(_ novo: Bool) {
    guard novo != ativo else { return }
    ativo = novo
    if novo {
      desenrolarSePuder()
      pedirDesenho()
    } else {
      relogio.descansar()
      medir()
    }
  }

  func definirFoto(_ imagem: UIImage?) {
    guard let imagem = imagem else {
      // Numa playlist a imagem são as capas: a fotografia vazia não as cancela.
      if deSedaPedida { return }
      pedidoDaFoto += 1
      fotoServida = pedidoDaFoto
      return
    }
    guard let pecas = pecas else {
      pedidoDaFoto += 1
      imagemAEspera = imagem
      return
    }
    deSedaPedida = false
    receberImagem { pecas.textura(de: imagem) }
  }

  /** `fazer` corre fora da thread principal; só entra se entretanto não se pediu outra. */
  private func receberImagem(_ fazer: @escaping () -> MTLTexture?) {
    pedidoDaFoto += 1
    let pedido = pedidoDaFoto
    DispatchQueue.global(qos: .userInitiated).async {
      let textura = fazer()
      DispatchQueue.main.async { [weak self] in
        guard let self = self, pedido == self.pedidoDaFoto else { return }
        self.fotoServida = pedido
        if let textura = textura { self.receberFoto(textura) }
      }
    }
  }
  private var imagemAEspera: UIImage?

  /** Não há fotografia (sem rede, ou um erro): o pano desenrola liso, e a página não fica a meio. */
  func definirSemFoto(_ sem: Bool) {
    semFoto = sem
    guard sem, foto == nil, let pecas = pecas else { return }
    receberFoto(pecas.vazia)
  }
  private var semFoto = false

  // MARK: - As peças a chegar

  private func receber(_ novas: PecasDoPano?) {
    guard let novas = novas else {
      // Pode vir ainda dentro do `init`, antes de a vista saber avisar.
      DispatchQueue.main.async { [weak self] in self?.onFalhou() }
      return
    }
    pecas = novas
    tela.metal?.device = novas.aparelho
    if let imagem = imagemAEspera {
      imagemAEspera = nil
      definirFoto(imagem)
    } else if let imagens = capasAEspera {
      capasAEspera = nil
      definirCapas(imagens)
    } else if semFoto {
      definirSemFoto(true)
    }
    pedirDesenho()
  }

  private func receberFoto(_ textura: MTLTexture) {
    guard foto != nil else {
      foto = textura
      deSeda = deSedaPedida
      recorte = recortePedido
      desenrolarSePuder()
      pedirDesenho()
      return
    }
    // Outra fotografia: enrola, troca-se lá em cima, e desenrola com a nova.
    fotoSeguinte = textura
    switch fase {
    case .aEnrolar: break
    default: fase = .aEnrolar(0)
    }
    pedirDesenho()
  }

  private func desenrolarSePuder() {
    guard ativo, foto != nil, window != nil, case .enrolado = fase else { return }
    if fisica.calmo || jaAberto {
      porDesenrolar = 0
      adivinha = 1
      fase = .aberto
      fisica.pousar(em: rolado())
    } else {
      fase = .aDesenrolar(0)
    }
  }

  // MARK: - O scroll

  func ligarAoScroll() {
    let novo = grupo?.scroll
    guard novo !== scrollLigado else { return }
    observador?.invalidate()
    observador = nil
    if let velho = toque { velho.view?.removeGestureRecognizer(velho) }
    toque = nil
    scrollLigado = novo
    guard let scroll = novo else { return }
    observador = scroll.observe(\.contentOffset, options: [.new]) { [weak self] _, _ in
      MainActor.assumeIsolated { if let self = self { self.rolou() } }
    }
    let toque = ToqueNoPano(target: nil, action: nil)
    toque.cancelsTouchesInView = false
    toque.delaysTouchesBegan = false
    toque.delaysTouchesEnded = false
    toque.aoTocar = { [weak self] t in self?.tocou(t) }
    scroll.addGestureRecognizer(toque)
    self.toque = toque
    pedirDesenho()
  }

  private func rolou() {
    guard window != nil else { return }
    houveScroll = true
    pedirDesenho()
  }

  private func tocou(_ t: ToqueNoPano) {
    let k = escala
    guard ativo, k > 0 else { return }
    let p = t.location(in: self)
    let x = Double(p.x) / k
    let y = Double(p.y) / k
    let pose = fisica.pose(fim: medidas.fim / k)
    // O dedo carrega no tecido, e não na página: o ponto é o do tecido estendido.
    guard y > 0, y < pose.dobra + pose.raio else { return }
    fisica.gota(x: x, y: y, forca: 15)
    pedirDesenho()
  }

  /** O ecrã a dividir pelo da maquete (440 pontos de largura). */
  private var escala: Double { Double(bounds.width) / FisicaDoPano.largura }

  private var ultimoOffset: Double = 0

  private func rolado() -> Double {
    let k = escala
    guard k > 0 else { return porDesenrolar }
    // A lista que se troca por outra (a edição de uma playlist) sai do ecrã: até chegar a nova, vale onde estava.
    if let scroll = scrollLigado { ultimoOffset = Double(scroll.contentOffset.y) }
    return ultimoOffset / k + porDesenrolar - mola.valor
  }

  // MARK: - O relógio

  private func pedirDesenho() {
    porDesenhar = true
    parados = 0
    if window != nil && ativo { relogio.andar() }
    setNeedsLayout()
  }

  func fotograma(passou: Double, seguido: Bool) {
    guard ativo, window != nil else {
      relogio.descansar()
      return
    }
    // Um fotograma que se perdeu não faz o tecido saltar: anda mais devagar.
    let dt = min(0.034, max(0.001, passou))
    var vivo = avancar(dt)
    fisica.s = rolado()
    if fisica.passo(dt) { vivo = true }
    if seguido && vivo {
      fotogramas += 1
      if passou * 1000 > relogio.periodoMs * 1.5 { falhados += 1 }
      if fotogramas >= 900 { medir() }
    }
    if houveScroll {
      // O scroll já pediu este desenho (ou vai pedi-lo, neste mesmo fotograma).
      houveScroll = false
    } else if vivo || porDesenhar {
      setNeedsLayout()
    }
    parados = vivo ? 0 : parados + 1
    if parados > 3 { relogio.descansar() }
  }

  /** O que anda sozinho: desenrolar, trocar de fotografia, as cores a acender. Devolve se ainda anda. */
  private func avancar(_ dt: Double) -> Bool {
    var vivo = false
    switch fase {
    case .enrolado: break
    case .aberto: porDesenrolar = 0
    case .aDesenrolar(let t):
      vivo = true
      if let falta = TemposDoPano.porDesenrolar(t + dt) {
        porDesenrolar = falta
        fase = .aDesenrolar(t + dt)
      } else {
        porDesenrolar = 0
        fase = .aberto
      }
    case .aEnrolar(let t):
      vivo = true
      if let ja = TemposDoPano.aEnrolar(t + dt) {
        porDesenrolar = max(porDesenrolar, ja)
        fase = .aEnrolar(t + dt)
      } else if adivinha < 0.02 {
        porDesenrolar = TemposDoPano.enrolado
        if let nova = fotoSeguinte { foto = nova }
        deSeda = deSedaPedida
        fotoSeguinte = nil
        recorte = recortePedido
        fase = .aDesenrolar(0)
      } else {
        porDesenrolar = TemposDoPano.enrolado
      }
    }
    if fisica.calmo {
      if mola.valor != puxadoPedido { vivo = true }
      mola.pousar(em: puxadoPedido)
    } else if mola.passo(dt, ate: puxadoPedido) {
      vivo = true
    }
    var alvo = foto == nil ? 0.0 : 1.0
    if case .aEnrolar = fase { alvo = 0 }
    if abs(alvo - adivinha) > 0.004 {
      adivinha += (alvo - adivinha) * (1 - exp(-dt * 11))
      vivo = true
    } else {
      adivinha = alvo
    }
    if let pedidas = coresPedidas {
      let q = 1 - exp(-dt * 6)
      for i in 0..<9 where abs(pedidas[i] - cores[i]) > 0.002 {
        cores[i] += (pedidas[i] - cores[i]) * q
        vivo = true
      }
    }
    return vivo
  }

  // MARK: - Desenhar

  override func layoutSubviews() {
    super.layoutSubviews()
    guard bounds.width > 0, bounds.height > 0 else { return }
    if tela.frame != bounds { tela.frame = bounds }
    fisica.s = rolado()
    seguir()
    guard ativo || !jaSeViu else { return }
    desenhar()
  }

  /** A cara, o selo e o nome da barra, no mesmo fotograma do tecido. */
  private func seguir() {
    guard let grupo = grupo else { return }
    let k = escala
    var sitios = SitiosDoPano()
    sitios.caraX = medidas.caraX
    sitios.caraY = medidas.caraY
    sitios.caraLado = medidas.caraLado
    sitios.barraX = medidas.barraX
    sitios.barraY = medidas.barraY
    sitios.barraLado = medidas.barraLado
    sitios.escala = k
    sitios.percurso = FisicaDoPano.percurso(fim: medidas.fim / k) * k
    for seguidor in grupo.seguidores.allObjects { seguidor.seguir(fisica.s * k, sitios) }
  }

  private func texturas(_ pecas: PecasDoPano, _ largura: Int, _ altura: Int) -> (MTLTexture, MTLTexture)? {
    if let m = multipla, let p = profundidade, m.width == largura, m.height == altura { return (m, p) }
    func faz(_ formato: MTLPixelFormat) -> MTLTexture? {
      let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: formato, width: largura, height: altura, mipmapped: false)
      d.textureType = .type2DMultisample
      d.sampleCount = PecasDoPano.amostras
      d.usage = .renderTarget
      #if targetEnvironment(simulator)
      d.storageMode = .private
      #else
      // Só existem enquanto se desenha: não ocupam memória.
      d.storageMode = .memoryless
      #endif
      return pecas.aparelho.makeTexture(descriptor: d)
    }
    multipla = faz(.bgra8Unorm)
    profundidade = faz(.depth32Float)
    guard let m = multipla, let p = profundidade else { return nil }
    return (m, p)
  }

  private func desenhar() {
    // O Edit profile abre com o tecido no sítio: até haver fotografia não mostra o rolo.
    if jaAberto && foto == nil { return }
    guard let pecas = pecas, let metal = tela.metal, window != nil,
          UIApplication.shared.applicationState != .background else { return }
    let degrau = Self.niveis[nivel]
    let pontos = min(degrau.escala, UIScreen.main.scale)
    let tamanho = CGSize(width: (bounds.width * pontos).rounded(), height: (bounds.height * pontos).rounded())
    if metal.drawableSize != tamanho {
      metal.contentsScale = pontos
      metal.drawableSize = tamanho
    }
    guard let (multipla, profundidade) = texturas(pecas, Int(tamanho.width), Int(tamanho.height)),
          let quadro = metal.nextDrawable(), let ordem = pecas.fila.makeCommandBuffer() else { return }
    porDesenhar = false

    let passe = MTLRenderPassDescriptor()
    passe.colorAttachments[0].texture = multipla
    passe.colorAttachments[0].resolveTexture = quadro.texture
    passe.colorAttachments[0].loadAction = .clear
    passe.colorAttachments[0].storeAction = .multisampleResolve
    passe.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
    passe.depthAttachment.texture = profundidade
    passe.depthAttachment.loadAction = .clear
    passe.depthAttachment.storeAction = .dontCare
    passe.depthAttachment.clearDepth = 1
    guard let lapis = ordem.makeRenderCommandEncoder(descriptor: passe) else { return }

    let valores = valoresDoPano(fios: degrau.fios)
    let bytes = valores.count * MemoryLayout<Float>.stride
    lapis.setVertexBytes(valores, length: bytes, index: 1)
    lapis.setFragmentBytes(valores, length: bytes, index: 1)

    lapis.setRenderPipelineState(pecas.chao)
    lapis.setDepthStencilState(pecas.semProfundidade)
    lapis.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)

    lapis.setRenderPipelineState(pecas.pano)
    lapis.setDepthStencilState(pecas.comProfundidade)
    lapis.setFrontFacing(.counterClockwise)
    lapis.setCullMode(.none)
    lapis.setVertexBuffer(pecas.malha, offset: 0, index: 0)
    lapis.setFragmentTexture(foto ?? pecas.vazia, index: 0)
    lapis.setFragmentSamplerState(pecas.amostrador, index: 0)
    lapis.drawIndexedPrimitives(type: .triangle, indexCount: pecas.quantosIndices, indexType: .uint16, indexBuffer: pecas.indices, indexBufferOffset: 0)
    lapis.endEncoding()

    ordem.addCompletedHandler { [weak self] feita in
      let ms = (feita.gpuEndTime - feita.gpuStartTime) * 1000
      DispatchQueue.main.async { self?.custou(ms) }
    }
    ordem.commit()
    ordem.waitUntilScheduled()
    quadro.present()

    if !jaSeViu {
      jaSeViu = true
      UIView.animate(withDuration: 0.22) { self.tela.alpha = 1 }
    }
  }

  /** Há uma imagem, e não o ponto cinzento de quem ficou sem ela. */
  private var temFotografia: Bool {
    guard let foto = foto else { return false }
    return foto !== pecas?.vazia
  }

  /** Os 52 números do shader, pela ordem do `U` (ShaderDoPano.swift). */
  private func valoresDoPano(fios: Float) -> [Float] {
    let k = escala
    let p = fisica.pose(fim: medidas.fim / k)
    let razao = foto.map { Double($0.width) * recorte[2] / (Double(max(1, $0.height)) * recorte[3]) } ?? 1.5
    var v: [Double] = [
      p.dobra, p.raio, p.angulo, p.levantado,
      p.onda, fisica.tempo, p.comprimento, p.mole,
      fisica.fase, p.alturaDaFoto, FisicaDoPano.largura, Double(bounds.height) / k,
      p.veu, p.sombra, razao, Double(fios),
      adivinha, deSeda ? 1 : 0, temFotografia ? 1 : 0, viva ? 1 : 0,
    ]
    for g in fisica.gotas { v.append(contentsOf: [g.x, g.y, FisicaDoPano.forca(g), g.idade]) }
    for i in 0..<3 { v.append(contentsOf: [cores[i * 3], cores[i * 3 + 1], cores[i * 3 + 2], 0]) }
    let maior = max(0.001, max(cores[0], cores[1], cores[2]))
    v.append(contentsOf: [cores[0] / maior, cores[1] / maior, cores[2] / maior, 0])
    v.append(contentsOf: recorte)
    return v.map { Float($0) }
  }

  // MARK: - A conta dos fotogramas

  private func custou(_ ms: Double) {
    guard ms > 0, ms < 200 else { return }
    somaDosMs += ms
    contadosMs += 1
    janelaDeMs.append(ms)
    guard janelaDeMs.count >= 24 else { return }
    let media = janelaDeMs.reduce(0, +) / Double(janelaDeMs.count)
    janelaDeMs.removeAll(keepingCapacity: true)
    // Metade de um fotograma a 60: acima disto já não há folga para o resto do ecrã.
    if media > 8, nivel < Self.niveis.count - 1 {
      nivel += 1
    }
  }

  private func medir() {
    guard fotogramas >= 60 else { return }
    onMedida([
      "fotogramas": fotogramas,
      "falhados": falhados,
      "hz": Int((1000 / relogio.periodoMs).rounded()),
      "gpuMs": contadosMs > 0 ? (somaDosMs / Double(contadosMs) * 100).rounded() / 100 : 0,
      "escala": Double(Self.niveis[nivel].escala),
    ])
    fotogramas = 0
    falhados = 0
    somaDosMs = 0
    contadosMs = 0
  }

  // MARK: - Entrar e sair

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil {
      medir()
      relogio.acabar()
    } else {
      desenrolarSePuder()
      pedirDesenho()
    }
  }

  @objc private func voltou() { pedirDesenho() }

  @objc private func mudouOMovimento() {
    fisica.calmo = UIAccessibility.isReduceMotionEnabled
    pedirDesenho()
  }
}

/**
 * Uma peça que segue o pano. `cara` desce com a página e pára na barra, pequena; `selo` apaga-se a
 * caminho; `nome` acende-se na barra; `conteudo` é o que rola por baixo: diz qual é o scroll, e entra
 * a subir quando o perfil abre já à vista.
 *
 * O React Native é dono do `transform` e da caixa desta vista, e repõe-nos quando quer. Por isso mexe-se
 * no `sublayerTransform`, que ele não usa.
 */
final class DuotonePanoSeguidorView: ExpoView {
  private var grupo: GrupoDoPano?
  private var papel = ""
  private var entrou = false

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = false
  }

  func definirGrupo(_ nome: String) {
    let novo = GrupoDoPano.de(nome)
    guard novo !== grupo else { return }
    grupo?.seguidores.remove(self)
    grupo = novo
    novo.seguidores.add(self)
    procurarScroll()
    novo.pano?.setNeedsLayout()
  }

  func definirPapel(_ novo: String) {
    papel = novo
    if novo == "nome" { layer.opacity = 0 }
    procurarScroll()
    grupo?.pano?.setNeedsLayout()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    guard window != nil else { return }
    procurarScroll()
    // Só a abrir já à vista: se a página estava montada atrás de outra, apagá-la para a acender era um salto.
    if !entrou {
      if grupo?.pano?.ativo == true { entrar() }
      entrou = true
    }
    grupo?.pano?.setNeedsLayout()
  }

  private func procurarScroll() {
    guard papel == "conteudo", window != nil, let grupo = grupo else { return }
    var acima = superview
    while let v = acima, !(v is UIScrollView) { acima = v.superview }
    if let scroll = acima as? UIScrollView { grupo.scroll = scroll }
  }

  /** O conteúdo sobe e acende-se com o tecido a desenrolar. No Core Animation: não depende da app. */
  private func entrar() {
    guard papel == "conteudo", !UIAccessibility.isReduceMotionEnabled else { return }
    layer.allowsGroupOpacity = false
    let opacidade = CABasicAnimation(keyPath: "opacity")
    opacidade.fromValue = 0
    opacidade.toValue = 1
    let subir = CABasicAnimation(keyPath: "transform.translation.y")
    subir.fromValue = 26
    subir.toValue = 0
    let junto = CAAnimationGroup()
    junto.animations = [opacidade, subir]
    junto.duration = 0.75
    junto.beginTime = layer.convertTime(CACurrentMediaTime(), from: nil) + 0.12
    junto.fillMode = .backwards
    junto.timingFunction = CAMediaTimingFunction(controlPoints: 0.16, 1, 0.3, 1)
    junto.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: 120, preferred: 120)
    layer.add(junto, forKey: "duotone.pano.entrar")
  }

  func seguir(_ s: Double, _ sitios: SitiosDoPano) {
    switch papel {
    case "cara":
      let c = sitios.cara(s)
      let meio = CGPoint(x: bounds.midX, y: bounds.midY)
      // A escala é à volta do canto; o `sublayerTransform` roda à volta do meio.
      let x = CGFloat(c.x) - meio.x * CGFloat(1 - c.escala)
      let y = CGFloat(c.y) - meio.y * CGFloat(1 - c.escala)
      layer.sublayerTransform = CATransform3DScale(CATransform3DMakeTranslation(x, y, 0), CGFloat(c.escala), CGFloat(c.escala), 1)
    case "selo":
      layer.opacity = Float(sitios.selo(s))
    case "nome":
      let n = sitios.nome(s)
      layer.opacity = Float(n.opacidade)
      layer.sublayerTransform = CATransform3DMakeTranslation(0, CGFloat(n.y), 0)
    default:
      break
    }
  }
}
