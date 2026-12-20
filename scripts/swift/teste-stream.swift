import Foundation

/**
 * A conta dos pedacos da sessao do stream (`modules/duotone-stream/ios/Puro/PedacosNoDisco.swift`)
 * contra o JavaScript (`src/lib/pedacosNoDisco.ts`): os casos de
 * `gerar-casos-stream.ts` dizem, depois de cada operacao, o inicio seguido, os
 * pedacos soltos e ate onde ha bytes a partir de varias posicoes; o Swift tem de
 * dizer o mesmo. E isto que decide o que o AVPlayer recebe e quando.
 *
 * O Windows nao compila Swift; corre no CI (`.github/workflows/swift-puro.yml`):
 *   swiftc -O -parse-as-library modules/duotone-stream/ios/Puro/PedacosNoDisco.swift scripts/swift/teste-stream.swift -o teste
 *   ./teste <pasta dos casos>
 */

/** Um numero do JSON, venha ele como vier (o Foundation do Linux nao o da como NSNumber). */
func n64(_ v: Any?) -> Int64 {
  if let n = v as? Int { return Int64(n) }
  if let n = v as? Int64 { return n }
  if let n = v as? Double { return Int64(n) }
  if let n = v as? NSNumber { return n.int64Value }
  return Int64.min
}

func booleano(_ v: Any?) -> Bool {
  if let b = v as? Bool { return b }
  if let n = v as? NSNumber { return n.boolValue }
  return false
}

@main
struct TesteStream {
  static func main() {
    let args = CommandLine.arguments
    guard args.count == 2 else { print("uso: teste-stream <pasta dos casos>"); exit(2) }
    let url = URL(fileURLWithPath: args[1]).appendingPathComponent("stream.json")
    guard let dados = try? Data(contentsOf: url),
          let casos = try? JSONSerialization.jsonObject(with: dados) as? [[String: Any]]
    else { fatalError("não li \(url.path)") }

    var falhas = 0
    var verificados = 0
    for caso in casos {
      let nome = caso["nome"] as? String ?? "?"
      var pedacos = PedacosNoDisco(total: n64(caso["total"]))
      let passos = caso["passos"] as? [[String: Any]] ?? []
      passoAPasso: for (i, passo) in passos.enumerated() {
        let op = passo["op"] as? [Any] ?? []
        switch op.first as? String {
        case "cresceu": pedacos.cresceu(n64(op[1]))
        case "chegou": pedacos.chegou(n64(op[1]), n64(op[2]))
        case "concluir": pedacos.concluir()
        default: fatalError("operação desconhecida em \(nome)")
        }
        let seguidos = n64(passo["seguidos"])
        let soltos = (passo["soltos"] as? [[Any]] ?? []).map { (n64($0[0]), n64($0[1])) }
        let temos = pedacos.soltos.map { ($0.inicio, $0.fim) }
        if pedacos.seguidos != seguidos || temos.count != soltos.count
          || zip(temos, soltos).contains(where: { par in par.0.0 != par.1.0 || par.0.1 != par.1.1 }) {
          falhas += 1
          print("  FALHOU - \(nome), passo \(i + 1) \(op): seguidos \(pedacos.seguidos) (JS \(seguidos)), soltos \(temos) (JS \(soltos))")
          break passoAPasso
        }
        for sonda in passo["sondas"] as? [[Any]] ?? [] {
          let posicao = n64(sonda[0])
          let pronto = n64(sonda[1])
          let solto = booleano(sonda[2])
          verificados += 1
          if pedacos.prontoDesde(posicao) != pronto || pedacos.numSolto(posicao) != solto {
            falhas += 1
            print("  FALHOU - \(nome), passo \(i + 1), posição \(posicao): pronto \(pedacos.prontoDesde(posicao)) (JS \(pronto)), solto \(pedacos.numSolto(posicao)) (JS \(solto))")
            break passoAPasso
          }
        }
      }
    }
    if falhas > 0 {
      print("\(falhas) caso(s) diferentes do JavaScript.")
      exit(1)
    }
    print("\(casos.count) casos, \(verificados) posições: o Swift dá o mesmo que o JavaScript.")
  }
}
