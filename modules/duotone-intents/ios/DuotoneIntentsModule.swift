import ExpoModulesCore

/// O que a Siri e o botão da Live Activity podem pedir ao leitor.
public enum ComandoDeIntent: String {
  case tocar
  case pausar
  case seguinte
  case anterior
  /** A Daily mix e as Liked Songs baralhadas (7/12): as ações rápidas do ícone, pela Siri. */
  case misturaDoDia
  case baralharGostadas
  /** O botão do cartão "Up next" (7/12): tira a seguinte da fila. */
  case saltarSeguinte
}

/**
 * O sítio onde os atalhos e o leitor se encontram.
 *
 * Os App Intents correm no MESMO processo da app. Quando ela está viva, o
 * comando chega ao JS por aqui e não é preciso abrir nada -- dizer "faixa
 * seguinte" à Siri e ver a app saltar-te para a cara seria pior do que o
 * botão que já existe no Lock Screen.
 *
 * "Ligado" é o JavaScript a OUVIR (7/12): até aí a ligação fazia-se quando o
 * módulo nascia, antes de haver quem ouvisse, e um comando guardado para uma app
 * a abrir saía para ninguém. Agora liga-se no `OnStartObserving`, como o dos
 * atalhos do ícone.
 */
public final class PonteDeIntents {
  public static let partilhada = PonteDeIntents()
  private init() {}

  /// Os intents correm fora da thread principal: tudo o que é partilhado passa por aqui.
  private let trinco = NSLock()
  private var aoReceber: ((ComandoDeIntent) -> Void)?
  /// O comando que ficou à espera de a app acabar de abrir.
  private var pendente: ComandoDeIntent?

  public var ligado: Bool {
    trinco.lock(); defer { trinco.unlock() }
    return aoReceber != nil
  }

  public func ligar(_ handler: @escaping (ComandoDeIntent) -> Void) {
    trinco.lock()
    aoReceber = handler
    // Abrir a app é assíncrono: quando a Siri diz "tocar" com ela fechada, o
    // intent corre ANTES de o leitor existir. Sem isto o comando perdia-se e a
    // app abria parada, que é a pior das duas hipóteses -- interrompeu a
    // pessoa e não fez o que ela pediu.
    let guardado = pendente
    pendente = nil
    trinco.unlock()
    if let guardado { DispatchQueue.main.async { handler(guardado) } }
  }

  public func desligar() {
    trinco.lock(); defer { trinco.unlock() }
    aoReceber = nil
  }

  /// Entrega o comando. Falso quando não há ninguém do outro lado.
  ///
  /// `guardarSeFechado` só faz sentido para quem também arranca a app: guardar um
  /// "faixa seguinte" para o entregar meia hora depois, quando a app abrisse
  /// por outra razão, seria um salto que ninguém pediu.
  @discardableResult
  public func enviar(_ comando: ComandoDeIntent, guardarSeFechado: Bool = false) -> Bool {
    trinco.lock()
    guard let handler = aoReceber else {
      if guardarSeFechado { pendente = comando }
      trinco.unlock()
      return false
    }
    trinco.unlock()
    DispatchQueue.main.async { handler(comando) }
    return true
  }

  /// Espera até `segundos` que o JavaScript comece a ouvir (7/12): a Siri arranca a
  /// app em segundo plano para tocar, e o intent fica vivo enquanto ela abre.
  public func esperarLigacao(segundos: Double) async -> Bool {
    let fim = Date().addingTimeInterval(segundos)
    while !ligado && Date() < fim {
      try? await Task.sleep(nanoseconds: 200_000_000)
    }
    return ligado
  }
}

public class DuotoneIntentsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DuotoneIntents")

    Events("onComandoDeIntent")

    OnStartObserving {
      PonteDeIntents.partilhada.ligar { [weak self] comando in
        self?.sendEvent("onComandoDeIntent", ["comando": comando.rawValue])
      }
    }

    OnStopObserving {
      PonteDeIntents.partilhada.desligar()
    }
  }
}
