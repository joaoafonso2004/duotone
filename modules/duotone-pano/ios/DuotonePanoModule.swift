import ExpoModulesCore
import UIKit

/** O perfil em tecido: ver DuotonePanoView.swift e modules/duotone-pano/index.ts. */
public class DuotonePanoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DuotonePano")

    // Para o JavaScript saber que o binário tem o pano (modules/duotone-pano/index.ts).
    Constant("versao") {
      5
    }

    View(DuotonePanoView.self) {
      Events("onFalhou", "onMedida")

      Prop("grupo") { (view: DuotonePanoView, nome: String) in
        view.definirGrupo(nome)
      }
      Prop("medidas") { (view: DuotonePanoView, medidas: MedidasDoPano) in
        view.definirMedidas(medidas)
      }
      Prop("cores") { (view: DuotonePanoView, cores: [Double]?) in
        view.definirCores(cores)
      }
      Prop("foto") { (view: DuotonePanoView, foto: SharedRef<UIImage>?) in
        view.definirFoto(foto?.ref)
      }
      // As playlists (versão 3): a frente é seda, com a capa impressa (uma, ou as quatro do mosaico).
      Prop("capas") { (view: DuotonePanoView, capas: [SharedRef<UIImage>]?) in
        view.definirCapas(capas?.map { $0.ref })
      }
      Prop("viva") { (view: DuotonePanoView, viva: Bool?) in
        view.viva = viva ?? false
      }
      Prop("semFoto") { (view: DuotonePanoView, sem: Bool?) in
        view.definirSemFoto(sem ?? false)
      }
      Prop("ativo") { (view: DuotonePanoView, ativo: Bool) in
        view.definirAtivo(ativo)
      }
      // O Edit profile: já desenrolado ao abrir, só com o recorte, e puxado para se ajustar a capa.
      Prop("aberto") { (view: DuotonePanoView, aberto: Bool?) in
        view.jaAberto = aberto ?? false
      }
      Prop("recorte") { (view: DuotonePanoView, recorte: [Double]?) in
        view.definirRecorte(recorte)
      }
      Prop("puxado") { (view: DuotonePanoView, puxado: Double?) in
        view.definirPuxado(puxado ?? 0)
      }

      OnViewDidUpdateProps { (view: DuotonePanoView) in
        view.acertarRecorte()
      }
    }

    // Um corte liso da mesma seda: por trás do topo da Home, e no mini leitor (versão 3).
    View(DuotoneSedaView.self) {
      Prop("grupo") { (view: DuotoneSedaView, nome: String?) in
        view.definirGrupo(nome)
      }
      Prop("lado") { (view: DuotoneSedaView, lado: Bool?) in
        view.definirLado(lado ?? false)
      }
      Prop("barra") { (view: DuotoneSedaView, barra: Bool?) in
        view.definirBarra(barra ?? false)
      }
      Prop("pesquisa") { (view: DuotoneSedaView, pesquisa: Bool?) in
        view.definirPesquisa(pesquisa ?? false)
      }
      Prop("cores") { (view: DuotoneSedaView, cores: [Double]?) in
        view.definirCores(cores)
      }
      Prop("passo") { (view: DuotoneSedaView, passo: Double?) in
        view.definirPasso(passo ?? 0)
      }
      Prop("ativo") { (view: DuotoneSedaView, ativo: Bool) in
        view.definirAtivo(ativo)
      }
    }

    // O cartão do Discover (versão 4): a capa impressa, o videoclipe por cima dela, e o avesso em baixo.
    View(DuotonePanoCartaoView.self) {
      Events("onFalhou", "onVideo")

      Prop("cores") { (view: DuotonePanoCartaoView, cores: [Double]?) in
        view.definirCores(cores)
      }
      Prop("foto") { (view: DuotonePanoCartaoView, foto: SharedRef<UIImage>?) in
        view.definirFoto(foto?.ref)
      }
      Prop("corte") { (view: DuotonePanoCartaoView, corte: Double?) in
        view.definirCorte(corte ?? 0)
      }
      Prop("bainha") { (view: DuotonePanoCartaoView, bainha: Double) in
        view.definirBainha(bainha)
      }
      Prop("repouso") { (view: DuotonePanoCartaoView, repouso: Double) in
        view.repouso = repouso
      }
      Prop("caminho") { (view: DuotonePanoCartaoView, caminho: Double) in
        view.caminho = caminho
      }
      Prop("aMexer") { (view: DuotonePanoCartaoView, aMexer: Bool?) in
        view.definirAMexer(aMexer ?? false)
      }
      Prop("ativo") { (view: DuotonePanoCartaoView, ativo: Bool) in
        view.definirAtivo(ativo)
      }
      Prop("video") { (view: DuotonePanoCartaoView, video: String?) in
        view.videoPedido.endereco = video
      }
      Prop("videoInicio") { (view: DuotonePanoCartaoView, inicio: Double?) in
        view.videoPedido.inicio = inicio ?? 0
      }
      Prop("videoComecou") { (view: DuotonePanoCartaoView, comecou: Double?) in
        view.videoPedido.comecou = (comecou ?? 0) / 1000
      }
      Prop("videoCorte") { (view: DuotonePanoCartaoView, corte: Double?) in
        view.videoPedido.corte = corte ?? 0
      }

      OnViewDidUpdateProps { (view: DuotonePanoCartaoView) in
        view.acertarVideo()
      }
    }

    // A capa do leitor em acrílico, com a seda no verso (versão 5).
    View(DuotoneAcrilicoView.self) {
      Events("onFalhou", "onPronto", "onVirou", "onPousou", "onMedida")

      Prop("aberto") { (view: DuotoneAcrilicoView, aberto: Bool) in
        view.aberto = aberto
      }
      Prop("ativo") { (view: DuotoneAcrilicoView, ativo: Bool) in
        view.ativo = ativo
      }
      Prop("nascido") { (view: DuotoneAcrilicoView, nascido: Bool) in
        view.nascido = nascido
      }
      Prop("letra") { (view: DuotoneAcrilicoView, letra: Bool) in
        view.letra = letra
      }
      Prop("semLetra") { (view: DuotoneAcrilicoView, sem: Bool) in
        view.semLetra = sem
      }
      Prop("aviso") { (view: DuotoneAcrilicoView, aviso: String?) in
        view.aviso = aviso ?? ""
      }
      Prop("chave") { (view: DuotoneAcrilicoView, chave: String?) in
        view.chave = chave ?? ""
      }
      Prop("sentido") { (view: DuotoneAcrilicoView, sentido: Double?) in
        view.sentido = sentido ?? 1
      }
      Prop("foto") { (view: DuotoneAcrilicoView, foto: SharedRef<UIImage>?) in
        view.foto = foto?.ref
      }
      Prop("vizinhas") { (view: DuotoneAcrilicoView, vizinhas: [SharedRef<UIImage>]?) in
        view.vizinhas = vizinhas?.map { $0.ref } ?? []
      }
      Prop("cores") { (view: DuotoneAcrilicoView, cores: [Double]?) in
        view.coresPedidas = cores
      }

      OnViewDidUpdateProps { (view: DuotoneAcrilicoView) in
        view.acertar()
      }
    }

    View(DuotonePanoSeguidorView.self) {
      Prop("grupo") { (view: DuotonePanoSeguidorView, nome: String) in
        view.definirGrupo(nome)
      }
      Prop("papel") { (view: DuotonePanoSeguidorView, papel: String) in
        view.definirPapel(papel)
      }
    }
  }
}
