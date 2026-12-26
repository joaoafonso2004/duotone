import ExpoModulesCore
import QuartzCore
import UIKit

/** O eclipse do arranque: ver DuotoneAberturaView e modules/duotone-abertura/index.ts. */
public class DuotoneAberturaModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DuotoneAbertura")

    View(DuotoneAberturaView.self) {
      Events("onComecou", "onFalhou")

      Prop("guiao") { (view: DuotoneAberturaView, guiao: String) in
        view.guiao = guiao
      }
      Prop("imagens") { (view: DuotoneAberturaView, imagens: [String: String]) in
        view.imagens = imagens
      }
      Prop("saida") { (view: DuotoneAberturaView, saida: String) in
        view.saida = saida
      }
      OnViewDidUpdateProps { (view: DuotoneAberturaView) in
        view.aplicar()
      }
    }
  }
}

/** Os quadros de uma peça: ver `Quadros` em src/lib/abertura.ts. */
struct QuadrosDaAbertura: Decodable {
  var t: [Double]
  var x: [Double]?
  var y: [Double]?
  var escala: [Double]?
  var escalaX: [Double]?
  var rodar: [Double]?
  var opacidade: [Double]?
}

struct PecaDaAbertura: Decodable {
  var imagem: String?
  var cheia: Bool?
  var redonda: Bool?
  var espelho: Bool?
  var x: Double
  var y: Double
  var largura: Double
  var altura: Double
  var corta: Bool?
  var filhos: [PecaDaAbertura]?
  var entrada: QuadrosDaAbertura?
  var saida: QuadrosDaAbertura?
}

struct GuiaoDaAbertura: Decodable {
  var entradaMs: Double
  var saidaMs: Double
  var desvanecerMs: Double
  var peca: PecaDaAbertura
  var parado: PecaDaAbertura
  var assentarMs: Double
  var assentar: QuadrosDaAbertura
}

/** Onde as várias filas deixam as imagens que abriram. */
private final class ImagensAbertas: @unchecked Sendable {
  private let tranca = NSLock()
  private var guardadas: [String: CGImage] = [:]

  func guardar(_ imagem: CGImage, em nome: String) {
    tranca.lock()
    guardadas[nome] = imagem
    tranca.unlock()
  }

  var todas: [String: CGImage] {
    tranca.lock()
    defer { tranca.unlock() }
    return guardadas
  }
}

/**
 * A abertura da app (26/12, o João: "certifica-te que não encrava durante a entrada").
 *
 * Enquanto a app arranca, a thread principal está ocupada a montar a Home, e tudo o que avança
 * nela (o `Animated` do React Native, um WebP animado) pára com ela. Aqui as imagens são paradas e
 * os quadros vêm prontos do JavaScript (src/lib/abertura.ts, com teste): entregam-se uma vez ao
 * Core Animation, que os corre no servidor de desenho do iOS.
 *
 * As imagens abrem-se fora da thread principal, e a animação começa quando estiverem, sem esperar
 * pelo JavaScript. Os filhos do React (a zona que se toca para saltar) ficam por cima.
 */
final class DuotoneAberturaView: ExpoView {
  var guiao = ""
  var imagens: [String: String] = [:]
  var saida = ""

  let onComecou = EventDispatcher()
  let onFalhou = EventDispatcher()

  private static let corDoFundo = UIColor(red: 6 / 255, green: 6 / 255, blue: 8 / 255, alpha: 1).cgColor

  /** Tem tudo dentro: é ela que se apaga na saída sem movimento. */
  private let palco = CALayer()
  private let fundo = CALayer()
  private var cena: CALayer?
  private var pecas: [(camada: CALayer, peca: PecaDaAbertura)] = []
  private var lido: GuiaoDaAbertura?
  private var reduzido = false
  private var pediuImagens = false
  private var saiu = false

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    fundo.backgroundColor = Self.corDoFundo
    palco.addSublayer(fundo)
    layer.addSublayer(palco)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    palco.frame = bounds
    fundo.frame = palco.bounds
    cena?.position = CGPoint(x: bounds.midX, y: bounds.midY)
    CATransaction.commit()
  }

  /** Chamado na thread principal, depois de todas as propriedades de um desenho do React. */
  func aplicar() {
    if !pediuImagens, !guiao.isEmpty, !imagens.isEmpty {
      pediuImagens = true
      preparar()
    }
    if !saida.isEmpty, !saiu {
      saiu = true
      sair(pelo: saida)
    }
  }

  private func preparar() {
    reduzido = UIAccessibility.isReduceMotionEnabled
    let texto = guiao
    let enderecos = imagens
    DispatchQueue.global(qos: .userInteractive).async { [weak self] in
      let guiao = try? JSONDecoder().decode(GuiaoDaAbertura.self, from: Data(texto.utf8))
      let abertas = DuotoneAberturaView.abrir(enderecos)
      DispatchQueue.main.async {
        self?.comecar(guiao, abertas)
      }
    }
  }

  /** Todas ao mesmo tempo, já descodificadas: senão era a primeira vez que se vissem que as abria. */
  private nonisolated static func abrir(_ enderecos: [String: String]) -> [String: CGImage] {
    let nomes = Array(enderecos.keys)
    let abertas = ImagensAbertas()
    DispatchQueue.concurrentPerform(iterations: nomes.count) { i in
      let nome = nomes[i]
      guard let endereco = enderecos[nome],
            let url = URL(string: endereco),
            let dados = try? Data(contentsOf: url),
            let original = UIImage(data: dados)?.cgImage,
            let tela = CGContext(
              data: nil, width: original.width, height: original.height, bitsPerComponent: 8, bytesPerRow: 0,
              space: CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB(),
              bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
            )
      else { return }
      tela.draw(original, in: CGRect(x: 0, y: 0, width: original.width, height: original.height))
      guard let pronta = tela.makeImage() else { return }
      abertas.guardar(pronta, em: nome)
    }
    return abertas.todas
  }

  private func comecar(_ guiao: GuiaoDaAbertura?, _ abertas: [String: CGImage]) {
    // Já se foi embora: as imagens chegaram tarde.
    guard !saiu else { return }
    guard let guiao = guiao, abertas.count == imagens.count else {
      onFalhou([:])
      return
    }
    lido = guiao
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    cena = montar(reduzido ? guiao.parado : guiao.peca, em: palco, com: abertas)
    let inicio = CACurrentMediaTime()
    for (camada, peca) in pecas {
      if let quadros = peca.entrada {
        Self.animar(camada, quadros, espelho: peca.espelho ?? false, duracao: guiao.entradaMs / 1000, inicio: inicio, chave: "entrada")
      }
    }
    CATransaction.commit()
    onComecou(["em": Date().timeIntervalSince1970 * 1000, "reduzido": reduzido])
  }

  private func montar(_ peca: PecaDaAbertura, em pai: CALayer, com abertas: [String: CGImage]) -> CALayer {
    let camada = CALayer()
    camada.bounds = CGRect(x: 0, y: 0, width: peca.largura, height: peca.altura)
    camada.position = CGPoint(x: pai.bounds.midX + CGFloat(peca.x), y: pai.bounds.midY + CGFloat(peca.y))
    if let nome = peca.imagem {
      camada.contents = abertas[nome]
      camada.contentsGravity = .resize
      camada.minificationFilter = .trilinear
    }
    if peca.cheia == true { camada.backgroundColor = Self.corDoFundo }
    if peca.redonda == true { camada.cornerRadius = CGFloat(peca.largura) / 2 }
    if peca.corta == true { camada.masksToBounds = true }
    pai.addSublayer(camada)
    pecas.append((camada: camada, peca: peca))
    for filho in peca.filhos ?? [] {
      _ = montar(filho, em: camada, com: abertas)
    }
    return camada
  }

  private func sair(pelo modo: String) {
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    defer { CATransaction.commit() }
    let inicio = CACurrentMediaTime()

    guard modo == "vazio", !reduzido, let guiao = lido else {
      let apaga = CABasicAnimation(keyPath: "opacity")
      apaga.fromValue = 1
      apaga.toValue = 0
      apaga.duration = (lido?.desvanecerMs ?? 220) / 1000
      apaga.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
      apaga.fillMode = .both
      apaga.isRemovedOnCompletion = false
      palco.add(apaga, forKey: "saida")
      return
    }

    // Quem tapa a app passam a ser as peças à volta do vazio.
    fundo.isHidden = true
    for (camada, peca) in pecas {
      if let quadros = peca.saida {
        Self.animar(camada, quadros, espelho: peca.espelho ?? false, duracao: guiao.saidaMs / 1000, inicio: inicio, chave: "saida")
      }
    }
    // A app por baixo assenta no lugar. A vista desta abertura sai antes de ela acabar.
    for irma in superview?.subviews ?? [] where irma !== self && irma.bounds.size == bounds.size {
      Self.animar(irma.layer, guiao.assentar, espelho: false, duracao: guiao.assentarMs / 1000, inicio: inicio, chave: "duotone.assentar", fica: false)
    }
  }

  private static func animar(
    _ camada: CALayer, _ q: QuadrosDaAbertura, espelho: Bool, duracao: Double, inicio: CFTimeInterval, chave: String, fica: Bool = true
  ) {
    let n = q.t.count
    guard n >= 2, duracao > 0 else { return }

    func juntar(_ caminho: String, _ valores: [Any]) {
      let a = CAKeyframeAnimation(keyPath: caminho)
      a.values = valores
      a.keyTimes = q.t.map { NSNumber(value: $0) }
      a.duration = duracao
      a.beginTime = camada.convertTime(inicio, from: nil)
      a.calculationMode = .linear
      a.fillMode = .both
      a.isRemovedOnCompletion = !fica
      if #available(iOS 15.0, *) {
        a.preferredFrameRateRange = CAFrameRateRange(minimum: 80, maximum: 120, preferred: 120)
      }
      camada.add(a, forKey: chave + "." + caminho)
    }

    if let opacidade = q.opacidade, opacidade.count == n {
      juntar("opacity", opacidade.map { NSNumber(value: $0) })
    }
    guard q.x != nil || q.y != nil || q.escala != nil || q.escalaX != nil || q.rodar != nil else { return }
    func valor(_ lista: [Double]?, _ i: Int, _ omissao: Double) -> CGFloat {
      guard let lista = lista, i < lista.count else { return CGFloat(omissao) }
      return CGFloat(lista[i])
    }
    var matrizes: [Any] = []
    matrizes.reserveCapacity(n)
    for i in 0..<n {
      let e = valor(q.escala, i, 1)
      let ex = e * valor(q.escalaX, i, 1)
      var m = CATransform3DMakeTranslation(valor(q.x, i, 0), valor(q.y, i, 0), 0)
      m = CATransform3DRotate(m, valor(q.rodar, i, 0), 0, 0, 1)
      m = CATransform3DScale(m, espelho ? -ex : ex, e, 1)
      matrizes.append(NSValue(caTransform3D: m))
    }
    juntar("transform", matrizes)
  }
}
