import ExpoModulesCore
import Metal
import QuartzCore
import UIKit
import UIKit.UIGestureRecognizerSubclass

/**
 * O cartão do Discover em pano (24/12, o João escolheu a C de `docs/discover-seda-maquete.html`). É o
 * tecido do perfil com a dobra por baixo do cartão: a frente é a capa, e o avesso sobe até à bainha com
 * as cores dela. Com a pré-escuta a soar, a capa passa ao videoclipe (`VideoDoCartao`).
 *
 * **Nunca prende o dedo**: quem anda com o cartão é o React Native, no driver nativo. Aqui só se lê onde
 * ele está no ecrã (`lugar`), para o tecido ondular e a seda do de trás subir, e o desenho vai numa fila
 * à parte, um de cada vez, como na `DuotoneSedaView`. Parado e sem vídeo, não desenha.
 */
final class DuotonePanoCartaoView: ExpoView, DonoDoRelogio {
  /** Este iPhone não consegue desenhar o pano: o cartão volta ao de antes. */
  let onFalhou = EventDispatcher()
  /** O videoclipe vai aparecer (`mexe`), ou afinal é uma imagem parada. */
  let onVideo = EventDispatcher()

  private let tela = TelaDoPano()
  private lazy var relogio = RelogioDoPano(dono: self)
  private var pecas: PecasDoPano?
  private var fisica = FisicaDoCartao()
  private var mola = MolaDoPano()
  private var bainha: Double?
  /** O meio do cartão no ecrã quando está à frente, e o que anda para sair, em pontos do ecrã. */
  var repouso: Double = 0
  var caminho: Double = 0
  private var ativo = false
  private var aMexer = false
  private var lugar: Double = 0
  private var subida: Double = 1

  private var cores: [Double] = [0.62, 0.62, 0.65, 0.2, 0.2, 0.22, 0.45, 0.45, 0.48]
  private var coresPedidas: [Double]?
  private var capa: MTLTexture?
  private var capaNova: MTLTexture?
  /** Quanto se vê da capa nova por cima da de antes (a grande a chegar). */
  private var troca: Double = 0
  private var pedidoDaFoto = 0
  private var imagemAEspera: UIImage?
  private var corte: Double = 0
  private var cortePedido: Double = 0

  var videoPedido = PedidoDeVideo()
  private var video: VideoDoCartao?
  /** O último que se tentou: um vídeo parado não se volta a abrir. */
  private var videoTentado: PedidoDeVideo?
  private var imagemDoVideo: FotogramaDoVideo?
  private var corteDoVideo: Double = 0
  private var luzDaCapa: LuzDaCapa?
  private var aVerVideo = false
  /** Quanto se vê do vídeo por cima da capa. */
  private var veu: Double = 0
  private var avisado = false

  private var impresso: MTLTexture?
  private var porImprimir = true
  private var multipla: MTLTexture?
  private var profundidade: MTLTexture?
  private let fila = DispatchQueue(label: "duotone.pano.cartao", qos: .userInteractive)
  private var aDesenhar = false
  private var porDesenhar = true
  private var jaSeViu = false
  private var parados = 0
  private var dedo: DedoNoCartao?

  private static let niveis: [(escala: CGFloat, fios: Float)] = [(3, 4), (2.5, 3), (2, 3), (1.5, 2)]
  private var nivel = 0
  private var pesados = 0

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
      // Há três cartões montados: duas imagens cada um chegam, e um tecido pode esperar uma.
      metal.maximumDrawableCount = 2
    }
    addSubview(tela)
    fisica.calmo = UIAccessibility.isReduceMotionEnabled
    NotificationCenter.default.addObserver(self, selector: #selector(voltou), name: UIApplication.willEnterForegroundNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(mudouOMovimento), name: UIAccessibility.reduceMotionStatusDidChangeNotification, object: nil)
    MotorDoPano.partilhado.pedir { [weak self] pecas in self?.receber(pecas) }
  }

  // MARK: - O que o JavaScript dá

  func definirCores(_ novas: [Double]?) {
    guard let novas = novas, novas.count == 9 else { return }
    if !jaSeViu { cores = novas }
    coresPedidas = novas
    acordar()
  }

  func definirFoto(_ imagem: UIImage?) {
    guard let imagem = imagem else { return }
    pedidoDaFoto += 1
    guard let pecas = pecas else {
      imagemAEspera = imagem
      return
    }
    let pedido = pedidoDaFoto
    DispatchQueue.global(qos: .userInitiated).async {
      let textura = pecas.textura(de: imagem)
      let luz = LuzDaCapa(imagem)
      DispatchQueue.main.async { [weak self] in
        guard let self = self, pedido == self.pedidoDaFoto, let textura = textura else { return }
        self.luzDaCapa = luz
        self.video?.capa = luz
        self.receberFoto(textura)
      }
    }
  }

  private func receberFoto(_ textura: MTLTexture) {
    if capa == nil {
      capa = textura
    } else {
      // A meio de outra troca, a que se via passa a ser a de baixo.
      if let nova = capaNova { capa = nova }
      capaNova = textura
      troca = 0
    }
    porImprimir = true
    acordar()
  }

  /** As barras pretas da miniatura de um vídeo. */
  func definirCorte(_ novo: Double) {
    cortePedido = novo
    video?.corteDaCapa = novo
    if !jaSeViu { corte = novo }
    porImprimir = true
    acordar()
  }

  /** Onde o avesso acaba, em pontos de um cartão de 440. A primeira é logo; as outras vão numa mola. */
  func definirBainha(_ nova: Double) {
    guard nova > 0, nova != bainha else { return }
    bainha = nova
    if !jaSeViu { mola.pousar(em: nova); porImprimir = true }
    acordar()
  }

  func definirAMexer(_ novo: Bool) {
    guard novo != aMexer else { return }
    aMexer = novo
    acordar()
  }

  func definirAtivo(_ novo: Bool) {
    guard novo != ativo else { return }
    ativo = novo
    if novo {
      fisica.chegar()
      acordar()
    } else {
      relogio.descansar()
      videoTentado = nil
      largarVideo()
      // Fora do Discover só fica o que está no ecrã: a folha (8 MB por cartão) volta a imprimir-se ao regressar.
      impresso = nil
      porImprimir = true
    }
  }

  /** Depois de todas as props: o vídeo prepara-se, começa, muda ou acaba. */
  func acertarVideo() {
    guard videoPedido.endereco != nil, ativo else {
      videoTentado = nil
      largarVideo()
      return
    }
    guard videoTentado != videoPedido, let pecas = pecas else { return }
    // Já preparado (25/12): o som começou, e só falta andar. Um que não serviu não se volta a abrir.
    if let tentado = videoTentado, tentado.mesmoVideo(videoPedido) {
      videoTentado = videoPedido
      if corteDoVideo != videoPedido.corte {
        corteDoVideo = videoPedido.corte
        porImprimir = true
      }
      video?.comecar(em: videoPedido.comecou)
      acordar()
      return
    }
    largarVideo()
    videoTentado = videoPedido
    avisado = false
    // Em poupança de energia e com "Reduzir movimento" também passa (24/12, o João): só o tecido é que fica quieto.
    guard UIAccessibility.isVideoAutoplayEnabled else {
      onVideo(["mexe": false, "porque": "autoplay is off in iOS"])
      return
    }
    video = VideoDoCartao(videoPedido, aparelho: pecas.aparelho)
    video?.capa = luzDaCapa
    video?.corteDaCapa = cortePedido
    corteDoVideo = videoPedido.corte
    acordar()
  }

  /** O último fotograma fica, para se apagar em vez de sumir. */
  private func largarVideo() {
    video?.parar()
    video = nil
    aVerVideo = false
    if veu > 0 { acordar() }
  }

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
    }
    // O pedido de vídeo pode ter chegado antes das peças.
    DispatchQueue.main.async { [weak self] in self?.acertarVideo() }
    acordar()
  }

  // MARK: - O relógio

  private func acordar() {
    porDesenhar = true
    parados = 0
    relogio.sereno = false
    if window != nil && ativo { relogio.andar() }
  }

  func fotograma(passou: Double, seguido: Bool) {
    guard ativo, window != nil else {
      relogio.descansar()
      return
    }
    let dt = min(0.034, max(0.001, passou))
    medirLugar()
    var vivo = fisica.passo(dt, lugar: lugar)
    if avancar(dt) { vivo = true }
    if aMexer { vivo = true }
    if vivo { porDesenhar = true }
    if let novo = video?.fotograma() {
      imagemDoVideo = novo
      if veu > 0 || aVerVideo { porImprimir = true; porDesenhar = true }
    }
    if porDesenhar { desenhar() }
    // Com um vídeo a andar o relógio anda, mas só se desenha quando chega um fotograma. Preparado e parado, descansa.
    // Sem capa não há o que desenhar: quem a trouxer acorda-o.
    // Com um dedo no ecrã, fica à espera dele: é ele que mexe os cartões, e isso não passa por aqui.
    parados = vivo || dedo?.embaixo == true || (porDesenhar && capa != nil) || video?.precisaDoRelogio == true ? 0 : parados + 1
    relogio.sereno = video != nil && !vivo && dedo?.embaixo != true
    if parados > 3 { relogio.descansar() }
  }

  /** Onde o cartão está, pelo que se vê: o driver nativo não passa por aqui. */
  private func medirLugar() {
    guard let janela = window, bounds.width > 0, caminho > 0 else { return }
    let a = convert(CGPoint.zero, to: janela)
    let b = convert(CGPoint(x: bounds.width, y: 0), to: janela)
    let meio = convert(CGPoint(x: bounds.midX, y: bounds.midY), to: janela)
    lugar = (repouso - Double(meio.y)) / caminho
    let nova = FisicaDoCartao.subida(escala: Double(hypot(b.x - a.x, b.y - a.y) / bounds.width))
    if abs(nova - subida) > 0.0005 {
      subida = nova
      porDesenhar = true
    }
  }

  private func avancar(_ dt: Double) -> Bool {
    var vivo = false
    if let bainha = bainha {
      if fisica.calmo {
        if mola.valor != bainha { vivo = true; porImprimir = true }
        mola.pousar(em: bainha)
      } else if mola.passo(dt, ate: bainha) {
        vivo = true
        porImprimir = true
      }
    }
    if let pedidas = coresPedidas {
      let q = 1 - exp(-dt * 6)
      for i in 0..<9 where abs(pedidas[i] - cores[i]) > 0.002 {
        cores[i] += (pedidas[i] - cores[i]) * q
        vivo = true
      }
    }
    if abs(cortePedido - corte) > 0.0005 {
      corte += (cortePedido - corte) * (1 - exp(-dt * 10))
      porImprimir = true
      vivo = true
    }
    if let nova = capaNova {
      troca = min(1, troca + dt / 0.22)
      porImprimir = true
      vivo = true
      if troca >= 1 {
        capa = nova
        capaNova = nil
        troca = 0
      }
    }
    if let video = video, !avisado, video.decidido {
      avisado = true
      let tarde = video.veredicto == .mexe && video.chegouTarde
      let mexe = video.veredicto == .mexe && !tarde
      if mexe {
        aVerVideo = true
        if subida < 0.6 {
          // Ainda é o cartão de trás: chega à frente já em vídeo.
          veu = 1
          porImprimir = true
          vivo = true
        } else {
          // O pano acusa a mudança, sem alarde.
          fisica.gota(x: 220, y: 230, forca: 9)
        }
      }
      onVideo(["mexe": mexe, "porque": tarde ? "too late" : video.porque])
      if !mexe { largarVideo() }
    }
    let alvo = aVerVideo && imagemDoVideo != nil ? 1.0 : 0.0
    if veu != alvo {
      veu = alvo > veu ? min(alvo, veu + dt / 0.7) : max(alvo, veu - dt / 0.45)
      if veu == 0 { imagemDoVideo = nil }
      porImprimir = true
      vivo = true
    }
    return vivo
  }

  // MARK: - Desenhar

  override func layoutSubviews() {
    super.layoutSubviews()
    guard bounds.width > 0, bounds.height > 0 else { return }
    if tela.frame != bounds {
      tela.frame = bounds
      acordar()
    }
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
      d.storageMode = .memoryless
      #endif
      return pecas.aparelho.makeTexture(descriptor: d)
    }
    multipla = faz(.bgra8Unorm)
    profundidade = faz(.depth32Float)
    guard let m = multipla, let p = profundidade else { return nil }
    return (m, p)
  }

  /** A capa e o vídeo juntam-se aqui, à largura do ecrã, com as versões pequenas que o avesso lê. */
  private func folhaImpressa(_ pecas: PecasDoPano) -> MTLTexture? {
    if let ja = impresso { return ja }
    let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: 1200, height: 1200, mipmapped: true)
    d.usage = [.renderTarget, .shaderRead]
    d.storageMode = .private
    impresso = pecas.aparelho.makeTexture(descriptor: d)
    return impresso
  }

  private func desenhar() {
    // Um de cada vez: quando este acabar, o próximo tique leva já o mais novo.
    guard !aDesenhar, let pecas = pecas, let metal = tela.metal, let capa = capa, bainha != nil,
          bounds.width > 0, bounds.height > 0, UIApplication.shared.applicationState != .background else { return }
    let degrau = Self.niveis[nivel]
    let pontos = min(degrau.escala, UIScreen.main.scale)
    let tamanho = CGSize(width: (bounds.width * pontos).rounded(), height: (bounds.height * pontos).rounded())
    if metal.drawableSize != tamanho {
      metal.contentsScale = pontos
      metal.drawableSize = tamanho
    }
    guard let (multipla, profundidade) = texturas(pecas, Int(tamanho.width), Int(tamanho.height)), let folha = folhaImpressa(pecas) else { return }
    let desenho = DesenhoDoCartao(
      pecas: pecas, metal: metal, multipla: multipla, profundidade: profundidade, folha: folha,
      impressao: porImprimir ? impressao(capa) : nil, valores: valoresDoCartao(fios: degrau.fios))
    aDesenhar = true
    porDesenhar = false
    let imprimia = porImprimir
    porImprimir = false
    fila.async { [weak self] in
      desenho.fazer { [weak self] ms in
        DispatchQueue.main.async { self?.desenhou(ms, imprimia) }
      }
    }
  }

  /** `nil`: não houve imagem livre, e fica por desenhar. */
  private func desenhou(_ ms: Double?, _ imprimia: Bool) {
    aDesenhar = false
    guard let ms = ms else {
      if imprimia { porImprimir = true }
      acordar()
      return
    }
    // Metade de um fotograma a 60: acima disto já não há folga para o resto do ecrã.
    pesados = ms > 8 ? pesados + 1 : max(0, pesados - 1)
    if pesados >= 12, nivel < Self.niveis.count - 1 {
      pesados = 0
      nivel += 1
    }
    if !jaSeViu {
      jaSeViu = true
      UIView.animate(withDuration: 0.22) { self.tela.alpha = 1 }
    }
  }

  private func aspeto(_ t: MTLTexture) -> Double { Double(t.width) / Double(max(1, t.height)) }

  private func impressao(_ capa: MTLTexture) -> ImpressaoDoCartao {
    // A ponta do avesso ondula: a imagem passa um pouco por baixo dela.
    let janela = (mola.valor + 20) / FisicaDoCartao.alturaDaFoto
    var numeros = recorteNoPano(aspeto: aspeto(capa), corte: corte, janela: janela)
    numeros += recorteNoPano(aspeto: aspeto(capaNova ?? capa), corte: corte, janela: janela)
    numeros += recorteNoPano(aspeto: imagemDoVideo?.aspeto ?? 1, corte: corteDoVideo, janela: janela)
    numeros += [lisoNoPano(troca), imagemDoVideo == nil ? 0 : lisoNoPano(veu), 0, 0]
    return ImpressaoDoCartao(um: capa, dois: capaNova ?? capa, video: imagemDoVideo, numeros: numeros.map { Float($0) })
  }

  /** Os 52 números do shader, pela ordem do `U` (ShaderDoPano.swift). `valoresDoCartao` em pano-referencia.ts. */
  private func valoresDoCartao(fios: Float) -> [Float] {
    let k = Double(bounds.width) / FisicaDoPano.largura
    let altura = Double(bounds.height) / k
    let t = FisicaDoCartao.tecido(altura: altura, bainha: mola.valor, subida: subida)
    var v: [Double] = [
      t.dobra, FisicaDoCartao.raio, FisicaDoCartao.angulo, 0.05 + abs(fisica.levantado) * 0.3,
      fisica.onda * 0.8, fisica.tempo, t.comprimento, 0.46,
      fisica.fase, FisicaDoCartao.alturaDaFoto, FisicaDoPano.largura, altura,
      0, 0, 1, Double(fios),
      1, 0, 1, 1,
    ]
    for g in fisica.gotas { v.append(contentsOf: [g.x, g.y, FisicaDoPano.forca(g), g.idade]) }
    // Mais escura do que a do perfil: o nome e os botões leem-se em cima dela.
    v.append(contentsOf: [cores[0], cores[1], cores[2], 0.58])
    v.append(contentsOf: [cores[3], cores[4], cores[5], limitarNoPano(lugar) * 0.5])
    // A ponta fica acima do sítio da sombra: o avesso encolhe um pouco e vem para a frente.
    v.append(contentsOf: [cores[6], cores[7], cores[8], (t.comprimento - t.dobra - Double.pi * FisicaDoCartao.raio) * 0.04 + 18])
    let maior = max(0.001, max(cores[0], cores[1], cores[2]))
    v.append(contentsOf: [cores[0] / maior, cores[1] / maior, cores[2] / maior, 0])
    v.append(contentsOf: [0.5, 0.5, 1, 1])
    return v.map { Float($0) }
  }

  // MARK: - O toque, entrar e sair

  private func tocou(_ t: DedoNoCartao) {
    guard ativo, bounds.width > 0 else { return }
    acordar()
    let k = Double(bounds.width) / FisicaDoPano.largura
    let p = t.location(in: self)
    // Só o da frente, e na capa.
    guard subida > 0.99, abs(lugar) < 0.01, bounds.contains(p), Double(p.y) / k < mola.valor else { return }
    fisica.gota(x: Double(p.x) / k, y: Double(p.y) / k, forca: 9)
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if let velho = dedo { velho.view?.removeGestureRecognizer(velho) }
    dedo = nil
    guard let janela = window else {
      relogio.acabar()
      videoTentado = nil
      largarVideo()
      return
    }
    let novo = DedoNoCartao(target: nil, action: nil)
    novo.aoTocar = { [weak self] t in self?.tocou(t) }
    janela.addGestureRecognizer(novo)
    dedo = novo
    fisica.chegar()
    acordar()
    // Quem saiu do ecrã largou o vídeo, e as props não mudaram: abre-se outra vez.
    acertarVideo()
  }

  @objc private func voltou() { acordar() }

  @objc private func mudouOMovimento() {
    fisica.calmo = UIAccessibility.isReduceMotionEnabled
    acordar()
  }
}

/** Sabe quando há um dedo no ecrã. Só olha: não reconhece nada, nem tira o toque a ninguém. */
private final class DedoNoCartao: UIGestureRecognizer, UIGestureRecognizerDelegate {
  var aoTocar: ((DedoNoCartao) -> Void)?
  private(set) var embaixo = false

  override init(target: Any?, action: Selector?) {
    super.init(target: target, action: action)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
    delegate = self
  }

  func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith outro: UIGestureRecognizer) -> Bool { true }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    super.touchesBegan(touches, with: event)
    guard !embaixo else { return }
    embaixo = true
    aoTocar?(self)
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    super.touchesEnded(touches, with: event)
    acabar()
  }

  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    super.touchesCancelled(touches, with: event)
    acabar()
  }

  override func reset() {
    super.reset()
    embaixo = false
  }

  private func acabar() {
    embaixo = false
    state = .failed
  }
}

/** O que se imprime no pano: as duas capas, o vídeo, os recortes e quanto se vê de cada um. */
private struct ImpressaoDoCartao: @unchecked Sendable {
  let um: MTLTexture
  let dois: MTLTexture
  let video: FotogramaDoVideo?
  let numeros: [Float]
}

/** Um desenho já com as contas feitas: corre fora da thread principal, e não toca na vista. */
private struct DesenhoDoCartao: @unchecked Sendable {
  let pecas: PecasDoPano
  let metal: CAMetalLayer
  let multipla: MTLTexture
  let profundidade: MTLTexture
  let folha: MTLTexture
  let impressao: ImpressaoDoCartao?
  let valores: [Float]

  /** `feito` leva o que custou à placa gráfica, em ms, ou `nil` se não se desenhou. */
  func fazer(_ feito: @escaping @Sendable (Double?) -> Void) {
    autoreleasepool {
      guard let quadro = metal.nextDrawable(), quadro.texture.width == multipla.width, quadro.texture.height == multipla.height,
            let ordem = pecas.fila.makeCommandBuffer() else {
        feito(nil)
        return
      }
      if let impressao = impressao { imprimir(impressao, ordem) }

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
      guard let lapis = ordem.makeRenderCommandEncoder(descriptor: passe) else {
        feito(nil)
        return
      }
      let bytes = valores.count * MemoryLayout<Float>.stride
      lapis.setVertexBytes(valores, length: bytes, index: 1)
      lapis.setFragmentBytes(valores, length: bytes, index: 1)
      lapis.setRenderPipelineState(pecas.pano)
      lapis.setDepthStencilState(pecas.comProfundidade)
      lapis.setFrontFacing(.counterClockwise)
      lapis.setCullMode(.none)
      lapis.setVertexBuffer(pecas.malha, offset: 0, index: 0)
      lapis.setFragmentTexture(folha, index: 0)
      lapis.setFragmentSamplerState(pecas.amostrador, index: 0)
      lapis.drawIndexedPrimitives(type: .triangle, indexCount: pecas.quantosIndices, indexType: .uint16, indexBuffer: pecas.indices, indexBufferOffset: 0)
      lapis.endEncoding()
      // O fotograma do vídeo tem de viver até a placa gráfica acabar.
      let segurar = impressao
      ordem.addCompletedHandler { feita in
        withExtendedLifetime(segurar) { feito((feita.gpuEndTime - feita.gpuStartTime) * 1000) }
      }
      ordem.present(quadro)
      ordem.commit()
    }
  }

  private func imprimir(_ impressao: ImpressaoDoCartao, _ ordem: MTLCommandBuffer) {
    let passe = MTLRenderPassDescriptor()
    passe.colorAttachments[0].texture = folha
    passe.colorAttachments[0].loadAction = .dontCare
    passe.colorAttachments[0].storeAction = .store
    guard let lapis = ordem.makeRenderCommandEncoder(descriptor: passe) else { return }
    lapis.setRenderPipelineState(pecas.mistura)
    lapis.setFragmentBytes(impressao.numeros, length: impressao.numeros.count * MemoryLayout<Float>.stride, index: 0)
    lapis.setFragmentTexture(impressao.um, index: 0)
    lapis.setFragmentTexture(impressao.dois, index: 1)
    lapis.setFragmentTexture(impressao.video?.textura ?? impressao.um, index: 2)
    lapis.setFragmentSamplerState(pecas.amostrador, index: 0)
    lapis.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
    lapis.endEncoding()
    if let copia = ordem.makeBlitCommandEncoder() {
      copia.generateMipmaps(for: folha)
      copia.endEncoding()
    }
  }
}
