import AppIntents

/**
 * O botão do cartão "Up next" (7/12): tira a seguinte da fila sem abrir a app.
 *
 * Um `LiveActivityIntent` corre no processo da APP, onde está o leitor: a que corre é
 * a de `plugins/ios/AtalhosDoDuotone.swift`, que o plugin põe no alvo da app. Esta
 * cópia só existe para a vista (`AtividadeDoDuotone.swift`) poder fazer o botão, por
 * isso não faz nada; tem o MESMO nome e o mesmo título (o teste compara-os).
 */
@available(iOS 17.0, *)
public struct SaltarASeguinteNoDuotone: LiveActivityIntent {
  public static var title: LocalizedStringResource = "Skip next song"
  public init() {}

  public func perform() async throws -> some IntentResult {
    .result()
  }
}
