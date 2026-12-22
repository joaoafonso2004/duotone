import Foundation

/**
 * As contas do pano do perfil (22/12, `docs/perfil-tecido-maquete.html`): onde está a dobra, quanto
 * o tecido ondula e onde ficam a cara e o nome, a partir do que se rolou.
 *
 * Só Foundation: o Windows não compila Swift, e o CI corre isto em Linux contra a conta em
 * TypeScript (`scripts/swift/pano-referencia.ts`, `teste-pano.swift`). As medidas do pano são em
 * pontos de um ecrã de 440 de largura; quem desenha multiplica pela largura verdadeira.
 */

func limitarNoPano(_ x: Double, _ a: Double = 0, _ b: Double = 1) -> Double { max(a, min(b, x)) }
func entreNoPano(_ t: Double, _ a: Double, _ b: Double) -> Double { a + (b - a) * t }
func lisoNoPano(_ t: Double) -> Double {
  let x = limitarNoPano(t)
  return x * x * (3 - 2 * x)
}

/** Uma distância que desce até 0 e pára lá sem um degrau: longe é ela própria, perto assenta. */
func pararNoPano(_ falta: Double) -> Double {
  falta > 400 ? falta : 9 * log1p(exp(falta / 9))
}

/** O que o shader precisa para desenhar um fotograma. */
struct PoseDoPano {
  var dobra: Double = 0
  var raio: Double = 0
  var angulo: Double = 0
  var mole: Double = 0
  var comprimento: Double = 0
  var alturaDaFoto: Double = 0
  var levantado: Double = 0
  var onda: Double = 0
  var sombra: Double = 0
  var veu: Double = 0
}

struct GotaDoPano {
  var x: Double = 0
  var y: Double = 0
  var forca: Double = 0
  var idade: Double = 9
}

struct FisicaDoPano {
  /** O comprimento do tecido, onde a dobra está em repouso, e o raio do rolo. */
  static let comprimento: Double = 470
  static let dobra: Double = 379
  static let raio: Double = 12
  static let largura: Double = 440
  /** O que se rola até o tecido estar todo enrolado, menos onde ele pára (`fim`). */
  static func percurso(fim: Double) -> Double { dobra + raio - fim }

  /** O que se rolou (negativo é puxar para baixo). */
  var s: Double = 0
  /** Com "Reduzir movimento": segue o dedo, sem ondular. */
  var calmo = false

  private(set) var levantado: Double = 0
  private(set) var levantadoV: Double = 0
  private(set) var onda: Double = 0
  private(set) var tempo: Double = 3
  private(set) var fase: Double = 0.6
  private(set) var gotas = [GotaDoPano](repeating: GotaDoPano(), count: 3)
  private var anterior: Double = 0

  /** Começa numa posição sem a contar como velocidade. */
  mutating func pousar(em novo: Double) {
    s = novo
    anterior = novo
  }

  /**
   * Um toque. Entra no lugar do mais apagado; se os três ainda se veem, este não entra: tirar um a
   * meio era um salto no tecido.
   */
  mutating func gota(x: Double, y: Double, forca: Double) {
    guard !calmo, let i = gotas.indices.min(by: { gotas[$0].forca < gotas[$1].forca }), gotas[i].forca < 0.4 else { return }
    gotas[i] = GotaDoPano(x: x, y: y, forca: forca, idade: 0)
  }

  /** A força de um toque agora: cresce em 0,14 s, em vez de aparecer feita. */
  static func forca(_ g: GotaDoPano) -> Double { g.forca * lisoNoPano(g.idade / 0.14) }

  /** Um passo de `dt` segundos. Devolve se o tecido ainda mexe. */
  mutating func passo(_ dt: Double) -> Bool {
    let v = dt > 0 ? (s - anterior) / dt : 0
    anterior = s
    if calmo {
      levantado = 0
      levantadoV = 0
      onda = 0
      return abs(v) > 0.5
    }
    let alvo = limitarNoPano(v / 1500, -1, 1) * 0.9
    let h = dt / 4
    for _ in 0..<4 {
      levantadoV += ((alvo - levantado) * 190 - levantadoV * 9) * h
      levantado += levantadoV * h
    }
    onda += (limitarNoPano(abs(v) / 1300) - onda) * (1 - exp(-dt * (abs(v) > 60 ? 9 : 3.2)))
    if onda > 0.004 { tempo += dt }
    fase += v * dt * 0.0062 + dt * onda * 0.6
    var vivo = abs(v) > 0.5 || abs(levantado) > 0.002 || abs(levantadoV) > 0.01 || onda > 0.004
    for i in 0..<gotas.count {
      if gotas[i].forca > 0.02 {
        gotas[i].idade += dt
        gotas[i].forca *= exp(-dt * 2.9)
        vivo = true
      } else {
        gotas[i].forca = 0
      }
    }
    return vivo
  }

  /** A forma do tecido agora. `fim`: onde o rolo fica preso, em cima. */
  func pose(fim: Double) -> PoseDoPano {
    let p = limitarNoPano(s / Self.percurso(fim: fim))
    let e = lisoNoPano(p)
    let puxado = max(0, -s)
    let meio = sin(Double.pi * p)
    var pose = PoseDoPano()
    pose.raio = entreNoPano(e, Self.raio, 9) * (1 + limitarNoPano(puxado / 150) * 0.5)
    pose.dobra = fim - pose.raio + pararNoPano(Self.percurso(fim: fim) - s)
    let graus = 6.4 * (1 - e) * (1 - limitarNoPano(puxado / 140)) + 7 * meio * meio * (1 - p * 0.3)
    pose.angulo = graus * Double.pi / 180
    pose.mole = entreNoPano(e, 1, 0.3) * (1 - limitarNoPano(puxado / 170) * 0.5)
    pose.comprimento = Self.comprimento + max(0, puxado - 100) * 0.9
    pose.alturaDaFoto = entreNoPano(limitarNoPano(puxado / 100), 418, pose.comprimento + 26)
    pose.levantado = max(-0.05, 0.10 * (1 - e) + abs(levantado) * 0.42 * (1 - e * 0.9) + meio * 0.13)
    pose.onda = onda * (1 - e * 0.75)
    pose.sombra = 0.8 * limitarNoPano(s / 50)
    pose.veu = e
    return pose
  }
}

/** O que se puxa sem dedo: no Edit profile o tecido desenrola para se ajustar a capa, e volta. */
struct MolaDoPano {
  private(set) var valor: Double = 0
  private(set) var velocidade: Double = 0

  /** Um passo de `dt` segundos até `alvo`. Devolve se ainda anda. */
  mutating func passo(_ dt: Double, ate alvo: Double) -> Bool {
    if abs(alvo - valor) < 0.05 && abs(velocidade) < 0.5 {
      valor = alvo
      velocidade = 0
      return false
    }
    let h = dt / 4
    for _ in 0..<4 {
      velocidade += ((alvo - valor) * 92 - velocidade * 15.5) * h
      valor += velocidade * h
    }
    return true
  }

  mutating func pousar(em novo: Double) {
    valor = novo
    velocidade = 0
  }
}

/** Onde a cara e o nome ficam na barra, em pontos do ecrã. */
struct SitiosDoPano {
  /** Onde a cara está na página, por rolar, e o lado dela. */
  var caraX: Double = 24
  var caraY: Double = 318
  var caraLado: Double = 90
  /** Onde fica, pequena, na barra. */
  var barraX: Double = 20
  var barraY: Double = 59
  var barraLado: Double = 42
  /** O que se rola até o tecido ser a barra, em pontos do ecrã. */
  var percurso: Double = 279
  /** A largura do ecrã a dividir pela da maquete. */
  var escala: Double = 1

  /** A cara: desce com a página e pára na barra, sem um degrau. */
  func cara(_ s: Double) -> (x: Double, y: Double, escala: Double) {
    let e = lisoNoPano(s / max(1, percurso - 6 * escala))
    let alto = caraY - s - barraY
    let y = s > 0 ? barraY + pararNoPano(alto) : caraY - s
    return (entreNoPano(e, caraX, barraX), y, entreNoPano(e, 1, barraLado / caraLado))
  }

  /** O nome na barra: quanto se vê, e quanto lhe falta subir. */
  func nome(_ s: Double) -> (opacidade: Double, y: Double) {
    let b = lisoNoPano((s - (percurso - 43 * escala)) / (60 * escala))
    return (b, (1 - b) * 16)
  }

  /** O selo da cara, que não cabe na barra. */
  func selo(_ s: Double) -> Double { 1 - limitarNoPano((s - 90 * escala) / (90 * escala)) }
}

/** Os tempos do que o tecido faz sozinho, em segundos. */
enum TemposDoPano {
  static let espera: Double = 0.09
  static let desenrolar: Double = 1.16
  static let enrolar: Double = 0.42
  /** Enrolado: o que falta desenrolar, no princípio. */
  static let enrolado: Double = 300

  /** O que falta desenrolar ao fim de `t` segundos; `nil` quando acabou. */
  static func porDesenrolar(_ t: Double) -> Double? {
    let q = (t - espera) / desenrolar
    if q >= 1 { return nil }
    /* Arranca do zero, sem um puxão, e pousa devagar. */
    let x = max(0, q)
    return enrolado * pow(1 - x * x * 1.06 / (x + 0.06), 4)
  }

  /** A enrolar outra vez (a fotografia mudou); `nil` quando acabou. */
  static func aEnrolar(_ t: Double) -> Double? {
    let q = t / enrolar
    if q >= 1 { return nil }
    return enrolado * lisoNoPano(q)
  }
}
