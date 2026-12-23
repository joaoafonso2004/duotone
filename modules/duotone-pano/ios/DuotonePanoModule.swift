import ExpoModulesCore
import UIKit

/** O perfil em tecido: ver DuotonePanoView.swift e modules/duotone-pano/index.ts. */
public class DuotonePanoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DuotonePano")

    // Para o JavaScript saber que o binário tem o pano (modules/duotone-pano/index.ts).
    Constant("versao") {
      3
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
