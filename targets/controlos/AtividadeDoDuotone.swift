import ActivityKit
import AppIntents
import SwiftUI
import UIKit
import WidgetKit

/**
 * A Live Activity do Duotone (26/11, item 8 do plano de melhorias, a opção B da
 * maquete `docs/live-activity-maquete.html` e `docs/maquetes-da-lista-2026-11-25.html#m8`).
 *
 * O cartão do sistema fica como é. Este é o segundo, por baixo dele, e a presença na
 * Dynamic Island, só quando há algo que o sistema não mostra: a Jam (quem ouve, quem
 * juntou a música), o temporizador (a contagem desenhada pelo próprio iOS, sem gastar
 * bateria) e a passagem do AutoMix (as duas capas em eclipse, pelas cores delas).
 *
 * No carro (3/12) junta a música seguinte, com a capa dela (4/12: era o eclipse das cores
 * das duas capas, e no painel do CarPlay saía uma mancha preta). No iOS 26 a atividade
 * aparece no painel do CarPlay, e no relógio na Smart Stack: os dois usam o cartão
 * pequeno (`.small`).
 *
 * A seguinte diz quanto falta para começar (7/12, a contagem é o iOS que a desenha) e,
 * no ecrã bloqueado, tem um botão para a tirar da fila (iOS 17; fora de uma Jam, cuja
 * fila é de todos). No CarPlay a atividade não se toca: lá, só a contagem.
 *
 * Não lê nada da app: tudo vem no estado (`DuotoneAtividadeAttributes`), já escrito e
 * traduzido pelo JavaScript. Tocar abre o leitor (8/12, `duotone://controlo/leitor`, ver
 * `src/lib/leitorAoVoltar.ts`); era a app onde se estava.
 */
struct AtividadeDoDuotone: Widget {
  var body: some WidgetConfiguration {
    // O cartão pequeno só existe no iOS 18; antes, a atividade fica como era.
    if #available(iOS 18.0, *) {
      return configuracao.supplementalActivityFamilies([.small])
    } else {
      return configuracao
    }
  }

  private var configuracao: some WidgetConfiguration {
    ActivityConfiguration(for: DuotoneAtividadeAttributes.self) { contexto in
      VistaDaAtividade(estado: contexto.state)
        .activityBackgroundTint(Color(red: 0.11, green: 0.11, blue: 0.13).opacity(0.78))
        .activitySystemActionForegroundColor(.white)
        .widgetURL(URL(string: "duotone://controlo/leitor"))
    } dynamicIsland: { contexto in
      let estado = contexto.state
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          IconeDoMomento(estado: estado).padding(.leading, 2)
        }
        DynamicIslandExpandedRegion(.trailing) {
          DireitaDoMomento(estado: estado, grande: true).padding(.trailing, 2)
        }
        DynamicIslandExpandedRegion(.center) {
          TextosDoMomento(estado: estado)
        }
      } compactLeading: {
        SimboloDoDuotone(lado: 22)
      } compactTrailing: {
        DireitaDoMomento(estado: estado, grande: false)
      } minimal: {
        SimboloDoDuotone(lado: 22)
      }
      .widgetURL(URL(string: "duotone://controlo/leitor"))
    }
  }
}

/** O cartão do ecrã bloqueado, ou o pequeno: o do relógio e o do painel do CarPlay. */
private struct VistaDaAtividade: View {
  let estado: DuotoneAtividadeAttributes.ContentState

  var body: some View {
    if #available(iOS 18.0, *) {
      VistaPelaFamilia(estado: estado)
    } else {
      CartaoDoDuotone(estado: estado).padding(.horizontal, 14).padding(.vertical, 12)
    }
  }
}

@available(iOS 18.0, *)
private struct VistaPelaFamilia: View {
  @Environment(\.activityFamily) private var familia
  let estado: DuotoneAtividadeAttributes.ContentState

  var body: some View {
    switch familia {
    case .small:
      CartaoPequeno(estado: estado).padding(.horizontal, 12).padding(.vertical, 10)
    default:
      CartaoDoDuotone(estado: estado).padding(.horizontal, 14).padding(.vertical, 12)
    }
  }
}

// MARK: - O cartão do ecrã bloqueado

/** Uma linha por cada coisa que há: a passagem primeiro, depois o temporizador, a Jam e a seguinte. */
private struct CartaoDoDuotone: View {
  let estado: DuotoneAtividadeAttributes.ContentState

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let titulo = estado.misturaTitulo {
        HStack(spacing: 10) {
          EclipseDasCapas(cores: estado.misturaCores, lado: 34)
          Textos(titulo: titulo, linha: estado.misturaLinha)
          Spacer(minLength: 0)
        }
      }
      if let titulo = estado.temporizadorTitulo {
        HStack(spacing: 12) {
          AnelDoTemporizador(estado: estado, lado: 36)
          VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) {
              Text(titulo).font(.system(size: 13.5, weight: .semibold)).lineLimit(1)
              if let intervalo = intervaloDoTemporizador(estado) {
                Text(timerInterval: intervalo, countsDown: true)
                  .font(.system(size: 13.5, weight: .semibold)).monospacedDigit()
              }
            }
            if let linha = estado.temporizadorLinha {
              Text(linha).font(.system(size: 12)).foregroundStyle(.white.opacity(0.7)).lineLimit(1)
            }
          }
          Spacer(minLength: 0)
        }
      }
      if let titulo = estado.jamTitulo {
        HStack(spacing: 10) {
          CarasDaJam(caras: estado.jamCaras, lado: 26)
          Textos(titulo: titulo, linha: estado.jamLinha)
          Spacer(minLength: 0)
          if let ouvintes = estado.jamOuvintes {
            Text(ouvintes).font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.7))
          }
        }
      }
      if let rotulo = estado.seguinteRotulo {
        HStack(spacing: 10) {
          if let titulo = estado.seguinteTitulo {
            CapaDaSeguinte(capa: estado.seguinteCapa, lado: 34)
            Textos(titulo: titulo, linha: estado.seguinteLinha)
            Spacer(minLength: 0)
            VStack(alignment: .trailing, spacing: 2) {
              Text(rotulo).font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.7))
              if let intervalo = intervaloDaSeguinte(estado) {
                ContagemDaSeguinte(intervalo: intervalo, tamanho: 12, largura: 48, aDireita: true)
              }
            }
            BotaoDeSaltar(estado: estado)
          } else {
            SimboloDoDuotone(lado: 30)
            Textos(titulo: rotulo, linha: nil)
            Spacer(minLength: 0)
          }
        }
      }
    }
    .foregroundStyle(.white)
  }
}

// MARK: - O cartão pequeno (o painel do CarPlay e o relógio)

/**
 * Uma coisa só, a que mais importa agora (a mesma da Dynamic Island), em letra que se
 * lê de relance a conduzir. Sem botões: no CarPlay a atividade não se toca.
 */
private struct CartaoPequeno: View {
  let estado: DuotoneAtividadeAttributes.ContentState

  var body: some View {
    HStack(spacing: 10) {
      IconeDoMomento(estado: estado, lado: 36)
      VStack(alignment: .leading, spacing: 1) {
        switch momento(estado) {
        case .mistura:
          TituloPequeno(texto: estado.misturaTitulo ?? "")
          LinhaPequena(texto: estado.misturaLinha)
        case .temporizador:
          TituloPequeno(texto: estado.temporizadorTitulo ?? "")
          if let intervalo = intervaloDoTemporizador(estado) {
            Text(timerInterval: intervalo, countsDown: true)
              .font(.system(size: 20, weight: .light)).monospacedDigit()
          } else {
            LinhaPequena(texto: estado.temporizadorLinha)
          }
        case .seguinte:
          if let titulo = estado.seguinteTitulo {
            HStack(spacing: 4) {
              LinhaPequena(texto: estado.seguinteRotulo)
              if let intervalo = intervaloDaSeguinte(estado) {
                Text("·").font(.system(size: 12.5)).foregroundStyle(.white.opacity(0.7))
                ContagemDaSeguinte(intervalo: intervalo, tamanho: 12.5, largura: 44, aDireita: false)
              }
            }
            TituloPequeno(texto: titulo)
            LinhaPequena(texto: estado.seguinteLinha)
          } else {
            TituloPequeno(texto: estado.seguinteRotulo ?? "")
          }
        case .jam:
          TituloPequeno(texto: estado.jamTitulo ?? "")
          LinhaPequena(texto: estado.jamLinha)
        case .nada:
          TituloPequeno(texto: "Duotone")
        }
      }
      Spacer(minLength: 0)
    }
    .foregroundStyle(.white)
  }
}

private struct TituloPequeno: View {
  let texto: String

  var body: some View {
    Text(texto).font(.system(size: 15, weight: .semibold)).lineLimit(1)
  }
}

private struct LinhaPequena: View {
  let texto: String?

  var body: some View {
    if let texto {
      Text(texto).font(.system(size: 12.5)).foregroundStyle(.white.opacity(0.7)).lineLimit(1)
    }
  }
}

private struct Textos: View {
  let titulo: String
  let linha: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(titulo).font(.system(size: 13.5, weight: .semibold)).lineLimit(1)
      if let linha {
        Text(linha).font(.system(size: 12)).foregroundStyle(.white.opacity(0.7)).lineLimit(1)
      }
    }
  }
}

// MARK: - A Dynamic Island

/**
 * O que manda na ilha e no cartão pequeno: a passagem (dura segundos), o
 * temporizador, a seguinte (só no carro, onde importa mais do que a Jam), a Jam.
 */
private enum Momento { case mistura, temporizador, seguinte, jam, nada }

private func momento(_ e: DuotoneAtividadeAttributes.ContentState) -> Momento {
  if e.misturaTitulo != nil { return .mistura }
  if e.temporizadorTitulo != nil { return .temporizador }
  if e.seguinteRotulo != nil { return .seguinte }
  if e.jamTitulo != nil { return .jam }
  return .nada
}

private struct IconeDoMomento: View {
  let estado: DuotoneAtividadeAttributes.ContentState
  var lado: CGFloat = 30

  var body: some View {
    switch momento(estado) {
    case .mistura: EclipseDasCapas(cores: estado.misturaCores, lado: lado)
    case .temporizador: AnelDoTemporizador(estado: estado, lado: lado)
    case .seguinte:
      if estado.seguinteTitulo != nil {
        CapaDaSeguinte(capa: estado.seguinteCapa, lado: lado)
      } else {
        SimboloDoDuotone(lado: lado * 0.8)
      }
    case .jam: CarasDaJam(caras: estado.jamCaras, lado: lado * 0.8)
    case .nada: SimboloDoDuotone(lado: lado * 0.8)
    }
  }
}

private struct TextosDoMomento: View {
  let estado: DuotoneAtividadeAttributes.ContentState

  var body: some View {
    Group {
      switch momento(estado) {
      case .mistura: Textos(titulo: estado.misturaTitulo ?? "", linha: estado.misturaLinha)
      case .temporizador: Textos(titulo: estado.temporizadorTitulo ?? "", linha: estado.temporizadorLinha)
      case .seguinte:
        Textos(titulo: estado.seguinteTitulo ?? estado.seguinteRotulo ?? "", linha: estado.seguinteTitulo != nil ? estado.seguinteLinha : nil)
      case .jam: Textos(titulo: estado.jamTitulo ?? "", linha: estado.jamLinha)
      case .nada: EmptyView()
      }
    }
    .foregroundStyle(.white)
  }
}

/** À direita: os BPM da passagem, a contagem do temporizador, "Up next", ou as caras da Jam. */
private struct DireitaDoMomento: View {
  let estado: DuotoneAtividadeAttributes.ContentState
  let grande: Bool

  var body: some View {
    switch momento(estado) {
    case .mistura:
      Text(estado.misturaCurta ?? "")
        .font(.system(size: grande ? 13 : 12, weight: .semibold)).monospacedDigit()
        .foregroundStyle(.white)
    case .temporizador:
      if let intervalo = intervaloDoTemporizador(estado) {
        Text(timerInterval: intervalo, countsDown: true)
          .font(.system(size: grande ? 22 : 12, weight: grande ? .light : .semibold)).monospacedDigit()
          .multilineTextAlignment(.trailing)
          .frame(maxWidth: grande ? 90 : 44)
          .foregroundStyle(.white)
      } else {
        Image(systemName: "moon.zzz.fill").foregroundStyle(.white)
      }
    case .seguinte:
      if grande {
        if estado.seguinteTitulo != nil, let rotulo = estado.seguinteRotulo {
          VStack(alignment: .trailing, spacing: 2) {
            Text(rotulo).font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.7))
            if let intervalo = intervaloDaSeguinte(estado) {
              ContagemDaSeguinte(intervalo: intervalo, tamanho: 12, largura: 48, aDireita: true)
            }
          }
        }
      } else if estado.seguinteTitulo != nil {
        CapaDaSeguinte(capa: estado.seguinteCapa, lado: 18)
      } else {
        SimboloDoDuotone(lado: 22)
      }
    case .jam:
      if grande, let ouvintes = estado.jamOuvintes {
        Text(ouvintes).font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.7))
      } else {
        CarasDaJam(caras: Array(estado.jamCaras.prefix(2)), lado: 16)
      }
    case .nada:
      EmptyView()
    }
  }
}

// MARK: - As peças

private func intervaloDoTemporizador(_ e: DuotoneAtividadeAttributes.ContentState) -> ClosedRange<Date>? {
  guard let fim = e.temporizadorFim else { return nil }
  let fimEm = Date(timeIntervalSince1970: fim)
  let inicioEm = Date(timeIntervalSince1970: min(e.temporizadorInicio ?? fim, fim))
  return inicioEm...fimEm
}

/**
 * Até a seguinte começar (7/12). `nil` sem hora (parada, a carregar, numa Jam) ou já
 * passada: o intervalo nunca pode ir ao contrário (o Swift parava aí).
 */
private func intervaloDaSeguinte(_ e: DuotoneAtividadeAttributes.ContentState) -> ClosedRange<Date>? {
  guard let s = e.seguinteEm else { return nil }
  let fim = Date(timeIntervalSince1970: s)
  let agora = Date()
  guard fim > agora else { return nil }
  return agora...fim
}

/** A contagem até à seguinte ("1:42"), que o iOS desenha sozinho, sem acordar a app. */
private struct ContagemDaSeguinte: View {
  let intervalo: ClosedRange<Date>
  let tamanho: CGFloat
  /** O texto do iOS ocupa a largura toda que lhe derem: fica preso a esta. */
  let largura: CGFloat
  let aDireita: Bool

  var body: some View {
    Text(timerInterval: intervalo, countsDown: true)
      .font(.system(size: tamanho, weight: .semibold)).monospacedDigit()
      .foregroundStyle(.white.opacity(0.7))
      .multilineTextAlignment(aDireita ? .trailing : .leading)
      .frame(maxWidth: largura, alignment: aDireita ? .trailing : .leading)
  }
}

/**
 * Tirar a seguinte da fila (7/12), sem abrir a app: o intent corre no processo dela
 * (`SaltarASeguinte.swift`). Só no iOS 17 (os botões nas atividades) e fora de uma Jam.
 */
private struct BotaoDeSaltar: View {
  let estado: DuotoneAtividadeAttributes.ContentState

  var body: some View {
    if estado.jamTitulo == nil {
      if #available(iOS 17.0, *) {
        Button(intent: SaltarASeguinteNoDuotone()) {
          Image(systemName: "xmark")
            .font(.system(size: 12, weight: .bold))
            .foregroundStyle(.white.opacity(0.85))
            .frame(width: 30, height: 30)
            .background(Circle().fill(Color.white.opacity(0.16)))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Skip next song")
      }
    }
  }
}

/** O anel que se esvazia até ao fim do temporizador (o iOS desenha-o, sem a app). */
private struct AnelDoTemporizador: View {
  let estado: DuotoneAtividadeAttributes.ContentState
  let lado: CGFloat

  var body: some View {
    if let intervalo = intervaloDoTemporizador(estado) {
      ProgressView(timerInterval: intervalo, countsDown: true, label: { EmptyView() }, currentValueLabel: { EmptyView() })
        .progressViewStyle(.circular)
        .tint(.white)
        .frame(width: lado, height: lado)
    } else {
      Image(systemName: "moon.zzz.fill")
        .font(.system(size: lado * 0.5))
        .foregroundStyle(.white)
        .frame(width: lado, height: lado)
    }
  }
}

/** As duas capas em eclipse, pelas cores delas: a que sai atrás, a que entra à frente. */
private struct EclipseDasCapas: View {
  let cores: [String]
  let lado: CGFloat

  var body: some View {
    let sai = Color(hexDoDuotone: cores.first) ?? Color(white: 0.3)
    let entra = Color(hexDoDuotone: cores.dropFirst().first) ?? Color(white: 0.55)
    ZStack {
      Circle().fill(sai).frame(width: lado * 0.78, height: lado * 0.78).offset(x: -lado * 0.14)
      Circle().fill(entra).frame(width: lado * 0.78, height: lado * 0.78).offset(x: lado * 0.14)
        .overlay(Circle().stroke(Color.black.opacity(0.35), lineWidth: 1).frame(width: lado * 0.78, height: lado * 0.78).offset(x: lado * 0.14))
    }
    .frame(width: lado, height: lado)
  }
}

/**
 * A capa da seguinte (4/12): a miniatura que vem no estado, com os cantos redondos;
 * sem ela (a capa não chegou, ou não coube nos 4 KB), uma nota num quadrado claro.
 */
private struct CapaDaSeguinte: View {
  let capa: String?
  let lado: CGFloat

  var body: some View {
    let canto = lado * 0.2
    if let capa, let dados = Data(base64Encoded: capa), let imagem = UIImage(data: dados) {
      Image(uiImage: imagem)
        .resizable()
        .aspectRatio(contentMode: .fill)
        .frame(width: lado, height: lado)
        .clipShape(RoundedRectangle(cornerRadius: canto, style: .continuous))
    } else {
      RoundedRectangle(cornerRadius: canto, style: .continuous)
        .fill(Color.white.opacity(0.16))
        .frame(width: lado, height: lado)
        .overlay(
          Image(systemName: "music.note")
            .font(.system(size: lado * 0.45, weight: .semibold))
            .foregroundStyle(.white.opacity(0.85))
        )
    }
  }
}

/** As caras da Jam: a inicial num círculo da cor da pessoa ("A#c08a5a"), umas por cima das outras. */
private struct CarasDaJam: View {
  let caras: [String]
  let lado: CGFloat

  var body: some View {
    HStack(spacing: -lado * 0.32) {
      ForEach(Array(caras.prefix(3).enumerated()), id: \.offset) { _, cara in
        let partes = cara.split(separator: "#", maxSplits: 1).map(String.init)
        ZStack {
          Circle().fill(Color(hexDoDuotone: partes.count > 1 ? "#" + partes[1] : nil) ?? Color(white: 0.4))
          Text(partes.first ?? "").font(.system(size: lado * 0.46, weight: .semibold)).foregroundStyle(.white)
        }
        .frame(width: lado, height: lado)
        .overlay(Circle().stroke(Color.black.opacity(0.6), lineWidth: 1.5))
      }
    }
  }
}

/**
 * O símbolo do Duotone, o do ícone (`assets/simbolo.png`): os dois discos, com o que têm em
 * comum vazio, do escuro para o claro. Era um disco claro com um escuro por cima, e na ilha
 * não se reconhecia (22/12, o João: "não é o símbolo do DUOTONE sequer"). Desenhado, e não uma
 * imagem: uma que falhasse no prebuild deixava a ilha vazia. `lado` é a largura.
 */
private struct DoisDiscos: Shape {
  /** Cada disco, em larguras do símbolo, medido no do ícone. */
  static let largura: CGFloat = 0.655
  static let altura: CGFloat = 0.72

  func path(in caixa: CGRect) -> Path {
    let l = caixa.width * Self.largura
    let a = caixa.width * Self.altura
    let y = caixa.midY - a / 2
    var p = Path()
    p.addEllipse(in: CGRect(x: caixa.minX, y: y, width: l, height: a))
    p.addEllipse(in: CGRect(x: caixa.maxX - l, y: y, width: l, height: a))
    return p
  }
}

private struct SimboloDoDuotone: View {
  let lado: CGFloat

  var body: some View {
    DoisDiscos()
      .fill(
        LinearGradient(
          colors: [Color(white: 0.4), Color(white: 0.64), Color(white: 0.7), Color(white: 0.88)],
          startPoint: .leading, endPoint: .trailing
        ),
        // Par-ímpar: o que os dois têm em comum fica vazio.
        style: FillStyle(eoFill: true)
      )
      .frame(width: lado, height: lado * DoisDiscos.altura)
  }
}

private extension Color {
  /** "#rrggbb"; `nil` se não for isso. */
  init?(hexDoDuotone texto: String?) {
    guard let texto, texto.hasPrefix("#"), texto.count == 7, let v = Int(texto.dropFirst(), radix: 16) else { return nil }
    self.init(
      red: Double((v >> 16) & 0xff) / 255,
      green: Double((v >> 8) & 0xff) / 255,
      blue: Double(v & 0xff) / 255
    )
  }
}
