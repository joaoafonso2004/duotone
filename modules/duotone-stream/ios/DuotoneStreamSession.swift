import AVFoundation
import Foundation

/**
 * Uma faixa a tocar enquanto descarrega.
 *
 * O AVPlayer pede intervalos de bytes; da-se-lhe o que ja esta no disco e os
 * pedidos que vao alem disso ficam a espera ate o JS dizer que o ficheiro
 * cresceu (`cresceu`). Tudo corre numa fila so -- a mesma em que o AVFoundation
 * chama o delegate --, por isso nao ha estado partilhado entre threads.
 *
 * Os bytes saem as rondas, com um teto por pedido: um pedido "ate ao fim" de um
 * ficheiro ja completo despejava-o todo de uma vez, e o AVFoundation so
 * consegue cancelar entre rondas (o cancelamento chega por esta mesma fila).
 *
 * FORA DE ORDEM (20/12, 9.0.1). Alem do que ja esta seguido desde o inicio,
 * ha pedacos soltos mais a frente (`PedacosNoDisco`, em Puro/): o fim do
 * ficheiro chega logo a seguir ao inicio (`chegou`). O AVPlayer espreita o fim
 * de um mp4 antes de comecar a tocar; com a sessao so a servir por ordem, esse
 * pedido ficava a espera do download inteiro, e o som tambem (os
 * `primeira_nota` de 9 a 20/12: o som chegava sempre depois do ficheiro todo).
 * Um pedido dentro de um pedaco solto e servido ate ao fim dele; o que passa
 * dali espera, como sempre. Quando o inicio chega a um pedaco solto, os dois
 * juntam-se.
 *
 * SEM FRAGMENTOS (26/12). Mesmo assim o som esperava pelo ficheiro inteiro: o
 * AVFoundation le uma faixa em fragmentos ate ao fim antes de a dar como pronta.
 * No primeiro pedido decide-se se este ficheiro se traduz (`Mp4SemFragmentos`, em
 * Puro/): se sim, o AVPlayer ve um mp4 normal, com outro tamanho e outras posicoes,
 * e o disco continua igual. Se nao, serve-se o ficheiro como ate aqui. A decisao
 * nao muda a meio: o AVPlayer ja leu o tamanho.
 */
final class DuotoneStreamSession: NSObject, AVAssetResourceLoaderDelegate {
  let id: String
  let fila = DispatchQueue(label: "duotone.stream.sessao")

  private static let porLeitura: Int64 = 256 * 1024
  private static let porRonda: Int64 = 1024 * 1024
  private static let pedidosNoRelatorio = 12

  private let total: Int64
  private var leitor: FileHandle?
  /** O que ja esta no disco: o inicio seguido e os pedacos soltos (Puro/PedacosNoDisco.swift). */
  private var pedacos: PedacosNoDisco
  /** `sim` a partir do primeiro pedido, quando o ficheiro se deixa traduzir. */
  private var tradutor: Mp4SemFragmentos
  /** Quando o primeiro byte saiu para o AVPlayer, e quantos pedidos para la do que estava seguido houve no arranque. */
  private var primeiroServidoMs: Int = -1
  private var pedidosAlemAntesDoSom = 0
  private var fechada = false
  private var rondaMarcada = false
  private var pendentes: [AVAssetResourceLoadingRequest] = []
  private var pedidosVistos: [[String: Any]] = []
  private var servidos: Int64 = 0
  private let abertaEm = Date()

  init(id: String, ficheiro: URL, total: Int64) throws {
    self.id = id
    self.total = total
    self.pedacos = PedacosNoDisco(total: total)
    self.tradutor = Mp4SemFragmentos(total: Int(total))
    // Aberto ja: o JS pode apagar o `.part` (um ficheiro que nao se publica), e
    // quem o tem aberto continua a le-lo.
    self.leitor = try FileHandle(forReadingFrom: ficheiro)
    super.init()
  }

  // MARK: - Chamado pelo JS

  func cresceu(_ bytes: Int64) {
    fila.async {
      guard !self.fechada else { return }
      self.pedacos.cresceu(bytes)
      self.avancarTradutor()
      self.servir()
    }
  }

  /** Um pedaco [inicio, fim) ja esta no disco, mesmo com um buraco antes dele. */
  func chegou(_ inicio: Int64, _ fim: Int64) {
    fila.async {
      guard !self.fechada else { return }
      self.pedacos.chegou(inicio, fim)
      self.avancarTradutor()
      self.servir()
    }
  }

  func concluir() {
    fila.async {
      guard !self.fechada else { return }
      self.pedacos.concluir()
      self.avancarTradutor()
      self.servir()
    }
  }

  func fechar() {
    fila.async {
      guard !self.fechada else { return }
      self.fechada = true
      let erro = NSError(domain: NSURLErrorDomain, code: NSURLErrorCancelled, userInfo: nil)
      let aFechar = self.pendentes
      self.pendentes.removeAll()
      for pedido in aFechar where !pedido.isFinished && !pedido.isCancelled {
        pedido.finishLoading(with: erro)
      }
      try? self.leitor?.close()
      self.leitor = nil
    }
  }

  func diagnostico() -> String {
    return fila.sync { () -> String in
      let info: [String: Any] = [
        "pedidos": pedidosVistos,
        "servidos": Int(servidos),
        "disponiveis": Int(pedacos.seguidos),
        "soltos": pedacos.soltos.map { [Int($0.inicio), Int($0.fim)] },
        "primeiroServidoMs": primeiroServidoMs,
        "alemAntesDoSom": pedidosAlemAntesDoSom,
        "total": Int(total),
        "traduzido": tradutor.estado.rawValue,
        "porque": tradutor.motivo,
        "pendentes": pendentes.count,
        "fechada": fechada,
      ]
      guard let dados = try? JSONSerialization.data(withJSONObject: info, options: []),
            let texto = String(data: dados, encoding: .utf8) else {
        return ""
      }
      return texto
    }
  }

  // MARK: - AVAssetResourceLoaderDelegate

  func resourceLoader(
    _ resourceLoader: AVAssetResourceLoader,
    shouldWaitForLoadingOfRequestedResource loadingRequest: AVAssetResourceLoadingRequest
  ) -> Bool {
    guard !fechada else {
      return false
    }
    if tradutor.estado == .porVer {
      tradutor.preparar(Int(pedacos.seguidos), lerDoDisco)
    }
    // Nos primeiros bytes servidos (antes de o som poder comecar), quantos
    // pedidos foram para la do que estava seguido: e o que prova a espreitadela
    // ao fim, no `primeira_nota`.
    if let dados = loadingRequest.dataRequest, dados.requestedOffset > seguidosParaOMotor, servidos < 1024 * 1024 {
      pedidosAlemAntesDoSom += 1
    }
    anotar(loadingRequest)
    if let info = loadingRequest.contentInformationRequest {
      info.contentType = AVFileType.m4a.rawValue
      info.contentLength = totalParaOMotor
      info.isByteRangeAccessSupported = true
    }
    pendentes.append(loadingRequest)
    servir()
    return true
  }

  func resourceLoader(
    _ resourceLoader: AVAssetResourceLoader,
    didCancel loadingRequest: AVAssetResourceLoadingRequest
  ) {
    pendentes.removeAll { $0 === loadingRequest }
  }

  // MARK: - O que o AVPlayer ve

  /** Traduzido (mesmo que um fragmento tenha vindo estragado depois: as posicoes sao as da cabeca nova). */
  private var traduz: Bool {
    return tradutor.estado == .sim || tradutor.estado == .partido
  }

  private var totalParaOMotor: Int64 {
    return traduz ? Int64(tradutor.totalVirtual) : total
  }

  private var seguidosParaOMotor: Int64 {
    return traduz ? Int64(tradutor.prontoAte) : pedacos.seguidos
  }

  /** Ate onde ha bytes a partir de `cursor`, nas posicoes do AVPlayer. */
  private func prontoParaOMotor(_ cursor: Int64) -> Int64 {
    return traduz ? max(cursor, Int64(tradutor.prontoAte)) : pedacos.prontoDesde(cursor)
  }

  private func avancarTradutor() {
    guard tradutor.estado == .sim else { return }
    tradutor.avancar(Int(pedacos.seguidos), lerDoDisco)
  }

  private func lerDoDisco(_ desde: Int, _ quantos: Int) -> [UInt8] {
    guard let bytes = ler(desde: Int64(desde), quantos: quantos) else { return [] }
    return [UInt8](bytes)
  }

  private func lerParaOMotor(desde: Int64, quantos: Int) -> Data? {
    guard traduz else { return ler(desde: desde, quantos: quantos) }
    guard let bytes = tradutor.ler(Int(desde), quantos, lerDoDisco) else { return nil }
    return Data(bytes)
  }

  // MARK: - Servir

  private func servir() {
    rondaMarcada = false
    guard !fechada else { return }
    // Sobre uma copia: a lista so muda depois de se ter falado com todos.
    var haMais = false
    var arrumados: [AVAssetResourceLoadingRequest] = []
    for pedido in pendentes {
      if pedido.isCancelled || pedido.isFinished {
        arrumados.append(pedido)
        continue
      }
      let resultado = responder(pedido)
      if resultado.acabou {
        arrumados.append(pedido)
      } else if resultado.haMais {
        haMais = true
      }
    }
    if !arrumados.isEmpty {
      pendentes.removeAll { pedido in arrumados.contains { $0 === pedido } }
    }
    if haMais && !rondaMarcada {
      rondaMarcada = true
      fila.async { [weak self] in
        self?.servir()
      }
    }
  }

  /**
   * Da ao pedido, no maximo, uma ronda do que ja ha no disco. `acabou` quando
   * ficou completo; `haMais` quando ha bytes prontos que ficaram para a ronda
   * seguinte.
   */
  private func responder(_ pedido: AVAssetResourceLoadingRequest) -> (acabou: Bool, haMais: Bool) {
    guard let dados = pedido.dataRequest else {
      pedido.finishLoading()
      return (true, false)
    }
    let pedidoAte: Int64 = dados.requestsAllDataToEndOfResource
      ? totalParaOMotor
      : dados.requestedOffset + Int64(dados.requestedLength)
    let fim = min(pedidoAte, totalParaOMotor)
    var cursor = dados.currentOffset
    if cursor >= fim {
      pedido.finishLoading()
      return (true, false)
    }
    let pronto = min(fim, prontoParaOMotor(cursor))
    if pronto <= cursor {
      // Um fragmento estragado: o que falta nunca vai chegar. Com o erro, o JS passa para
      // o ficheiro no mesmo ponto; a espera, a musica ficava parada.
      if tradutor.estado == .partido {
        pedido.finishLoading(with: NSError(domain: NSURLErrorDomain, code: NSURLErrorCannotDecodeRawData, userInfo: nil))
        return (true, false)
      }
      return (false, false)
    }
    let ate = min(pronto, cursor + DuotoneStreamSession.porRonda)
    while cursor < ate {
      let quantos = Int(min(ate - cursor, DuotoneStreamSession.porLeitura))
      guard let bytes = lerParaOMotor(desde: cursor, quantos: quantos), !bytes.isEmpty else {
        break
      }
      dados.respond(with: bytes)
      cursor += Int64(bytes.count)
      servidos += Int64(bytes.count)
      if primeiroServidoMs < 0 {
        primeiroServidoMs = Int(Date().timeIntervalSince(abertaEm) * 1000)
      }
    }
    if cursor >= fim {
      pedido.finishLoading()
      return (true, false)
    }
    return (false, cursor < pronto)
  }

  private func ler(desde: Int64, quantos: Int) -> Data? {
    guard let leitor = leitor, desde >= 0 else {
      return nil
    }
    do {
      try leitor.seek(toOffset: UInt64(desde))
      return try leitor.read(upToCount: quantos)
    } catch {
      return nil
    }
  }

  /** Os primeiros pedidos de cada sessao: e por eles que se ve, no aparelho, o que o AVPlayer fez. */
  private func anotar(_ pedido: AVAssetResourceLoadingRequest) {
    guard pedidosVistos.count < DuotoneStreamSession.pedidosNoRelatorio else { return }
    var linha: [String: Any] = [
      "ms": Int(Date().timeIntervalSince(abertaEm) * 1000),
      "info": pedido.contentInformationRequest != nil,
      "havia": Int(seguidosParaOMotor),
    ]
    if let dados = pedido.dataRequest {
      linha["de"] = Int(dados.requestedOffset)
      linha["quantos"] = dados.requestsAllDataToEndOfResource ? -1 : dados.requestedLength
      linha["solto"] = !traduz && pedacos.numSolto(dados.requestedOffset)
    }
    pedidosVistos.append(linha)
  }
}
