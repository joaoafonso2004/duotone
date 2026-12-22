//! O ecrã ambiente (25/11, pedido do João): com a música a tocar e ninguém a mexer
//! na app, a janela passa sozinha ao modo limpo em ecrã inteiro; ao passar o rato
//! por cima, volta ao que era. A página decide (`src/lib/ecraAmbiente.ts`); o Rust
//! diz-lhe como está a janela e põe ou tira o ecrã inteiro.
//!
//! Só entra em dois casos, e é a página que os junta:
//! - a janela está noutro monitor e quem está a trabalhar está no outro (a janela
//!   da frente é de outro programa e está noutro monitor), e nada a tapa;
//! - a janela é a da frente e o computador está parado (o rato e o teclado).
//!
//! Nunca rouba o foco: quem escreve noutro monitor continua a escrever. O ecrã
//! inteiro é o do tao (o mesmo do F11, que trata da janela maximizada), por cima
//! de tudo enquanto dura (senão a barra de tarefas desse monitor ficava à frente),
//! e se o Windows der a frente a esta janela, devolve-se a quem a tinha.

use std::{
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};

use serde_json::{json, Value};
use tauri::{Manager, WebviewWindow};
use windows::Win32::{
    Foundation::{HWND, RECT},
    Graphics::{
        Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED},
        Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST},
    },
    System::Threading::GetCurrentProcessId,
    UI::WindowsAndMessaging::{
        GetForegroundWindow, GetWindow, GetWindowLongPtrW, GetWindowRect, GetWindowThreadProcessId, IsIconic,
        IsWindowVisible, SetForegroundWindow, SetWindowPos, GWL_EXSTYLE, GW_HWNDPREV, HWND_NOTOPMOST, HWND_TOPMOST,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOOWNERZORDER, SWP_NOSIZE, WS_EX_LAYERED,
        WS_EX_NOREDIRECTIONBITMAP, WS_EX_TRANSPARENT,
    },
};

/// Se o ecrã ambiente está posto: tirar só faz alguma coisa depois de pôr (a
/// página tira-o ao arrancar, para uma recarga a meio não deixar a janela presa).
static POSTO: AtomicBool = AtomicBool::new(false);

/// Uma janela por cima desta que lhe tapa pelo menos esta fração conta como "tapada".
const TAPA: i64 = 4; // 1/4

fn da_janela_principal(janela: &WebviewWindow) -> Result<(), String> {
    if janela.label() == "main" { Ok(()) } else { Err("Pedido inválido.".into()) }
}

fn hwnd(janela: &WebviewWindow) -> Result<HWND, String> {
    janela.hwnd().map(|h| HWND(h.0 as *mut _)).map_err(|e| e.to_string())
}

fn processo_de(h: HWND) -> u32 {
    let mut pid = 0u32;
    unsafe { GetWindowThreadProcessId(h, Some(&mut pid)) };
    pid
}

fn area(r: &RECT) -> i64 {
    ((r.right - r.left).max(0) as i64) * ((r.bottom - r.top).max(0) as i64)
}

fn em_comum(a: &RECT, b: &RECT) -> i64 {
    let r = RECT { left: a.left.max(b.left), top: a.top.max(b.top), right: a.right.min(b.right), bottom: a.bottom.min(b.bottom) };
    area(&r)
}

/// À vista de verdade: visível, não minimizada, não "escondida" pelo DWM (as
/// janelas das apps da Store ficam visíveis mas invisíveis) e não transparente
/// aos cliques (as camadas por cima de tudo dos jogos e das placas gráficas).
fn a_vista(h: HWND) -> bool {
    unsafe {
        if !IsWindowVisible(h).as_bool() || IsIconic(h).as_bool() {
            return false;
        }
        if (GetWindowLongPtrW(h, GWL_EXSTYLE) as u32) & WS_EX_TRANSPARENT.0 != 0 {
            return false;
        }
        let mut escondida = 0u32;
        let ok = DwmGetWindowAttribute(h, DWMWA_CLOAKED, &mut escondida as *mut u32 as *mut _, std::mem::size_of::<u32>() as u32);
        !(ok.is_ok() && escondida != 0)
    }
}

/// Outra janela, de outro programa, por cima desta e a tapar-lhe um bom bocado.
fn tapada(nossa: HWND, pid: u32) -> bool {
    let mut r = RECT::default();
    if unsafe { GetWindowRect(nossa, &mut r) }.is_err() {
        return false;
    }
    let toda = area(&r);
    if toda <= 0 {
        return false;
    }
    let mut h = nossa;
    // As de cima, pela ordem do ecrã (as "topmost" também: a barra de tarefas é
    // uma, e tapa pouco).
    for _ in 0..1024 {
        h = match unsafe { GetWindow(h, GW_HWNDPREV) } {
            Ok(x) if !x.is_invalid() => x,
            _ => break,
        };
        if processo_de(h) == pid || !a_vista(h) {
            continue;
        }
        let mut o = RECT::default();
        if unsafe { GetWindowRect(h, &mut o) }.is_err() {
            continue;
        }
        if em_comum(&r, &o) * TAPA >= toda {
            return true;
        }
    }
    false
}

/// O que se vê de `r` no monitor dela: maximizada, a janela sai 8 px para fora do ecrã.
fn dentro(r: &RECT, monitor: &RECT) -> RECT {
    RECT { left: r.left.max(monitor.left), top: r.top.max(monitor.top), right: r.right.min(monitor.right), bottom: r.bottom.min(monitor.bottom) }
}

fn cobre(de_cima: &RECT, de_baixo: &RECT) -> bool {
    let toda = area(de_baixo);
    toda > 0 && em_comum(de_cima, de_baixo) >= toda
}

/// Uma só janela de outro programa cobre esta toda (um jogo em ecrã inteiro, um browser
/// maximizado)? Na dúvida, não: as que podem deixar ver por baixo (camadas com
/// transparência, janelas sem a superfície do Windows) não contam.
fn tapada_por_completo(nossa: HWND, pid: u32) -> bool {
    let mut r = RECT::default();
    let mut m = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
    unsafe {
        if GetWindowRect(nossa, &mut r).is_err() || !GetMonitorInfoW(MonitorFromWindow(nossa, MONITOR_DEFAULTTONEAREST), &mut m).as_bool() {
            return false;
        }
    }
    // Uma janela entre dois monitores: conta inteira, para não se dar por tapada a metade que se vê.
    let no_ecra = dentro(&r, &m.rcMonitor);
    let alvo = if area(&r) - area(&no_ecra) > area(&r) / 20 { r } else { no_ecra };
    let mut h = nossa;
    for _ in 0..1024 {
        h = match unsafe { GetWindow(h, GW_HWNDPREV) } {
            Ok(x) if !x.is_invalid() => x,
            _ => break,
        };
        if processo_de(h) == pid || !a_vista(h) {
            continue;
        }
        let estilo = unsafe { GetWindowLongPtrW(h, GWL_EXSTYLE) } as u32;
        if estilo & (WS_EX_LAYERED.0 | WS_EX_NOREDIRECTIONBITMAP.0) != 0 {
            continue;
        }
        let mut o = RECT::default();
        if unsafe { GetWindowRect(h, &mut o) }.is_ok() && cobre(&o, &alvo) {
            return true;
        }
    }
    false
}

/// O último "tapada" dito à página.
static TAPADA: AtomicBool = AtomicBool::new(false);

fn dizer_se_esta_tapada(janela: &WebviewWindow, sim: bool) {
    if TAPADA.swap(sim, Ordering::SeqCst) != sim {
        crate::ponte::entregar(janela, "janela:tapada", json!(sim));
    }
}

/// A janela voltou à frente (ou a página recomeçou): desenha já, sem esperar pela próxima volta.
pub fn destapada(janela: &WebviewWindow) {
    dizer_se_esta_tapada(janela, false);
}

/// Com a janela coberta por outra, a página deixa de desenhar (22/12: atrás de um jogo, a
/// Seda gastava 77 % de um núcleo). O Windows não avisa disto, por isso olha-se duas vezes
/// por segundo, e só sem o foco e com a janela aberta. Tapar conta à segunda vez seguida
/// (um Alt+Tab não a para); destapar conta logo.
pub fn vigiar_se_esta_tapada(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        let pid = unsafe { GetCurrentProcessId() };
        let mut vezes = 0u32;
        loop {
            std::thread::sleep(Duration::from_millis(500));
            let Some(janela) = app.get_webview_window("main") else { continue };
            let Ok(nossa) = hwnd(&janela) else { continue };
            let aberta = unsafe { IsWindowVisible(nossa).as_bool() && !IsIconic(nossa).as_bool() };
            let com_foco = processo_de(unsafe { GetForegroundWindow() }) == pid;
            vezes = if aberta && !com_foco && tapada_por_completo(nossa, pid) { vezes + 1 } else { 0 };
            if vezes != 1 {
                dizer_se_esta_tapada(&janela, vezes >= 2);
            }
        }
    });
}

/// Como está a janela, para a página decidir se entra no ecrã ambiente.
#[tauri::command]
pub fn ambiente_ler(janela: WebviewWindow) -> Result<Value, String> {
    da_janela_principal(&janela)?;
    let nossa = hwnd(&janela)?;
    let pid = unsafe { GetCurrentProcessId() };
    let visivel = unsafe { IsWindowVisible(nossa).as_bool() };
    let minimizada = unsafe { IsIconic(nossa).as_bool() };
    let frente = unsafe { GetForegroundWindow() };
    // O mini leitor é deste programa: com ele à frente, a app conta como da frente.
    let em_primeiro_plano = !frente.is_invalid() && processo_de(frente) == pid;
    let outro_monitor = !frente.is_invalid()
        && !em_primeiro_plano
        && unsafe { MonitorFromWindow(frente, MONITOR_DEFAULTTONEAREST).0 != MonitorFromWindow(nossa, MONITOR_DEFAULTTONEAREST).0 };
    Ok(json!({
        "visivel": visivel,
        "minimizada": minimizada,
        "emPrimeiroPlano": em_primeiro_plano,
        "outroMonitor": outro_monitor,
        "tapada": visivel && !minimizada && tapada(nossa, pid),
        "segundosSemUso": crate::ponte::segundos_sem_uso().unwrap_or(0),
        "posto": POSTO.load(Ordering::SeqCst),
    }))
}

/// Se o Windows deu a frente a esta janela ao mudar de tamanho, devolve-a a quem a
/// tinha (só se ainda for desta janela: um clique a sério do utilizador fica).
fn devolver_a_frente(nossa: HWND, antes: HWND) {
    if antes.is_invalid() || antes == nossa || processo_de(antes) == unsafe { GetCurrentProcessId() } {
        return;
    }
    let (n, a) = (nossa.0 as isize, antes.0 as isize);
    std::thread::spawn(move || {
        for espera in [30u64, 120, 350] {
            std::thread::sleep(Duration::from_millis(espera));
            unsafe {
                if GetForegroundWindow().0 as isize == n {
                    let _ = SetForegroundWindow(HWND(a as *mut _));
                }
            }
        }
    });
}

/// Põe ou tira o ecrã inteiro do ecrã ambiente, sem roubar o foco.
#[tauri::command]
pub fn ambiente_ecra(janela: WebviewWindow, ligado: bool) -> Result<(), String> {
    da_janela_principal(&janela)?;
    let nossa = hwnd(&janela)?;
    if !ligado && !POSTO.load(Ordering::SeqCst) {
        return Ok(());
    }
    let antes = unsafe { GetForegroundWindow() };
    let por_cima = if ligado { HWND_TOPMOST } else { HWND_NOTOPMOST };
    let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER;
    if ligado {
        janela.set_fullscreen(true).map_err(|e| e.to_string())?;
        unsafe { let _ = SetWindowPos(nossa, Some(por_cima), 0, 0, 0, 0, flags); }
    } else {
        unsafe { let _ = SetWindowPos(nossa, Some(por_cima), 0, 0, 0, 0, flags); }
        janela.set_fullscreen(false).map_err(|e| e.to_string())?;
    }
    POSTO.store(ligado, Ordering::SeqCst);
    devolver_a_frente(nossa, antes);
    crate::registo::linha(if ligado { "ecrã ambiente: entra" } else { "ecrã ambiente: sai" });
    Ok(())
}

#[cfg(test)]
mod testes {
    use super::*;

    const ECRA: RECT = RECT { left: 0, top: 0, right: 1920, bottom: 1080 };

    #[test]
    fn um_jogo_em_ecra_inteiro_cobre_a_janela_maximizada() {
        // As medidas do João a 22/12: maximizada, com 8 px para fora de cada lado.
        let nossa = RECT { left: -8, top: -8, right: 1928, bottom: 1040 };
        assert!(cobre(&ECRA, &dentro(&nossa, &ECRA)));
    }

    #[test]
    fn um_bocado_a_vista_chega_para_continuar_a_desenhar() {
        let nossa = RECT { left: 100, top: 100, right: 1500, bottom: 900 };
        assert!(!cobre(&RECT { left: 0, top: 0, right: 1490, bottom: 1080 }, &nossa));
        assert!(!cobre(&RECT::default(), &nossa));
        assert!(!cobre(&ECRA, &RECT::default()), "uma janela sem tamanho não está tapada");
    }

    /// À mão: `DUOTONE_PID=… cargo test --release ao_vivo -- --ignored --nocapture`. Só lê.
    #[test]
    #[ignore]
    fn ao_vivo() {
        use windows::Win32::{Foundation::LPARAM, UI::WindowsAndMessaging::EnumWindows};
        unsafe extern "system" fn ver(h: HWND, p: LPARAM) -> windows::core::BOOL {
            let mut r = RECT::default();
            if processo_de(h) == p.0 as u32 && a_vista(h) && unsafe { GetWindowRect(h, &mut r) }.is_ok() && area(&r) > 200_000 {
                println!("janela {}x{}: tapada_por_completo = {}", r.right - r.left, r.bottom - r.top, tapada_por_completo(h, p.0 as u32));
            }
            true.into()
        }
        let pid: isize = std::env::var("DUOTONE_PID").unwrap().parse().unwrap();
        unsafe { let _ = EnumWindows(Some(ver), LPARAM(pid)); }
    }
}
