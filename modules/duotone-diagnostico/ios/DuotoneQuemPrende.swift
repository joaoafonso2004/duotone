import Darwin
import Foundation

/**
 * Quem prende a thread que desenha (24/12, a abertura do leitor).
 *
 * O medidor de fotogramas diz QUANDO a thread principal ficou presa; desde 30/11 a causa
 * adivinhava-se a ler código. Isto diz o nome: durante a medição, e só quando ela já não responde
 * há mais de `presaMs`, fotografa-se a pilha de chamadas dela de 8 em 8 ms. No fim da janela
 * contam-se as funções que aparecem em mais fotografias.
 *
 * Só nomes de funções: nada do que se ouve ou se escreve.
 *
 * Com a thread suspensa não se pode pedir memória nem trincos (ela pode ter o do `malloc`): a
 * leitura usa só o que já está reservado. Tudo o resto corre na `fila`.
 */
final class DuotoneQuemPrende {
  private static let fundo = 56
  private static let maximo = 40
  private static let presaMs: Double = 45

  private let fila = DispatchQueue(label: "duotone.quem-prende", qos: .userInteractive)
  private let trinco = NSLock()
  private let enderecos = UnsafeMutablePointer<UInt>.allocate(capacity: 56 * 40)
  private let par = UnsafeMutablePointer<UInt>.allocate(capacity: 2)
  private var tiradas = 0
  private var relogio: DispatchSourceTimer?
  private var texto = ""

  /** A thread principal. Marca-se uma vez, na própria. */
  private var principal: thread_t = 0

  func marcarPrincipal() {
    guard principal == 0, Thread.isMainThread else { return }
    let esta = mach_thread_self()
    fila.async { self.principal = esta }
  }

  /** Vigia durante `segundos`. `semResponder` diz há quantos ms a thread principal não dá um tique. */
  func comecar(segundos: Double, semResponder: @escaping () -> Double) {
    #if arch(arm64) && !targetEnvironment(simulator)
    trinco.lock()
    texto = ""
    trinco.unlock()
    fila.async {
      self.relogio?.cancel()
      self.enderecos.initialize(repeating: 0, count: Self.fundo * Self.maximo)
      self.tiradas = 0
      let ate = DispatchTime.now() + segundos
      let novo = DispatchSource.makeTimerSource(queue: self.fila)
      novo.schedule(deadline: .now() + .milliseconds(8), repeating: .milliseconds(8), leeway: .milliseconds(1))
      novo.setEventHandler { [weak self] in
        guard let self = self else { return }
        if DispatchTime.now() >= ate || self.tiradas >= Self.maximo {
          self.relogio?.cancel()
          self.relogio = nil
          self.contar()
        } else if self.principal != 0, semResponder() > Self.presaMs {
          self.fotografar()
        }
      }
      self.relogio = novo
      novo.resume()
    }
    #endif
  }

  /** As funções mais vistas, "nome ×vezes", de quantas fotografias. Vazio se nunca ficou presa. */
  func ler() -> String {
    trinco.lock()
    defer { trinco.unlock() }
    return texto
  }

  #if arch(arm64) && !targetEnvironment(simulator)
  private func fotografar() {
    let base = enderecos + tiradas * Self.fundo
    var estado = arm_thread_state64_t()
    var tamanho = mach_msg_type_number_t(MemoryLayout<arm_thread_state64_t>.size / MemoryLayout<natural_t>.size)
    guard thread_suspend(principal) == KERN_SUCCESS else { return }
    // Daqui até ao `thread_resume`: só contas e chamadas ao núcleo.
    let leu = withUnsafeMutablePointer(to: &estado) {
      $0.withMemoryRebound(to: natural_t.self, capacity: Int(tamanho)) {
        thread_get_state(principal, thread_state_flavor_t(ARM_THREAD_STATE64), $0, &tamanho)
      }
    }
    if leu == KERN_SUCCESS {
      // Os endereços de volta vêm assinados (arm64e): ficam os 39 bits que são o endereço.
      let limpo: UInt = 0x0000_007F_FFFF_FFFF
      base[0] = UInt(estado.__pc) & limpo
      base[1] = UInt(estado.__lr) & limpo
      var quadro = UInt(estado.__fp) & limpo
      var i = 2
      while i < Self.fundo, quadro != 0, quadro & 7 == 0 {
        var lidos: vm_size_t = 0
        let ok = vm_read_overwrite(mach_task_self_, vm_address_t(quadro), 16, vm_address_t(UInt(bitPattern: par)), &lidos)
        if ok != KERN_SUCCESS || lidos != 16 { break }
        base[i] = par[1] & limpo
        i += 1
        let seguinte = par[0] & limpo
        if seguinte <= quadro { break }
        quadro = seguinte
      }
    }
    thread_resume(principal)
    if leu == KERN_SUCCESS { tiradas += 1 }
  }

  /** O que está em todas as pilhas e não diz nada. */
  private static let deSempre = ["main", "start", "UIApplicationMain", "GSEventRun", "CFRunLoop", "__CFRUNLOOP", "__CFRunLoop",
    "-[UIApplication _run]", "_dispatch_main_queue", "_dispatch_client_callout", "_dispatch_call_block_and_release"]

  private func contar() {
    guard tiradas > 0 else { return }
    var nomes: [UInt: String] = [:]
    var vezes: [String: Int] = [:]
    var altura: [String: Int] = [:]
    for n in 0..<tiradas {
      var vistos = Set<String>()
      for i in 0..<Self.fundo {
        let endereco = enderecos[n * Self.fundo + i]
        if endereco == 0 { continue }
        let nome = nomes[endereco] ?? Self.nome(endereco)
        nomes[endereco] = nome
        if nome.isEmpty || Self.deSempre.contains(where: { nome.hasPrefix($0) }) { continue }
        if vistos.insert(nome).inserted {
          vezes[nome, default: 0] += 1
          altura[nome] = min(altura[nome] ?? i, i)
        }
      }
    }
    // As mais vistas; em empate, a mais funda primeiro (a que está mesmo a trabalhar).
    let ordem = vezes.keys.sorted { a, b in
      let va = vezes[a] ?? 0, vb = vezes[b] ?? 0
      return va == vb ? (altura[a] ?? 0) < (altura[b] ?? 0) : va > vb
    }
    let linha = ordem.prefix(14).map { "\($0) x\(vezes[$0] ?? 0)" }.joined(separator: ", ")
    trinco.lock()
    texto = "\(tiradas) samples: \(linha)"
    trinco.unlock()
  }

  /** O nome da função deste endereço; sem ele, a biblioteca e a distância ao início dela. */
  private static func nome(_ endereco: UInt) -> String {
    var info = Dl_info()
    guard let ponteiro = UnsafeRawPointer(bitPattern: endereco), dladdr(ponteiro, &info) != 0 else { return "" }
    if let s = info.dli_sname { return String(String(cString: s).prefix(90)) }
    let imagem = info.dli_fname.map { (String(cString: $0) as NSString).lastPathComponent } ?? "?"
    let inicio = info.dli_fbase.map { UInt(bitPattern: $0) } ?? 0
    return imagem + "+0x" + String(endereco >= inicio ? endereco - inicio : 0, radix: 16)
  }
  #endif
}
