import ExpoModulesCore
import Metal
import QuartzCore
import UIKit
import UIKit.UIGestureRecognizerSubclass

/**
 * O dedo na capa, sem o tirar a ninguém: a letra continua a rolar e os dois toques a gostar. Só vê; quem
 * decide o que o dedo faz é a vista.
 */
final class ToqueNoAcrilico: UIGestureRecognizer {
  enum Momento { case comecou, mexeu, acabou, cancelou }
  var aoMudar: ((Momento, UITouch) -> Void)?
  private var dedo: UITouch?

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    super.touchesBegan(touches, with: event)
    guard dedo == nil, let t = touches.first else { return }
    dedo = t
    aoMudar?(.comecou, t)
  }
  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
    super.touchesMoved(touches, with: event)
    guard let t = dedo, touches.contains(t) else { return }
    aoMudar?(.mexeu, t)
  }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    super.touchesEnded(touches, with: event)
    largar(touches, .acabou)
  }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    super.touchesCancelled(touches, with: event)
    largar(touches, .cancelou)
  }
  private func largar(_ touches: Set<UITouch>, _ momento: Momento) {
    guard let t = dedo, touches.contains(t) else { return }
    dedo = nil
    aoMudar?(momento, t)
    state = .failed
  }
  override func reset() {
    super.reset()
    if let t = dedo {
      dedo = nil
      aoMudar?(.cancelou, t)
    }
  }
  override func canPrevent(_ outro: UIGestureRecognizer) -> Bool { false }
  override func canBePrevented(by outro: UIGestureRecognizer) -> Bool { false }
}

/**
 * A capa em acrílico com a seda no verso (30/12, o João, com `docs/capa-3d-nova-maquete.html`: "Avança
 * com o acrílico e a seda como opção", e "não quero que nada disto aumente muito os consumos").
 *
 * **Parada não desenha nada.** O relógio só anda com um dedo, uma volta, outra música ou o aviso a
 * acender-se, e dorme quando a física assenta (`Puro/FisicaDoAcrilico.swift`).
 *
 * **A 120 enquanto alguém lhe mexe** (31/12, o João: "no iOS nota-se ainda mais a falta de fluidez").
 * Estava presa a 60 com tudo à volta a deslizar a 120. Fica nas 60 na cauda de um gesto, com o
 * iPhone quente ou a poupar bateria, e num que falhe imagens.
 * A capa a flutuar não passa por aqui: é o sistema que move a imagem já desenhada (`CapaAcrilico.tsx`).
 *
 * Nada espera na thread principal: ela só faz as contas da mola. As imagens vão para a placa e
 * desenham-se em filas à parte, uma de cada vez e sempre a mais nova.
 *
 * O bloco nasce à volta da capa lisa, que é do React Native e é a que voa do mini (`CapaAcrilico.tsx`).
 */
final class DuotoneAcrilicoView: ExpoView, DonoDoRelogio {
  /** Este iPhone não consegue: o JavaScript volta à capa 3D de sempre. */
  let onFalhou = EventDispatcher()
  /** A capa lisa já se vê desenhada aqui: a do React Native pode sair, e o bloco nascer. */
  let onPronto = EventDispatcher()
  /** O dedo virou a capa. */
  let onVirou = EventDispatcher()
  /** Onde está pousada: 0 a capa, 1 o verso, -1 a meio de uma volta. */
  let onPousou = EventDispatcher()
  /** O que o desenho custou, quando assenta. */
  let onMedida = EventDispatcher()

  // O que o JavaScript pede. Vale a partir do `acertar`, com as opções todas de uma vez.
  var aberto = false
  var ativo = false
  var nascido = false
  var letra = false
  var semLetra = false
  var aviso = ""
  var chave = ""
  var sentido: Double = 1
  var foto: UIImage?
  /** As capas da seguinte e da anterior: vão para a placa com tudo parado. */
  var vizinhas: [UIImage] = []
  var coresPedidas: [Double]?

  private struct Medida {
    var imagens = 0
    var falhadas = 0
    var somaMs = 0.0
    var maiorMs = 0.0
    var tempo = 0.0
    var trocaMs = -1.0
  }

  private struct Arrasto {
    enum Eixo { case lado, pano, nenhum }
    let inicio: CGPoint
    let face: [Double]
    var eixo: Eixo?
    var rasto: [(t: TimeInterval, x: CGFloat)]
  }

  private let tela = TelaDoPano()
  private lazy var relogio = RelogioDoPano(dono: self)
  private let filaDoDesenho = DispatchQueue(label: "duotone.acrilico", qos: .userInteractive)
  private let filaDasVizinhas = DispatchQueue(label: "duotone.acrilico.vizinhas", qos: .utility)
  private weak var ondeSeToca: UIView?
  private var toque: ToqueNoAcrilico?

  private var pecas: PecasDoAcrilico?
  private var pedidas = false
  private var capa: MTLTexture?
  private var nova: MTLTexture?
  private var letras: MTLTexture?
  private var avisoFeito = ""
  private var multipla: MTLTexture?
  private var profundidade: MTLTexture?

  private var fisica = FisicaDoAcrilico()
  private var cores: [Double] = [0.7, 0.72, 0.76, 0.06, 0.065, 0.075, 0.5, 0.5, 0.54, 0.93, 0.94, 0.96]
  private var comCores = false
  private var abertoAntes = false
  private var letraAntes = false
  private var letraPorAplicar: Bool?
  private var chaveDaLetra = ""
  /** De que música são a imagem pedida e a que está à vista. */
  private var chavePedida = ""
  private var chaveAVista = ""
  private var fotoPedida: UIImage?
  private var pedido = 0
  /** As capas que já estão na placa: a de agora e as vizinhas. Um skip só troca de textura. */
  private var prontas: [(foto: UIImage, textura: MTLTexture)] = []
  private var aPreparar: [UIImage] = []
  private var chaveEm: CFTimeInterval = 0
  private var arrasto: Arrasto?
  private var pousada = 0
  private var avisouPronto = false

  private var desenho: DesenhoDoAcrilico?
  private var aDesenhar = false
  private var falhasSeguidas = 0
  private var pesados = 0
  private var leve = false
  /** Este iPhone não dá conta das 120: fica nas 60 até a app fechar. */
  private var lento = false
  private var quente = false
  /** O último gesto, skip ou aviso: passada a `cauda`, o que resta mexer mal se vê. */
  private var mexeuEm: CFTimeInterval = 0
  private static let cauda: CFTimeInterval = 1.2
  private var medida = Medida()
  private var espera: DispatchWorkItem?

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
      // Três: com duas, a 120, a fila ficava à espera de o ecrã largar uma delas.
      metal.maximumDrawableCount = 3
    }
    addSubview(tela)
    NotificationCenter.default.addObserver(self, selector: #selector(voltou), name: UIApplication.willEnterForegroundNotification, object: nil)
  }

  // MARK: - O que o JavaScript pede

  func acertar() {
    fisica.reduzido = UIAccessibility.isReduceMotionEnabled
    if !aberto {
      if abertoAntes { fechar() }
      abertoAntes = false
      return
    }
    let agora = CACurrentMediaTime()
    if !abertoAntes {
      abertoAntes = true
      letraAntes = false
      pedirPecas()
    }
    if chaveDaLetra != chave || fisica.semLetra != semLetra {
      fisica.mudarLetra(semLetra: semLetra, nova: chaveDaLetra != chave, agora: agora)
      if chaveDaLetra != chave { letraPorAplicar = letra }
      chaveDaLetra = chave
    }
    if letra != letraAntes {
      letraAntes = letra
      letraPorAplicar = letra
    }
    fisica.nasceAlvo = nascido ? 1 : 0
    if let pedidas = coresPedidas, pedidas.count == 12, !comCores {
      cores = pedidas
      comCores = true
    }
    pedirCapa()
    prepararVizinhas()
    pedirLetras()
    acordar()
  }

  /** Fechado o leitor: larga as imagens e volta ao princípio, pronta para a abertura seguinte. */
  private func fechar() {
    relogio.descansar()
    espera?.cancel()
    pedido += 1
    fisica = FisicaDoAcrilico()
    fisica.reduzido = UIAccessibility.isReduceMotionEnabled
    capa = nil
    nova = nil
    multipla = nil
    profundidade = nil
    fotoPedida = nil
    prontas = []
    chavePedida = ""
    chaveAVista = ""
    chaveDaLetra = ""
    letraPorAplicar = nil
    arrasto = nil
    pousada = 0
    avisouPronto = false
    comCores = false
    desenho = nil
    tela.alpha = 0
  }

  private func pedirPecas() {
    guard pecas == nil, !pedidas else { return }
    pedidas = true
    MotorDoAcrilico.partilhado.pedir { [weak self] pecas in
      guard let self = self else { return }
      guard let pecas = pecas else {
        self.onFalhou()
        return
      }
      self.pecas = pecas
      self.tela.metal?.device = pecas.aparelho
      self.pedirCapa()
      self.prepararVizinhas()
      self.pedirLetras()
    }
  }

  private func pedirCapa() {
    guard aberto, let pecas = pecas, let foto = foto, foto !== fotoPedida || chave != chavePedida else { return }
    fotoPedida = foto
    chavePedida = chave
    pedido += 1
    let este = pedido
    let dela = chave
    let lado = sentido
    chaveEm = CACurrentMediaTime()
    if let pronta = prontas.first(where: { $0.foto === foto }) {
      chegou(pronta.textura, este, dela, lado)
      return
    }
    DispatchQueue.global(qos: .userInitiated).async { [weak self] in
      let feita = pecas.textura(de: [foto])
      DispatchQueue.main.async {
        self?.guardar(foto, feita)
        self?.chegou(feita, este, dela, lado)
      }
    }
  }

  /** As vizinhas vão para a placa uma a uma, sem pressa: só contam para o skip a seguir. */
  private func prepararVizinhas() {
    guard aberto, avisouPronto, let pecas = pecas else { return }
    prontas.removeAll { p in p.foto !== foto && !vizinhas.contains { $0 === p.foto } }
    for vizinha in vizinhas where !prontas.contains(where: { $0.foto === vizinha }) && !aPreparar.contains(where: { $0 === vizinha }) {
      aPreparar.append(vizinha)
      filaDasVizinhas.async { [weak self] in
        let feita = pecas.textura(de: [vizinha])
        DispatchQueue.main.async {
          guard let self = self else { return }
          self.aPreparar.removeAll { $0 === vizinha }
          self.guardar(vizinha, feita)
        }
      }
    }
  }

  private func guardar(_ imagem: UIImage, _ feita: MTLTexture?) {
    // Fechado entretanto, ou já nem é vizinha: não fica a ocupar memória.
    guard aberto, let feita = feita, imagem === foto || vizinhas.contains(where: { $0 === imagem }),
          !prontas.contains(where: { $0.foto === imagem }) else { return }
    prontas.append((imagem, feita))
  }

  private func chegou(_ feita: MTLTexture?, _ este: Int, _ dela: String, _ lado: Double) {
    guard este == pedido, aberto, let feita = feita else { return }
    if fisica.troca > 0 && dela == chaveAVista {
      // A mesma música com uma imagem melhor, a meio da troca: é a que vem a entrar.
      nova = feita
    } else {
      assentarANova()
      // Sem sentido (as Duas luas já mostraram a passagem), ou fora de vista, troca sem se ver.
      if capa != nil && dela != chaveAVista && lado != 0 && ativo && avisouPronto {
        nova = feita
        fisica.trocar(lado)
        medida.trocaMs = max(medida.trocaMs, (CACurrentMediaTime() - chaveEm) * 1000)
      } else {
        capa = feita
      }
    }
    chaveAVista = dela
    acordar()
  }

  private func assentarANova() {
    if fisica.troca > 0, let n = nova { capa = n }
    nova = nil
    fisica.troca = 0
  }

  private func pedirLetras() {
    guard aberto, semLetra, let pecas = pecas, !aviso.isEmpty, aviso != avisoFeito else { return }
    let texto = aviso
    avisoFeito = texto
    DispatchQueue.global(qos: .userInitiated).async { [weak self] in
      let feitas = pecas.letras(texto)
      DispatchQueue.main.async {
        guard let self = self, self.avisoFeito == texto else { return }
        self.letras = feitas
        self.acordar()
      }
    }
  }

  // MARK: - O relógio

  private var podeDesenhar: Bool {
    aberto && ativo && window != nil && pecas != nil && capa != nil && bounds.width > 0
      && UIApplication.shared.applicationState != .background
  }

  private func acordar() {
    guard podeDesenhar else { return }
    espera?.cancel()
    espera = nil
    let agora = CACurrentMediaTime()
    if agora - mexeuEm > 2 {
      let deste = ProcessInfo.processInfo
      quente = deste.isLowPowerModeEnabled || deste.thermalState == .serious || deste.thermalState == .critical
    }
    mexeuEm = agora
    relogio.sereno = lento || quente
    relogio.andar()
  }

  func fotograma(passou: Double, seguido: Bool) {
    guard podeDesenhar else {
      relogio.descansar()
      return
    }
    let agora = CACurrentMediaTime()
    let dt = min(0.05, max(0.001, passou))
    relogio.sereno = lento || quente || agora - mexeuEm > Self.cauda
    if seguido {
      medida.tempo += passou
      // O ecrã andou mais do que uma imagem desde a última volta, ou o desenho de antes ainda não acabou.
      if aDesenhar || passou * 1000 > relogio.periodoMs * 1.6 { falhou(agora) }
    }
    // Aberto já nas letras: primeiro nasce o bloco, e depois vira-se.
    if let para = letraPorAplicar, fisica.nasce >= 0.6 {
      letraPorAplicar = nil
      fisica.virarPara(para ? 1 : 0, agora: agora)
    }
    var assente = fisica.avancar(dt, agora: agora, comLetraPorCima: fisica.lado == 1 && !fisica.semLetra)
    if let pedidas = coresPedidas, pedidas.count == 12, pedidas != cores {
      let q = 1 - exp(-dt * 6)
      var falta = 0.0
      for i in 0..<12 {
        let d = pedidas[i] - cores[i]
        cores[i] += d * q
        falta = max(falta, abs(d))
      }
      if falta < 0.004 { cores = pedidas } else { assente = false }
    }
    if fisica.troca >= 1 { assentarANova() }
    desenhar()
    dizerOndePousou()
    guard assente else { return }
    // Assente: nada corre até ao dedo, a outra música ou ao aviso.
    relogio.descansar()
    dizerAMedida()
    guard let falta = fisica.acordarDaquiA(agora) else { return }
    let despertar = DispatchWorkItem { [weak self] in self?.acordar() }
    espera = despertar
    DispatchQueue.main.asyncAfter(deadline: .now() + falta + 0.02, execute: despertar)
  }

  /** Uma imagem que não houve. Muitas seguidas, e desce: primeiro para 60, e só depois os pontos. */
  private func falhou(_ agora: CFTimeInterval) {
    medida.falhadas += 1
    pesados += 2
    guard pesados >= 24 else { return }
    pesados = 0
    if !lento { lento = true } else if !leve && relogio.sereno { leve = true }
  }

  private func dizerAMedida() {
    guard medida.imagens >= 90, medida.tempo > 0 else { return }
    let duas = { (v: Double) in (v * 100).rounded() / 100 }
    onMedida([
      "imagens": medida.imagens, "falhadas": medida.falhadas,
      "hz": (Double(medida.imagens) / medida.tempo).rounded(),
      "gpuMs": duas(medida.somaMs / Double(medida.imagens)), "gpuMaiorMs": duas(medida.maiorMs),
      "escala": Double(leve ? 2 : 3), "lento": lento, "quente": quente, "trocaMs": medida.trocaMs.rounded()
    ])
    medida = Medida()
  }

  /** A letra acende-se quando a volta está mesmo a acabar, e apaga-se mal ela começa. */
  private func dizerOndePousou() {
    let longe = abs(fisica.vira - Double(fisica.lado) * .pi)
    let onde = fisica.aVirarPara == nil && longe < 0.1 && abs(fisica.viraV) < 1.2 ? fisica.lado : -1
    guard onde != pousada else { return }
    pousada = onde
    onPousou(["lado": onde])
  }

  // MARK: - O dedo

  /** O lado da capa, em pontos: a tela tem folga à volta. */
  private var ladoDaCapa: CGFloat { bounds.width / CGFloat(2 * Acrilico.meiaLargura) }

  private func naFace(_ p: CGPoint) -> [Double] {
    let lado = max(1, ladoDaCapa)
    return fisica.ondeNaFace(x: Double((p.x - bounds.midX) / lado), y: Double((p.y - bounds.midY) / lado), pivoNaFrente: true)
  }

  private func tocou(_ momento: ToqueNoAcrilico.Momento, _ dedo: UITouch) {
    let p = dedo.location(in: self)
    switch momento {
    case .comecou:
      guard podeDesenhar, fisica.nasce >= 0.99 else { return }
      let face = naFace(p)
      arrasto = Arrasto(inicio: p, face: face, eixo: nil, rasto: [(dedo.timestamp, p.x)])
      fisica.agarrar(face)
      // Com a letra à frente o bloco não cede: ela é do React Native e não ia com ele.
      if comLetra { fisica.endireitar() }
    case .mexeu:
      mexeu(p, dedo.timestamp)
      // A rolar a letra, o bloco está quieto: não se desenha por isso.
      if comLetra && arrasto?.eixo != .lado { return }
    case .acabou, .cancelou:
      largou(p, dedo.timestamp, cancelado: momento == .cancelou)
    }
    acordar()
  }

  private var comLetra: Bool { fisica.lado == 1 && !fisica.semLetra }

  private func mexeu(_ p: CGPoint, _ quando: TimeInterval) {
    guard var a = arrasto else { return }
    let dx = p.x - a.inicio.x
    let dy = p.y - a.inicio.y
    if a.eixo == nil {
      // A mesma regra do `acceptsCubeSwipe` (lib/lyricsCubeGesture.ts).
      if abs(dx) > 12 && abs(dx) > abs(dy) * 1.4 {
        a.eixo = .lado
      } else if hypot(dx, dy) > 8 && abs(dx) <= abs(dy) * 1.4 {
        a.eixo = comLetra ? .nenhum : .pano
      }
    }
    switch a.eixo {
    case .lado:
      a.rasto.append((quando, p.x))
      if a.rasto.count > 6 { a.rasto.removeFirst() }
      fisica.arrastarParaOLado(Double(dx / max(1, ladoDaCapa)))
    case .pano:
      fisica.puxar(de: a.face, ate: naFace(p))
    default:
      break
    }
    arrasto = a
  }

  private func largou(_ p: CGPoint, _ quando: TimeInterval, cancelado: Bool) {
    guard let a = arrasto else { return }
    arrasto = nil
    if a.eixo == .lado, let primeiro = a.rasto.first, let ultimo = a.rasto.last {
      let lado = Double(max(1, ladoDaCapa))
      // Um dedo que parou antes de largar não lança a capa.
      let parado = cancelado || quando - ultimo.t > 0.06
      let v = parado ? 0 : Double(ultimo.x - primeiro.x) / max(0.001, ultimo.t - primeiro.t) / lado
      let onde = fisica.largarAVolta(Double(p.x - a.inicio.x) / lado, velocidade: v, agora: CACurrentMediaTime())
      if (onde == 1) != letra { onVirou(["letra": onde == 1]) }
    } else {
      fisica.largar(puxou: a.eixo == .pano)
    }
    fisica.endireitar()
  }

  // MARK: - O desenho

  private func texturas(_ pecas: PecasDoAcrilico, _ largura: Int, _ altura: Int) -> (MTLTexture, MTLTexture)? {
    if let m = multipla, let p = profundidade, m.width == largura, m.height == altura { return (m, p) }
    func faz(_ formato: MTLPixelFormat) -> MTLTexture? {
      let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: formato, width: largura, height: altura, mipmapped: false)
      d.textureType = .type2DMultisample
      d.sampleCount = PecasDoAcrilico.amostras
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
    guard let pecas = pecas, let capa = capa, let metal = tela.metal else { return }
    let pontos = min(leve ? 2 : 3, UIScreen.main.scale)
    let largura = Int((bounds.width * pontos).rounded())
    let altura = Int((bounds.height * pontos).rounded())
    let tamanho = CGSize(width: largura, height: altura)
    if metal.drawableSize != tamanho {
      metal.contentsScale = pontos
      metal.drawableSize = tamanho
    }
    guard let (multipla, profundidade) = texturas(pecas, largura, altura) else { return }
    let pixeis = Double(ladoDaCapa * pontos)
    let valores = fisica.valores(
      pivoNaFrente: true, lod: Acrilico.detalhe(imagem: Double(capa.width), capa: pixeis),
      lodNova: Acrilico.detalhe(imagem: Double((nova ?? capa).width), capa: pixeis), cores: cores)
    desenho = DesenhoDoAcrilico(
      pecas: pecas, metal: metal, multipla: multipla, profundidade: profundidade,
      capa: capa, nova: nova ?? pecas.vazia, letras: letras ?? pecas.vazia, valores: valores, verso: fisica.versoAVista())
    despachar()
  }

  /** Um de cada vez, e sempre o mais novo: os do meio saltam-se. */
  private func despachar() {
    guard !aDesenhar, let este = desenho else { return }
    desenho = nil
    aDesenhar = true
    filaDoDesenho.async { [weak self] in
      este.fazer { [weak self] ms in
        DispatchQueue.main.async { self?.desenhou(ms) }
      }
    }
  }

  /** `nil`: não houve imagem livre. */
  private func desenhou(_ ms: Double?) {
    aDesenhar = false
    guard let ms = ms else {
      // Se era a última antes de dormir, ficava por desenhar.
      falhasSeguidas += 1
      if desenho == nil && falhasSeguidas < 5 {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { [weak self] in self?.acordar() }
      }
      despachar()
      return
    }
    falhasSeguidas = 0
    pesados = max(0, pesados - 1)
    medida.imagens += 1
    medida.somaMs += ms
    medida.maiorMs = max(medida.maiorMs, ms)
    if aberto && !avisouPronto {
      avisouPronto = true
      tela.alpha = 1
      onPronto(["chave": chaveAVista])
      prepararVizinhas()
    }
    despachar()
  }

  // MARK: - A vista

  override func layoutSubviews() {
    super.layoutSubviews()
    guard tela.frame != bounds else { return }
    tela.frame = bounds
    acordar()
  }

  /**
   * Os toques são os da caixa da capa, a avó desta vista (`CapaAcrilico.tsx`): a letra e os dois toques
   * vivem lá, ao lado. Só com ela já no ecrã, que antes disso a árvore pode não estar montada.
   */
  private func ouvirODedo() {
    let caixa = window == nil ? nil : superview?.superview
    guard caixa !== ondeSeToca || toque == nil else { return }
    if let toque = toque { ondeSeToca?.removeGestureRecognizer(toque) }
    toque = nil
    ondeSeToca = caixa
    guard let onde = caixa else { return }
    let novo = ToqueNoAcrilico(target: nil, action: nil)
    novo.cancelsTouchesInView = false
    novo.delaysTouchesBegan = false
    novo.delaysTouchesEnded = false
    novo.aoMudar = { [weak self] momento, dedo in self?.tocou(momento, dedo) }
    onde.addGestureRecognizer(novo)
    toque = novo
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    ouvirODedo()
    if window == nil {
      relogio.acabar()
      espera?.cancel()
    } else {
      acordar()
    }
  }

  @objc private func voltou() { acordar() }
}

/** Um desenho já com as contas feitas: corre fora da thread principal, e não toca na vista. */
private struct DesenhoDoAcrilico: @unchecked Sendable {
  let pecas: PecasDoAcrilico
  let metal: CAMetalLayer
  let multipla: MTLTexture
  let profundidade: MTLTexture
  let capa: MTLTexture
  let nova: MTLTexture
  let letras: MTLTexture
  let valores: [Float]
  let verso: Bool

  /** `feito` leva o que custou à placa gráfica, em ms, ou `nil` se não se desenhou. */
  func fazer(_ feito: @escaping @Sendable (Double?) -> Void) {
    autoreleasepool {
      guard let quadro = metal.nextDrawable(), quadro.texture.width == multipla.width, quadro.texture.height == multipla.height,
            let ordem = pecas.fila.makeCommandBuffer() else {
        feito(nil)
        return
      }
      let bytes = valores.count * MemoryLayout<Float>.stride
      // O relevo da seda, uma vez por imagem, e só com o verso à vista.
      if verso {
        let passe = MTLRenderPassDescriptor()
        passe.colorAttachments[0].texture = pecas.alturas
        passe.colorAttachments[0].loadAction = .dontCare
        passe.colorAttachments[0].storeAction = .store
        if let lapis = ordem.makeRenderCommandEncoder(descriptor: passe) {
          lapis.setRenderPipelineState(pecas.relevo)
          lapis.setFragmentBytes(valores, length: bytes, index: 1)
          lapis.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
          lapis.endEncoding()
        }
      }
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
      lapis.setDepthStencilState(pecas.comProfundidade)
      lapis.setCullMode(.none)
      lapis.setVertexBytes(valores, length: bytes, index: 1)
      lapis.setFragmentBytes(valores, length: bytes, index: 1)
      lapis.setFragmentTexture(capa, index: 0)
      lapis.setFragmentTexture(nova, index: 1)
      lapis.setFragmentTexture(letras, index: 2)
      lapis.setFragmentTexture(pecas.alturas, index: 3)
      lapis.setFragmentSamplerState(pecas.amostrador, index: 0)
      if verso {
        lapis.setRenderPipelineState(pecas.seda)
        lapis.setVertexBuffer(pecas.malhaDaSeda, offset: 0, index: 0)
        lapis.setVertexTexture(pecas.alturas, index: 3)
        lapis.setVertexSamplerState(pecas.amostrador, index: 0)
        lapis.drawIndexedPrimitives(type: .triangle, indexCount: pecas.quantosDaSeda, indexType: .uint16, indexBuffer: pecas.indicesDaSeda, indexBufferOffset: 0)
      }
      lapis.setRenderPipelineState(pecas.bloco)
      lapis.setVertexBuffer(pecas.malhaDoBloco, offset: 0, index: 0)
      lapis.drawIndexedPrimitives(type: .triangle, indexCount: pecas.quantosDoBloco, indexType: .uint16, indexBuffer: pecas.indicesDoBloco, indexBufferOffset: 0)
      lapis.endEncoding()
      ordem.addCompletedHandler { feita in
        feito((feita.gpuEndTime - feita.gpuStartTime) * 1000)
      }
      ordem.present(quadro)
      ordem.commit()
    }
  }
}
