//! A janela volta com o tamanho e o sítio em que estava (22/11, pedido do João na 7.0.0:
//! "não memoriza o tamanho nem a posição da janela em que foi desligado").
//!
//! - **O que se guarda**: a posição e o tamanho da janela normal (em píxeis físicos, os
//!   do monitor onde estava) e se estava maximizada. Maximizada, guarda-se só a marca:
//!   o tamanho fica o de antes, para "restaurar" voltar a ele. Minimizada, nada.
//! - **Quando**: cada `Moved`/`Resized` só muda a memória; o disco escreve-se 1,5 s
//!   depois da última mudança (`janela.json` na pasta de dados da app). Assim sobrevive
//!   ao "Quit" do tabuleiro e a desligar o PC, sem uma escrita por cada píxel arrastado.
//!   Ao sair escreve-se logo (`guardar_ja`): fechar a seguir a mexer perdia a última.
//! - **Quem diz que está maximizada é o Windows** (`IsZoomed`, 13/12), e não o tao: ele
//!   avisa do `Moved` ANTES de se marcar como maximizado, e o sítio do ecrã inteiro
//!   (-8,-8) ficava guardado como o da janela normal. Ao abrir, a faixa de cima dava 32 px
//!   visíveis dos 40 pedidos, e voltava tudo ao de origem. O ecrã inteiro da app (modo
//!   limpo, ecrã ambiente) também não se guarda.
//! - **Ao abrir**: antes de a janela se mostrar, volta ao sítio e ao tamanho, e maximiza
//!   se estava. Se o sítio já não cabe em nenhum monitor (um monitor que saiu), fica a
//!   de origem.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewWindow, Window};
use windows::Win32::UI::WindowsAndMessaging::{
    GetWindowPlacement, IsIconic, IsZoomed, SetWindowPlacement, SW_HIDE, SW_SHOWMINNOACTIVE, WINDOWPLACEMENT, WPF_RESTORETOMAXIMIZED,
};

const FICHEIRO: &str = "janela.json";
const ESPERA_DA_ESCRITA: Duration = Duration::from_millis(1_500);
/// A faixa de cima da janela, por onde se arrasta, e quanto dela tem de estar num monitor.
const FAIXA: i64 = 40;
const VISIVEL_MINIMO: (i64, i64) = (120, 20);

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Geometria {
    pub x: i32,
    pub y: i32,
    pub largura: u32,
    pub altura: u32,
    pub maximizada: bool,
}

static ATUAL: Mutex<Option<Geometria>> = Mutex::new(None);
static ESCRITA_MARCADA: AtomicBool = AtomicBool::new(false);
static PASTA: Mutex<Option<PathBuf>> = Mutex::new(None);

/// O que está no ficheiro, se fizer sentido.
pub fn ler(v: &Value) -> Option<Geometria> {
    let n = |k: &str| v.get(k)?.as_i64();
    let (x, y, largura, altura) = (n("x")?, n("y")?, n("largura")?, n("altura")?);
    if !(200..=20_000).contains(&largura) || !(150..=20_000).contains(&altura) {
        return None;
    }
    Some(Geometria {
        x: i32::try_from(x).ok()?,
        y: i32::try_from(y).ok()?,
        largura: largura as u32,
        altura: altura as u32,
        maximizada: v.get("maximizada").and_then(Value::as_bool).unwrap_or(false),
    })
}

pub fn escrever(g: &Geometria) -> Value {
    json!({ "x": g.x, "y": g.y, "largura": g.largura, "altura": g.altura, "maximizada": g.maximizada })
}

/// A faixa de cima da janela fica, pelo menos em parte, dentro de algum monitor
/// (x, y, largura, altura de cada um)? Sem isso não havia por onde a arrastar de volta.
pub fn cabe(g: &Geometria, monitores: &[(i32, i32, u32, u32)]) -> bool {
    let (jx0, jy0) = (g.x as i64, g.y as i64);
    let (jx1, jy1) = (jx0 + g.largura as i64, jy0 + FAIXA);
    monitores.iter().any(|&(mx, my, ml, ma)| {
        let (mx0, my0) = (mx as i64, my as i64);
        let (mx1, my1) = (mx0 + ml as i64, my0 + ma as i64);
        let largura = jx1.min(mx1) - jx0.max(mx0);
        let altura = jy1.min(my1) - jy0.max(my0);
        largura >= VISIVEL_MINIMO.0 && altura >= VISIVEL_MINIMO.1
    })
}

/// O monitor (x, y, largura, altura) onde está a maior parte da janela.
fn monitor_de(g: &Geometria, monitores: &[(i32, i32, u32, u32)]) -> Option<(i32, i32, u32, u32)> {
    let comum = |&(mx, my, ml, ma): &(i32, i32, u32, u32)| {
        let l = (g.x as i64 + g.largura as i64).min(mx as i64 + ml as i64) - (g.x as i64).max(mx as i64);
        let a = (g.y as i64 + g.altura as i64).min(my as i64 + ma as i64) - (g.y as i64).max(my as i64);
        l.max(0) * a.max(0)
    };
    monitores.iter().copied().filter(|m| comum(m) > 0).max_by_key(|m| comum(m))
}

/// Um ficheiro de antes de 13/12 com o ecrã inteiro no lugar da janela normal: o tamanho
/// dela perdeu-se. Devolve o monitor, para abrir nele com o tamanho de origem.
pub fn perdeu_o_tamanho(g: &Geometria, monitores: &[(i32, i32, u32, u32)]) -> Option<(i32, i32, u32, u32)> {
    let m = monitor_de(g, monitores)?;
    let tapa_tudo = g.largura >= m.2 && g.altura >= m.3;
    // Maximizada, só falta a barra de tarefas (48 px em 1080, mais com a escala do ecrã).
    let era_a_maximizada = g.maximizada && g.largura + 16 >= m.2 && u64::from(g.altura) * 100 >= u64::from(m.3) * 92;
    (tapa_tudo || era_a_maximizada).then_some(m)
}

/// O canto de cima que centra uma janela num monitor, sem sair por cima nem pela esquerda.
pub fn ao_centro(tamanho: (u32, u32), m: (i32, i32, u32, u32)) -> (i32, i32) {
    let meio = |inicio: i32, todo: u32, parte: u32| inicio + (todo.saturating_sub(parte) / 2) as i32;
    (meio(m.0, m.2, tamanho.0), meio(m.1, m.3, tamanho.1))
}

fn caminho(app: &AppHandle) -> Option<PathBuf> {
    let mut pasta = PASTA.lock().unwrap_or_else(|e| e.into_inner());
    if pasta.is_none() {
        *pasta = app.path().app_data_dir().ok();
    }
    pasta.as_ref().map(|p| p.join(FICHEIRO))
}

/// Antes de a janela se mostrar: o sítio, o tamanho e o maximizado da última vez.
pub fn restaurar(janela: &WebviewWindow) {
    // Como ela nasceu: é o ponto de partida de quem ainda não tem nada guardado (maximizar
    // logo na 1.ª vez também se lembra) e de quem perdeu o monitor.
    let nasceu = |maximizada: bool| {
        let (p, t) = (janela.outer_position().ok()?, janela.inner_size().ok()?);
        Some(Geometria { x: p.x, y: p.y, largura: t.width, altura: t.height, maximizada })
    };
    let guardada = caminho(janela.app_handle())
        .and_then(|f| std::fs::read_to_string(f).ok())
        .and_then(|t| serde_json::from_str::<Value>(&t).ok())
        .and_then(|v| ler(&v));
    let Some(mut g) = guardada else {
        *ATUAL.lock().unwrap_or_else(|e| e.into_inner()) = nasceu(false);
        return;
    };
    let monitores: Vec<(i32, i32, u32, u32)> = janela
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|m| (m.position().x, m.position().y, m.size().width, m.size().height))
        .collect();
    if let Some(m) = perdeu_o_tamanho(&g, &monitores) {
        let Some(n) = nasceu(g.maximizada) else { return };
        let (x, y) = ao_centro((n.largura, n.altura), m);
        g = Geometria { x, y, ..n };
    } else if !cabe(&g, &monitores) {
        crate::registo::linha("janela: o sítio guardado já não cabe em nenhum monitor; fica a de origem");
        let Some(n) = nasceu(g.maximizada) else { return };
        g = n;
    }
    // Marca-se ANTES de mexer: enquanto estiver por maximizar, o `mudou` não guarda nada, e
    // uma app que só abriu para o tabuleiro não se esquece de que estava maximizada.
    MAXIMIZAR_AO_MOSTRAR.store(g.maximizada, Ordering::SeqCst);
    // Primeiro o sítio: noutro monitor, com outra escala, o Windows mudava o tamanho depois.
    let _ = janela.set_position(PhysicalPosition::new(g.x, g.y));
    let _ = janela.set_size(PhysicalSize::new(g.largura, g.altura));
    let _ = janela.set_position(PhysicalPosition::new(g.x, g.y));
    // Dito também como o sítio de "restaurar": uma janela que se mostra pela 1.ª vez já
    // maximizada voltava ao sítio em que nasceu, se o tamanho fosse o de origem (medido).
    mudar_colocacao(janela, |p| p.showCmd = SW_HIDE.0 as u32);
    *ATUAL.lock().unwrap_or_else(|e| e.into_inner()) = Some(g);
}

static MAXIMIZAR_AO_MOSTRAR: AtomicBool = AtomicBool::new(false);

/// Mostra a janela; da primeira vez, já maximizada se estava (escondida, o tao só toma nota,
/// e maximiza-a no gesto de a mostrar: não se vê primeiro pequena).
pub fn mostrar(janela: &WebviewWindow) {
    if MAXIMIZAR_AO_MOSTRAR.swap(false, Ordering::SeqCst) {
        let _ = janela.maximize();
    }
    let _ = janela.show();
}

/// Abre na barra de tarefas (depois de uma atualização sozinha); se estava maximizada, é
/// assim que o Windows a traz de volta no clique.
pub fn mostrar_minimizada(janela: &WebviewWindow) {
    let _ = janela.minimize();
    if !MAXIMIZAR_AO_MOSTRAR.swap(false, Ordering::SeqCst) {
        return;
    }
    mudar_colocacao(janela, |p| {
        p.flags |= WPF_RESTORETOMAXIMIZED;
        p.showCmd = SW_SHOWMINNOACTIVE.0 as u32;
    });
}

/// A colocação que o Windows tem da janela, mudada: lê-se e devolve-se, sem contas de ecrã.
fn mudar_colocacao(janela: &WebviewWindow, mudar: impl FnOnce(&mut WINDOWPLACEMENT)) {
    let Ok(h) = janela.hwnd() else { return };
    let mut p = WINDOWPLACEMENT { length: std::mem::size_of::<WINDOWPLACEMENT>() as u32, ..Default::default() };
    unsafe {
        if GetWindowPlacement(h, &mut p).is_ok() {
            mudar(&mut p);
            let _ = SetWindowPlacement(h, &p);
        }
    }
}

/// A janela mexeu-se ou mudou de tamanho: guarda-se na memória, e o disco a seguir.
pub fn mudou(janela: &Window) {
    let Ok(h) = janela.hwnd() else { return };
    let minimizada = unsafe { IsIconic(h) }.as_bool();
    if minimizada || MAXIMIZAR_AO_MOSTRAR.load(Ordering::SeqCst) || janela.is_fullscreen().unwrap_or(false) {
        return;
    }
    let maximizada = unsafe { IsZoomed(h) }.as_bool();
    {
        let mut atual = ATUAL.lock().unwrap_or_else(|e| e.into_inner());
        if maximizada {
            // Maximizada, o tamanho é o do ecrã: fica o de antes, para restaurar voltar a ele.
            match atual.as_mut() {
                Some(g) => g.maximizada = true,
                None => return,
            }
        } else {
            let (Ok(p), Ok(t)) = (janela.outer_position(), janela.inner_size()) else { return };
            if t.width == 0 || t.height == 0 {
                return;
            }
            *atual = Some(Geometria { x: p.x, y: p.y, largura: t.width, altura: t.height, maximizada: false });
        }
    }
    marcar_escrita(janela.app_handle().clone());
}

/// Escreve já o que está na memória: no fim da espera, e ao sair da app.
pub fn guardar_ja(app: &AppHandle) {
    let g = *ATUAL.lock().unwrap_or_else(|e| e.into_inner());
    if let (Some(g), Some(ficheiro)) = (g, caminho(app)) {
        if let Some(pasta) = ficheiro.parent() {
            let _ = std::fs::create_dir_all(pasta);
        }
        if let Err(e) = std::fs::write(&ficheiro, escrever(&g).to_string()) {
            crate::registo::linha(&format!("janela: não se guardou ({e})"));
        }
    }
}

/// Escreve 1,5 s depois da última mudança, uma escrita de cada vez.
fn marcar_escrita(app: AppHandle) {
    if ESCRITA_MARCADA.swap(true, Ordering::SeqCst) {
        return;
    }
    let lancada = std::thread::Builder::new().name("janela".into()).spawn(move || {
        std::thread::sleep(ESPERA_DA_ESCRITA);
        ESCRITA_MARCADA.store(false, Ordering::SeqCst);
        guardar_ja(&app);
    });
    if lancada.is_err() {
        ESCRITA_MARCADA.store(false, Ordering::SeqCst);
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    const UM_ECRA: [(i32, i32, u32, u32); 1] = [(0, 0, 2560, 1440)];

    fn g(x: i32, y: i32, largura: u32, altura: u32) -> Geometria {
        Geometria { x, y, largura, altura, maximizada: false }
    }

    #[test]
    fn ida_e_volta_pelo_ficheiro() {
        let a = Geometria { x: -1200, y: 80, largura: 1600, altura: 1000, maximizada: true };
        assert_eq!(ler(&escrever(&a)), Some(a));
    }

    #[test]
    fn um_ficheiro_estragado_nao_serve() {
        assert_eq!(ler(&json!({ "x": 0, "y": 0, "largura": 10, "altura": 900 })), None);
        assert_eq!(ler(&json!({ "x": 0, "y": 0 })), None);
        assert_eq!(ler(&json!("lixo")), None);
    }

    #[test]
    fn cabe_no_ecra_ou_noutro_monitor() {
        assert!(cabe(&g(100, 100, 1440, 900), &UM_ECRA));
        // Metade fora pela direita: a faixa de cima ainda se agarra.
        assert!(cabe(&g(2000, 100, 1440, 900), &UM_ECRA));
        // Num segundo monitor à esquerda que já não está ligado.
        assert!(!cabe(&g(-1800, 100, 1440, 900), &UM_ECRA));
        assert!(cabe(&g(-1800, 100, 1440, 900), &[(0, 0, 2560, 1440), (-1920, 0, 1920, 1080)]));
        // A faixa de cima acima do ecrã: não havia por onde a puxar.
        assert!(!cabe(&g(100, -200, 1440, 900), &UM_ECRA));
        // Encaixada no canto, com a borda invisível uns píxeis fora: cabe.
        assert!(cabe(&g(-8, -8, 960, 1040), &UM_ECRA));
    }

    const DOIS: [(i32, i32, u32, u32); 2] = [(0, 0, 1920, 1080), (1920, 0, 1920, 1080)];

    #[test]
    fn o_ecra_inteiro_guardado_por_engano_volta_ao_tamanho_de_origem() {
        // O ficheiro do João a 13/12, e o mesmo no segundo monitor.
        let m = Geometria { maximizada: true, ..g(-8, -8, 1920, 1032) };
        assert_eq!(perdeu_o_tamanho(&m, &DOIS), Some(DOIS[0]));
        assert_eq!(perdeu_o_tamanho(&Geometria { x: 1912, ..m }, &DOIS), Some(DOIS[1]));
        // O ecrã ambiente guardado como janela normal.
        assert_eq!(perdeu_o_tamanho(&g(1920, 0, 1920, 1080), &DOIS), Some(DOIS[1]));
        // Uma janela normal, maximizada ou não, fica como está.
        assert_eq!(perdeu_o_tamanho(&Geometria { maximizada: true, ..g(200, 100, 1440, 900) }, &DOIS), None);
        assert_eq!(perdeu_o_tamanho(&g(0, 0, 1900, 1000), &DOIS), None);
        assert_eq!(perdeu_o_tamanho(&g(9000, 0, 1920, 1080), &DOIS), None, "fora de todos, decide o `cabe`");
    }

    #[test]
    fn ao_centro_do_monitor_certo() {
        assert_eq!(ao_centro((1440, 900), DOIS[1]), (2160, 90));
        assert_eq!(ao_centro((1440, 900), (0, 0, 1280, 720)), (0, 0), "maior do que o ecrã: encosta, não sai");
    }
}
