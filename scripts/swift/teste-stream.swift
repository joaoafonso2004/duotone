import Foundation

/**
 * A conta dos pedacos da sessao do stream (`modules/duotone-stream/ios/Puro/PedacosNoDisco.swift`)
 * contra o JavaScript (`src/lib/pedacosNoDisco.ts`): os casos de
 * `gerar-casos-stream.ts` dizem, depois de cada operacao, o inicio seguido, os
 * pedacos soltos e ate onde ha bytes a partir de varias posicoes; o Swift tem de
 * dizer o mesmo. E isto que decide o que o AVPlayer recebe e quando.
 *
 * E o tradutor (`Mp4SemFragmentos`, 26/12) contra o `src/lib/mp4SemFragmentos.ts`: a mesma
 * decisao, as mesmas contas em cada passo e os mesmos bytes.
 *
 * O Windows nao compila Swift; corre no CI (`.github/workflows/swift-puro.yml`):
 *   swiftc -O -parse-as-library <os .swift de modules/duotone-stream/ios/Puro> scripts/swift/teste-stream.swift -o teste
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

/** FNV-1a de 32 bits, como no gerador dos casos. */
func fnv(_ b: [UInt8]) -> Int64 {
  var h: UInt32 = 0x811c_9dc5
  for x in b { h = (h ^ UInt32(x)) &* 0x0100_0193 }
  return Int64(h)
}

/** Quantos m4a deram diferente, e quantos passos se viram. */
func compararTraducoes(_ pasta: URL) -> (falhas: Int, ficheiros: Int, passos: Int) {
  guard let dados = try? Data(contentsOf: pasta.appendingPathComponent("traducoes.json")),
        let casos = try? JSONSerialization.jsonObject(with: dados) as? [[String: Any]]
  else { fatalError("nao li as traducoes") }
  var falhas = 0
  var vistos = 0
  for caso in casos {
    let nome = caso["nome"] as? String ?? "?"
    guard let conteudo = try? Data(contentsOf: pasta.appendingPathComponent(caso["ficheiro"] as? String ?? "?"))
    else { fatalError("nao li o m4a de \(nome)") }
    let bytes = [UInt8](conteudo)
    let ler: Mp4SemFragmentos.Ler = { desde, quantos in
      let de = min(max(0, desde), bytes.count)
      return Array(bytes[de..<min(bytes.count, de + max(0, quantos))])
    }
    var t = Mp4SemFragmentos(total: bytes.count)
    passos: for (i, passo) in (caso["passos"] as? [[String: Any]] ?? []).enumerated() {
      vistos += 1
      let seguidos = Int(n64(passo["seguidos"]))
      if i == 0 { t.preparar(seguidos, ler) } else { t.avancar(seguidos, ler) }
      let temos = [t.estado == .nao ? 0 : t.amostras, t.prontas, t.totalVirtual, t.prontoAte].map { Int64($0) }
      let queremos = ["amostras", "prontas", "totalVirtual", "prontoAte"].map { n64(passo[$0]) }
      let estado = passo["estado"] as? String ?? "?"
      let motivo = passo["motivo"] as? String ?? "?"
      if t.estado.rawValue != estado || t.motivo != motivo || temos != queremos {
        falhas += 1
        print("  FALHOU - \(nome), passo \(i + 1): \(t.estado.rawValue) \(t.motivo) \(temos) (JS \(estado) \(motivo) \(queremos))")
        break passos
      }
      for sonda in passo["sondas"] as? [[Any]] ?? [] {
        let lido = t.ler(Int(n64(sonda[0])), Int(n64(sonda[1])), ler) ?? []
        if Int64(lido.count) != n64(sonda[2]) || fnv(lido) != n64(sonda[3]) {
          falhas += 1
          print("  FALHOU - \(nome), passo \(i + 1): bytes diferentes em \(sonda)")
          break passos
        }
      }
    }
  }
  return (falhas, casos.count, vistos)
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
    let traducoes = compararTraducoes(URL(fileURLWithPath: args[1]))
    falhas += traducoes.falhas
    print("\(traducoes.ficheiros) m4a, \(traducoes.passos) passos do tradutor")
    if falhas > 0 {
      print("\(falhas) caso(s) diferentes do JavaScript.")
      exit(1)
    }
    print("\(casos.count) casos, \(verificados) posições: o Swift dá o mesmo que o JavaScript.")
  }
}
