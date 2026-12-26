import AVFoundation
import Foundation

/**
 * Ensaio (26/12): quanto tempo o AVFoundation leva a saber a duracao, e a tocar, com so o
 * principio do ficheiro no disco. Usa a sessao da app (`DuotoneStreamSession`): 256 KB e os
 * ultimos 64 KB logo, o resto aos `CHEGA_AOS` segundos. Uma linha de JSON por corrida.
 *
 *   ensaio <ficheiro.m4a> <espera|direto> <voltas>
 *
 * `espera` faz o que o expo-video faz (le a duracao ANTES de dar a faixa ao leitor);
 * `direto` da-a logo. O `tocarSeJaChega` do duotone-audio imita-se aqui.
 */
let CHEGA_AOS = 3.0

@MainActor
func medir(_ url: URL, espera: Bool) async -> [String: Any] {
  var r: [String: Any] = [:]
  let total = (try? FileManager.default.attributesOfItem(atPath: url.path)[.size] as? Int64) ?? 0
  guard let sessao = try? DuotoneStreamSession(id: UUID().uuidString, ficheiro: url, total: total) else { return ["erro": "sessao"] }
  // O `fixo` serve mais bytes com os mesmos 256 KB do ficheiro de sempre (ver gerar.mjs).
  let aoLado = try? String(contentsOf: url.deletingPathExtension().appendingPathExtension("inicio"), encoding: .utf8)
  sessao.cresceu(aoLado.flatMap { Int64($0) } ?? 262_144)
  sessao.chegou(total - 65_536, total)
  let t0 = Date()
  let ms = { Int(Date().timeIntervalSince(t0) * 1000) }
  let entrega = Task { @MainActor in
    try? await Task.sleep(nanoseconds: UInt64(CHEGA_AOS * 1_000_000_000))
    sessao.concluir()
  }
  let asset = AVURLAsset(url: URL(string: "duotone-stream://audio/\(sessao.id).m4a")!)
  asset.resourceLoader.setDelegate(sessao, queue: sessao.fila)
  if espera {
    let carregado = try? await asset.load(.duration, .preferredTransform, .isPlayable)
    r["duracao_lida_ms"] = ms()
    r["duracao_lida_s"] = carregado.map { CMTimeGetSeconds($0.0) } ?? -1
  }
  let item = AVPlayerItem(asset: asset, automaticallyLoadedAssetKeys: nil)
  let leitor = AVPlayer(playerItem: item)
  leitor.volume = 0
  leitor.play()
  let numero = { (t: CMTime) -> Double in let s = CMTimeGetSeconds(t); return s.isFinite ? (s * 10).rounded() / 10 : -1 }
  while ms() < 9000 {
    if r["pronto_ms"] == nil, item.status == .readyToPlay { r["pronto_ms"] = ms(); r["duracao_ao_ficar_pronto_s"] = numero(item.duration) }
    if item.status == .failed { r["erro"] = "\(String(describing: item.error))"; break }
    if leitor.timeControlStatus == .waitingToPlayAtSpecifiedRate, item.status == .readyToPlay,
       let f = item.loadedTimeRanges.first?.timeRangeValue, CMTimeGetSeconds(CMTimeRangeGetEnd(f)) - CMTimeGetSeconds(item.currentTime()) >= 3 {
      leitor.playImmediately(atRate: 1)
    }
    if r["a_tocar_ms"] == nil, leitor.timeControlStatus == .playing { r["a_tocar_ms"] = ms() }
    if r["som_ms"] == nil, CMTimeGetSeconds(item.currentTime()) > 0.02 { r["som_ms"] = ms() }
    if r["som_ms"] != nil, ms() > Int(CHEGA_AOS * 1000) + 1500 { break }
    try? await Task.sleep(nanoseconds: 10_000_000)
  }
  r["duracao_no_fim_s"] = numero(item.duration) // 376 = o 2x do ecra bloqueado
  // Salta para la dos 19,9 s (o fim falso) e tem de continuar a andar.
  _ = await item.seek(to: CMTime(seconds: 150, preferredTimescale: 1000))
  try? await Task.sleep(nanoseconds: 1_200_000_000)
  r["posicao_depois_do_salto_s"] = numero(item.currentTime())
  leitor.pause()
  entrega.cancel()
  if let d = sessao.diagnostico().data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
     let pedidos = o["pedidos"] as? [[String: Any]] {
    r["pedidos"] = pedidos.map { "\($0["ms"] ?? "?"):\($0["de"] ?? "?")" }.joined(separator: " ")
  }
  sessao.fechar()
  return r
}

/** O som descodificado pela Apple, em 16 bits. */
func som(_ url: URL) async throws -> [Int16] {
  let asset = AVURLAsset(url: url)
  let faixa = try await asset.loadTracks(withMediaType: .audio)[0]
  let leitor = try AVAssetReader(asset: asset)
  let saida = AVAssetReaderTrackOutput(track: faixa, outputSettings: [
    AVFormatIDKey: kAudioFormatLinearPCM, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false,
    AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false])
  leitor.add(saida)
  guard leitor.startReading() else { throw leitor.error ?? NSError(domain: "ensaio", code: 1) }
  var tudo: [Int16] = []
  while let b = saida.copyNextSampleBuffer() {
    guard let bloco = CMSampleBufferGetDataBuffer(b) else { continue }
    let n = CMBlockBufferGetDataLength(bloco)
    var parte = [Int16](repeating: 0, count: n / 2)
    CMBlockBufferCopyDataBytes(bloco, atOffset: 0, dataLength: n, destination: &parte)
    tudo += parte
  }
  if leitor.status == .failed { throw leitor.error ?? NSError(domain: "ensaio", code: 2) }
  return tudo
}

@main
struct Ensaio {
  static func main() async {
    let a = CommandLine.arguments
    if a[1] == "comparar" {
      do {
        let x = try await som(URL(fileURLWithPath: a[2])), y = try await som(URL(fileURLWithPath: a[3]))
        var diferentes = 0, maior = 0
        for i in 0..<min(x.count, y.count) where x[i] != y[i] { diferentes += 1; maior = max(maior, abs(Int(x[i]) - Int(y[i]))) }
        print("COMPARAR amostras \(x.count) e \(y.count), diferentes \(diferentes), maior diferenca \(maior)")
      } catch { print("COMPARAR erro \(error)") }
      return
    }
    let url = URL(fileURLWithPath: a[1])
    for volta in 1...(Int(a[3]) ?? 3) {
      var r = await medir(url, espera: a[2] == "espera")
      r["variante"] = url.deletingPathExtension().lastPathComponent
      r["modo"] = a[2]
      r["volta"] = volta
      let d = try! JSONSerialization.data(withJSONObject: r, options: [.sortedKeys])
      print(String(data: d, encoding: .utf8)!)
    }
  }
}
