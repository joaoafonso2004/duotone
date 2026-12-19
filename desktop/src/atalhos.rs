//! Os atalhos globais (19/12, o passo B do PLANO-PC-2026-12-19; o João: "onde está a
//! cena dos atalhos de teclas??"). Valem com outra app à frente e com a Duotone no
//! tabuleiro. NENHUM vem posto (decisão do João a 24/9); as teclas de média não são
//! atalhos (vão pela sessão de média, `sessao.rs`).
//!
//! - A página decide (`src/lib/atalhosGlobais.ts`: a tecla, a validação, os conflitos,
//!   o aviso do AltGr) e manda o atalho já feito; aqui só se confirma que a ação está
//!   na lista fechada e que o atalho se lê, e regista-se pelo `tauri-plugin-global-shortcut`.
//! - O dono é este módulo: `atalhos.json` na pasta de dados, porque um atalho é do
//!   teclado deste PC e não viaja pela conta. Regista-os no arranque, antes da página.
//! - Enquanto se grava uma tecla nas Definições, saem todos, para a tecla chegar à página.
//! - Os do Electron voltam sozinhos, uma vez: sem o ficheiro, lê-se o da exportação
//!   (ou o da pasta do Electron), e um que não se converta fica "Not set".
//! - A Preview não tem atalhos globais: as duas apps lado a lado roubavam as teclas uma à outra.

use std::{
    collections::BTreeMap,
    fs,
    path::PathBuf,
    sync::Mutex,
};

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// As ações, numa lista fechada e pela ordem da página (`ACOES_GLOBAIS`).
pub const ACOES: [&str; 13] = [
    "tocar-pausa", "seguinte", "anterior", "guardar",
    "volume-mais", "volume-menos", "avancar-10", "recuar-10",
    "shuffle", "repeat", "pesquisar", "mostrar-janela", "mini-leitor",
];

const MODIFICADORES: [&str; 4] = ["Ctrl", "Alt", "Shift", "Super"];
/// As teclas com nome e a pontuação que a página aceita (`atalhosGlobais.ts`).
const TECLAS_COM_NOME: [&str; 15] = [
    "Space", "Tab", "Backspace", "Delete", "Insert", "Enter", "Up", "Down", "Left", "Right",
    "Home", "End", "PageUp", "PageDown", "Plus",
];
const PONTUACAO: [&str; 11] = [",", ".", "/", ";", "'", "[", "]", "\\", "-", "=", "`"];

/// O plugin: o gestor das teclas, criado na thread principal. Cada atalho leva o seu tratador.
pub fn plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri_plugin_global_shortcut::Builder::new().build()
}

fn numero_da_f(tecla: &str) -> Option<u8> {
    tecla.strip_prefix('F').and_then(|n| n.parse::<u8>().ok()).filter(|n| (1..=24).contains(n) && !tecla[1..].starts_with('0'))
}

fn tecla_valida(tecla: &str) -> bool {
    let um = tecla.len() == 1 && tecla.chars().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit());
    um || numero_da_f(tecla).is_some() || TECLAS_COM_NOME.contains(&tecla) || PONTUACAO.contains(&tecla)
}

/// O atalho no formato do `global-hotkey`. É o da página, menos o "Plus" (a tecla + do
/// teclado numérico, a única que a página escreve assim), que lá se chama `NumpadAdd`.
pub fn para_o_windows(atalho: &str) -> Option<Shortcut> {
    let texto = match atalho.rsplit_once('+') {
        Some((mods, "Plus")) => format!("{mods}+NumpadAdd"),
        None if atalho == "Plus" => "NumpadAdd".to_string(),
        _ => atalho.to_string(),
    };
    texto.parse().ok()
}

/// Um atalho como a página os escreve: modificadores pela ordem Ctrl, Alt, Shift, Super,
/// sem repetidos, uma tecla que se aceita, e um modificador a sério (só o Shift é
/// escrever maiúsculas), menos F13–F24, que podem ir sozinhas.
pub fn valido(atalho: &str) -> bool {
    if atalho.is_empty() || atalho.len() > 60 {
        return false;
    }
    let partes: Vec<&str> = atalho.split('+').collect();
    let Some((tecla, mods)) = partes.split_last() else { return false };
    let mut desde = 0;
    for m in mods {
        match MODIFICADORES[desde..].iter().position(|x| x == m) {
            Some(p) => desde += p + 1,
            None => return false,
        }
    }
    if !tecla_valida(tecla) {
        return false;
    }
    let solta = numero_da_f(tecla).is_some_and(|n| n >= 13);
    (solta || mods.iter().any(|m| *m != "Shift")) && para_o_windows(atalho).is_some()
}

/// O que está gravado (ou veio do Electron) → só as entradas válidas, de ações
/// conhecidas, sem atalhos repetidos (ganha a primeira ação da lista).
pub fn guardados_de(v: &Value) -> BTreeMap<String, String> {
    let mut saida = BTreeMap::new();
    let mut usados: Vec<&str> = Vec::new();
    for acao in ACOES {
        let Some(a) = v.get(acao).and_then(Value::as_str) else { continue };
        if !valido(a) || usados.contains(&a) {
            continue;
        }
        usados.push(a);
        saida.insert(acao.to_string(), a.to_string());
    }
    saida
}

// --- o ficheiro e o registo ---

struct Estado {
    /// Ação → atalho que o Windows aceitou.
    registados: BTreeMap<String, String>,
    a_gravar: bool,
}
static ESTADO: Mutex<Estado> = Mutex::new(Estado { registados: BTreeMap::new(), a_gravar: false });

/// O estado, sem nunca o segurar enquanto se fala com o plugin (que corre na thread
/// principal, a mesma dos tratadores das teclas).
fn estado_bloqueado() -> std::sync::MutexGuard<'static, Estado> {
    ESTADO.lock().unwrap_or_else(|e| e.into_inner())
}

fn ficheiro(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|p| p.join("atalhos.json"))
}

fn ler(app: &AppHandle) -> BTreeMap<String, String> {
    let Some(f) = ficheiro(app) else { return BTreeMap::new() };
    let v: Value = fs::read_to_string(f).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(Value::Null);
    guardados_de(&v)
}

fn escrever(app: &AppHandle, atalhos: &BTreeMap<String, String>) -> Result<(), String> {
    let f = ficheiro(app).ok_or("Sem pasta de dados.")?;
    if let Some(pasta) = f.parent() {
        fs::create_dir_all(pasta).map_err(|e| e.to_string())?;
    }
    fs::write(f, json!(atalhos).to_string()).map_err(|e| e.to_string())
}

/// O que a tecla faz. "Show / hide Duotone" e "Mini player" ficam aqui, como no
/// Electron; as outras vão para a página (`onAtalho`, o `usePonteDoLeitor`).
fn executar(app: &AppHandle, acao: &str) {
    match acao {
        "mostrar-janela" => {
            let j = app.get_webview_window("main");
            let a_frente = j.as_ref().is_some_and(|j| j.is_visible().unwrap_or(false) && j.is_focused().unwrap_or(false));
            if a_frente {
                crate::esconder_no_tabuleiro(app);
            } else {
                crate::mostrar_janela(app);
            }
        }
        // Numa thread à parte: dentro de um tratador o WebView2 recusa criar a janela
        // do mini (0x80010108, ver mini::alternar).
        "mini-leitor" => {
            let app = app.clone();
            std::thread::spawn(move || crate::mini::alternar(&app));
        }
        _ => {
            if acao == "pesquisar" {
                crate::mostrar_janela(app);
            }
            if let Some(j) = app.get_webview_window("main") {
                crate::ponte::entregar(&j, "atalho", json!(acao));
            }
        }
    }
}

fn registar_um(app: &AppHandle, acao: &str, atalho: &str) -> bool {
    let Some(s) = para_o_windows(atalho) else { return false };
    let acao = acao.to_string();
    app.global_shortcut()
        .on_shortcut(s, move |app, _, ev| {
            if ev.state == ShortcutState::Pressed {
                executar(app, &acao);
            }
        })
        .is_ok()
}

fn tirar_um(app: &AppHandle, atalho: &str) {
    if let Some(s) = para_o_windows(atalho) {
        let _ = app.global_shortcut().unregister(s);
    }
}

fn retirar(app: &AppHandle) {
    let todos: Vec<String> = std::mem::take(&mut estado_bloqueado().registados).into_values().collect();
    for a in todos {
        tirar_um(app, &a);
    }
}

fn registar(app: &AppHandle) {
    retirar(app);
    if estado_bloqueado().a_gravar {
        return;
    }
    for (acao, atalho) in ler(app) {
        if registar_um(app, &acao, &atalho) {
            estado_bloqueado().registados.insert(acao, atalho);
        }
    }
}

/// `{ atalhos, presos }`: os gravados, e os que o Windows recusou (outra app ficou com a tecla).
fn estado(app: &AppHandle) -> Value {
    let guardados = ler(app);
    let e = estado_bloqueado();
    let presos: Vec<&String> = if e.a_gravar {
        Vec::new()
    } else {
        guardados.iter().filter(|(acao, a)| e.registados.get(*acao) != Some(*a)).map(|(acao, _)| acao).collect()
    };
    json!({ "atalhos": guardados, "presos": presos })
}

/// No arranque, antes da página. Da primeira vez, os do Electron entram.
pub fn arrancar(app: &AppHandle) {
    if crate::canal::E_A_PREVIEW {
        return;
    }
    if let Some(f) = ficheiro(app).filter(|f| !f.exists()) {
        let antigos = crate::migracao::atalhos_do_electron(app).map(|v| guardados_de(&v)).unwrap_or_default();
        // Mesmo vazio: o ficheiro marca que a passagem está feita.
        if escrever(app, &antigos).is_ok() && !antigos.is_empty() {
            crate::registo::linha(&format!("atalhos: {} vieram do Electron ({})", antigos.len(), f.display()));
        }
    }
    registar(app);
    let n = estado_bloqueado().registados.len();
    if n > 0 {
        crate::registo::linha(&format!("atalhos: {n} registados"));
    }
}

fn da_janela_principal(janela: &WebviewWindow) -> Result<(), String> {
    if janela.label() == "main" && !crate::canal::E_A_PREVIEW { Ok(()) } else { Err("Pedido inválido.".into()) }
}

#[tauri::command]
pub async fn atalhos_ler(janela: WebviewWindow) -> Result<Value, String> {
    da_janela_principal(&janela)?;
    Ok(estado(janela.app_handle()))
}

/// Grava (ou tira, com `null`) o atalho de uma ação. A resposta é a do Electron:
/// `{ ok, atalhos, presos }` ou `{ ok: false, erro, outra?, accelerator? }`.
#[tauri::command]
pub async fn atalhos_definir(janela: WebviewWindow, acao: String, accelerator: Option<String>) -> Result<Value, String> {
    da_janela_principal(&janela)?;
    if !ACOES.contains(&acao.as_str()) {
        return Ok(json!({ "ok": false, "erro": "acao-desconhecida" }));
    }
    let novo = accelerator.filter(|a| !a.is_empty());
    if novo.as_deref().is_some_and(|a| !valido(a)) {
        return Ok(json!({ "ok": false, "erro": "invalido" }));
    }
    let app = janela.app_handle();
    let mut guardados = ler(app);
    if let Some(a) = &novo {
        if let Some((outra, _)) = guardados.iter().find(|(k, v)| **k != acao && *v == a) {
            return Ok(json!({ "ok": false, "erro": "em-uso-na-app", "outra": outra }));
        }
    }
    let antigo = estado_bloqueado().registados.get(&acao).cloned();
    match &novo {
        Some(a) if antigo.as_ref() != Some(a) => {
            if !registar_um(app, &acao, a) {
                return Ok(json!({ "ok": false, "erro": "em-uso-noutra-app", "accelerator": a }));
            }
            if let Some(v) = &antigo {
                tirar_um(app, v);
            }
            estado_bloqueado().registados.insert(acao.clone(), a.clone());
            guardados.insert(acao, a.clone());
        }
        Some(a) => {
            guardados.insert(acao, a.clone());
        }
        None => {
            if let Some(v) = &antigo {
                tirar_um(app, v);
                estado_bloqueado().registados.remove(&acao);
            }
            guardados.remove(&acao);
        }
    }
    escrever(app, &guardados)?;
    let mut r = estado(app);
    r["ok"] = json!(true);
    Ok(r)
}

/// Enquanto se grava uma tecla, os atalhos saem (senão o Windows comia-a); no fim voltam.
#[tauri::command]
pub async fn atalhos_a_gravar(janela: WebviewWindow, sim: bool) -> Result<bool, String> {
    da_janela_principal(&janela)?;
    let app = janela.app_handle();
    estado_bloqueado().a_gravar = sim;
    if sim { retirar(app) } else { registar(app) }
    Ok(true)
}

#[cfg(test)]
mod testes {
    use super::*;
    use tauri_plugin_global_shortcut::Code;

    #[test]
    fn todas_as_teclas_da_pagina_se_leem_no_windows() {
        let letras = ('A'..='Z').map(String::from);
        let digitos = ('0'..='9').map(String::from);
        let efes = (1..=24).map(|n| format!("F{n}"));
        let nomes = TECLAS_COM_NOME.iter().chain(PONTUACAO.iter()).map(|t| t.to_string());
        for tecla in letras.chain(digitos).chain(efes).chain(nomes) {
            let a = format!("Ctrl+Alt+{tecla}");
            assert!(para_o_windows(&a).is_some(), "{a} não se lê");
            assert!(valido(&a), "{a} devia ser válido");
        }
        assert_eq!(para_o_windows("Ctrl+Plus").map(|s| s.key), Some(Code::NumpadAdd));
        assert_eq!(para_o_windows("Super+Up").map(|s| s.key), Some(Code::ArrowUp));
        assert_eq!(para_o_windows("Ctrl+Alt+Shift+Super+Home"), "Ctrl+Alt+Shift+Super+Home".parse().ok());
    }

    #[test]
    fn so_com_um_modificador_a_serio_pela_ordem_da_pagina() {
        for bom in ["Ctrl+Alt+P", "Super+Space", "Alt+F4", "F13", "Shift+F24", "Ctrl+Shift+S", "Ctrl+\\"] {
            assert!(valido(bom), "{bom}");
        }
        for mau in ["P", "Shift+P", "F12", "Alt+Ctrl+P", "Ctrl+Ctrl+P", "Ctrl+Esc", "AltGr+P", "Ctrl+F25", "Ctrl+F01", "Ctrl+p", "Ctrl+", "", "Ctrl+P+Q"] {
            assert!(!valido(mau), "{mau}");
        }
    }

    #[test]
    fn os_gravados_so_com_acoes_conhecidas_e_sem_repetidos() {
        let v = json!({
            "tocar-pausa": "Ctrl+Alt+P",
            "seguinte": "Ctrl+Alt+P",
            "anterior": "P",
            "guardar": 7,
            "tocar": "Ctrl+Alt+X",
            "mini-leitor": "F13",
        });
        let g = guardados_de(&v);
        assert_eq!(g.len(), 2);
        assert_eq!(g.get("tocar-pausa").map(String::as_str), Some("Ctrl+Alt+P"));
        assert_eq!(g.get("mini-leitor").map(String::as_str), Some("F13"));
        assert!(guardados_de(&Value::Null).is_empty());
    }
}
