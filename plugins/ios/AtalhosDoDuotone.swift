import AppIntents
// A ponte vive no pod; as frases têm de viver no alvo da app (ver o porquê
// no cabeçalho abaixo), por isso o módulo importa-se explicitamente.
//
// O nível de acesso é explícito porque tem de ser: o ExpoModulesProvider que o
// autolinking gera importa o mesmo módulo como `internal`, e sem o dizermos
// aqui o Swift recusa-se a adivinhar -- "ambiguous implicit access level".
internal import DuotoneIntents

/**
 * Os atalhos que a Siri conhece sem ninguém os configurar.
 *
 * ESTE FICHEIRO NÃO VIVE AQUI: é copiado para dentro do alvo principal da app
 * pelo `plugins/atalhos-da-siri.js`, a cada prebuild. O Xcode só extrai um
 * `AppShortcutsProvider` do alvo da app -- quando isto estava no pod, as
 * AÇÕES eram extraídas na mesma (apareciam nos Atalhos) mas o campo
 * `autoShortcuts` do bundle saía vazio, e a Siri respondia que não podia
 * fazer aquilo. Confirmado a ler o Metadata.appintents do .ipa da 1.11.1.
 *
 * Um `AppShortcutsProvider` publica-os na instalação: "Ei Siri, faixa seguinte
 * no Duotone" passa a funcionar sem a pessoa ir aos Atalhos criar seja o que
 * for. É a diferença entre uma funcionalidade que existe e uma que é usada.
 *
 * Pausar ou saltar com a app fechada não têm o que fazer -- e responder "não
 * está a tocar" é a resposta CERTA, não uma falha. Abrir a app para descobrir
 * isso seria interromper a pessoa para não fazer nada.
 *
 * Tocar já NÃO abre a app (7/12, pedido do João: no carro, com o iPhone
 * bloqueado, a Siri pedia para o desbloquear). Os três que tocam (retomar, a
 * Daily mix, as Liked Songs baralhadas) dizem ao sistema que começam música
 * (`AudioStartingIntent`, o do iOS 16; o `AudioPlaybackIntent` que o substituiu é
 * do 17, e a app ainda instala no 16.4): o iOS arranca a app em segundo plano,
 * se for preciso, e deixa-a tocar. O intent espera que o JavaScript comece a
 * ouvir (a ponte guarda o comando até lá). Por ver no iPhone.
 */

/** Uns 8 s: o arranque a frio da app escondida (a Siri desiste de um intent que demora muito). */
private let ESPERA_PELA_APP_S: Double = 8

/** Sem resposta da app: a Siri diz isto (e cala-se quando corre bem, para não falar por cima da música). */
@available(iOS 16.4, *)
private enum FalhaAoTocar: Error, CustomLocalizedStringResourceConvertible {
  case semApp

  var localizedStringResource: LocalizedStringResource { "Open Duotone to play." }
}

@available(iOS 16.4, *)
private func tocarSemAbrir(_ comando: ComandoDeIntent) async throws {
  if PonteDeIntents.partilhada.enviar(comando, guardarSeFechado: true) { return }
  // A app estava fechada: o iOS acabou de a arrancar, escondida. A ponte entrega o
  // comando guardado assim que o JavaScript ouvir.
  if await PonteDeIntents.partilhada.esperarLigacao(segundos: ESPERA_PELA_APP_S) { return }
  throw FalhaAoTocar.semApp
}

@available(iOS 16.4, *)
struct TocarNoDuotone: AudioStartingIntent {
  static var title: LocalizedStringResource = "Play"
  static var description = IntentDescription("Picks up the music where you left off.")
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult {
    try await tocarSemAbrir(.tocar)
    return .result()
  }
}

@available(iOS 16.4, *)
struct TocarMisturaDoDiaNoDuotone: AudioStartingIntent {
  static var title: LocalizedStringResource = "Daily mix"
  static var description = IntentDescription("Plays today's Daily mix.")
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult {
    try await tocarSemAbrir(.misturaDoDia)
    return .result()
  }
}

@available(iOS 16.4, *)
struct BaralharGostadasNoDuotone: AudioStartingIntent {
  static var title: LocalizedStringResource = "Shuffle Liked Songs"
  static var description = IntentDescription("Shuffles your Liked Songs.")
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult {
    try await tocarSemAbrir(.baralharGostadas)
    return .result()
  }
}

/**
 * O botão do cartão "Up next" da Live Activity (7/12): tira a seguinte da fila sem
 * abrir a app. Um `LiveActivityIntent` corre no processo da APP (é aqui que está o
 * leitor); a cópia do alvo dos botões (`targets/controlos/SaltarASeguinte.swift`) só
 * deixa a vista fazer o botão, e tem o MESMO nome e o mesmo título.
 */
@available(iOS 17.0, *)
public struct SaltarASeguinteNoDuotone: LiveActivityIntent {
  public static var title: LocalizedStringResource = "Skip next song"
  public init() {}

  public func perform() async throws -> some IntentResult {
    PonteDeIntents.partilhada.enviar(.saltarSeguinte)
    return .result()
  }
}

@available(iOS 16.4, *)
struct PausarNoDuotone: AppIntent {
  static var title: LocalizedStringResource = "Pause"
  static var description = IntentDescription("Pauses what's playing.")
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult & ProvidesDialog {
    if PonteDeIntents.partilhada.enviar(.pausar) {
      return .result(dialog: "Paused.")
    }
    return .result(dialog: "Duotone isn't playing.")
  }
}

@available(iOS 16.4, *)
struct FaixaSeguinteNoDuotone: AppIntent {
  static var title: LocalizedStringResource = "Next song"
  static var description = IntentDescription("Skips to the next song in the queue.")
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult & ProvidesDialog {
    if PonteDeIntents.partilhada.enviar(.seguinte) {
      return .result(dialog: "Done.")
    }
    return .result(dialog: "Duotone isn't playing.")
  }
}

@available(iOS 16.4, *)
struct FaixaAnteriorNoDuotone: AppIntent {
  static var title: LocalizedStringResource = "Previous song"
  static var description = IntentDescription("Goes back to the previous song.")
  static var openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult & ProvidesDialog {
    if PonteDeIntents.partilhada.enviar(.anterior) {
      return .result(dialog: "Done.")
    }
    return .result(dialog: "Duotone isn't playing.")
  }
}

@available(iOS 16.4, *)
struct AtalhosDoDuotone: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    // As frases TÊM de conter o nome da aplicação -- é assim que a Siri sabe
    // a quem se dirige quando há mais do que um leitor no telemóvel.
    // O que se LÊ (títulos, respostas) está em inglês, como a app (23/12, auditoria
    // M11). As frases que se DIZEM ficam nas duas línguas: quem as dizia em
    // português continua a poder.
    AppShortcut(
      intent: TocarNoDuotone(),
      phrases: [
        "Play on \(.applicationName)",
        "Resume \(.applicationName)",
        "Tocar no \(.applicationName)",
        "Retomar no \(.applicationName)",
        "Play no \(.applicationName)",
      ],
      shortTitle: "Play",
      systemImageName: "play.fill"
    )
    AppShortcut(
      intent: PausarNoDuotone(),
      phrases: [
        "Pause \(.applicationName)",
        "Pausar no \(.applicationName)",
        "Parar o \(.applicationName)",
      ],
      shortTitle: "Pause",
      systemImageName: "pause.fill"
    )
    AppShortcut(
      intent: FaixaSeguinteNoDuotone(),
      phrases: [
        "Next song on \(.applicationName)",
        "Skip on \(.applicationName)",
        "Faixa seguinte no \(.applicationName)",
        "Próxima música no \(.applicationName)",
      ],
      shortTitle: "Next",
      systemImageName: "forward.fill"
    )
    AppShortcut(
      intent: FaixaAnteriorNoDuotone(),
      phrases: [
        "Previous song on \(.applicationName)",
        "Faixa anterior no \(.applicationName)",
        "Música anterior no \(.applicationName)",
      ],
      shortTitle: "Previous",
      systemImageName: "backward.fill"
    )
    AppShortcut(
      intent: TocarMisturaDoDiaNoDuotone(),
      phrases: [
        "Tocar a Daily mix no \(.applicationName)",
        "Play Daily mix on \(.applicationName)",
      ],
      shortTitle: "Daily mix",
      systemImageName: "sparkles"
    )
    AppShortcut(
      intent: BaralharGostadasNoDuotone(),
      phrases: [
        "Baralhar as gostadas no \(.applicationName)",
        "Shuffle Liked Songs on \(.applicationName)",
      ],
      shortTitle: "Shuffle Liked Songs",
      systemImageName: "shuffle"
    )
  }
}
