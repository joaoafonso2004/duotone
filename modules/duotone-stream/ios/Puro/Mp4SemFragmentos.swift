/**
 * Um m4a em fragmentos, servido ao AVPlayer como um mp4 normal (26/12).
 *
 * O AVFoundation so da uma faixa em fragmentos como pronta depois de ler o ficheiro
 * inteiro. Aqui monta-se uma cabeca completa so com a duracao (que o `sidx` traz), porque
 * todas as amostras passam a ter `tamanhoFixo`, com enchimento no fim de cada uma. No disco
 * continua o ficheiro de sempre. A historia e as razoes estao no `src/lib/mp4SemFragmentos.ts`,
 * que faz EXATAMENTE esta conta: o CI corre os dois sobre os mesmos casos
 * (`scripts/swift/gerar-casos-stream.ts`, `teste-stream.swift`). Mexer aqui e mexer la.
 *
 * Sem nada do iOS, para compilar em Linux.
 */
struct Mp4SemFragmentos {
  static let tamanhoFixo = 1536
  static let amostrasPorBloco = 43
  static let faltasNoFim = 8
  private static let sobraNoFim = 4096
  private static let maxCabeca = 1024 * 1024
  private static let maxMoof = 4 * 1024 * 1024
  private static let maxCaixas = 64
  private static let maxVirtual = 0x7fff_ffff

  /** Le do disco. Menos bytes do que os pedidos e um erro de leitura. */
  typealias Ler = (_ desde: Int, _ quantos: Int) -> [UInt8]

  enum Estado: String {
    case porVer = "por-ver"
    case sim
    case nao
    case partido
  }

  private struct Recusa: Error {
    let motivo: String
  }

  private struct Caixa {
    let tipo: String
    let inicio: Int
    let corpo: Int
    let fim: Int
  }

  private struct Fragmento {
    var inicios: [Int] = []
    var tamanhos: [Int] = []
    var duracao = 0
    var base = 0
  }

  let total: Int
  private(set) var estado = Estado.porVer
  /** Porque e que nao se traduz, ou o que partiu. */
  private(set) var motivo = ""
  /** Quantas amostras a cabeca promete. */
  private(set) var amostras = 0
  /** Quantas delas ja estao inteiras no disco. */
  private(set) var prontas = 0
  /** O tamanho do ficheiro que o AVPlayer ve. */
  private(set) var totalVirtual = 0
  private var cabeca: [UInt8] = []
  private var inicios: [Int] = []
  private var tamanhos: [Int] = []
  /** A proxima caixa de topo por ver. */
  private var cursor = 0
  private var trexDuracao = 0
  private var trexTamanho = 0

  init(total: Int) {
    self.total = total
  }

  // MARK: - Chamado pela sessao

  /** Decide, com o que ja esta seguido no disco, se este ficheiro se traduz. Uma vez so. */
  @discardableResult
  mutating func preparar(_ seguidos: Int, _ ler: Ler) -> Bool {
    if estado != .porVer { return estado == .sim }
    do {
      try montar(seguidos, ler)
      estado = .sim
    } catch {
      estado = .nao
      motivo = (error as? Recusa)?.motivo ?? "erro"
      return false
    }
    avancar(seguidos, ler)
    return true
  }

  /** Mais bytes seguidos no disco: le os fragmentos que chegaram e conta as amostras prontas. */
  mutating func avancar(_ seguidos: Int, _ ler: Ler) {
    guard estado == .sim else { return }
    do {
      try indexar(seguidos, ler)
    } catch {
      estado = .partido
      motivo = (error as? Recusa)?.motivo ?? "erro"
    }
    while prontas < inicios.count && inicios[prontas] + tamanhos[prontas] <= seguidos {
      prontas += 1
    }
    if estado != .sim || seguidos < total || prontas == amostras { return }
    if prontas > 0 && amostras - prontas <= Mp4SemFragmentos.faltasNoFim {
      prontas = amostras
    } else {
      estado = .partido
      motivo = "faltam"
    }
  }

  /** Ate onde o ficheiro virtual se pode ler, a contar do 0. */
  var prontoAte: Int {
    return cabeca.count + prontas * Mp4SemFragmentos.tamanhoFixo
  }

  /** Os bytes [desde, desde + quantos) do ficheiro virtual, ate ao `prontoAte`; `nil` se o disco nao os deu. */
  func ler(_ desde: Int, _ quantos: Int, _ doDisco: Ler) -> [UInt8]? {
    let fixo = Mp4SemFragmentos.tamanhoFixo
    let ate = min(desde + quantos, prontoAte)
    if desde < 0 || ate <= desde { return [] }
    var saida = [UInt8](repeating: 0, count: ate - desde)
    let c = cabeca.count
    if desde < c {
      let fimDaCabeca = min(ate, c)
      saida.replaceSubrange(0..<(fimDaCabeca - desde), with: cabeca[desde..<fimDaCabeca])
    }
    if ate <= c { return saida }
    var k = (max(desde, c) - c) / fixo
    let fim = (ate - c + fixo - 1) / fixo
    while k < fim {
      // As amostras seguidas no disco leem-se de uma vez.
      let primeira = min(k, inicios.count - 1)
      var ultima = primeira
      while ultima + 1 < inicios.count && ultima + 1 - primeira + k < fim
        && inicios[ultima + 1] == inicios[ultima] + tamanhos[ultima] {
        ultima += 1
      }
      let de = inicios[primeira]
      let n = inicios[ultima] + tamanhos[ultima] - de
      let lido = doDisco(de, n)
      if lido.count != n { return nil }
      for i in primeira...ultima {
        let v = c + k * fixo
        let a = max(v, desde)
        let b = min(v + tamanhos[i], ate)
        if b > a {
          let origem = inicios[i] - de
          saida.replaceSubrange((a - desde)..<(b - desde), with: lido[(origem + a - v)..<(origem + b - v)])
        }
        k += 1
      }
    }
    return saida
  }

  // MARK: - Os fragmentos

  private mutating func indexar(_ seguidos: Int, _ ler: Ler) throws {
    while inicios.count < amostras && cursor < total {
      let o = cursor
      if o + 8 > seguidos { return }
      let c = try Mp4SemFragmentos.lerTudo(ler, o, 8)
      var n = try Mp4SemFragmentos.u32(c, 0)
      let tipo = Mp4SemFragmentos.tipoEm(c, 4)
      var h = 8
      if n == 1 {
        if o + 16 > seguidos { return }
        n = try Mp4SemFragmentos.u64(try Mp4SemFragmentos.lerTudo(ler, o + 8, 8), 0)
        h = 16
      } else if n == 0 {
        n = total - o
      }
      if n < h || o + n > total { throw Recusa(motivo: "caixas") }
      if tipo == "moof" {
        if h != 8 || n > Mp4SemFragmentos.maxMoof { throw Recusa(motivo: "moof") }
        if o + n > seguidos { return }
        _ = try juntarMoof(try Mp4SemFragmentos.lerTudo(ler, o, n), o)
      }
      cursor = o + n
    }
  }

  private mutating func juntarMoof(_ b: [UInt8], _ onde: Int) throws -> Fragmento {
    var depoisDe = 0
    if let i = inicios.last, let t = tamanhos.last { depoisDe = i + t }
    let f = try Mp4SemFragmentos.lerMoof(b, onde, total, trexDuracao, trexTamanho, depoisDe)
    let cabem = min(f.inicios.count, amostras - inicios.count)
    inicios.append(contentsOf: f.inicios.prefix(cabem))
    tamanhos.append(contentsOf: f.tamanhos.prefix(cabem))
    return f
  }

  /** As amostras de um `moof` (`b`, que no ficheiro esta em `onde`). `depoisDe`: o fim da ultima que ja se tinha. */
  private static func lerMoof(
    _ b: [UInt8], _ onde: Int, _ total: Int, _ trexDuracao: Int, _ trexTamanho: Int, _ depoisDe: Int
  ) throws -> Fragmento {
    let traf = try uma(try caixas(b, 8, b.count), "traf")
    let dentro = try caixas(b, traf.corpo, traf.fim)
    let tfhd = try uma(dentro, "tfhd")
    let f = try u32(b, tfhd.corpo) & 0xffffff
    var p = tfhd.corpo + 8
    var base = onde
    var tamanho = trexTamanho
    var saida = Fragmento()
    saida.duracao = trexDuracao
    if f & 0x1 != 0 { base = try u64(b, p); p += 8 }
    if f & 0x2 != 0 { p += 4 }
    if f & 0x8 != 0 { saida.duracao = try u32(b, p); p += 4 }
    if f & 0x10 != 0 { tamanho = try u32(b, p); p += 4 }
    if p > tfhd.fim { throw Recusa(motivo: "curto") }
    if let tfdt = dentro.first(where: { $0.tipo == "tfdt" }) {
      let versao = try u32(b, tfdt.corpo) >> 24
      if versao == 1 {
        saida.base = try u64(b, tfdt.corpo + 4)
      } else {
        saida.base = try u32(b, tfdt.corpo + 4)
      }
    }

    var cursor = -1
    var ultimo = max(depoisDe, onde + b.count)
    for trun in dentro where trun.tipo == "trun" {
      let g = try u32(b, trun.corpo) & 0xffffff
      let quantas = try u32(b, trun.corpo + 4)
      var q = trun.corpo + 8
      if g & 0x1 != 0 {
        // Com sinal.
        let avanco = try u32(b, q)
        cursor = base + Int(Int32(truncatingIfNeeded: avanco))
        q += 4
      }
      if g & 0x4 != 0 { q += 4 }
      if cursor < 0 { throw Recusa(motivo: "sem-offset") }
      let campos = [0x100, 0x200, 0x400, 0x800].filter { g & $0 != 0 }.count
      // Sem nada por amostra, a contagem nao tem limite no proprio `trun`: o do ficheiro chega.
      if quantas > total || q + quantas * campos * 4 > trun.fim { throw Recusa(motivo: "trun") }
      for _ in 0..<quantas {
        var n = tamanho
        if g & 0x100 != 0 { q += 4 }
        if g & 0x200 != 0 { n = try u32(b, q); q += 4 }
        if g & 0x400 != 0 { q += 4 }
        if g & 0x800 != 0 { q += 4 }
        if n < 1 || n > tamanhoFixo { throw Recusa(motivo: "amostra") }
        if cursor < ultimo || cursor + n > total { throw Recusa(motivo: "fora") }
        saida.inicios.append(cursor)
        saida.tamanhos.append(n)
        cursor += n
        ultimo = cursor
      }
    }
    if saida.inicios.isEmpty { throw Recusa(motivo: "vazio") }
    return saida
  }

  /** A duracao que o `sidx` soma, ou `nil` se esta caixa nao e o indice do ficheiro inteiro. */
  private static func duracaoDoIndice(
    _ b: [UInt8], _ c: Caixa, _ escala: Int, _ primeiroMoof: Int, _ total: Int
  ) throws -> Int? {
    if c.fim - c.corpo < 36 { return nil }
    let v = Int(b[c.corpo])
    if v > 1 { return nil }
    if try u32(b, c.corpo + 8) != escala { return nil }
    // O avanco ate ao primeiro fragmento: 32 bits na versao 0, 64 na 1.
    if v == 1, try u32(b, c.corpo + 20) != 0 { return nil }
    let avanco = try u32(b, c.corpo + (v == 0 ? 16 : 24))
    let conta = c.corpo + (v == 0 ? 20 : 28)
    let quantas = try u32(b, conta)
    if quantas < 1 || quantas > 0xffff || conta + 4 + quantas * 12 != c.fim { return nil }
    var bytes = c.fim + avanco
    if bytes != primeiroMoof { return nil }
    var duracao = 0
    for i in 0..<quantas {
      let n = try u32(b, conta + 4 + i * 12)
      if n >= 0x8000_0000 { return nil }
      bytes += n
      duracao += try u32(b, conta + 8 + i * 12)
    }
    // Uma caixa pequena depois do ultimo fragmento (o `mfra`) nao e som.
    guard bytes <= total, total - bytes <= sobraNoFim, duracao > 0, duracao <= 0xffff_ffff else { return nil }
    return duracao
  }

  // MARK: - A cabeca

  private mutating func montar(_ seguidos: Int, _ ler: Ler) throws {
    typealias M = Mp4SemFragmentos
    // 1. A cabeca: tudo ate ao primeiro moof, que tem de estar inteiro no disco.
    var topo: [Caixa] = []
    var moof = -1
    var fimDoMoof = 0
    var o = 0
    while moof < 0 {
      if topo.count >= M.maxCaixas || o > M.maxCabeca { throw Recusa(motivo: "cabeca") }
      if o + 8 > seguidos { throw Recusa(motivo: "por-chegar") }
      let c = try M.lerTudo(ler, o, 8)
      let n = try M.u32(c, 0)
      let tipo = M.tipoEm(c, 4)
      if n < 8 || tipo == "mdat" { throw Recusa(motivo: "cabeca") }
      if tipo == "moof" {
        if n > M.maxMoof { throw Recusa(motivo: "moof") }
        moof = o
        fimDoMoof = o + n
      } else {
        topo.append(Caixa(tipo: tipo, inicio: o, corpo: o + 8, fim: o + n))
      }
      o += n
    }
    if moof > M.maxCabeca { throw Recusa(motivo: "cabeca") }
    if fimDoMoof > seguidos { throw Recusa(motivo: "por-chegar") }
    let b = try M.lerTudo(ler, 0, moof)

    // 2. O moov: uma faixa de som em AAC, e as escalas.
    let moov = try M.uma(topo, "moov")
    let noMoov = try M.caixas(b, moov.corpo, moov.fim)
    let mvhd = try M.uma(noMoov, "mvhd")
    let trak = try M.uma(noMoov, "trak")
    let mvex = try M.uma(noMoov, "mvex")
    let trex = try M.uma(try M.caixas(b, mvex.corpo, mvex.fim), "trex")
    let noTrak = try M.caixas(b, trak.corpo, trak.fim)
    let tkhd = try M.uma(noTrak, "tkhd")
    let mdia = try M.uma(noTrak, "mdia")
    let noMdia = try M.caixas(b, mdia.corpo, mdia.fim)
    let mdhd = try M.uma(noMdia, "mdhd")
    let hdlr = try M.uma(noMdia, "hdlr")
    let minf = try M.uma(noMdia, "minf")
    let noMinf = try M.caixas(b, minf.corpo, minf.fim)
    let smhd = try M.uma(noMinf, "smhd")
    let dinf = try M.uma(noMinf, "dinf")
    let stbl = try M.uma(noMinf, "stbl")
    let stsd = try M.uma(try M.caixas(b, stbl.corpo, stbl.fim), "stsd")
    for c in [mvhd, tkhd, mdhd] {
      let versao = try M.u32(b, c.corpo) >> 24
      if versao != 0 { throw Recusa(motivo: "versao") }
    }
    let escalaDoFilme = try M.u32(b, mvhd.corpo + 12)
    let escala = try M.u32(b, mdhd.corpo + 12)
    if escalaDoFilme == 0 || escala == 0 { throw Recusa(motivo: "escala") }
    if stsd.fim - stsd.corpo < 36 { throw Recusa(motivo: "codec") }
    let entradas = try M.u32(b, stsd.corpo + 4)
    if entradas != 1 || M.tipoEm(b, stsd.corpo + 12) != "mp4a" { throw Recusa(motivo: "codec") }
    let canais = try M.u32(b, stsd.corpo + 32) >> 16
    if canais < 1 || canais > 2 { throw Recusa(motivo: "canais") }
    trexDuracao = try M.u32(b, trex.corpo + 12)
    trexTamanho = try M.u32(b, trex.corpo + 16)

    // 3. Quanto dura: o indice, que tem de bater certo com o ficheiro inteiro.
    var duracao = 0
    for c in topo where c.tipo == "sidx" || c.tipo == "free" {
      duracao = try M.duracaoDoIndice(b, c, escala, moof, total) ?? duracao
    }
    if duracao == 0 { throw Recusa(motivo: "sem-indice") }

    // 4. O primeiro fragmento: a duracao de cada amostra, e se comeca no 0.
    amostras = Int.max
    let primeiro = try juntarMoof(try M.lerTudo(ler, moof, fimDoMoof - moof), moof)
    if primeiro.base != 0 { throw Recusa(motivo: "inicio") }
    let cada = primeiro.duracao
    if cada == 0 { throw Recusa(motivo: "duracao") }
    let n = (duracao + cada - 1) / cada
    if inicios.count > n { throw Recusa(motivo: "duracao") }
    amostras = n
    cursor = fimDoMoof

    // 5. A cabeca nova. A duracao no filme: arredondada, sem passar pelos decimais.
    let doFilme = try M.naEscala(duracao, escalaDoFilme, escala)
    let ultima = duracao - (n - 1) * cada
    var ritmo: [Int] = [n, cada]
    if ultima != cada {
      ritmo = n == 1 ? [1, ultima] : [n - 1, cada, 1, ultima]
    }
    if n * M.tamanhoFixo > M.maxVirtual - M.maxCabeca * 4 { throw Recusa(motivo: "longa") }
    let blocos = (n + M.amostrasPorBloco - 1) / M.amostrasPorBloco
    let resto = n % M.amostrasPorBloco
    var porBloco: [Int] = [1, min(n, M.amostrasPorBloco), 1]
    if blocos > 1 && resto != 0 {
      porBloco += [blocos, resto, 1]
    }
    let filme = try M.comNumero(b, mvhd, 16, doFilme)
    let faixa = try M.comNumero(b, tkhd, 20, doFilme)
    let media = try M.comNumero(b, mdhd, 16, duracao)

    func comeco(_ som: Int) -> [UInt8] {
      let onde = (0..<blocos).map { som + $0 * M.amostrasPorBloco * M.tamanhoFixo }
      let tabela = M.caixa("stbl", [
        Array(b[stsd.inicio..<stsd.fim]),
        M.caixa("stts", [M.numeros([0, ritmo.count / 2] + ritmo)]),
        M.caixa("stsc", [M.numeros([0, porBloco.count / 3] + porBloco)]),
        M.caixa("stsz", [M.numeros([0, M.tamanhoFixo, n])]),
        M.caixa("stco", [M.numeros([0, blocos] + onde)]),
      ])
      let noMinfNovo = M.caixa("minf", [
        Array(b[smhd.inicio..<smhd.fim]), Array(b[dinf.inicio..<dinf.fim]), tabela,
      ])
      let noMdiaNovo = M.caixa("mdia", [media, Array(b[hdlr.inicio..<hdlr.fim]), noMinfNovo])
      let marca = M.caixa("ftyp", [Array("M4A ".utf8), M.numeros([0]), Array("M4A mp42isom".utf8)])
      let cabecalhoDoSom = M.numeros([8 + n * M.tamanhoFixo]) + Array("mdat".utf8)
      return marca + M.caixa("moov", [filme, M.caixa("trak", [faixa, noMdiaNovo])]) + cabecalhoDoSom
    }
    cabeca = comeco(comeco(0).count)
    totalVirtual = cabeca.count + n * M.tamanhoFixo
  }

  /** `duracao` da escala `de` para a escala `para`, arredondada. */
  private static func naEscala(_ duracao: Int, _ para: Int, _ de: Int) throws -> Int {
    // Os dois sao de 32 bits: o dobro do produto pode passar de 63.
    let (produto, passou) = duracao.multipliedReportingOverflow(by: para)
    guard !passou, produto <= (Int.max - de) / 2 else { throw Recusa(motivo: "escala") }
    let r = (2 * produto + de) / (2 * de)
    if r > 0xffff_ffff { throw Recusa(motivo: "escala") }
    return r
  }

  // MARK: - Bytes

  private static func lerTudo(_ ler: Ler, _ desde: Int, _ quantos: Int) throws -> [UInt8] {
    let b = ler(desde, quantos)
    if b.count != quantos { throw Recusa(motivo: "leitura") }
    return b
  }

  private static func u32(_ b: [UInt8], _ o: Int) throws -> Int {
    if o < 0 || o + 4 > b.count { throw Recusa(motivo: "curto") }
    var v = 0
    for i in o..<(o + 4) {
      v = v << 8 | Int(b[i])
    }
    return v
  }

  /** 64 bits, so com a metade de cima a zero. */
  private static func u64(_ b: [UInt8], _ o: Int) throws -> Int {
    if try u32(b, o) != 0 { throw Recusa(motivo: "64-bits") }
    return try u32(b, o + 4)
  }

  /** Quem chama ja garantiu os 4 bytes. */
  private static func tipoEm(_ b: [UInt8], _ o: Int) -> String {
    return String(b[o..<(o + 4)].map { Character(UnicodeScalar($0)) })
  }

  /** As caixas de [de, ate), que tem de o encher a justa. */
  private static func caixas(_ b: [UInt8], _ de: Int, _ ate: Int) throws -> [Caixa] {
    var lista: [Caixa] = []
    var o = de
    while o < ate {
      if lista.count >= maxCaixas || o + 8 > ate { throw Recusa(motivo: "caixas") }
      let n = try u32(b, o)
      if n < 8 || o + n > ate { throw Recusa(motivo: "caixas") }
      lista.append(Caixa(tipo: tipoEm(b, o + 4), inicio: o, corpo: o + 8, fim: o + n))
      o += n
    }
    return lista
  }

  private static func uma(_ lista: [Caixa], _ tipo: String) throws -> Caixa {
    let certas = lista.filter { $0.tipo == tipo }
    guard certas.count == 1, let c = certas.first else { throw Recusa(motivo: "sem-\(tipo)") }
    return c
  }

  private static func numeros(_ valores: [Int]) -> [UInt8] {
    var b: [UInt8] = []
    b.reserveCapacity(valores.count * 4)
    for v in valores {
      b.append(UInt8(truncatingIfNeeded: v >> 24))
      b.append(UInt8(truncatingIfNeeded: v >> 16))
      b.append(UInt8(truncatingIfNeeded: v >> 8))
      b.append(UInt8(truncatingIfNeeded: v))
    }
    return b
  }

  private static func caixa(_ tipo: String, _ partes: [[UInt8]]) -> [UInt8] {
    let corpo = partes.flatMap { $0 }
    return numeros([corpo.count + 8]) + Array(tipo.utf8) + corpo
  }

  /** A caixa tal e qual, com um numero de 32 bits trocado. */
  private static func comNumero(_ b: [UInt8], _ c: Caixa, _ noCorpo: Int, _ valor: Int) throws -> [UInt8] {
    if c.corpo + noCorpo + 4 > c.fim { throw Recusa(motivo: "curto") }
    var copia = Array(b[c.inicio..<c.fim])
    copia.replaceSubrange((8 + noCorpo)..<(12 + noCorpo), with: numeros([valor]))
    return copia
  }
}
