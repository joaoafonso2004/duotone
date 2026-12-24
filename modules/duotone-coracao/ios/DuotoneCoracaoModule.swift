import ExpoModulesCore
import QuartzCore
import UIKit

/** O coração de guardar uma música: ver DuotoneCoracaoView e modules/duotone-coracao/index.ts. */
public class DuotoneCoracaoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DuotoneCoracao")

    View(DuotoneCoracaoView.self) {
      Prop("guardada") { (view: DuotoneCoracaoView, guardada: Bool) in
        view.guardada = guardada
      }
      Prop("pulso") { (view: DuotoneCoracaoView, pulso: Double) in
        view.pulso = pulso
      }
      Prop("cor") { (view: DuotoneCoracaoView, cor: UIColor?) in
        view.cor = cor ?? .white
      }
      Prop("corCheio") { (view: DuotoneCoracaoView, cor: UIColor?) in
        view.corCheio = cor ?? .white
      }
      Prop("parado") { (view: DuotoneCoracaoView, parado: Bool) in
        view.parado = parado
      }
      // A cor, o estado e o pulso chegam juntos: aplicam-se de uma vez.
      OnViewDidUpdateProps { (view: DuotoneCoracaoView) in
        view.aplicar()
      }
    }
  }
}

/**
 * O coração das Liked Songs (24/12, o João, com uma gravação do leitor: "o coração fica
 * desfocado"; `docs/coracao-do-leitor-maquete.html`, a corrigida, com faíscas).
 *
 * O de antes era uma letra do Ionicons dentro de vistas a escalar e a dissolver, e o iOS
 * mostrava-a a um terço da resolução enquanto durava a animação. Uma `CAShapeLayer` é
 * desenhada já no tamanho em que se vê, e a animação inteira corre no servidor de desenho:
 * uma app ocupada (a guardar, a trocar de música) não a faz parar.
 *
 * Pôr: o coração cede e passa um pouco do tamanho, e o cheio cresce do centro, sempre opaco
 * (nunca cinzento). Tirar: o cheio encolhe até ao centro.
 */
final class DuotoneCoracaoView: ExpoView {
  var guardada = false
  var pulso: Double = 0
  var cor: UIColor = .white
  var corCheio: UIColor = .white
  var parado = false

  private let corpo = CALayer()
  private let fio = CAShapeLayer()
  private let cheio = CAShapeLayer()
  private let faiscas: [CALayer] = (0..<6).map { _ in CALayer() }

  private var jaAplicou = false
  private var mostrava = false
  private var pulsoVisto: Double = 0

  /** Os do Ionicons (`heart` e `heart-outline`), num quadrado de 512. */
  private static let formaDoCheio = forma(de: CGPoint(x: 256, y: 448), curvas: [
    [249.58, 447.99, 243.31, 446.05, 238, 442.43],
    [159.41, 389.08, 125.38, 352.5, 106.61, 329.63],
    [66.61, 280.88, 47.46, 230.83, 48, 176.63],
    [48.63, 114.52, 98.46, 64, 159.08, 64],
    [203.16, 64, 233.69, 88.83, 251.47, 109.51],
    [253.86, 112.26, 258.14, 112.26, 260.53, 109.51],
    [278.31, 88.81, 308.84, 64, 352.92, 64],
    [413.54, 64, 463.37, 114.52, 464, 176.64],
    [464.54, 230.85, 445.37, 280.9, 405.39, 329.64],
    [386.62, 352.51, 352.59, 389.09, 274, 442.44],
    [268.69, 446.06, 262.42, 447.99, 256, 448],
  ])
  private static let formaDoFio = forma(de: CGPoint(x: 352.92, y: 80), curvas: [
    [288, 80, 256, 144, 256, 144],
    [256, 144, 224, 80, 159.08, 80],
    [106.32, 80, 64.54, 124.14, 64, 176.81],
    [62.9, 286.14, 150.73, 363.89, 247, 429.23],
    [252.43, 432.92, 259.57, 432.92, 265, 429.23],
    [361.26, 363.89, 449.09, 286.14, 448, 176.81],
    [447.46, 124.14, 405.68, 80, 352.92, 80],
  ])

  private static func forma(de inicio: CGPoint, curvas: [[CGFloat]]) -> CGPath {
    let p = CGMutablePath()
    p.move(to: inicio)
    for c in curvas {
      p.addCurve(to: CGPoint(x: c[4], y: c[5]), control1: CGPoint(x: c[0], y: c[1]), control2: CGPoint(x: c[2], y: c[3]))
    }
    p.closeSubpath()
    return p
  }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = false
    isUserInteractionEnabled = false
    fio.fillColor = nil
    fio.lineJoin = .round
    fio.lineCap = .round
    for f in faiscas {
      f.opacity = 0
      layer.addSublayer(f)
    }
    corpo.addSublayer(fio)
    corpo.addSublayer(cheio)
    layer.addSublayer(corpo)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    let lado = min(bounds.width, bounds.height)
    guard lado > 0 else { return }
    let centro = CGPoint(x: bounds.midX, y: bounds.midY)
    let caixa = CGRect(x: 0, y: 0, width: lado, height: lado)
    let k = lado / 512
    var escala = CGAffineTransform(scaleX: k, y: k)

    CATransaction.begin()
    CATransaction.setDisableActions(true)
    corpo.bounds = caixa
    corpo.position = centro
    for (camada, forma) in [(fio, Self.formaDoFio), (cheio, Self.formaDoCheio)] {
      camada.bounds = caixa
      camada.position = CGPoint(x: lado / 2, y: lado / 2)
      camada.path = forma.copy(using: &escala)
      camada.contentsScale = window?.screen.scale ?? UIScreen.main.scale
    }
    fio.lineWidth = 32 * k
    let pinta = max(3, lado * 0.16)
    for f in faiscas {
      f.bounds = CGRect(x: 0, y: 0, width: pinta, height: pinta)
      f.cornerRadius = pinta / 2
      f.position = centro
    }
    CATransaction.commit()
  }

  /** Chamado na thread principal, depois de todas as propriedades de um desenho do React. */
  func aplicar() {
    let mudou = guardada != mostrava
    let anima = jaAplicou && mudou && pulso != pulsoVisto && !parado && window != nil
    // De onde está, se um toque apanhar o anterior a meio.
    let escalaAgora = corpo.presentation()?.value(forKeyPath: "transform.scale") as? CGFloat ?? 1
    let cheioAgora = mostrava || cheio.animation(forKey: "cheio") != nil
      ? (cheio.presentation()?.value(forKeyPath: "transform.scale") as? CGFloat ?? 1) : 0
    jaAplicou = true
    pulsoVisto = pulso
    mostrava = guardada

    CATransaction.begin()
    CATransaction.setDisableActions(true)
    // O fio toma a cor do cheio: senão ficava uma linha da outra cor à volta dele.
    fio.strokeColor = (guardada ? corCheio : cor).cgColor
    cheio.fillColor = corCheio.cgColor
    cheio.opacity = guardada ? 1 : 0
    for f in faiscas { f.backgroundColor = corCheio.cgColor }
    if mudou {
      // Uma mudança sem toque (outra música, a resposta do servidor) não anima.
      corpo.removeAllAnimations()
      cheio.removeAllAnimations()
      for f in faiscas { f.removeAllAnimations() }
    }
    CATransaction.commit()
    guard anima else { return }

    if guardada {
      corpo.add(Self.passos([(0, escalaAgora), (0.06, 0.86), (0.215, 1.13), (0.4, 1)]), forKey: "corpo")
      let cresce = CABasicAnimation(keyPath: "transform.scale")
      cresce.fromValue = cheioAgora
      cresce.toValue = 1
      cresce.duration = 0.19
      cresce.timingFunction = CAMediaTimingFunction(controlPoints: 0.33, 1, 0.68, 1)
      Self.depressa(cresce)
      cheio.add(cresce, forKey: "cheio")
      saltarFaiscas()
    } else {
      corpo.add(Self.passos([(0, escalaAgora), (0.07, 0.88), (0.25, 1.04), (0.4, 1)]), forKey: "corpo")
      let encolhe = CABasicAnimation(keyPath: "transform.scale")
      encolhe.fromValue = cheioAgora
      encolhe.toValue = 0.001
      // Em repouso o cheio está apagado: enquanto encolhe, vê-se.
      let aceso = CABasicAnimation(keyPath: "opacity")
      aceso.fromValue = 1
      aceso.toValue = 1
      let grupo = CAAnimationGroup()
      grupo.animations = [encolhe, aceso]
      grupo.duration = 0.23
      grupo.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
      Self.depressa(grupo)
      cheio.add(grupo, forKey: "cheio")
    }
  }

  /** Seis pontos que saem do coração e se apagam, o primeiro para cima. */
  private func saltarFaiscas() {
    let lado = min(bounds.width, bounds.height)
    guard lado > 0 else { return }
    for (i, f) in faiscas.enumerated() {
      let angulo = CGFloat(i) / CGFloat(faiscas.count) * 2 * .pi - .pi / 2
      func ponto(_ raio: CGFloat) -> NSValue {
        NSValue(cgPoint: CGPoint(x: bounds.midX + cos(angulo) * raio * lado, y: bounds.midY + sin(angulo) * raio * lado))
      }
      let sai = CABasicAnimation(keyPath: "position")
      sai.fromValue = ponto(0.36)
      sai.toValue = ponto(0.88)
      let encolhe = CABasicAnimation(keyPath: "transform.scale")
      encolhe.fromValue = 0.75
      encolhe.toValue = 0.45
      let luz = CAKeyframeAnimation(keyPath: "opacity")
      luz.values = [0, 1, 0]
      luz.keyTimes = [0, 0.2, 1]
      // A curva é da saída; a luz corre a direito.
      for a in [sai, encolhe] { a.timingFunction = CAMediaTimingFunction(controlPoints: 0.2, 0.8, 0.3, 1) }
      for a in [sai, encolhe, luz] { a.duration = 0.46 }
      let grupo = CAAnimationGroup()
      grupo.animations = [sai, encolhe, luz]
      grupo.duration = 0.46
      Self.depressa(grupo)
      f.add(grupo, forKey: "faisca")
    }
  }

  /** A escala por pontos (segundos, valor), suave de um para o outro. */
  private static func passos(_ pontos: [(Double, CGFloat)]) -> CAKeyframeAnimation {
    let a = CAKeyframeAnimation(keyPath: "transform.scale")
    let total = pontos.last?.0 ?? 1
    a.values = pontos.map { NSNumber(value: Double($0.1)) }
    a.keyTimes = pontos.map { NSNumber(value: $0.0 / total) }
    a.timingFunctions = (1..<pontos.count).map { _ in CAMediaTimingFunction(name: .easeInEaseOut) }
    a.duration = total
    depressa(a)
    return a
  }

  private static func depressa(_ a: CAAnimation) {
    if #available(iOS 15.0, *) {
      a.preferredFrameRateRange = CAFrameRateRange(minimum: 80, maximum: 120, preferred: 120)
    }
  }
}
