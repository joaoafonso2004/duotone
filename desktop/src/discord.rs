//! A presença no Discord (8/12, de volta à casca: o Discord mostrava "Jogando
//! Duotone" com um "?", que é a deteção de jogos dele, sem logo nem música). É a
//! porta do `electron/discord.cjs`.
//!
//! O "Participar" voltou a 21/12 (a A de `docs/discord-ouvir-junto-maquete.html`;
//! tirado a 22/11 na passagem para o Tauri). Num Jam, a página manda o segredo da
//! sala (`duotone-jam:<uuid>`) e o `party`: o Discord mostra "Pedir para participar"
//! no cartão e deixa convidar pelo "+" da conversa. Só aí a atividade é "Jogando"
//! (type 0): o Discord só dá o botão e o convite a jogos. Fora de um Jam é sempre
//! "A ouvir" (type 2), sem segredo.
//!
//! Do lado de quem carrega: o Discord abre a Duotone pelo `discord-<id>://` (que a
//! casca de produção regista no HKCU) e entrega o segredo pelo pipe, a quem
//! subscreveu o `ACTIVITY_JOIN`. A casca guarda-o até a página o tirar
//! (`discord_tirar_juncoes`), e a página entra no Jam (o servidor confere que são
//! amigos na Duotone).
//!
//! O Discord expõe-se por um *named pipe* local (`\\.\pipe\discord-ipc-N`). Cada
//! mensagem é um cabeçalho de 8 bytes (opcode e comprimento, u32 little-endian)
//! seguido de JSON: 0 é o aperto de mão, 1 um comando, 2 fechar, 3 e 4 ping e pong.
//! Fala-se pedido e resposta, numa só thread: um handle síncrono do Windows põe em
//! fila as leituras e as escritas, e uma leitura à espera numa thread prendia a
//! escrita da outra. O que o Discord manda sem se lhe pedir (o "Participar") vê-se
//! de segundo a segundo com o `PeekNamedPipe`, que não bloqueia.
//!
//! O que promete: nunca rebenta a app (o Discord fechado é o normal, e acaba num
//! `false`), não manda mais do que uma atividade a cada 15 s (o limite do Discord;
//! a página já só manda quando muda a música, a pausa ou o fim; entrar ou sair de
//! um Jam passa à frente, como no Electron), e não fala com nenhuma aplicação que
//! não seja a da Duotone. Sem pedidos à rede: é um pipe.

use std::{
    fs::{File, OpenOptions},
    io::{self, Read, Write},
    os::windows::io::AsRawHandle,
    sync::{mpsc, Mutex, OnceLock},
    thread,
    time::{Duration, Instant},
};

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, WebviewWindow};
use windows::Win32::{Foundation::HANDLE, System::Pipes::PeekNamedPipe};

use crate::{chaves, registo};

/// A aplicação oficial da Duotone no portal do Discord (um id público, o do Electron).
pub const ID_DA_APLICACAO: &str = "1547625164328538133";
/// O protocolo que o Discord abre quando alguém carrega em "Participar" (`discord-<id>`).
const ESQUEMA: &str = "discord-1547625164328538133";
/// O segredo de um Jam, como o faz `segredoDiscordDaSessao` (lib/presencaDoDiscord.ts).
const PREFIXO_JAM: &str = "duotone-jam:";
/// Os dez pipes que o Discord pode usar: ele fica com o primeiro livre.
const PIPES: u32 = 10;
/// Uma atividade a cada 15 s, no máximo: as que passam disso o Discord deita fora calado.
const INTERVALO: Duration = Duration::from_secs(15);
/// De quanto em quanto tempo se vê se o Discord mandou alguma coisa (um "Participar").
/// Uma chamada ao sistema por segundo, só com o Discord ligado.
const ESCUTA: Duration = Duration::from_secs(1);
/// Uma resposta do Discord nunca chega perto disto; mais é lixo.
const MAIOR_MENSAGEM: usize = 64 * 1024;
/// O que a página pode mandar numa atividade (a `presencaDaFaixa` corta a 128 por texto).
const MAIOR_ATIVIDADE: usize = 4 * 1024;
/// Os "Participar" que esperam pela página (aberta no login, ou ainda a carregar).
const MAIS_JUNCOES: usize = 3;
const OP_APERTO: u32 = 0;
const OP_COMANDO: u32 = 1;
const OP_FECHAR: u32 = 2;
const OP_PING: u32 = 3;
const OP_PONG: u32 = 4;

/// Uma mensagem do protocolo, já com o cabeçalho.
pub fn moldar(opcode: u32, dados: &Value) -> Vec<u8> {
    let corpo = dados.to_string().into_bytes();
    let mut v = Vec::with_capacity(8 + corpo.len());
    v.extend_from_slice(&opcode.to_le_bytes());
    v.extend_from_slice(&(corpo.len() as u32).to_le_bytes());
    v.extend_from_slice(&corpo);
    v
}

/// Lê uma mensagem inteira (o cabeçalho e o corpo).
pub fn ler_mensagem(r: &mut impl Read) -> io::Result<(u32, Value)> {
    let mut cabecalho = [0u8; 8];
    r.read_exact(&mut cabecalho)?;
    let opcode = u32::from_le_bytes([cabecalho[0], cabecalho[1], cabecalho[2], cabecalho[3]]);
    let tamanho = u32::from_le_bytes([cabecalho[4], cabecalho[5], cabecalho[6], cabecalho[7]]) as usize;
    if tamanho > MAIOR_MENSAGEM {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "mensagem grande demais"));
    }
    let mut corpo = vec![0u8; tamanho];
    r.read_exact(&mut corpo)?;
    Ok((opcode, serde_json::from_slice(&corpo).unwrap_or(Value::Null)))
}

/// O segredo de um Jam da Duotone, e só esse: `duotone-jam:` e um UUID em minúsculas.
pub fn segredo_valido(segredo: &str) -> bool {
    let Some(id) = segredo.strip_prefix(PREFIXO_JAM) else { return false };
    id.len() == 36
        && id.char_indices().all(|(i, c)| {
            if matches!(i, 8 | 13 | 18 | 23) { c == '-' } else { c.is_ascii_digit() || ('a'..='f').contains(&c) }
        })
}

/// O `party` de um Jam, refeito só com o que o Discord precisa: o id e [presentes, lugares].
fn party_limpa(p: &Value) -> Option<Value> {
    let id = p.get("id")?.as_str().filter(|id| !id.is_empty() && id.len() <= 128)?;
    let size = p.get("size")?.as_array().filter(|s| s.len() == 2)?;
    let (presentes, lugares) = (size[0].as_u64()?, size[1].as_u64()?);
    ((1..=lugares).contains(&presentes) && lugares <= 1000).then(|| json!({ "id": id, "size": [presentes, lugares] }))
}

/// A atividade que a página mandou, se for uma que se possa entregar: um objeto
/// pequeno com o `details`, ou `null` (limpar). Botões nunca (o João, 27/9: o único
/// que quer é o "Participar" de um Jam; e o Discord recusa segredo e botões juntos,
/// o 5005). O segredo só passa se for o de um Jam e vier com o `party`; com ele a
/// atividade é de jogo (type 0), que é a única que o Discord deixa participar, e
/// sem ele é sempre "A ouvir".
pub fn atividade_valida(a: &Value) -> Option<Option<Value>> {
    if a.is_null() {
        return Some(None);
    }
    let obj = a.as_object()?;
    if a.to_string().len() > MAIOR_ATIVIDADE || !obj.get("details").is_some_and(Value::is_string) {
        return None;
    }
    let mut limpa = obj.clone();
    for chave in ["secrets", "party", "instance", "buttons"] {
        limpa.remove(chave);
    }
    let segredo = obj.get("secrets").and_then(|s| s.get("join")).and_then(Value::as_str).filter(|s| segredo_valido(s));
    let party = obj.get("party").and_then(party_limpa);
    if let (Some(segredo), Some(party)) = (segredo, party) {
        limpa.insert("secrets".into(), json!({ "join": segredo }));
        limpa.insert("party".into(), party);
        limpa.insert("instance".into(), json!(true));
        limpa.insert("type".into(), json!(0));
    } else {
        limpa.insert("type".into(), json!(2));
    }
    Some(Some(Value::Object(limpa)))
}

/// O segredo de Jam de uma atividade já validada (entrar ou sair de um Jam não espera).
fn segredo_de(actividade: &Option<Value>) -> Option<String> {
    actividade.as_ref()?.get("secrets")?.get("join")?.as_str().map(str::to_owned)
}

/// O segredo de um "Participar" que o Discord entregou, se for um dos nossos.
fn juncao_de(msg: &Value) -> Option<&str> {
    if msg.get("cmd").and_then(Value::as_str) != Some("DISPATCH") || msg.get("evt").and_then(Value::as_str) != Some("ACTIVITY_JOIN") {
        return None;
    }
    msg.get("data")?.get("secret")?.as_str().filter(|s| segredo_valido(s))
}

/// A Duotone foi aberta (ou chamada outra vez) pelo protocolo do Discord.
pub fn veio_do_discord<S: AsRef<str>>(argv: &[S]) -> bool {
    let prefixo = format!("{ESQUEMA}:");
    argv.iter().any(|a| a.as_ref().to_ascii_lowercase().starts_with(&prefixo))
}

/// Um acontecimento que o Discord manda por si (um `DISPATCH`), e não a resposta a um
/// comando. O READY também vem como `DISPATCH`, mas é a resposta ao aperto de mão.
fn e_um_acontecimento(msg: &Value) -> bool {
    msg.get("cmd").and_then(Value::as_str) == Some("DISPATCH") && msg.get("evt").and_then(Value::as_str) != Some("READY")
}

/// Responde ao que o Discord manda até chegar a resposta a um comando (ou o READY).
/// Um "Participar" que chegue entretanto vai para `ao_juntar`, e espera-se a seguir;
/// outro acontecimento (um segredo alheio, por exemplo) deita-se fora.
fn esperar_resposta<P: Read + Write>(pipe: &mut P, ao_juntar: &mut impl FnMut(&str)) -> io::Result<Value> {
    loop {
        let (opcode, msg) = ler_mensagem(pipe)?;
        match opcode {
            OP_PING => { pipe.write_all(&moldar(OP_PONG, &msg))?; }
            OP_FECHAR => return Err(io::Error::new(io::ErrorKind::ConnectionAborted, msg.to_string())),
            OP_COMANDO if e_um_acontecimento(&msg) => {
                if let Some(segredo) = juncao_de(&msg) {
                    ao_juntar(segredo);
                }
            }
            OP_COMANDO => return Ok(msg),
            _ => {}
        }
    }
}

/// O segredo de um Jam chega por aqui: subscreve-se depois do READY, ou nunca vem.
fn subscrever(pipe: &mut File) -> io::Result<()> {
    let pedido = json!({ "cmd": "SUBSCRIBE", "evt": "ACTIVITY_JOIN", "nonce": nonce(), "args": {} });
    pipe.write_all(&moldar(OP_COMANDO, &pedido))?;
    let resposta = esperar_resposta(pipe, &mut entregar_juncao)?;
    if resposta.get("evt").and_then(Value::as_str) == Some("ERROR") {
        registo::linha(&format!("discord: não deixou ouvir o Participar ({})", resposta.get("data").cloned().unwrap_or(Value::Null)));
    }
    Ok(())
}

/// Abre o primeiro pipe do Discord que responda ao aperto de mão com o READY.
fn ligar() -> Option<File> {
    for n in 0..PIPES {
        let Ok(mut pipe) = OpenOptions::new().read(true).write(true).open(format!(r"\\?\pipe\discord-ipc-{n}")) else { continue };
        let aperto = moldar(OP_APERTO, &json!({ "v": 1, "client_id": ID_DA_APLICACAO }));
        if pipe.write_all(&aperto).is_err() {
            continue;
        }
        match esperar_resposta(&mut pipe, &mut entregar_juncao) {
            Ok(m) if m.get("evt").and_then(Value::as_str) == Some("READY") => {
                if let Err(e) = subscrever(&mut pipe) {
                    registo::linha(&format!("discord: a subscrição falhou ({e})"));
                    continue;
                }
                return Some(pipe);
            }
            Ok(m) => registo::linha(&format!("discord: sem READY ({m})")),
            Err(e) => registo::linha(&format!("discord: o aperto de mão falhou ({e})")),
        }
    }
    None
}

fn nonce() -> String {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0).to_string()
}

/// Manda a atividade (ou `null`, que a limpa) e lê a resposta.
fn enviar(pipe: &mut File, actividade: Option<Value>) -> io::Result<()> {
    let pedido = json!({
        "cmd": "SET_ACTIVITY",
        "nonce": nonce(),
        "args": { "pid": std::process::id(), "activity": actividade },
    });
    pipe.write_all(&moldar(OP_COMANDO, &pedido))?;
    let resposta = esperar_resposta(pipe, &mut entregar_juncao)?;
    // Um ERROR é a atividade INTEIRA recusada (o perfil fica vazio): pelo menos no registo.
    if resposta.get("evt").and_then(Value::as_str) == Some("ERROR") {
        registo::linha(&format!("discord: recusou a atividade ({})", resposta.get("data").cloned().unwrap_or(Value::Null)));
    }
    Ok(())
}

/// O que o Discord mandou sem se lhe pedir, sem bloquear: o `PeekNamedPipe` diz
/// quantos bytes há, e só se lê uma mensagem quando o cabeçalho já lá está.
fn ler_o_que_chegou(pipe: &mut File) -> io::Result<()> {
    loop {
        let mut disponiveis = 0u32;
        unsafe { PeekNamedPipe(HANDLE(pipe.as_raw_handle()), None, 0, None, Some(&mut disponiveis as *mut u32), None) }
            .map_err(|e| io::Error::other(e.to_string()))?;
        if disponiveis < 8 {
            return Ok(());
        }
        let (opcode, msg) = ler_mensagem(pipe)?;
        match opcode {
            OP_PING => pipe.write_all(&moldar(OP_PONG, &msg))?,
            OP_FECHAR => return Err(io::Error::new(io::ErrorKind::ConnectionAborted, msg.to_string())),
            OP_COMANDO => {
                if let Some(segredo) = juncao_de(&msg) {
                    entregar_juncao(segredo);
                }
            }
            _ => {}
        }
    }
}

enum Pedido {
    Definir { actividade: Option<Value>, ligado: mpsc::Sender<bool> },
    /// Só a ligação e a subscrição, sem publicar nada (aberta pelo Discord).
    Preparar,
    Fechar,
}

/// A thread que tem o pipe: guarda a última atividade pedida e despacha-a quando o
/// intervalo deixa (a última ganha: uma pausa seguida de um play não se perde). Com
/// o Discord ligado, acorda de segundo a segundo para ver se chegou um "Participar".
fn trabalhar(rx: mpsc::Receiver<Pedido>) {
    let mut pipe: Option<File> = None;
    let mut ultimo_envio: Option<Instant> = None;
    let mut ultimo_segredo: Option<String> = None;
    let mut por_enviar: Option<Option<Value>> = None;
    loop {
        let envio = match (&por_enviar, ultimo_envio) {
            (Some(_), Some(t)) => INTERVALO.saturating_sub(t.elapsed()),
            (Some(_), None) => Duration::ZERO,
            (None, _) => Duration::from_secs(3600),
        };
        let espera = if pipe.is_some() { envio.min(ESCUTA) } else { envio };
        match rx.recv_timeout(espera) {
            Ok(Pedido::Fechar) => {
                pipe = None;
                ultimo_envio = None;
                ultimo_segredo = None;
                por_enviar = None;
                continue;
            }
            Ok(Pedido::Preparar) => {
                if pipe.is_none() {
                    pipe = ligar();
                    ultimo_envio = None;
                    ultimo_segredo = None;
                }
            }
            Ok(Pedido::Definir { actividade, ligado }) => {
                if pipe.is_none() {
                    pipe = ligar();
                    ultimo_envio = None;
                    ultimo_segredo = None;
                }
                let _ = ligado.send(pipe.is_some());
                por_enviar = pipe.as_ref().map(|_| actividade);
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {}
            Err(mpsc::RecvTimeoutError::Disconnected) => return,
        }
        if let Some(p) = pipe.as_mut() {
            if let Err(e) = ler_o_que_chegou(p) {
                registo::linha(&format!("discord: a ligação caiu ({e})"));
                pipe = None;
                ultimo_envio = None;
                ultimo_segredo = None;
                por_enviar = None;
                continue;
            }
        }
        // Entrar ou sair de um Jam não espera pelos 15 s: durante esse tempo os amigos
        // viam o cartão sem o "Participar" (ou com um que já não leva a lado nenhum).
        let urgente = por_enviar.as_ref().is_some_and(|a| segredo_de(a) != ultimo_segredo);
        let pode = urgente || ultimo_envio.is_none_or(|t| t.elapsed() >= INTERVALO);
        if let (true, Some(p)) = (pode, pipe.as_mut()) {
            if let Some(actividade) = por_enviar.take() {
                ultimo_envio = Some(Instant::now());
                ultimo_segredo = segredo_de(&actividade);
                if let Err(e) = enviar(p, actividade) {
                    // O Discord fechou: a próxima mudança volta a ligar.
                    registo::linha(&format!("discord: a ligação caiu ({e})"));
                    pipe = None;
                    ultimo_envio = None;
                    ultimo_segredo = None;
                }
            }
        }
    }
}

fn pedidos() -> &'static Mutex<mpsc::Sender<Pedido>> {
    static PEDIDOS: OnceLock<Mutex<mpsc::Sender<Pedido>>> = OnceLock::new();
    PEDIDOS.get_or_init(|| {
        let (tx, rx) = mpsc::channel();
        thread::Builder::new()
            .name("discord".into())
            .spawn(move || trabalhar(rx))
            .expect("thread do discord");
        Mutex::new(tx)
    })
}

static APP: OnceLock<AppHandle> = OnceLock::new();

fn juncoes() -> std::sync::MutexGuard<'static, Vec<String>> {
    static JUNCOES: Mutex<Vec<String>> = Mutex::new(Vec::new());
    JUNCOES.lock().unwrap_or_else(|e| e.into_inner())
}

/// Guarda o "Participar" até a página o tirar, avisa-a e traz a janela para a frente
/// (quem carregou no Discord quer ver a Duotone).
fn entregar_juncao(segredo: &str) {
    {
        let mut fila = juncoes();
        if !fila.iter().any(|s| s == segredo) {
            fila.push(segredo.to_owned());
        }
        while fila.len() > MAIS_JUNCOES {
            fila.remove(0);
        }
    }
    registo::linha("discord: Participar recebido");
    let Some(app) = APP.get() else { return };
    if let Some(j) = app.get_webview_window("main") {
        crate::ponte::entregar(&j, "discord:juntar", Value::Null);
    }
    let a = app.clone();
    let _ = app.run_on_main_thread(move || crate::mostrar_janela(&a));
}

/// O protocolo do Discord no HKCU (`Software\Classes\discord-<id>`), a apontar para
/// este executável. Devolve se foi preciso escrever. A subchave vai por parâmetro
/// para os testes não tocarem nas Classes a sério.
fn gravar_esquema(base: &str, exe: &str) -> Result<bool, String> {
    let comando = format!("\"{exe}\" \"%1\"");
    let chave_do_comando = format!(r"{base}\shell\open\command");
    if chaves::ler_texto(&chave_do_comando, "").as_deref() == Some(comando.as_str()) {
        return Ok(false);
    }
    chaves::escrever_texto(base, "", &format!("URL:Run game {ID_DA_APLICACAO} protocol"))?;
    chaves::escrever_texto(base, "URL Protocol", "")?;
    chaves::escrever_texto(&format!(r"{base}\DefaultIcon"), "", exe)?;
    chaves::escrever_texto(&chave_do_comando, "", &comando)?;
    Ok(true)
}

/// No arranque: guarda a app (para o "Participar" chegar à janela), regista o
/// protocolo (só a Duotone: a Preview tirava-lhe os convites) e, se foi o Discord a
/// abri-la, liga-se já para receber o segredo.
pub fn iniciar(app: &AppHandle) {
    let _ = APP.set(app.clone());
    if !crate::canal::E_A_PREVIEW {
        if let Ok(exe) = std::env::current_exe() {
            match gravar_esquema(&format!(r"Software\Classes\{ESQUEMA}"), &exe.to_string_lossy()) {
                Ok(true) => registo::linha("discord: protocolo registado"),
                Ok(false) => {}
                Err(e) => registo::linha(&format!("discord: o protocolo não ficou registado ({e})")),
            }
        }
    }
    if veio_do_discord(&std::env::args().collect::<Vec<_>>()) {
        preparar();
    }
}

/// O Discord abriu a Duotone (ou chamou a que já estava aberta) para um "Participar":
/// liga-se e subscreve, e o segredo vem pelo pipe. Com a presença desligada também.
pub fn preparar() {
    if let Ok(p) = pedidos().lock() {
        let _ = p.send(Pedido::Preparar);
    }
}

fn da_janela_principal(janela: &WebviewWindow) -> Result<(), String> {
    if janela.label() == "main" { Ok(()) } else { Err("Pedido inválido.".into()) }
}

/// Mostra (ou limpa, com `actividade` a `null`) a presença. Devolve se o Discord está
/// do outro lado. Sem o id da Duotone, desliga e fecha o pipe.
#[tauri::command]
pub async fn discord_presenca(janela: WebviewWindow, client_id: Value, actividade: Value) -> Result<bool, String> {
    da_janela_principal(&janela)?;
    let pedidos = pedidos().lock().map_err(|e| e.to_string())?.clone();
    if client_id.as_str() != Some(ID_DA_APLICACAO) {
        let _ = pedidos.send(Pedido::Fechar);
        return Ok(false);
    }
    let Some(actividade) = atividade_valida(&actividade) else { return Err("Pedido inválido.".into()) };
    let (tx, rx) = mpsc::channel();
    if pedidos.send(Pedido::Definir { actividade, ligado: tx }).is_err() {
        return Ok(false);
    }
    tauri::async_runtime::spawn_blocking(move || rx.recv_timeout(Duration::from_secs(5)).unwrap_or(false))
        .await
        .map_err(|e| e.to_string())
}

/// Os "Participar" que chegaram e a página ainda não tirou (tirar apaga-os).
#[tauri::command]
pub fn discord_tirar_juncoes(janela: WebviewWindow) -> Result<Vec<String>, String> {
    da_janela_principal(&janela)?;
    Ok(std::mem::take(&mut *juncoes()))
}

#[cfg(test)]
mod testes {
    use super::*;

    const SEGREDO: &str = "duotone-jam:123e4567-e89b-42d3-a456-426614174000";

    #[test]
    fn o_cabecalho_e_o_opcode_e_o_tamanho_em_little_endian() {
        let m = moldar(OP_COMANDO, &json!({ "a": 1 }));
        assert_eq!(&m[0..4], &1u32.to_le_bytes());
        assert_eq!(&m[4..8], &7u32.to_le_bytes());
        assert_eq!(&m[8..], br#"{"a":1}"#);
        let (op, v) = ler_mensagem(&mut &m[..]).unwrap();
        assert_eq!((op, v), (OP_COMANDO, json!({ "a": 1 })));
    }

    #[test]
    fn uma_mensagem_grande_demais_e_recusada() {
        let mut m = Vec::new();
        m.extend_from_slice(&OP_COMANDO.to_le_bytes());
        m.extend_from_slice(&((MAIOR_MENSAGEM as u32) + 1).to_le_bytes());
        assert!(ler_mensagem(&mut &m[..]).is_err());
    }

    #[test]
    fn o_esquema_e_o_da_aplicacao() {
        assert_eq!(ESQUEMA, format!("discord-{ID_DA_APLICACAO}"));
    }

    #[test]
    fn num_jam_leva_o_participar_e_e_de_jogo() {
        let a = json!({
            "type": 0, "details": "Song", "state": "Artist",
            "secrets": { "join": SEGREDO, "spectate": "x" }, "party": { "id": "sala", "size": [2, 8], "privacy": 1 }, "instance": true,
            "buttons": [{ "label": "x", "url": "https://x" }],
        });
        let limpa = atividade_valida(&a).unwrap().unwrap();
        assert_eq!(limpa["type"], 0, "o Discord só deixa participar num jogo");
        assert_eq!(limpa["secrets"], json!({ "join": SEGREDO }), "só o join, e só o nosso");
        assert_eq!(limpa["party"], json!({ "id": "sala", "size": [2, 8] }));
        assert_eq!(limpa["instance"], true);
        assert!(limpa.get("buttons").is_none(), "botões nunca (o 5005 com o segredo)");
        assert_eq!(limpa["details"], "Song");
    }

    #[test]
    fn fora_de_um_jam_e_sempre_a_ouvir() {
        let sem_party = json!({ "type": 0, "details": "Song", "secrets": { "join": SEGREDO } });
        let segredo_alheio = json!({ "type": 0, "details": "Song", "secrets": { "join": "outra-coisa" }, "party": { "id": "x", "size": [1, 8] } });
        let party_errada = json!({ "type": 0, "details": "Song", "secrets": { "join": SEGREDO }, "party": { "id": "x", "size": [9, 8] } });
        for a in [sem_party, segredo_alheio, party_errada, json!({ "type": 0, "details": "Song" })] {
            let limpa = atividade_valida(&a).unwrap().unwrap();
            assert_eq!(limpa["type"], 2, "{a}");
            for chave in ["secrets", "party", "instance", "buttons"] {
                assert!(limpa.get(chave).is_none(), "{chave} em {a}");
            }
        }
    }

    #[test]
    fn so_o_segredo_de_um_jam_da_duotone() {
        assert!(segredo_valido(SEGREDO));
        assert!(!segredo_valido(&SEGREDO.to_uppercase()));
        assert!(!segredo_valido("duotone-jam:123e4567-e89b-42d3-a456-42661417400"), "curto");
        assert!(!segredo_valido("duotone-jam:123e4567+e89b-42d3-a456-426614174000"));
        assert!(!segredo_valido("spotify:123e4567-e89b-42d3-a456-426614174000"));
        assert!(!segredo_valido(""));
    }

    #[test]
    fn null_limpa_e_lixo_nao_passa() {
        assert_eq!(atividade_valida(&Value::Null), Some(None));
        assert_eq!(atividade_valida(&json!("texto")), None);
        assert_eq!(atividade_valida(&json!({ "state": "sem details" })), None);
        assert_eq!(atividade_valida(&json!({ "details": "x".repeat(MAIOR_ATIVIDADE) })), None);
    }

    #[test]
    fn entrar_ou_sair_de_um_jam_muda_o_segredo() {
        let jam = atividade_valida(&json!({ "details": "S", "secrets": { "join": SEGREDO }, "party": { "id": "x", "size": [1, 8] } })).unwrap();
        let fora = atividade_valida(&json!({ "details": "S" })).unwrap();
        assert_eq!(segredo_de(&jam).as_deref(), Some(SEGREDO));
        assert_eq!(segredo_de(&fora), None);
        assert_eq!(segredo_de(&None), None);
    }

    #[test]
    fn so_o_protocolo_do_discord_conta() {
        assert!(veio_do_discord(&["C:/Duotone/Duotone.exe", "discord-1547625164328538133://"]));
        assert!(veio_do_discord(&["x", "DISCORD-1547625164328538133://algo"]));
        assert!(!veio_do_discord(&["x", "discord-1://"]));
        assert!(!veio_do_discord(&["x", "--duotone-auto-start"]));
        assert!(!veio_do_discord::<&str>(&[]));
    }

    /// Um pipe de mentira: lê o que se pôs lá dentro e guarda o que se escreve.
    struct PipeDeTeste { entrada: io::Cursor<Vec<u8>>, saida: Vec<u8> }
    impl Read for PipeDeTeste {
        fn read(&mut self, b: &mut [u8]) -> io::Result<usize> { self.entrada.read(b) }
    }
    impl Write for PipeDeTeste {
        fn write(&mut self, b: &[u8]) -> io::Result<usize> { self.saida.write(b) }
        fn flush(&mut self) -> io::Result<()> { Ok(()) }
    }

    #[test]
    fn um_participar_no_meio_de_uma_resposta_e_entregue_e_espera_se_a_resposta() {
        let mut entrada = Vec::new();
        entrada.extend(moldar(OP_PING, &json!({ "p": 1 })));
        entrada.extend(moldar(OP_COMANDO, &json!({ "cmd": "DISPATCH", "evt": "ACTIVITY_JOIN", "data": { "secret": SEGREDO } })));
        entrada.extend(moldar(OP_COMANDO, &json!({ "cmd": "DISPATCH", "evt": "ACTIVITY_JOIN", "data": { "secret": "lixo" } })));
        entrada.extend(moldar(OP_COMANDO, &json!({ "cmd": "SET_ACTIVITY", "evt": null, "data": {} })));
        let mut pipe = PipeDeTeste { entrada: io::Cursor::new(entrada), saida: Vec::new() };
        let mut recebidos = Vec::new();
        let resposta = esperar_resposta(&mut pipe, &mut |s: &str| recebidos.push(s.to_owned())).unwrap();
        assert_eq!(resposta["cmd"], "SET_ACTIVITY", "a resposta ao comando, e não o Participar");
        assert_eq!(recebidos, vec![SEGREDO.to_owned()], "o Participar chega; o segredo alheio, não");
        assert_eq!(pipe.saida, moldar(OP_PONG, &json!({ "p": 1 })), "o ping teve pong");
    }

    #[test]
    fn o_ready_e_um_dispatch_mas_nao_e_um_participar() {
        let ready = json!({ "cmd": "DISPATCH", "evt": "READY", "data": {} });
        assert_eq!(juncao_de(&ready), None);
        let mut pipe = PipeDeTeste { entrada: io::Cursor::new(moldar(OP_COMANDO, &ready)), saida: Vec::new() };
        assert_eq!(esperar_resposta(&mut pipe, &mut |_: &str| panic!("não é um Participar")).unwrap(), ready);
    }

    /// Escreve e lê no registo a sério, mas numa chave de teste (nunca nas Classes).
    #[test]
    fn o_protocolo_no_registo_so_se_escreve_quando_muda() {
        use windows::core::HSTRING;
        use windows::Win32::System::Registry::{RegDeleteTreeW, HKEY_CURRENT_USER};
        let base = format!(r"Software\DuotoneTesteDoDiscord{}", std::process::id());
        let exe = r"C:\Programas\Duotone Ç\Duotone.exe";
        assert_eq!(gravar_esquema(&base, exe), Ok(true));
        assert_eq!(chaves::ler_texto(&format!(r"{base}\shell\open\command"), "").as_deref(), Some(r#""C:\Programas\Duotone Ç\Duotone.exe" "%1""#));
        assert_eq!(chaves::ler_texto(&base, "URL Protocol").as_deref(), Some(""));
        assert_eq!(chaves::ler_texto(&format!(r"{base}\DefaultIcon"), "").as_deref(), Some(exe));
        assert_eq!(gravar_esquema(&base, exe), Ok(false), "igual: não se escreve outra vez");
        assert_eq!(gravar_esquema(&base, r"C:\Outro\Duotone.exe"), Ok(true), "mudou de pasta: reescreve");
        unsafe { let _ = RegDeleteTreeW(HKEY_CURRENT_USER, &HSTRING::from(base.as_str())); }
        unsafe { let _ = windows::Win32::System::Registry::RegDeleteKeyW(HKEY_CURRENT_USER, &HSTRING::from(base.as_str())); }
    }
}
