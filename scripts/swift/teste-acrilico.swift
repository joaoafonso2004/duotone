import Foundation

/**
 * A capa em acrílico (`modules/duotone-pano/ios/Puro/FisicaDoAcrilico.swift`) contra o TypeScript: o
 * guião de `gerar-casos-acrilico.ts`, imagem a imagem, e as malhas. Corre no CI (`swift-puro.yml`):
 *   swiftc -O -parse-as-library modules/duotone-pano/ios/Puro/*.swift scripts/swift/teste-acrilico.swift -o teste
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
struct TesteAcrilico {
  static func main() {
    let args = CommandLine.arguments
    guard args.count == 2 else { print("uso: teste-acrilico <pasta dos casos>"); exit(2) }
    let url = URL(fileURLWithPath: args[1]).appendingPathComponent("acrilico.json")
    guard let dados = try? Data(contentsOf: url),
          let casos = try? JSONSerialization.jsonObject(with: dados) as? [String: Any]
    else { fatalError("não li \(url.path)") }

    var falhas = 0
    var comparados = 0
    func comparar(_ onde: String, _ deu: [Double], _ devia: [Double], folga: Double = 1e-6) {
      if deu.count != devia.count {
        print("✗ \(onde): \(deu.count) números, deviam ser \(devia.count)")
        falhas += 1
        return
      }
      for i in 0..<deu.count {
        comparados += 1
        if !(abs(deu[i] - devia[i]) <= folga * max(1, abs(devia[i]))) {
          falhas += 1
          if falhas < 20 { print("✗ \(onde), número \(i): deu \(deu[i]), devia \(devia[i])") }
        }
      }
    }

    let cores = lista(casos["cores"])
    var f = FisicaDoAcrilico()
    var agora = 1.0
    let passos = casos["passos"] as? [Any] ?? []
    for (i, bruto) in passos.enumerated() {
      guard let caso = bruto as? [String: Any] else { continue }
      var deu: [Double] = []
      for bruto in caso["gestos"] as? [Any] ?? [] {
        guard let gesto = bruto as? [String: Any], let faz = gesto["faz"] as? String else { continue }
        let n = lista(gesto["n"]) + [0, 0, 0, 0]
        switch faz {
        case "nascer": f.nasceAlvo = n[0]
        case "letra": f.mudarLetra(semLetra: n[0] == 1, nova: n[1] == 1, agora: agora)
        case "virar": f.virarPara(Int(n[0]), agora: agora)
        case "agarrar": f.agarrar([n[0], n[1]])
        case "puxar": f.puxar(de: [n[0], n[1]], ate: [n[2], n[3]])
        case "largar": f.largar(puxou: n[0] == 1)
        case "lado": f.arrastarParaOLado(n[0])
        case "soltar": deu.append(Double(f.largarAVolta(n[0], velocidade: n[1], agora: agora)))
        case "endireitar": f.endireitar()
        case "afundar": f.afundar([n[0], n[1]], forca: n[2])
        case "trocar": f.trocar(n[0])
        case "assentar": f.troca = 0
        case "reduzir": f.reduzido = n[0] == 1
        default: fatalError("gesto desconhecido: \(faz)")
        }
      }
      agora = num(caso["agora"])
      let assente = f.avancar(num(caso["dt"]), agora: agora, comLetraPorCima: f.lado == 1 && !f.semLetra)
      deu += [assente ? 1 : 0, Double(f.lado), f.aVirar ? 1 : 0, f.noPano ? 1 : 0, f.acordarDaquiA(agora) ?? -1]
      deu += [f.versoAVista() ? 1 : 0]
      deu += f.ondeNaFace(x: 0.21, y: -0.17, pivoNaFrente: true)
      deu += f.ondeNaFace(x: -0.3, y: 0.4, pivoNaFrente: false)
      comparar("imagem \(i)", deu, lista(caso["saida"]))
      let valores = f.valores(pivoNaFrente: true, lod: 0.3, lodNova: 0.7, cores: cores)
      comparar("valores \(i)", valores.map { Double($0) }, lista(caso["valores"]), folga: 1e-5)
    }

    for bruto in casos["detalhes"] as? [Any] ?? [] {
      let d = lista(bruto)
      comparar("detalhe \(d)", [Acrilico.detalhe(imagem: d[0], capa: d[1])], [d[2]])
    }
    func malha(_ nome: String, _ m: (pontos: [Float], indices: [UInt16])) {
      let devia = casos[nome] as? [String: Any] ?? [:]
      comparar("\(nome), pontos", m.pontos.map { Double($0) }, lista(devia["pontos"]))
      comparar("\(nome), índices", m.indices.map { Double($0) }, lista(devia["indices"]))
    }
    malha("bloco", MalhaDoAcrilico.bloco())
    malha("seda", MalhaDoAcrilico.seda(12))
    comparar("seda inteira", [Double(MalhaDoAcrilico.seda().indices.count)], [num(casos["sedaInteira"])])

    if passos.isEmpty { print("✗ não havia casos"); exit(1) }
    if falhas > 0 { print("✗ \(falhas) de \(comparados) números diferentes"); exit(1) }
    print("A capa em acrílico: \(comparados) números iguais aos do JavaScript, em \(passos.count) imagens.")
  }
}
