import ExpoModulesCore
import UIKit

/** O perfil em tecido: ver DuotonePanoView.swift e modules/duotone-pano/index.ts. */
public class DuotonePanoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DuotonePano")

    // Para o JavaScript saber que o binário tem o pano (modules/duotone-pano/index.ts).
    Constant("versao") {
      1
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
      Prop("semFoto") { (view: DuotonePanoView, sem: Bool?) in
        view.definirSemFoto(sem ?? false)
      }
      Prop("ativo") { (view: DuotonePanoView, ativo: Bool) in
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
