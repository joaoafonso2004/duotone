//! O vidro do Windows na janela principal (1/12, o C4 do PLANO-FEEDBACK; a maquete é a
//! `docs/janela-do-pc-maquete.html`, e o João escolheu as duas opções com o Off de origem).
//!
//! - **O que é**: o material que o próprio Windows pinta por trás da janela, pedido pelos
//!   efeitos de janela do Tauri. O Mica tinge-a com o papel de parede (só no Windows 11);
//!   o Acrylic desfoca o que está mesmo atrás (Windows 10 e 11; o Tauri avisa que fica
//!   lento a arrastar e a redimensionar no 10 e no 11 de 2021, o build 22000). Não é um
//!   `backdrop-filter` da página: a página só deixa de pintar o fundo (`data-vidro`).
//! - **Off é o de hoje, igual**: a janela só nasce transparente quando o efeito guardado
//!   está ligado. Desligado, nasce opaca, com o `background_color(9, 9, 13)` de sempre.
//!   Por isso ligar um efeito com a janela opaca pede reiniciar a app (`vidro_definir`
//!   devolve `aplicado: false`, e a página oferece o "Restart"); com ela transparente,
//!   trocar de efeito ou desligar é na hora.
//! - **Onde se guarda**: `vidro.txt` na pasta de dados da app ("mica", "acrylic"; sem
//!   ficheiro é Off). É do aparelho: um Windows 10 não tem o Mica de um 11.
//! - **Os "Efeitos de transparência" do Windows** (13/12): desligados, o Windows pinta o
//!   material de uma cor lisa. O João: "faz com que a app ignore as definições do
//!   Windows". Nesse caso quem pinta é a app: o Acrylic com o desfoque dela
//!   (`desfoque.rs`), o Mica com o papel de parede desfocado pela página (`vidro_papel`).
//!   Com eles ligados fica o material do Windows, que é mais leve.

use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use serde_json::{json, Value};
use tauri::window::{Color, Effect, EffectsBuilder};
use tauri::utils::config::WindowEffectsConfig;
use tauri::{AppHandle, Manager, WebviewWindow};

const FICHEIRO: &str = "vidro.txt";
/// O primeiro build do Windows 11: daqui para cima há Mica.
const PRIMEIRO_BUILD_DO_11: u32 = 22_000;

/// Maior do que isto não é um papel de parede para a página desfocar.
const PAPEL_MAXIMO: u64 = 40 * 1024 * 1024;

/// A janela principal nasceu transparente (só assim o efeito se vê e se troca na hora).
static TRANSPARENTE: AtomicBool = AtomicBool::new(false);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Efeito {
    Off,
    Mica,
    Acrylic,
}

impl Efeito {
    /// O que se lê do ficheiro ou da página. Um valor estranho é Off.
    pub fn de(texto: &str) -> Efeito {
        match texto.trim() {
            "mica" => Efeito::Mica,
            "acrylic" => Efeito::Acrylic,
            _ => Efeito::Off,
        }
    }

    pub fn nome(self) -> &'static str {
        match self {
            Efeito::Off => "off",
            Efeito::Mica => "mica",
            Efeito::Acrylic => "acrylic",
        }
    }
}

/// Os efeitos que este Windows tem, pelo build: o Mica só no 11.
pub fn suportados(build: u32) -> Vec<&'static str> {
    if build >= PRIMEIRO_BUILD_DO_11 { vec!["mica", "acrylic"] } else { vec!["acrylic"] }
}

/// O efeito, se este Windows o tem; senão Off (um Mica guardado num Windows 10).
pub fn possivel(efeito: Efeito, build: u32) -> Efeito {
    if suportados(build).contains(&efeito.nome()) { efeito } else { Efeito::Off }
}

/// O pedido ao Tauri. Off não pede nada. O Mica é o escuro (a app é escura, seja qual
/// for o tema do Windows). A cor do Acrylic só conta no Windows 10 (no 11 o material é
/// o do sistema): um cinzento escuro, para o texto se ler por cima.
pub fn configuracao(efeito: Efeito) -> Option<WindowEffectsConfig> {
    match efeito {
        Efeito::Off => None,
        Efeito::Mica => Some(EffectsBuilder::new().effect(Effect::MicaDark).build()),
        Efeito::Acrylic => Some(EffectsBuilder::new().effect(Effect::Acrylic).color(Color(18, 18, 22, 140)).build()),
    }
}

/// O build do Windows (o `CurrentBuildNumber` do registo). 0 se não se ler.
pub fn build_do_windows() -> u32 {
    use windows::core::HSTRING;
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{RegGetValueW, HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ};
    let sub = HSTRING::from(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
    let nome = HSTRING::from("CurrentBuildNumber");
    let mut dados = [0u16; 32];
    let mut tamanho = (dados.len() * 2) as u32;
    let ok = unsafe {
        RegGetValueW(HKEY_LOCAL_MACHINE, &sub, &nome, RRF_RT_REG_SZ, None, Some(dados.as_mut_ptr().cast()), Some(&mut tamanho))
    } == ERROR_SUCCESS;
    if !ok {
        return 0;
    }
    String::from_utf16_lossy(&dados).trim_end_matches('\0').trim().parse().unwrap_or(0)
}

/// Um valor do registo que não está lá (ou não se leu) é o de origem do Windows: ligado.
pub fn transparencia_ligada(valor: Option<u32>) -> bool {
    valor != Some(0)
}

/// O que está posto na janela: o efeito, e se o Windows pintava o dele nessa altura.
static APLICADO: Mutex<Option<(Efeito, bool)>> = Mutex::new(None);
/// É a página que pinta o papel de parede desfocado.
static PAPEL_PELA_PAGINA: AtomicBool = AtomicBool::new(false);

/// Quem pinta o vidro.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pintor {
    Ninguem,
    Windows,
    /// O desfoque da app (`desfoque.rs`).
    Desfoque,
    /// A página, com o papel de parede.
    Papel,
}

/// Com a transparência do Windows ligada é ele; sem ela, a app. Um desfoque que este
/// Windows não faça cai no papel de parede.
pub fn quem_pinta(efeito: Efeito, transparencia: bool, ha_desfoque: bool) -> Pintor {
    match efeito {
        Efeito::Off => Pintor::Ninguem,
        _ if transparencia => Pintor::Windows,
        Efeito::Acrylic if ha_desfoque => Pintor::Desfoque,
        _ => Pintor::Papel,
    }
}

/// Põe na janela o efeito guardado, se mudou ele ou a transparência do Windows. Corre na
/// thread da janela: ao abrir, quando ela ganha o foco, e quando a página pergunta.
pub fn conferir(janela: &WebviewWindow) {
    if !TRANSPARENTE.load(Ordering::SeqCst) {
        return;
    }
    let agora = (guardado(janela.app_handle()), transparencia_do_windows());
    // Marca-se já e larga-se a chave: pedir o efeito pode trazer outro evento da janela a meio.
    if APLICADO.lock().unwrap_or_else(|e| e.into_inner()).replace(agora) == Some(agora) {
        return;
    }
    let (efeito, transparencia) = agora;
    let mut pintor = quem_pinta(efeito, transparencia, true);
    if pintor == Pintor::Desfoque {
        if let Err(e) = janela.hwnd().map_err(|e| e.to_string()).and_then(|h| crate::desfoque::ligar(h).map_err(|e| e.to_string())) {
            crate::registo::linha(&format!("vidro: sem o desfoque da app ({e}); fica o papel de parede"));
            pintor = quem_pinta(efeito, transparencia, false);
        }
    } else {
        crate::desfoque::desligar();
    }
    let material = if pintor == Pintor::Windows { configuracao(efeito) } else { None };
    if let Err(e) = janela.set_effects(material) {
        crate::registo::linha(&format!("vidro: o Windows recusou o efeito ({e})"));
    }
    PAPEL_PELA_PAGINA.store(pintor == Pintor::Papel, Ordering::SeqCst);
    crate::registo::linha(&format!("vidro: {} pintado por {pintor:?}", efeito.nome()));
}

/// O Windows mostra transparências agora: a definição (Personalização › Cores) e o resto que
/// as tira, como a poupança de energia.
fn transparencia_do_windows() -> bool {
    let efeitos = windows::UI::ViewManagement::UISettings::new().and_then(|u| u.AdvancedEffectsEnabled()).unwrap_or(true);
    efeitos && transparencia_nas_definicoes()
}

/// Os "Efeitos de transparência" (Definições › Personalização › Cores) da conta do Windows.
fn transparencia_nas_definicoes() -> bool {
    use windows::core::w;
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD};
    let mut valor = 0u32;
    let mut tamanho = std::mem::size_of::<u32>() as u32;
    let ok = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"),
            w!("EnableTransparency"),
            RRF_RT_REG_DWORD,
            None,
            Some((&mut valor as *mut u32).cast()),
            Some(&mut tamanho),
        )
    } == ERROR_SUCCESS;
    transparencia_ligada(ok.then_some(valor))
}

fn caminho(app: &AppHandle) -> Option<PathBuf> {
    let pasta = app.path().app_data_dir().ok()?;
    fs::create_dir_all(&pasta).ok()?;
    Some(pasta.join(FICHEIRO))
}

/// O efeito guardado, já filtrado pelo que este Windows tem.
pub fn guardado(app: &AppHandle) -> Efeito {
    let texto = caminho(app).and_then(|c| fs::read_to_string(c).ok()).unwrap_or_default();
    possivel(Efeito::de(&texto), build_do_windows())
}

fn guardar(app: &AppHandle, efeito: Efeito) -> Result<(), String> {
    let c = caminho(app).ok_or("Sem pasta de dados.")?;
    if efeito == Efeito::Off {
        let _ = fs::remove_file(c);
        Ok(())
    } else {
        fs::write(c, efeito.nome()).map_err(|e| e.to_string())
    }
}

/// Ao criar a janela principal (`main.rs`): o efeito, se a janela vai nascer transparente.
pub fn ao_criar(app: &AppHandle) -> Option<WindowEffectsConfig> {
    let cfg = configuracao(guardado(app));
    TRANSPARENTE.store(cfg.is_some(), Ordering::SeqCst);
    cfg
}

/// O que a página precisa: o que este Windows tem, o efeito guardado, e se se vê já.
#[tauri::command]
pub fn vidro_ler(app: AppHandle) -> Value {
    if let Some(j) = app.get_webview_window("main") {
        conferir(&j);
    }
    let build = build_do_windows();
    json!({
        "suportados": suportados(build),
        "ativo": guardado(&app).nome(),
        "transparente": TRANSPARENTE.load(Ordering::SeqCst),
        // A marca do papel de parede que a página tem de pintar; `null` se não é ela.
        "papel": PAPEL_PELA_PAGINA.load(Ordering::SeqCst).then(marca_do_papel),
    })
}

/// Guarda o efeito e aplica-o, se a janela o deixa. `aplicado: false` quer dizer que só
/// se vê depois de reiniciar (a janela nasceu opaca).
#[tauri::command]
pub fn vidro_definir(janela: WebviewWindow, efeito: String) -> Result<Value, String> {
    if janela.label() != "main" {
        return Err("Pedido inválido.".into());
    }
    let efeito = possivel(Efeito::de(&efeito), build_do_windows());
    guardar(janela.app_handle(), efeito)?;
    if !TRANSPARENTE.load(Ordering::SeqCst) {
        return Ok(json!({ "aplicado": efeito == Efeito::Off }));
    }
    conferir(&janela);
    Ok(json!({ "aplicado": true }))
}

/// O papel de parede como o Windows o guarda (sempre JPEG ou PNG), se houver imagem: com
/// uma cor lisa no ambiente de trabalho, o ficheiro que lá está é o da imagem de antes.
fn ficheiro_do_papel() -> Option<PathBuf> {
    use windows::Win32::UI::WindowsAndMessaging::{SystemParametersInfoW, SPI_GETDESKWALLPAPER, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS};
    let mut caminho = [0u16; 1024];
    unsafe {
        SystemParametersInfoW(SPI_GETDESKWALLPAPER, caminho.len() as u32, Some(caminho.as_mut_ptr().cast()), SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0)).ok()?;
    }
    if caminho[0] == 0 {
        return None;
    }
    let f = PathBuf::from(std::env::var_os("APPDATA")?).join(r"Microsoft\Windows\Themes\TranscodedWallpaper");
    f.is_file().then_some(f)
}

/// A cor lisa do ambiente de trabalho, em `#rrggbb`.
fn cor_do_ambiente() -> String {
    let c = unsafe { windows::Win32::Graphics::Gdi::GetSysColor(windows::Win32::Graphics::Gdi::COLOR_DESKTOP) };
    format!("#{:02x}{:02x}{:02x}", c & 255, (c >> 8) & 255, (c >> 16) & 255)
}

/// Muda quando o papel de parede muda: a página só o volta a pedir nessa altura.
fn marca_do_papel() -> String {
    let ficheiro = ficheiro_do_papel().and_then(|f| fs::metadata(f).ok()).map(|m| {
        let quando = m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
        format!("{quando}-{}", m.len())
    });
    ficheiro.unwrap_or_else(cor_do_ambiente)
}

/// O papel de parede para a página o desfocar: a imagem em base64, ou a cor lisa. Só pela
/// ponte, nunca pelo servidor local, onde outra página do computador o podia pedir.
#[tauri::command(async)]
pub fn vidro_papel() -> Value {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let imagem = ficheiro_do_papel()
        .filter(|f| fs::metadata(f).is_ok_and(|m| m.len() <= PAPEL_MAXIMO))
        .and_then(|f| fs::read(f).ok())
        .map(|b| STANDARD.encode(b));
    json!({ "cor": cor_do_ambiente(), "imagem": imagem })
}

/// "Restart" da definição: a app volta a abrir, já com a janela transparente.
#[tauri::command]
pub fn vidro_reiniciar(app: AppHandle) {
    crate::registo::linha("vidro: a reiniciar para ligar o efeito");
    app.restart();
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn le_o_que_se_guarda_e_o_resto_e_off() {
        assert_eq!(Efeito::de("mica"), Efeito::Mica);
        assert_eq!(Efeito::de("acrylic\n"), Efeito::Acrylic);
        assert_eq!(Efeito::de(""), Efeito::Off);
        assert_eq!(Efeito::de("glass"), Efeito::Off);
        for e in [Efeito::Off, Efeito::Mica, Efeito::Acrylic] {
            assert_eq!(Efeito::de(e.nome()), e);
        }
    }

    #[test]
    fn o_mica_so_no_windows_11() {
        assert_eq!(suportados(19_045), vec!["acrylic"]);
        assert_eq!(suportados(22_000), vec!["mica", "acrylic"]);
        assert_eq!(possivel(Efeito::Mica, 19_045), Efeito::Off, "um Mica guardado num Windows 10 é Off");
        assert_eq!(possivel(Efeito::Acrylic, 19_045), Efeito::Acrylic);
        assert_eq!(possivel(Efeito::Mica, 26_100), Efeito::Mica);
    }

    #[test]
    fn a_transparencia_do_windows_so_esta_desligada_com_zero() {
        assert!(!transparencia_ligada(Some(0)));
        assert!(transparencia_ligada(Some(1)));
        assert!(transparencia_ligada(None), "sem o valor, o de origem do Windows é ligado");
    }

    #[test]
    fn sem_a_transparencia_do_windows_quem_pinta_e_a_app() {
        assert_eq!(quem_pinta(Efeito::Acrylic, true, true), Pintor::Windows);
        assert_eq!(quem_pinta(Efeito::Mica, true, true), Pintor::Windows);
        assert_eq!(quem_pinta(Efeito::Acrylic, false, true), Pintor::Desfoque);
        assert_eq!(quem_pinta(Efeito::Acrylic, false, false), Pintor::Papel);
        assert_eq!(quem_pinta(Efeito::Mica, false, true), Pintor::Papel);
        assert_eq!(quem_pinta(Efeito::Off, false, true), Pintor::Ninguem);
    }

    #[test]
    fn off_nao_pede_nada_ao_windows() {
        assert!(configuracao(Efeito::Off).is_none());
        assert_eq!(configuracao(Efeito::Mica).unwrap().effects, vec![Effect::MicaDark]);
        assert_eq!(configuracao(Efeito::Acrylic).unwrap().effects, vec![Effect::Acrylic]);
    }
}
