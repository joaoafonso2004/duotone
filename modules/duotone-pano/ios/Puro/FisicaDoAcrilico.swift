import Foundation

/**
 * A capa em acrílico com a seda no verso (30/12): a pose, a física e os valores do shader. É o
 * `src/lib/acrilico.ts` em Swift, conta por conta; o CI compara os dois
 * (`scripts/swift/gerar-casos-acrilico.ts`). Mexer num é mexer no outro.
 *
 * Medidas em lados da capa, ângulos em radianos, tempos em segundos.
 */
enum Acrilico {
  static let rotX = 0.43
  static let rotY = 0.45
  static let rotZ = -0.078
  static let meiaEspessura = 0.056
  static let escala = 0.972
  static let perspectiva = 4.28
  static let desvioX = 0.0137
  static let desvioY = -0.0448
  static let canto = 0.034
  static let bisel = 0.013
  static let inclinacao = 0.105
  static let meiaLargura = 0.6
  static let meiaAltura = 0.75
  static let avisoEspera = 0.6
  static let avisoDura = 4.2
  static let nascerS = 0.45
  static let trocarS = 0.72

  static func suave(_ x: Double) -> Double {
    let t = min(1, max(0, x))
    return t * t * (3 - 2 * t)
  }
  static func limitar(_ v: Double, _ a: Double, _ b: Double) -> Double { min(b, max(a, v)) }

  static func mul(_ a: [Double], _ b: [Double]) -> [Double] {
    var r = [Double](repeating: 0, count: 9)
    for i in 0..<3 {
      for j in 0..<3 {
        let um = a[i * 3] * b[j]
        let dois = a[i * 3 + 1] * b[3 + j]
        let tres = a[i * 3 + 2] * b[6 + j]
        r[i * 3 + j] = um + dois + tres
      }
    }
    return r
  }
  static func eixoX(_ a: Double) -> [Double] { [1, 0, 0, 0, cos(a), -sin(a), 0, sin(a), cos(a)] }
  static func eixoY(_ a: Double) -> [Double] { [cos(a), 0, sin(a), 0, 1, 0, -sin(a), 0, cos(a)] }
  static func eixoZ(_ a: Double) -> [Double] { [cos(a), -sin(a), 0, sin(a), cos(a), 0, 0, 0, 1] }

  /** O detalhe a usar numa imagem deste lado, com a capa deste tamanho no ecrã (os dois em píxeis). */
  static func detalhe(imagem: Double, capa: Double) -> Double {
    max(0, log2(max(1, imagem) / max(1, capa * escala * 0.936)))
  }
}

/** Um valor preso a uma mola. */
private func mola(_ x: Double, _ v: Double, _ alvo: Double, _ k: Double, _ c: Double, _ dt: Double) -> (Double, Double) {
  let puxa = -k * (x - alvo) - c * v
  let n = v + puxa * dt
  return (x + n * dt, n)
}

struct FisicaDoAcrilico {
  /** O lado de repouso: 0 a capa, 1 o verso. */
  private(set) var lado = 0
  private(set) var vira = 0.0
  private(set) var viraV = 0.0
  private(set) var balanco = 0.0
  private(set) var balancoV = 0.0
  private(set) var dedo = [0.5, 0.5]
  private(set) var forca = 0.0
  private(set) var forcaV = 0.0
  private(set) var preme = 0.0
  private(set) var puxa = [0.0, 0.0]
  private(set) var puxaV = [0.0, 0.0]
  private(set) var puxaAlvo = [0.0, 0.0]
  private(set) var inclina = [0.0, 0.0]
  private(set) var inclinaV = [0.0, 0.0]
  private(set) var inclinaAlvo = [0.0, 0.0]
  private(set) var onda = [0.5, 0.5, 0.0, 0.0]
  private(set) var aviso = 0.0
  /** Quando o aviso começa (no relógio de quem chama), ou -1. */
  private(set) var avisoEm = -1.0
  private(set) var veu = 0.0
  private(set) var nasce = 0.0
  var nasceAlvo = 1.0
  /** A capa nova a tapar a de antes: 0 quando não há troca. */
  var troca = 0.0
  private(set) var sentido = 1.0
  private(set) var semLetra = false
  private(set) var avisado = false
  var reduzido = false
  /** O dedo a virar: o ângulo que ele pede. */
  private(set) var aVirarPara: Double?
  private var deOnde = 0.0

  var trocaVista: Double { Acrilico.suave(troca) }
  var nasceVisto: Double { Acrilico.suave(nasce) }
  /** O pano está à frente e pode ser puxado. */
  var noPano: Bool { lado == 1 && semLetra }
  /** A meio de uma volta. */
  var aVirar: Bool { aVirarPara != nil || abs(vira - Double(lado) * .pi) > 0.03 || abs(viraV) > 0.15 }

  mutating func virarPara(_ novo: Int, agora: Double) {
    guard novo != lado else { return }
    lado = novo
    if reduzido {
      vira = Double(novo) * .pi
      viraV = 0
    }
    anunciar(agora)
  }
  private mutating func anunciar(_ agora: Double) {
    if lado == 1 && semLetra && !avisado { avisoEm = agora + Acrilico.avisoEspera }
    if lado == 0 { avisoEm = -1 }
  }
  /** Soube-se se há letra (ou mudou a música, com `nova`). */
  mutating func mudarLetra(semLetra novo: Bool, nova: Bool, agora: Double) {
    if nova {
      avisado = false
      avisoEm = -1
    }
    if novo == semLetra && !nova { return }
    semLetra = novo
    if !novo { avisoEm = -1 }
    anunciar(agora)
  }
  /** `p` é onde se carregou, de 0 a 1 na face que está à frente. */
  mutating func agarrar(_ p: [Double]) {
    deOnde = vira
    if noPano {
      dedo = p
      preme = 1
      puxaAlvo = [0, 0]
    } else {
      afundar(p, forca: 1)
    }
  }
  mutating func afundar(_ p: [Double], forca f: Double) {
    if reduzido { return }
    let x = Acrilico.limitar(p[0], -0.15, 1.15) - 0.5
    let y = Acrilico.limitar(p[1], -0.15, 1.15) - 0.5
    inclinaAlvo = [-y * 2 * Acrilico.inclinacao * f, x * 2 * Acrilico.inclinacao * f]
  }
  mutating func endireitar() { inclinaAlvo = [0, 0] }
  /** `voltas` é quanto o dedo andou para o lado, em lados da capa: um lado é meia volta. */
  mutating func arrastarParaOLado(_ voltas: Double) {
    preme = 0
    puxaAlvo = [0, 0]
    if !reduzido { aVirarPara = deOnde + voltas * .pi }
  }
  /** Puxa o pano desde `de` (onde se carregou) até `p`. */
  mutating func puxar(de: [Double], ate p: [Double]) {
    if !noPano {
      afundar(p, forca: 1.3)
      return
    }
    let a = p[0] - de[0]
    let b = p[1] - de[1]
    let medido = (a * a + b * b).squareRoot()
    let l = medido == 0 ? 1 : medido
    let k = (0.18 * tanh(l * 2.6)) / l
    puxaAlvo = [a * k, b * k]
    dedo = [de[0] + a * 0.75, de[1] + b * 0.75]
  }
  /** Larga a volta com `velocidade` (lados por segundo). Devolve o lado onde pousa. */
  mutating func largarAVolta(_ voltas: Double, velocidade: Double, agora: Double) -> Int {
    aVirarPara = nil
    // O `Math.round` do JavaScript: as metades vão para cima.
    func redondo(_ x: Double) -> Int { Int((x + 0.5).rounded(.down)) }
    let de = redondo(deOnde / .pi)
    let onde = reduzido ? deOnde + voltas * .pi : vira
    let fim = onde + velocidade * .pi * 0.16
    var n = redondo(fim / .pi)
    if n == de && abs(fim - deOnde) > 0.63 { n = de + (voltas < 0 ? -1 : 1) }
    let novo = ((n % 2) + 2) % 2
    if reduzido { vira = Double(novo) * .pi } else { vira -= Double(n - novo) * .pi }
    if novo != lado {
      lado = novo
      anunciar(agora)
    }
    return novo
  }
  /** Larga o que não foi uma volta: o pano volta ao sítio, com uma onda onde estava o dedo. */
  mutating func largar(puxou: Bool) {
    if preme != 0 { onda = [dedo[0], dedo[1], puxou ? 0.9 : 1.1, 0] }
    preme = 0
    puxaAlvo = [0, 0]
  }
  /** Outra música: a capa nova entra pelo lado do skip. */
  mutating func trocar(_ para: Double) {
    sentido = para < 0 ? -1 : 1
    troca = reduzido ? 1 : 0.0001
  }

  private mutating func passo(_ dt: Double) {
    let v0 = viraV
    if let alvo = aVirarPara {
      (vira, viraV) = mola(vira, viraV, alvo, 620, 46, dt)
    } else {
      (vira, viraV) = mola(vira, viraV, Double(lado) * .pi, 58, 12.6, dt)
    }
    // O pano atrasa-se em relação ao bloco, e balança quando ele trava.
    let travao = ((viraV - v0) / dt) * 0.17
    balancoV += (-32 * balanco - 3.3 * balancoV - travao) * dt
    balanco = Acrilico.limitar(balanco + balancoV * dt, -1.7, 1.7)
    let carrega = preme != 0
    (forca, forcaV) = mola(forca, forcaV, preme, carrega ? 260 : 120, carrega ? 26 : 12, dt)
    let k: Double = carrega ? 300 : 95
    let c: Double = carrega ? 30 : 7.2
    for i in 0..<2 {
      let p = mola(puxa[i], puxaV[i], puxaAlvo[i], k, c, dt)
      puxa[i] = p.0
      puxaV[i] = p.1
      let q = mola(inclina[i], inclinaV[i], inclinaAlvo[i], 120, 17, dt)
      inclina[i] = q.0
      inclinaV[i] = q.1
    }
    onda[3] += dt
    onda[2] *= exp(-dt * 2.1)
  }

  /** Anda `dt` e diz se assentou. Assente, fica nos valores certos: desenha-se uma última vez e para-se. */
  mutating func avancar(_ dt: Double, agora: Double, comLetraPorCima: Bool) -> Bool {
    for _ in 0..<5 { passo(dt / 5) }
    let q = agora - avisoEm
    let mostra = avisoEm >= 0 && q >= 0 && (q < Acrilico.avisoDura || reduzido)
    if avisoEm >= 0 && q >= Acrilico.avisoDura { avisado = true }
    let alvoDoAviso: Double = mostra ? 1 : 0
    let alvoDoVeu: Double = comLetraPorCima ? 1 : 0
    aviso += (alvoDoAviso - aviso) * (1 - exp(-dt * 3.2))
    if abs(alvoDoAviso - aviso) < 0.004 { aviso = alvoDoAviso }
    veu += (alvoDoVeu - veu) * (1 - exp(-dt * 7))
    if abs(alvoDoVeu - veu) < 0.004 { veu = alvoDoVeu }
    nasce = Acrilico.limitar(nasce + (nasceAlvo > nasce ? dt : -dt) / Acrilico.nascerS, 0, 1)
    if nasceAlvo == 0 && nasce < 0.001 { nasce = 0 }
    if troca > 0 { troca = min(1, troca + dt / Acrilico.trocarS) }
    let parado = assentou(alvoDoAviso, alvoDoVeu)
    if parado { pousar() }
    return parado
  }
  private func assentou(_ alvoDoAviso: Double, _ alvoDoVeu: Double) -> Bool {
    func z(_ v: Double) -> Bool { abs(v) < 0.0015 }
    guard aVirarPara == nil, preme == 0, aviso == alvoDoAviso, veu == alvoDoVeu, nasce == nasceAlvo, troca == 0 else { return false }
    guard z(viraV * 0.2), z(vira - Double(lado) * .pi), z(balanco * 0.2), z(balancoV * 0.05), z(forca * 0.3) else { return false }
    for i in 0..<2 {
      guard z(puxa[i]), z(puxaV[i] * 0.1), z(inclina[i] - inclinaAlvo[i]), z(inclinaV[i] * 0.1) else { return false }
    }
    return onda[2] < 0.02
  }
  private mutating func pousar() {
    vira = Double(lado) * .pi
    viraV = 0
    balanco = 0
    balancoV = 0
    forca = 0
    forcaV = 0
    puxa = [0, 0]
    puxaV = [0, 0]
    inclinaV = [0, 0]
    inclina = inclinaAlvo
    onda = [0.5, 0.5, 0, 0]
  }
  /** Assente, daqui a quantos segundos há outra vez o que desenhar (o aviso). `nil`: só com um toque. */
  func acordarDaquiA(_ agora: Double) -> Double? {
    if avisoEm < 0 || avisado { return nil }
    let q = agora - avisoEm
    if q < 0 { return -q }
    return reduzido ? nil : max(0, Acrilico.avisoDura - q)
  }

  // MARK: - O que o shader lê

  func matriz() -> (pose: [Double], M: [Double]) {
    let deitada = Acrilico.mul(Acrilico.eixoX(Acrilico.rotX + inclina[0]), Acrilico.eixoY(Acrilico.rotY + inclina[1]))
    let pose = Acrilico.mul(deitada, Acrilico.eixoZ(Acrilico.rotZ))
    return (pose, Acrilico.mul(pose, Acrilico.eixoY(vira)))
  }
  /** O verso está à vista? Só então se desenha a seda. */
  func versoAVista() -> Bool { matriz().M[8] < 0.25 }

  /** 13 grupos de 4, pela ordem dos `#define` do shader. O iPhone roda à volta da face da frente. */
  func valores(pivoNaFrente: Bool, lod: Double, lodNova: Double, cores: [Double]) -> [Float] {
    let (pose, M) = matriz()
    let t = Acrilico.meiaEspessura
    let p = pivoNaFrente ? -t : 0
    var v: [Double] = []
    v.reserveCapacity(52)
    v += [M[0], M[1], M[2], Acrilico.escala]
    v += [M[3], M[4], M[5], Acrilico.perspectiva]
    v += [M[6], M[7], M[8], t]
    v += [pose[2] * p, pose[5] * p, pose[8] * p, nasceVisto]
    v += [Acrilico.desvioX, Acrilico.desvioY, Acrilico.meiaLargura, Acrilico.meiaAltura]
    v += [dedo[0], dedo[1], forca, lod]
    v += [puxa[0], puxa[1], balanco, aviso]
    v += onda
    v += [cores[0], cores[1], cores[2], 0]
    v += [cores[3], cores[4], cores[5], veu]
    v += [cores[6], cores[7], cores[8], trocaVista]
    v += [cores[9], cores[10], cores[11], sentido]
    v += [lodNova, 0, 0, 0]
    return v.map { Float($0) }
  }

  /** Onde um ponto do ecrã (em lados, a contar do centro da capa) cai na face da frente, de 0 a 1. */
  func ondeNaFace(x: Double, y: Double, pivoNaFrente: Bool) -> [Double] {
    let pose = matriz().pose
    let s = Acrilico.escala
    let persp = Acrilico.perspectiva
    let z = pivoNaFrente ? 0 : Acrilico.meiaEspessura
    func linha(_ v: Double, _ i: Int, _ desvio: Double) -> (a: Double, b: Double, c: Double) {
      let a = s * (pose[i] + (v * pose[6]) / persp)
      let b = s * (pose[i + 1] + (v * pose[7]) / persp)
      let c = v * (1 - (pose[8] * z * s) / persp) - s * pose[i + 2] * z - desvio
      return (a, b, c)
    }
    let l1 = linha(x, 0, Acrilico.desvioX)
    let l2 = linha(y, 3, Acrilico.desvioY)
    let d = l1.a * l2.b - l1.b * l2.a
    return [(l1.c * l2.b - l1.b * l2.c) / d + 0.5, (l1.a * l2.c - l1.c * l2.a) / d + 0.5]
  }
}

/** As malhas: o bloco (seis números por ponto, sítio e normal) e a seda (dois, o sítio no pano). */
enum MalhaDoAcrilico {
  static func bloco() -> (pontos: [Float], indices: [UInt16]) {
    let t = Acrilico.meiaEspessura
    let r = Acrilico.canto
    let b = Acrilico.bisel
    var contorno: [[Double]] = []
    var pontos: [Double] = []
    var indices: [UInt16] = []
    var aneis: [[Double]] = []
    for q in 0..<4 {
      for i in 0...14 {
        let a = ((Double(q) + Double(i) / 14) * .pi) / 2
        let nx = cos(a)
        let ny = sin(a)
        let sx: Double = q == 0 || q == 3 ? 1 : -1
        let sy: Double = q < 2 ? 1 : -1
        contorno.append([sx * (0.5 - r) + nx * r, sy * (0.5 - r) + ny * r, nx, ny])
      }
    }
    for m in 0..<2 {
      for i in 0...8 {
        let a = ((Double(m) + Double(i) / 8) * .pi) / 2
        let meio = m == 1 ? -t + b : t - b
        aneis.append([-b + b * sin(a), meio + b * cos(a), sin(a), cos(a)])
      }
    }
    let n = contorno.count
    for anel in aneis {
      for c in contorno {
        pontos += [c[0] + c[2] * anel[0], c[1] + c[3] * anel[0], anel[1], c[2] * anel[2], c[3] * anel[2], anel[3]]
      }
    }
    for k in 0..<(aneis.count - 1) {
      for i in 0..<n {
        let a = UInt16(k * n + i)
        let c = UInt16(k * n + (i + 1) % n)
        let mais = UInt16(n)
        indices += [a, c, a + mais, c, c + mais, a + mais]
      }
    }
    let frente = UInt16(pontos.count / 6)
    let ultimo = (aneis.count - 1) * n
    pontos += [0, 0, t, 0, 0, 1, 0, 0, -t, 0, 0, -1]
    for i in 0..<n {
      indices += [frente, UInt16(i), UInt16((i + 1) % n)]
      indices += [frente + 1, UInt16(ultimo + i), UInt16(ultimo + (i + 1) % n)]
    }
    return (pontos.map { Float($0) }, indices)
  }

  static func seda(_ n: Int = 96) -> (pontos: [Float], indices: [UInt16]) {
    var pontos: [Float] = []
    var indices: [UInt16] = []
    pontos.reserveCapacity((n + 1) * (n + 1) * 2)
    indices.reserveCapacity(n * n * 6)
    for j in 0...n {
      for i in 0...n {
        pontos.append(Float(Double(i) / Double(n)))
        pontos.append(Float(Double(j) / Double(n)))
      }
    }
    for j in 0..<n {
      for i in 0..<n {
        let a = UInt16(j * (n + 1) + i)
        let baixo = a + UInt16(n + 1)
        indices += [a, a + 1, baixo, a + 1, baixo + 1, baixo]
      }
    }
    return (pontos, indices)
  }
}
