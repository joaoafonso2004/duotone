import Foundation

/**
 * As contas do pano do perfil (`modules/duotone-pano/ios/Puro/FisicaDoPano.swift`) contra o
 * TypeScript: os casos de `gerar-casos-pano.ts` dizem, fotograma a fotograma, onde está a dobra,
 * quanto ondula e onde ficam a cara e o nome; o Swift tem de dizer o mesmo.
 *
 * O Windows nao compila Swift; corre no CI (`.github/workflows/swift-puro.yml`):
 *   swiftc -O -parse-as-library modules/duotone-pano/ios/Puro/Fisica*.swift scripts/swift/teste-pano.swift -o teste
 *   ./teste <pasta dos casos>
 */

func num(_ v: Any?) -> Double {
  if let n = v as? Double { return n }
  if let n = v as? Int { return Double(n) }
  if let n = v as? NSNumber { return n.doubleValue }
  return .nan
}
func lista(_ v: Any?) -> [Double] { (v as? [Any] ?? []).map { num($0) } }

@main
struct TestePano {
  static func main() {
    let args = CommandLine.arguments
    guard args.count == 2 else { print("uso: teste-pano <pasta dos casos>"); exit(2) }
    let url = URL(fileURLWithPath: args[1]).appendingPathComponent("pano.json")
    guard let dados = try? Data(contentsOf: url),
          let casos = try? JSONSerialization.jsonObject(with: dados) as? [String: Any]
    else { fatalError("não li \(url.path)") }

    var falhas = 0
    var comparados = 0
    func comparar(_ onde: String, _ deu: [Double], _ devia: [Double]) {
      if deu.count != devia.count { print("✗ \(onde): \(deu.count) números, deviam ser \(devia.count)"); falhas += 1; return }
      for i in 0..<deu.count {
        comparados += 1
        if !(abs(deu[i] - devia[i]) <= 1e-6 * max(1, abs(devia[i]))) {
          falhas += 1
          if falhas < 20 { print("✗ \(onde), número \(i): deu \(deu[i]), devia \(devia[i])") }
        }
      }
    }

    var f = FisicaDoPano()
    f.pousar(em: 300)
    for (i, bruto) in (casos["passos"] as? [Any] ?? []).enumerated() {
      guard let caso = bruto as? [String: Any] else { continue }
      let gota = lista(caso["gota"])
      if gota.count == 3 { f.gota(x: gota[0], y: gota[1], forca: gota[2]) }
      f.s = num(caso["s"])
      let vivo = f.passo(num(caso["dt"]))
      let p = f.pose(fim: 112)
      var deu: [Double] = [vivo ? 1 : 0, f.fase, f.tempo, p.dobra, p.raio, p.angulo, p.mole, p.comprimento, p.alturaDaFoto, p.levantado, p.onda, p.sombra, p.veu]
      for g in f.gotas { deu.append(contentsOf: [g.x, g.y, FisicaDoPano.forca(g), g.idade]) }
      comparar("passo \(i)", deu, lista(caso["saida"]))
    }

    let s = casos["sitios"] as? [String: Any] ?? [:]
    var sitios = SitiosDoPano()
    sitios.caraX = num(s["caraX"])
    sitios.caraY = num(s["caraY"])
    sitios.caraLado = num(s["caraLado"])
    sitios.barraX = num(s["barraX"])
    sitios.barraY = num(s["barraY"])
    sitios.barraLado = num(s["barraLado"])
    sitios.percurso = num(s["percurso"])
    sitios.escala = num(s["escala"])
    for bruto in casos["lugares"] as? [Any] ?? [] {
      guard let caso = bruto as? [String: Any] else { continue }
      let rolado = num(caso["s"])
      let c = sitios.cara(rolado)
      let n = sitios.nome(rolado)
      comparar("lugar \(rolado)", [c.x, c.y, c.escala, n.opacidade, n.y, sitios.selo(rolado)], lista(caso["saida"]))
    }
    for bruto in casos["tempos"] as? [Any] ?? [] {
      guard let caso = bruto as? [String: Any] else { continue }
      let t = num(caso["t"])
      comparar("tempo \(t)", [TemposDoPano.porDesenrolar(t) ?? -1, TemposDoPano.aEnrolar(t) ?? -1], lista(caso["saida"]))
    }

    var mola = MolaDoPano()
    for (i, bruto) in (casos["puxoes"] as? [Any] ?? []).enumerated() {
      guard let caso = bruto as? [String: Any] else { continue }
      let vivo = mola.passo(num(caso["dt"]), ate: num(caso["alvo"]))
      comparar("puxão \(i)", [vivo ? 1 : 0, mola.valor, mola.velocidade], lista(caso["saida"]))
    }

    var cartao = FisicaDoCartao()
    for (i, bruto) in (casos["cartao"] as? [Any] ?? []).enumerated() {
      guard let caso = bruto as? [String: Any] else { continue }
      let gota = lista(caso["gota"])
      if gota.count == 3 { cartao.gota(x: gota[0], y: gota[1], forca: gota[2]) }
      let vivo = cartao.passo(num(caso["dt"]), lugar: num(caso["lugar"]))
      var deu: [Double] = [vivo ? 1 : 0, cartao.onda, cartao.tempo, cartao.fase, cartao.levantado]
      for g in cartao.gotas { deu.append(contentsOf: [g.x, g.y, FisicaDoPano.forca(g), g.idade]) }
      comparar("cartão \(i)", deu, lista(caso["saida"]))
    }
    for (i, bruto) in (casos["formas"] as? [Any] ?? []).enumerated() {
      guard let caso = bruto as? [String: Any] else { continue }
      let subida = FisicaDoCartao.subida(escala: num(caso["escala"]))
      let t = FisicaDoCartao.tecido(altura: num(caso["altura"]), bainha: num(caso["bainha"]), subida: subida)
      let v = acertoDoVideo(falta: num(caso["falta"]))
      let deu = [subida, t.dobra, t.comprimento] + recorteNoPano(aspeto: num(caso["aspeto"]), corte: num(caso["corte"]), janela: num(caso["janela"])) + [v.saltar ? 1 : 0, v.ritmo]
      comparar("forma \(i)", deu, lista(caso["saida"]))
    }
    for (i, bruto) in (casos["videos"] as? [Any] ?? []).enumerated() {
      var movimento = MovimentoDoVideo()
      for (n, bruto) in (bruto as? [Any] ?? []).enumerated() {
        guard let caso = bruto as? [String: Any] else { continue }
        comparar("vídeo \(i), imagem \(n)", [Double(movimento.ver(lista(caso["pontos"])).rawValue)], lista(caso["saida"]))
      }
    }
    for (i, bruto) in (casos["capas"] as? [Any] ?? []).enumerated() {
      var movimento = MovimentoDoVideo()
      for (n, bruto) in (bruto as? [Any] ?? []).enumerated() {
        guard let caso = bruto as? [String: Any] else { continue }
        let deu = movimento.ver(lista(caso["pontos"]), parecido: num(caso["parecido"]))
        comparar("capa por cima \(i), imagem \(n)", [Double(deu.rawValue)], lista(caso["saida"]))
      }
    }
    func luz(_ semente: Int) -> (Int, Int) -> Double {
      return { x, y in Double((x * 7 + y * 13 + ((x * y) >> 3) * semente) % 251) }
    }
    let quadrada = contornosDaImagem(largura: 384, altura: 384, corte: 0, aspeto: 1, ler: luz(1))
    for (i, bruto) in (casos["contornos"] as? [Any] ?? []).enumerated() {
      guard let caso = bruto as? [String: Any] else { continue }
      let a = contornosDaImagem(
        largura: Int(num(caso["largura"])), altura: Int(num(caso["altura"])),
        corte: num(caso["corte"]), aspeto: num(caso["aspeto"]), ler: luz(Int(num(caso["semente"]))))
      comparar("contornos \(i)", a + [semelhancaDosContornos(a, quadrada)], lista(caso["saida"]))
    }

    if falhas > 0 || comparados < 10_000 { print("✗ \(falhas) diferenças em \(comparados)"); exit(1) }
    print("O pano do perfil: \(comparados) números iguais aos do TypeScript.")
  }
}
