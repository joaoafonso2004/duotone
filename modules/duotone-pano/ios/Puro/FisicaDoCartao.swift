import Foundation

/**
 * As contas do cartão do Discover em pano (24/12, a C de `docs/discover-seda-maquete.html`): a frente é
 * a capa (ou o videoclipe) e o avesso sobe do fundo do cartão até à bainha. Só Foundation, como a
 * `FisicaDoPano`: o CI compara-as com `scripts/swift/pano-referencia.ts`.
 *
 * As medidas são em pontos de um cartão de 440 de largura.
 */
struct FisicaDoCartao {
  /** A capa vai inteira, num quadrado à largura do cartão. */
  static let alturaDaFoto: Double = 440
  static let raio: Double = 12
  static let angulo: Double = 2.2 * Double.pi / 180
  /** O cartão de trás: a escala, e até onde a seda dele já subiu. */
  static let escalaDeTras: Double = 0.93
  static let subidaDeTras: Double = 0.55

  /** Com "Reduzir movimento": quieto. */
  var calmo = false
  private(set) var onda: Double = 0
  private(set) var tempo: Double = 3
  private(set) var fase: Double = 0.6
  private(set) var levantado: Double = 0
  private(set) var levantadoV: Double = 0
  private(set) var gotas = [GotaDoPano](repeating: GotaDoPano(), count: 3)
  private var anterior: Double?

  /** Volta a estar à vista: o sítio de antes já não conta como movimento. */
  mutating func chegar() { anterior = nil }

  mutating func gota(x: Double, y: Double, forca: Double) {
    guard !calmo, let i = gotas.indices.min(by: { gotas[$0].forca < gotas[$1].forca }), gotas[i].forca < 0.4 else { return }
    gotas[i] = GotaDoPano(x: x, y: y, forca: forca, idade: 0)
  }

  /** Um passo de `dt` segundos. `lugar`: 0 à frente, 1 já fora do ecrã. Devolve se o tecido ainda mexe. */
  mutating func passo(_ dt: Double, lugar: Double) -> Bool {
    let v = dt > 0 ? (lugar - (anterior ?? lugar)) / dt : 0
    anterior = lugar
    if calmo { return abs(v) > 0.001 }
    let forca = limitarNoPano(abs(v) * 0.42) * 0.9
    onda += (forca - onda) * (1 - exp(-dt * (forca > onda ? 9 : 3.2)))
    if onda > 0.004 { tempo += dt }
    fase += v * dt * 0.5 + dt * onda * 1.1
    let alvo = limitarNoPano(v * 0.6, -1, 1) * 0.9
    let h = dt / 4
    for _ in 0..<4 {
      levantadoV += ((alvo - levantado) * 190 - levantadoV * 9) * h
      levantado += levantadoV * h
    }
    var vivo = abs(v) > 0.001 || onda > 0.004 || abs(levantado) > 0.002 || abs(levantadoV) > 0.01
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

  /** Quanto a seda já subiu, pela escala a que o cartão está: o de trás chega à frente com ela no sítio. */
  static func subida(escala: Double) -> Double {
    let q = limitarNoPano((escala - escalaDeTras) / (1 - escalaDeTras))
    return entreNoPano(lisoNoPano(q * 1.15), subidaDeTras, 1)
  }

  /** Onde o tecido dobra (já fora do cartão) e o comprimento que põe a ponta dele na bainha. */
  static func tecido(altura: Double, bainha: Double, subida: Double) -> (dobra: Double, comprimento: Double) {
    let dobra = altura + 15
    let ponta = entreNoPano(subida, altura - 15, bainha)
    return (dobra, dobra + Double.pi * raio + (dobra - ponta))
  }
}

/**
 * O que se imprime de uma imagem no quadrado do pano: o centro e o tamanho, de 0 a 1. Enche a parte que
 * fica à vista, de cima até à bainha (`janela`: a parte do quadrado), com o meio da imagem no meio dela;
 * o resto passa por baixo do avesso. `corte`: a barra preta, em cima e em baixo.
 */
func recorteNoPano(aspeto: Double, corte: Double, janela: Double) -> [Double] {
  let a = max(0.05, aspeto)
  let j = limitarNoPano(janela, 0.35, 1)
  let alto = min(1 - 2 * limitarNoPano(corte, 0, 0.3), a * j)
  return [0.5, 0.5 - alto / 2 + alto / (2 * j), alto / (a * j), alto / j]
}

/** O que falta ao vídeo para estar com o som, em segundos: saltar, ou andar um pouco mais depressa. */
func acertoDoVideo(falta: Double) -> (saltar: Bool, ritmo: Double) {
  if abs(falta) > 1.2 { return (true, 1) }
  if abs(falta) < 0.05 { return (false, 1) }
  return (false, 1 + limitarNoPano(falta * 0.4, -0.08, 0.08))
}

/**
 * Se o vídeo mexe. Muitas músicas só têm a capa parada em vez de um videoclipe, e isso não substitui a
 * capa: só se mostra depois de se ver mudar. Recebe a luz (0 a 255) de uma grelha de pontos.
 */
struct MovimentoDoVideo {
  enum Veredicto: Int { case porSaber = 0, mexe = 1, parado = 2 }
  static let ate = 12
  private var antes: [Double] = []
  private(set) var vistas = 0

  mutating func ver(_ pontos: [Double]) -> Veredicto {
    guard !pontos.isEmpty else { return .porSaber }
    // Ainda a preto: um videoclipe que abre devagar não conta como parado.
    if pontos.reduce(0, +) / Double(pontos.count) < 6 { return .porSaber }
    defer { antes = pontos }
    guard antes.count == pontos.count else { return .porSaber }
    vistas += 1
    var soma = 0.0
    var mudados = 0
    for i in 0..<pontos.count {
      let d = abs(pontos[i] - antes[i])
      soma += d
      if d > 9 { mudados += 1 }
    }
    let n = Double(pontos.count)
    if soma / n > 3 || Double(mudados) / n > 0.08 { return .mexe }
    return vistas >= Self.ate ? .parado : .porSaber
  }
}
