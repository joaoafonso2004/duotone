/**
 * O que ja esta no disco de um ficheiro que chega fora de ordem (20/12, 9.0.1).
 *
 * A conta da sessao do stream (`DuotoneStreamSession`): o AVPlayer pede
 * intervalos de bytes, e a sessao so lhe da os que ja la estao. Alem do inicio
 * seguido (`seguidos`) ha pedacos SOLTOS mais a frente -- o fim do ficheiro, que
 * o download pede logo com o inicio porque o AVPlayer o espreita antes de tocar.
 * Um pedido dentro de um solto e servido ate ao fim dele; o resto espera. Quando
 * o inicio chega a um solto, juntam-se.
 *
 * E a mesma conta do `src/lib/pedacosNoDisco.ts`. O CI corre os dois sobre os
 * mesmos casos (`scripts/swift/gerar-casos-stream.ts`, `teste-stream.swift`).
 * Sem nada do iOS, para compilar em Linux.
 */
struct PedacosNoDisco {
  let total: Int64
  private(set) var seguidos: Int64 = 0
  /** Pedacos [inicio, fim) depois de `seguidos`, por ordem, sem se tocarem. */
  private(set) var soltos: [(inicio: Int64, fim: Int64)] = []

  init(total: Int64) {
    self.total = max(0, total)
  }

  /** Os soltos que ja tocam no inicio passam a fazer parte dele; os que se tocam juntam-se. */
  private mutating func arrumar() {
    let ordenados = soltos.sorted { $0.inicio < $1.inicio }
    var restam: [(inicio: Int64, fim: Int64)] = []
    for pedaco in ordenados {
      if pedaco.inicio <= seguidos {
        seguidos = max(seguidos, pedaco.fim)
      } else if let ultimo = restam.last, pedaco.inicio <= ultimo.fim {
        restam[restam.count - 1] = (inicio: ultimo.inicio, fim: max(ultimo.fim, pedaco.fim))
      } else {
        restam.append(pedaco)
      }
    }
    soltos = restam
  }

  /** O inicio seguido cresceu ate `bytes` (nunca anda para tras). */
  mutating func cresceu(_ bytes: Int64) {
    seguidos = max(seguidos, min(bytes, total))
    arrumar()
  }

  /** Um pedaco [inicio, fim) ja esta no disco, com um buraco antes dele. */
  mutating func chegou(_ inicio: Int64, _ fim: Int64) {
    let de = max(0, inicio)
    let ate = min(fim, total)
    guard ate > de else { return }
    soltos.append((inicio: de, fim: ate))
    arrumar()
  }

  /** O ficheiro esta todo no disco. */
  mutating func concluir() {
    seguidos = total
    soltos.removeAll()
  }

  /** Ate onde ha bytes seguidos a partir de `cursor` (o proprio `cursor` quando nao ha nenhum). */
  func prontoDesde(_ cursor: Int64) -> Int64 {
    if cursor < seguidos { return seguidos }
    for pedaco in soltos where cursor >= pedaco.inicio && cursor < pedaco.fim {
      return pedaco.fim
    }
    return cursor
  }

  /** O byte `offset` esta num pedaco solto. */
  func numSolto(_ offset: Int64) -> Bool {
    return soltos.contains { offset >= $0.inicio && offset < $0.fim }
  }
}
