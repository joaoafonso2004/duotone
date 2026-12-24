import AVFoundation
import CoreImage
import ExpoModulesCore
import MediaPlayer
import UIKit

/**
 * Comandos remotos de faixa, capa do Lock Screen e interrupcoes de audio.
 *
 * Tres coisas que o expo-video nao faz:
 *
 *  1. nextTrackCommand/previousTrackCommand — para o iOS cada música é um item
 *     isolado, não uma fila. Registamo-los aqui e reencaminhamo-los para o JS,
 *     que é quem conhece a fila.
 *  2. A capa sem barras — ver `semBarras` mais abaixo.
 *  3. As interrupcoes da sessao de audio — ver `aoInterromper`. O expo-video so
 *     observa o `mediaServicesWereReset`, e sem este aviso uma chamada ou um
 *     video do Instagram calava a musica com a app a mostrar-se a tocar.
 *  4. O Now Playing como AUDIO — ver `marcarComoAudio`.
 *  5. Os saltos do ecrã bloqueado com o tamanho do leitor — ver `instalarSaltos`.
 */
public class DuotoneRemoteCommandsModule: Module {
  private var nextTarget: Any?
  private var prevTarget: Any?
  /** Os ultimos pedidos do JS, para o `setSaltos` poder reaplicar ja. */
  private var ultimoNext = false
  private var ultimoPrev = false
  /** Os segundos dos saltos do ecra bloqueado; 0 deixa os do expo-video (±10 s). */
  private var saltoS: Double = 0

  private var capaTask: URLSessionDataTask?
  private var capaUrlAtual: String?
  private var capaCache: [String: MPMediaItemArtwork] = [:]
  /** A capa recortada da faixa que toca; `nil` enquanto não chega. Só na thread principal. */
  private var capaNossa: MPMediaItemArtwork?
  /** Cada volta do `vigiarCapa` substitui a anterior, em vez de se empilharem. */
  private var voltaDaCapa = 0

  /**
   * O aspeto da capa no ecrã bloqueado (10/11, pedido do João: "personalizar
   * mais o locked screen"): "original" ou "duotone", os dois tons do PC.
   * O iOS usa esta imagem no cartão, na capa em grande e para pintar o fundo
   * do ecrã bloqueado -- é o que dá para mudar ali.
   */
  private var estiloDaCapa = "original"
  /** As fontes da faixa que toca: mudar de estilo volta a desenhá-la. */
  private var ultimasUrls: [String] = []
  /**
   * A terceira linha do Now Playing (o campo do álbum), 3/12: de onde vem a música
   * ("From Liked Songs", "From Radio"), como o topo do leitor. Vazia, sai o campo.
   */
  private var linhaDoAlbum = ""
  /**
   * Sem gestão de cor, para as contas serem as do CSS do PC (que filtra em
   * sRGB, sem passar para linear).
   */
  private lazy var contextoDaCapa = CIContext(options: [.workingColorSpace: NSNull()])

  /** Ver `aoInterromper`. Guardado para se poder largar no `OnDestroy`. */
  private var observadorDeInterrupcao: NSObjectProtocol?
  private var observadorDeRota: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("DuotoneRemoteCommands")

    Events(
      "onNextTrack", "onPreviousTrack", "onSkip",
      "onAudioInterrupted", "onAudioResumable",
      "onAudioOutputRemoved", "onAudioOutputChanged"
    )

    /**
     * Por onde sai o som agora (ver `saidaAtual`). E o que o preset do carro
     * le ao abrir a app ja dentro do carro, antes de haver mudanca nenhuma.
     */
    Function("saidaDeAudio") { () -> [String: String] in
      return self.saidaAtual()
    }

    /**
     * O sistema a tirar e a devolver o audio.
     *
     * Fica aqui e nao no `duotone-audio` porque isto e da SESSAO e nao de um
     * player: e a mesma notificacao para os dois motores do crossfade, e este
     * modulo ja e o que ouve o sistema por causa do Lock Screen.
     */
    OnCreate { [weak self] in
      guard let self = self else { return }
      self.observadorDeInterrupcao = NotificationCenter.default.addObserver(
        forName: AVAudioSession.interruptionNotification,
        object: AVAudioSession.sharedInstance(),
        queue: .main
      ) { [weak self] nota in
        self?.aoInterromper(nota)
      }

      self.observadorDeRota = NotificationCenter.default.addObserver(
        forName: AVAudioSession.routeChangeNotification,
        object: AVAudioSession.sharedInstance(),
        queue: .main
      ) { [weak self] nota in
        self?.aoMudarRota(nota)
      }
    }

    Function("setCommandsEnabled") { (next: Bool, previous: Bool) in
      DispatchQueue.main.async { [weak self] in
        self?.apply(next: next, previous: previous)
      }
    }

    // Os saltos do ecra bloqueado (20/12): ver `instalarSaltos`.
    Function("setSaltos") { (segundos: Double) in
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        self.saltoS = segundos.isFinite && segundos > 0 ? segundos : 0
        self.apply(next: self.ultimoNext, previous: self.ultimoPrev)
      }
    }

    // A linha de origem no campo do álbum (3/12, o Now Playing do carro).
    Function("setAlbumLine") { (texto: String) in
      DispatchQueue.main.async { [weak self] in
        guard let self = self else { return }
        self.linhaDoAlbum = texto
        self.escreverLinhaDoAlbum()
        // O expo-video reescreve o Now Playing numa Task que espera pelo ficheiro:
        // reafirma-se, como o tipo de áudio.
        for atraso in [0.5, 1.5, 4.0] {
          DispatchQueue.main.asyncAfter(deadline: .now() + atraso) { [weak self] in
            self?.escreverLinhaDoAlbum()
          }
        }
      }
    }

    // Fontes por ordem de preferência; fica a primeira que responder.
    Function("setArtwork") { (urls: [String]) in
      DispatchQueue.main.async { [weak self] in
        self?.definirCapa(urls)
      }
    }

    /**
     * A capa em miniatura para a Live Activity (4/12): a extensão não vai à rede nem
     * lê os ficheiros da app (sem App Group), por isso a imagem vai DENTRO do estado
     * da atividade, em JPEG e base64. O iOS recusa um estado acima de 4 KB: a
     * miniatura fica até 2600 caracteres, e sem caber vem `null` (o cartão mostra a
     * nota). Fontes por ordem; fica a primeira que responder.
     */
    AsyncFunction("capaPequena") { (urls: [String], promise: Promise) in
      DispatchQueue.main.async { [weak self] in
        guard let self = self else {
          promise.resolve()
          return
        }
        self.miniatura(urls, indice: 0, promise: promise)
      }
    }

    /** "original" ou "duotone". A capa que está a tocar redesenha-se já. */
    Function("setArtworkStyle") { (estilo: String) in
      DispatchQueue.main.async { [weak self] in
        guard let self = self else { return }
        let novo = estilo == "duotone" ? "duotone" : "original"
        if novo == self.estiloDaCapa { return }
        self.estiloDaCapa = novo
        // A capa de agora, outra vez, no estilo novo (a chave da cache leva o estilo).
        self.capaUrlAtual = nil
        self.definirCapa(self.ultimasUrls)
      }
    }

    /**
     * A capa reduzida a uma grelha de médias, para dela sair a cor.
     *
     * O lado do PC faz isto com `canvas`: desenha a imagem em 4x4 e lê as
     * dezasseis células. No telemóvel usava-se um blurhash, que NÃO é a mesma
     * coisa -- é uma reconstrução por cossenos, com oscilação, e inventa cores
     * que a foto não tem. Como quem escolhe o tom fica com a célula mais
     * saturada, bastava um artefacto para o perfil ficar roxo de uma fotografia
     * castanha, e o mesmo ficheiro dava tons diferentes nas duas plataformas.
     *
     * Devolve r,g,b seguidos, saltando o que vier translúcido -- exactamente o
     * que o `celulasDaCapa.web.ts` faz.
     */
    AsyncFunction("sampleCells") { (url: String, colunas: Int, linhas: Int, promise: Promise) in
      guard let endereco = URL(string: url), colunas > 0, linhas > 0 else {
        promise.resolve([Int]())
        return
      }
      URLSession.shared.dataTask(with: endereco) { [weak self] dados, resposta, _ in
        guard let self = self,
              self.respondeu(resposta),
              let dados = dados,
              let imagem = UIImage(data: dados),
              let cg = imagem.cgImage
        else {
          promise.resolve([Int]())
          return
        }
        promise.resolve(self.amostrar(cg, colunas, linhas))
      }.resume()
    }

    OnDestroy {
      DispatchQueue.main.async { [weak self] in
        guard let self = self else { return }
        self.apply(next: false, previous: false)
        self.capaTask?.cancel()
        if let observador = self.observadorDeInterrupcao {
          NotificationCenter.default.removeObserver(observador)
          self.observadorDeInterrupcao = nil
        }
        if let observador = self.observadorDeRota {
          NotificationCenter.default.removeObserver(observador)
          self.observadorDeRota = nil
        }
      }
    }
  }

  /**
   * O que o iOS diz quando tira e quando devolve o audio.
   *
   * O `.began` chega com o som JA cortado -- nao ha nada a parar, so a dizer ao
   * JS que a intencao caiu, senao a app continuava a mostrar-se a tocar.
   *
   * O `.ended` traz o `shouldResume`, e e essa flag que separa os dois casos
   * que do lado do JS eram indistinguiveis: um som de passagem devolve o audio
   * e pede a retoma; outra app de MUSICA que ficou com ele nao pede nada, e ai
   * voltar a tocar seria pormo-nos por cima dela. A decisao final e do
   * `lib/interrupcaoDeAudio.ts`, que junta isto a saber se estavamos mesmo a
   * tocar quando comecou.
   */
  private func aoInterromper(_ nota: Notification) {
    guard
      let info = nota.userInfo,
      let cru = info[AVAudioSessionInterruptionTypeKey] as? UInt,
      let tipo = AVAudioSession.InterruptionType(rawValue: cru)
    else { return }

    // A saida vai nos dois eventos: o JS compara a do principio com a do fim
    // para nao mandar para o altifalante quem perdeu os auscultadores a meio.
    switch tipo {
    case .began:
      sendEvent("onAudioInterrupted", ["saida": saidaAtual()])
    case .ended:
      let opcoes = AVAudioSession.InterruptionOptions(
        rawValue: info[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0
      )
      sendEvent("onAudioResumable", [
        "deveRetomar": opcoes.contains(.shouldResume),
        "saida": saidaAtual(),
      ])
    @unknown default:
      break
    }
  }

  /**
   * Por onde sai o som agora: o `portType` em bruto e o nome do aparelho.
   * Numa chamada com AirPods o tipo passa de A2DP a mãos-livres e o nome
   * fica igual -- e e isso que deixa o JS perceber que o aparelho nao saiu.
   */
  private func saidaAtual() -> [String: String] {
    guard let porta = AVAudioSession.sharedInstance().currentRoute.outputs.first else {
      return [:]
    }
    return ["tipo": porta.portType.rawValue, "nome": porta.portName]
  }

  /**
   * A saida que estava a tocar desapareceu: fio puxado, Bluetooth desligado.
   *
   * O iOS ja pausou o AVPlayer sozinho -- e faz bem, senao a musica saltava
   * para as colunas no meio da rua. O que faltava era a app FICAR A SABER: sem
   * isto a intencao continuava em "tocar", o botao ficava em play, e com o
   * crossfade so um dos dois motores tinha parado.
   *
   * So o `.oldDeviceUnavailable`. Ligar auscultadores TAMBEM e uma mudanca de
   * rota (`.newDeviceAvailable`), e reagir a todas seria pausar a musica no
   * instante exato em que a pessoa acabou de meter os AirPods.
   *
   * Nao ha evento de volta, de proposito: voltar a ligar nao retoma nada --
   * como no Spotify. Retomar e escolha de quem ouve, nao do sistema.
   */
  private func aoMudarRota(_ nota: Notification) {
    // Qualquer mudanca, e nao so a saida que desapareceu: ligar o CarPlay ou o
    // Bluetooth do carro tambem e uma, e e ela que poe o preset do carro
    // (src/state/carro.ts). Este evento nao pausa nem toca nada.
    sendEvent("onAudioOutputChanged", ["saida": saidaAtual()])

    guard
      let info = nota.userInfo,
      let cru = info[AVAudioSessionRouteChangeReasonKey] as? UInt,
      let motivo = AVAudioSession.RouteChangeReason(rawValue: cru),
      motivo == .oldDeviceUnavailable
    else { return }

    sendEvent("onAudioOutputRemoved")
  }

  private func apply(next: Bool, previous: Bool) {
    let center = MPRemoteCommandCenter.shared()
    ultimoNext = next
    ultimoPrev = previous

    if let t = nextTarget {
      center.nextTrackCommand.removeTarget(t)
      nextTarget = nil
    }
    if let t = prevTarget {
      center.previousTrackCommand.removeTarget(t)
      prevTarget = nil
    }

    // O expo-video ativa skipForward/skipBackward (+/-10s) sempre que reconstrói
    // os alvos do Now Playing, e o iOS dá-lhes os slots do Lock Screen por cima
    // de next/previousTrack. Com os nossos comandos de faixa ativos, desativamos
    // os saltos. Quem reafirma isto é src/lib/comandosDeFaixa.ts, a partir dos
    // eventos do próprio player — não por temporizador.
    let takeover = next || previous
    center.skipForwardCommand.isEnabled = !takeover
    center.skipBackwardCommand.isEnabled = !takeover
    if !takeover && saltoS > 0 { instalarSaltos(center) }

    center.nextTrackCommand.isEnabled = next
    if next {
      nextTarget = center.nextTrackCommand.addTarget { [weak self] _ in
        self?.sendEvent("onNextTrack")
        return .success
      }
    }

    center.previousTrackCommand.isEnabled = previous
    if previous {
      prevTarget = center.previousTrackCommand.addTarget { [weak self] _ in
        self?.sendEvent("onPreviousTrack")
        return .success
      }
    }

    // Os mesmos momentos em que o expo-video reescreve o Now Playing como vídeo.
    reafirmarAudio()
  }

  /**
   * Os saltos do ecra bloqueado com o tamanho dos do leitor (20/12, um amigo do
   * Joao: "I kinda miss the fast forward 15s and go back 15s"). Num episodio o
   * ecra bloqueado mostra os saltos, e os do expo-video sao ±10 s, presos no
   * `NowPlayingManager` dele. Ficam os nossos: o intervalo que o iOS desenha e
   * um alvo que manda os segundos ao JS, que e quem sabe onde a reproducao vai
   * e o que toca (o mesmo `saltarNaFaixa` dos botoes).
   *
   * `removeTarget(nil)` tira TODOS os alvos, os do expo-video tambem. Ele volta
   * a po-los a cada item novo, e a cada um destes momentos o
   * `src/lib/comandosDeFaixa.ts` reafirma, e isto tira-os outra vez.
   */
  private func instalarSaltos(_ center: MPRemoteCommandCenter) {
    center.skipForwardCommand.removeTarget(nil)
    center.skipBackwardCommand.removeTarget(nil)
    let segundos = saltoS
    center.skipForwardCommand.preferredIntervals = [NSNumber(value: segundos)]
    center.skipBackwardCommand.preferredIntervals = [NSNumber(value: segundos)]
    _ = center.skipForwardCommand.addTarget { [weak self] _ in
      self?.sendEvent("onSkip", ["segundos": segundos])
      return .success
    }
    _ = center.skipBackwardCommand.addTarget { [weak self] _ in
      self?.sendEvent("onSkip", ["segundos": -segundos])
      return .success
    }
  }

  // MARK: - Áudio, e não vídeo

  /**
   * O Now Playing como ÁUDIO (11/11). O expo-video escreve-o sempre como vídeo
   * (`MPNowPlayingInfoMediaType.video`, no `NowPlayingManager`), e tocar no
   * leitor do ecrã bloqueado ou da Dynamic Island não abria a Duotone. Nos
   * testes do João o Spotify, que se declara áudio, abre; a Duotone e o app do
   * YouTube, que se declaram vídeo, não. Fica escrito como número (o `rawValue`):
   * o enum cru no dicionário é o que o expo-video diz que rebenta.
   */
  /** Escreve a linha de origem se o Now Playing não a tiver (só escreve quando muda). */
  private func escreverLinhaDoAlbum() {
    let centro = MPNowPlayingInfoCenter.default()
    guard var info = centro.nowPlayingInfo, !info.isEmpty else { return }
    let atual = info[MPMediaItemPropertyAlbumTitle] as? String ?? ""
    if atual == linhaDoAlbum { return }
    if linhaDoAlbum.isEmpty {
      info.removeValue(forKey: MPMediaItemPropertyAlbumTitle)
    } else {
      info[MPMediaItemPropertyAlbumTitle] = linhaDoAlbum
    }
    centro.nowPlayingInfo = info
  }

  private func marcarComoAudio() {
    escreverLinhaDoAlbum()
    let centro = MPNowPlayingInfoCenter.default()
    guard var info = centro.nowPlayingInfo, !info.isEmpty else { return }
    let audio = MPNowPlayingInfoMediaType.audio.rawValue
    if (info[MPNowPlayingInfoPropertyMediaType] as? NSNumber)?.uintValue == audio { return }
    info[MPNowPlayingInfoPropertyMediaType] = NSNumber(value: audio)
    centro.nowPlayingInfo = info
  }

  /**
   * Já e um pouco depois: o expo-video escreve o Now Playing numa `Task` que
   * espera pelos metadados do ficheiro, e pode chegar depois de nós. Só escreve
   * quando o tipo está errado, por isso as passagens de mais não custam nada.
   */
  private func reafirmarAudio() {
    marcarComoAudio()
    vigiarCapa()
    for atraso in [0.5, 1.5, 4.0] {
      DispatchQueue.main.asyncAfter(deadline: .now() + atraso) { [weak self] in
        self?.marcarComoAudio()
      }
    }
  }

  // MARK: - Capa

  /**
   * O JS passa a capa nos metadados do expo-video E nós escrevemos a versão
   * recortada por cima, reafirmando-a. Assim o pior caso é a capa com as barras
   * do YouTube, em vez de ecrã de bloqueio sem imagem nenhuma.
   */
  private func definirCapa(_ urls: [String]) {
    ultimasUrls = urls
    let estilo = estiloDaCapa
    // O estilo faz parte da chave: a mesma faixa a dois tons é outra imagem.
    let chave = urls.first.map { "\(estilo)|\($0)" } ?? ""

    if chave.isEmpty {
      capaTask?.cancel()
      capaTask = nil
      capaUrlAtual = nil
      capaNossa = nil
      escreverCapa(nil)
      return
    }

    // Mesma faixa: a capa volta a escrever-se se não for a NOSSA que lá está.
    // Quando o último player se desregista, o expo-video limpa o nowPlayingInfo
    // todo; e haver uma capa não chega, pode ser a dele, com as barras (22/12).
    if chave == capaUrlAtual {
      if let nossa = capaNossa {
        if !eANossa(nossa) { escreverCapa(nossa) }
        vigiarCapa()
        return
      }
      // Ainda a caminho.
      if capaTask != nil { return }
    }
    capaUrlAtual = chave
    capaTask?.cancel()
    capaTask = nil
    capaNossa = nil

    if let guardada = capaCache[chave] {
      capaNossa = guardada
      escreverCapa(guardada)
      vigiarCapa()
      return
    }

    // Não deixar ficar a capa da faixa anterior à espera do download.
    escreverCapa(nil)
    descarregar(urls, indice: 0, chave: chave, estilo: estilo)
  }

  /// Uma capa pode ser um ficheiro do telemóvel (24/12, "Your files"): aí não há código HTTP.
  private func respondeu(_ resposta: URLResponse?) -> Bool {
    guard let http = resposta as? HTTPURLResponse else { return resposta?.url?.isFileURL == true }
    return http.statusCode == 200
  }

  private func descarregar(_ urls: [String], indice: Int, chave: String, estilo: String) {
    guard indice < urls.count, let url = URL(string: urls[indice]) else {
      // Nenhuma respondeu: o próximo `definirCapa` da mesma faixa volta a tentar.
      capaTask = nil
      return
    }

    let task = URLSession.shared.dataTask(with: url) { [weak self] dados, resposta, _ in
      guard let self = self else { return }

      guard self.respondeu(resposta), let dados = dados, let imagem = UIImage(data: dados) else {
        // Um 404 no maxresdefault é o caso normal, não uma avaria: segue para a
        // fonte seguinte.
        DispatchQueue.main.async {
          guard self.capaUrlAtual == chave else { return }
          self.descarregar(urls, indice: indice + 1, chave: chave, estilo: estilo)
        }
        return
      }

      let semBarras = self.semBarras(imagem)
      let limpa = estilo == "duotone" ? self.emDoisTons(semBarras) : semBarras
      // O tamanho PEDIDO tem de ser respeitado. Devolver sempre a mesma
      // imagem, como estava aqui, faz o iOS recusar a arte -- e foi por isso
      // que o ecrã de bloqueio e o centro de controlo ficaram sem capa.
      let arte = MPMediaItemArtwork(boundsSize: limpa.size) { pedido in
        if pedido == limpa.size { return limpa }
        let formato = UIGraphicsImageRendererFormat.default()
        formato.scale = 1
        return UIGraphicsImageRenderer(size: pedido, format: formato).image { _ in
          limpa.draw(in: CGRect(origin: .zero, size: pedido))
        }
      }

      DispatchQueue.main.async {
        // A faixa pode ter mudado enquanto isto descarregava.
        guard self.capaUrlAtual == chave else { return }
        if self.capaCache.count > 40 { self.capaCache.removeAll() }
        self.capaCache[chave] = arte
        self.capaTask = nil
        self.capaNossa = arte
        self.escreverCapa(arte)
        self.vigiarCapa()
      }
    }
    capaTask = task
    task.resume()
  }

  /** É a nossa capa que o Now Playing tem agora? */
  private func eANossa(_ nossa: MPMediaItemArtwork) -> Bool {
    let atual = MPNowPlayingInfoCenter.default().nowPlayingInfo?[MPMediaItemPropertyArtwork]
    return (atual as? MPMediaItemArtwork) === nossa
  }

  /**
   * O expo-video também vai buscar a capa (o JS passa-lha, para nunca ficar o
   * ecrã sem imagem se isto falhar) e escreve-a quando o download DELE acabar,
   * que começa quando a faixa carrega e não quando ela muda. Eram duas escritas
   * nossas, aos 0,4 e 1,2 s da capa pronta, e nenhuma quando ela vinha da cache:
   * uma faixa que demorasse a carregar, ou já ouvida, ficava com as barras do
   * YouTube (22/12, um amigo do João: "Sometimes the album artwork appears
   * correctly, but other times they show up again").
   *
   * Agora vigia-se a partir da capa pronta E de cada evento do player em que o
   * expo-video a pode ir buscar (`reafirmarAudio`), e só se escreve quando a que
   * lá está não é a nossa.
   */
  private func vigiarCapa() {
    voltaDaCapa += 1
    let volta = voltaDaCapa
    for atraso in [0.15, 0.4, 0.8, 1.5, 3.0, 6.0, 12.0, 25.0] {
      DispatchQueue.main.asyncAfter(deadline: .now() + atraso) { [weak self] in
        guard let self = self, self.voltaDaCapa == volta, let nossa = self.capaNossa,
              let info = MPNowPlayingInfoCenter.default().nowPlayingInfo, !info.isEmpty,
              !self.eANossa(nossa) else { return }
        self.escreverCapa(nossa)
      }
    }
  }

  // MARK: - A miniatura da Live Activity

  /** Só na thread principal. A chave é o endereço que respondeu. */
  private var miniaturas: [String: String] = [:]

  private func miniatura(_ urls: [String], indice: Int, promise: Promise) {
    guard indice < urls.count, let url = URL(string: urls[indice]) else {
      promise.resolve()
      return
    }
    let chave = urls[indice]
    if let guardada = miniaturas[chave] {
      promise.resolve(guardada)
      return
    }
    URLSession.shared.dataTask(with: url) { [weak self] dados, resposta, _ in
      guard let self = self else {
        promise.resolve()
        return
      }
      guard self.respondeu(resposta), let dados = dados, let imagem = UIImage(data: dados) else {
        DispatchQueue.main.async {
          self.miniatura(urls, indice: indice + 1, promise: promise)
        }
        return
      }
      // Sem as barras do YouTube, como a do ecrã bloqueado; fora da thread principal.
      let texto = self.emMiniatura(self.semBarras(imagem))
      DispatchQueue.main.async {
        guard let texto = texto else {
          promise.resolve()
          return
        }
        if self.miniaturas.count > 30 { self.miniaturas.removeAll() }
        self.miniaturas[chave] = texto
        promise.resolve(texto)
      }
    }.resume()
  }

  /**
   * A imagem num quadrado pequeno, em JPEG e base64, até 2600 caracteres: tenta a
   * maior que caiba, cada vez mais pequena e mais comprimida. `nil` se nem assim.
   */
  private func emMiniatura(_ imagem: UIImage) -> String? {
    let tentativas: [(CGFloat, CGFloat)] = [(64, 0.55), (56, 0.5), (48, 0.5), (40, 0.45), (32, 0.4)]
    for (lado, qualidade) in tentativas {
      let tamanho = CGSize(width: lado, height: lado)
      let formato = UIGraphicsImageRendererFormat.default()
      formato.scale = 1
      formato.opaque = true
      let pequena = UIGraphicsImageRenderer(size: tamanho, format: formato).image { _ in
        imagem.draw(in: CGRect(origin: .zero, size: tamanho))
      }
      guard let dados = pequena.jpegData(compressionQuality: qualidade) else { continue }
      let texto = dados.base64EncodedString()
      if texto.count <= 2600 { return texto }
    }
    return nil
  }

  private func escreverCapa(_ arte: MPMediaItemArtwork?) {
    var info = MPNowPlayingInfoCenter.default().nowPlayingInfo ?? [:]
    if let arte = arte {
      info[MPMediaItemPropertyArtwork] = arte
    } else {
      info.removeValue(forKey: MPMediaItemPropertyArtwork)
    }
    // Ver `marcarComoAudio`: quem escreve o Now Playing escreve-o como áudio.
    if !info.isEmpty {
      info[MPNowPlayingInfoPropertyMediaType] = NSNumber(value: MPNowPlayingInfoMediaType.audio.rawValue)
    }
    MPNowPlayingInfoCenter.default().nowPlayingInfo = info
  }

  /**
   * Corta as margens uniformes dos quatro lados e devolve o maior quadrado
   * centrado do que sobra.
   *
   * O YouTube põe a capa quadrada dentro de um quadro 16:9 (barras aos lados) e
   * o thumbnail 4:3 acrescenta barras em cima e em baixo — daí a capa chegar
   * pequena no meio de um retângulo preto. Num vídeo de música a sério, onde
   * não há barras nenhumas, isto degenera no quadrado central, que é o que
   * qualquer app de música mostra.
   *
   * A deteção corre numa amostra de 96 px: chega para achar margens e evita
   * percorrer 1280x720 píxeis.
   */
  private func semBarras(_ imagem: UIImage) -> UIImage {
    guard let cg = imagem.cgImage, cg.width > 16, cg.height > 16 else { return imagem }
    let larguraTotal = cg.width
    let alturaTotal = cg.height
    let tudo = CGRect(x: 0, y: 0, width: larguraTotal, height: alturaTotal)

    let maiorLado = 96.0
    let escala = min(1.0, maiorLado / Double(max(larguraTotal, alturaTotal)))
    let w = max(8, Int((Double(larguraTotal) * escala).rounded()))
    let h = max(8, Int((Double(alturaTotal) * escala).rounded()))

    var pixeis = [UInt8](repeating: 0, count: w * h * 4)

    let desenhou: Bool = pixeis.withUnsafeMutableBytes { buffer -> Bool in
      guard let base = buffer.baseAddress,
            let ctx = CGContext(
              data: base,
              width: w,
              height: h,
              bitsPerComponent: 8,
              bytesPerRow: w * 4,
              space: CGColorSpaceCreateDeviceRGB(),
              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            )
      else { return false }
      // Sem esta inversão a linha 0 do buffer seria a de BAIXO da imagem e o
      // "topo" calculado a seguir sairia trocado com o fundo.
      ctx.translateBy(x: 0, y: CGFloat(h))
      ctx.scaleBy(x: 1, y: -1)
      ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
      return true
    }

    if !desenhou { return quadradoCentral(cg, tudo) ?? imagem }

    // Uma margem é barra quando a linha inteira é praticamente da mesma cor.
    // Tolerância de 12 por canal: aguenta o ruído do JPEG sem apagar capas de
    // fundo liso.
    let tolerancia = 12

    func uniforme(_ inicio: Int, _ fim: Int, _ passo: Int) -> Bool {
      var minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0
      var i = inicio
      while i <= fim {
        let r = Int(pixeis[i]), g = Int(pixeis[i + 1]), b = Int(pixeis[i + 2])
        if r < minR { minR = r }
        if r > maxR { maxR = r }
        if g < minG { minG = g }
        if g > maxG { maxG = g }
        if b < minB { minB = b }
        if b > maxB { maxB = b }
        i += passo
      }
      return (maxR - minR) <= tolerancia
        && (maxG - minG) <= tolerancia
        && (maxB - minB) <= tolerancia
    }

    func linhaUniforme(_ y: Int) -> Bool {
      uniforme(y * w * 4, (y * w + w - 1) * 4, 4)
    }
    func colunaUniforme(_ x: Int) -> Bool {
      uniforme(x * 4, ((h - 1) * w + x) * 4, w * 4)
    }

    var topo = 0
    while topo < h / 2, linhaUniforme(topo) { topo += 1 }
    var fundo = h - 1
    while fundo > h / 2, linhaUniforme(fundo) { fundo -= 1 }
    var esquerda = 0
    while esquerda < w / 2, colunaUniforme(esquerda) { esquerda += 1 }
    var direita = w - 1
    while direita > w / 2, colunaUniforme(direita) { direita -= 1 }

    let larguraUtil = direita - esquerda + 1
    let alturaUtil = fundo - topo + 1

    // Se sobrou pouco, a deteção enganou-se (uma capa mesmo escura, por
    // exemplo). Mais vale o quadrado central da imagem inteira do que um
    // recorte errado.
    if larguraUtil < w / 3 || alturaUtil < h / 3 {
      return quadradoCentral(cg, tudo) ?? imagem
    }

    let fx = Double(larguraTotal) / Double(w)
    let fy = Double(alturaTotal) / Double(h)
    let util = CGRect(
      x: (Double(esquerda) * fx).rounded(.down),
      y: (Double(topo) * fy).rounded(.down),
      width: (Double(larguraUtil) * fx).rounded(.down),
      height: (Double(alturaUtil) * fy).rounded(.down)
    ).intersection(tudo)

    if util.isEmpty { return quadradoCentral(cg, tudo) ?? imagem }
    return quadradoCentral(cg, util) ?? imagem
  }

  /**
   * A capa a dois tons, a mesma conta do PC (`[data-dt~="duo"]` na casca e
   * `lib/doisTons.ts`): a imagem a cinzentos com `contrast(1.12)` e
   * `brightness(1.04)`, multiplicada pelo tom claro (#cfd3de) e aclarada pelo
   * escuro (#0a0b10) -- o `mix-blend-mode: lighten` é o máximo por canal.
   * Corre uma vez por capa, fora da thread principal (no fim do download).
   */
  private func emDoisTons(_ imagem: UIImage) -> UIImage {
    guard let cg = imagem.cgImage else { return imagem }
    let base = CIImage(cgImage: cg)
    let extensao = base.extent
    let cinza = base.applyingFilter("CIColorControls", parameters: [
      kCIInputSaturationKey: 0.0,
      kCIInputContrastKey: 1.12,
      kCIInputBrightnessKey: 0.0,
    ])
    // O brightness do CSS multiplica (não soma) e satura em 1.
    let clara = cinza
      .applyingFilter("CIColorMatrix", parameters: [
        "inputRVector": CIVector(x: 1.04, y: 0, z: 0, w: 0),
        "inputGVector": CIVector(x: 0, y: 1.04, z: 0, w: 0),
        "inputBVector": CIVector(x: 0, y: 0, z: 1.04, w: 0),
        "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 1),
      ])
      .applyingFilter("CIColorClamp")
    // O multiply sobre o fundo claro.
    let multiplicada = clara.applyingFilter("CIColorMatrix", parameters: [
      "inputRVector": CIVector(x: 0xcf / 255.0, y: 0, z: 0, w: 0),
      "inputGVector": CIVector(x: 0, y: 0xd3 / 255.0, z: 0, w: 0),
      "inputBVector": CIVector(x: 0, y: 0, z: 0xde / 255.0, w: 0),
      "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 1),
    ])
    // O lighten com o tom escuro.
    let escuro = CIImage(color: CIColor(red: 0x0a / 255.0, green: 0x0b / 255.0, blue: 0x10 / 255.0)).cropped(to: extensao)
    let final = multiplicada.applyingFilter("CIMaximumCompositing", parameters: [kCIInputBackgroundImageKey: escuro])
    guard let saida = contextoDaCapa.createCGImage(final, from: extensao) else { return imagem }
    return UIImage(cgImage: saida)
  }

  /// A imagem desenhada numa grelha pequena, uma média por célula.
  private func amostrar(_ cg: CGImage, _ colunas: Int, _ linhas: Int) -> [Int] {
    var pixeis = [UInt8](repeating: 0, count: colunas * linhas * 4)

    let desenhou: Bool = pixeis.withUnsafeMutableBytes { buffer -> Bool in
      guard let base = buffer.baseAddress,
            let ctx = CGContext(
              data: base,
              width: colunas,
              height: linhas,
              bitsPerComponent: 8,
              bytesPerRow: colunas * 4,
              space: CGColorSpaceCreateDeviceRGB(),
              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            )
      else { return false }
      // Sem isto a redução apanha um pixel a cada salto em vez da média da
      // área, e uma capa com detalhe fino dava cores que lá não estão.
      ctx.interpolationQuality = .high
      ctx.draw(cg, in: CGRect(x: 0, y: 0, width: colunas, height: linhas))
      return true
    }

    guard desenhou else { return [] }

    var saida: [Int] = []
    saida.reserveCapacity(colunas * linhas * 3)
    for i in stride(from: 0, to: pixeis.count, by: 4) {
      // Margens translúcidas de um PNG não são cor da capa.
      if pixeis[i + 3] < 200 { continue }
      saida.append(Int(pixeis[i]))
      saida.append(Int(pixeis[i + 1]))
      saida.append(Int(pixeis[i + 2]))
    }
    return saida
  }

  /// O maior quadrado centrado dentro de `zona`, já recortado da imagem.
  private func quadradoCentral(_ cg: CGImage, _ zona: CGRect) -> UIImage? {
    let lado = min(zona.width, zona.height).rounded(.down)
    if lado < 1 { return nil }
    let quadrado = CGRect(
      x: (zona.midX - lado / 2).rounded(.down),
      y: (zona.midY - lado / 2).rounded(.down),
      width: lado,
      height: lado
    )
    guard let cortada = cg.cropping(to: quadrado) else { return nil }
    return UIImage(cgImage: cortada)
  }
}
