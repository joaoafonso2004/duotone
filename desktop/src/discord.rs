//! A presença no Discord (8/12, de volta à casca: o Discord mostrava "Jogando
//! Duotone" com um "?", que é a deteção de jogos dele, sem logo nem música). É a
//! porta do `electron/discord.cjs`, SEM o Join: o João tirou-o a 22/11 e a casca
//! não regista o `discord-<id>://`, por isso a página nunca manda o segredo de um
//! Jam e a atividade é sempre "A ouvir" (type 2).
//!
//! O Discord expõe-se por um *named pipe* local (`\\.\pipe\discord-ipc-N`). Cada
//! mensagem é um cabeçalho de 8 bytes (opcode e comprimento, u32 little-endian)
//! seguido de JSON: 0 é o aperto de mão, 1 um comando, 2 fechar, 3 e 4 ping e pong.
//! Fala-se pedido e resposta, numa só thread: um handle síncrono do Windows põe em
//! fila as leituras e as escritas, e uma leitura à espera numa thread prendia a
//! escrita da outra.
//!
//! O que promete: nunca rebenta a app (o Discord fechado é o normal, e acaba num
//! `false`), não manda mais do que uma atividade a cada 15 s (o limite do Discord;
//! a página já só manda quando muda a música, a pausa ou o fim), e não fala com
//! nenhuma aplicação que não seja a da Duotone. Sem pedidos à rede: é um pipe.

use std::{
    fs::{File, OpenOptions},
    io::{self, Read, Write},
    sync::{mpsc, Mutex, OnceLock},
    thread,
    time::{Duration, Instant},
};

use serde_json::{json, Value};
use tauri::WebviewWindow;

use crate::registo;

/// A aplicação oficial da Duotone no portal do Discord (um id público, o do Electron).
pub const ID_DA_APLICACAO: &str = "1547625164328538133";
/// Os dez pipes que o Discord pode usar: ele fica com o primeiro livre.
const PIPES: u32 = 10;
/// Uma atividade a cada 15 s, no máximo: as que passam disso o Discord deita fora calado.
const INTERVALO: Duration = Duration::from_secs(15);
/// Uma resposta do Discord nunca chega perto disto; mais é lixo.
const MAIOR_MENSAGEM: usize = 64 * 1024;
/// O que a página pode mandar numa atividade (a `presencaDaFaixa` corta a 128 por texto).
const MAIOR_ATIVIDADE: usize = 4 * 1024;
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

/// A atividade que a página mandou, se for uma que se possa entregar: um objeto
/// pequeno com o `details`, ou `null` (limpar). Sem segredo nem botões: esta casca
/// não tem o Join, e o Discord recusa segredo e botões juntos (o 5005).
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
    // Sem o Join, a atividade é sempre "A ouvir", e nunca "A jogar".
    limpa.insert("type".into(), json!(2));
    Some(Some(Value::Object(limpa)))
}

/// Responde ao que o Discord manda até chegar a resposta a um comando (ou o READY).
fn esperar_resposta(pipe: &mut File) -> io::Result<Value> {
    loop {
        let (opcode, msg) = ler_mensagem(pipe)?;
        match opcode {
            OP_PING => { pipe.write_all(&moldar(OP_PONG, &msg))?; }
            OP_FECHAR => return Err(io::Error::new(io::ErrorKind::ConnectionAborted, msg.to_string())),
            OP_COMANDO => return Ok(msg),
            _ => {}
        }
    }
}

/// Abre o primeiro pipe do Discord que responda ao aperto de mão com o READY.
fn ligar() -> Option<File> {
    for n in 0..PIPES {
        let Ok(mut pipe) = OpenOptions::new().read(true).write(true).open(format!(r"\\?\pipe\discord-ipc-{n}")) else { continue };
        let aperto = moldar(OP_APERTO, &json!({ "v": 1, "client_id": ID_DA_APLICACAO }));
        if pipe.write_all(&aperto).is_err() {
            continue;
        }
        match esperar_resposta(&mut pipe) {
            Ok(m) if m.get("evt").and_then(Value::as_str) == Some("READY") => return Some(pipe),
            Ok(m) => registo::linha(&format!("discord: sem READY ({m})")),
            Err(e) => registo::linha(&format!("discord: o aperto de mão falhou ({e})")),
        }
    }
    None
}

/// Manda a atividade (ou `null`, que a limpa) e lê a resposta.
fn enviar(pipe: &mut File, actividade: Option<Value>) -> io::Result<()> {
    let nonce = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0).to_string();
    let pedido = json!({
        "cmd": "SET_ACTIVITY",
        "nonce": nonce,
        "args": { "pid": std::process::id(), "activity": actividade },
    });
    pipe.write_all(&moldar(OP_COMANDO, &pedido))?;
    let resposta = esperar_resposta(pipe)?;
    // Um ERROR é a atividade INTEIRA recusada (o perfil fica vazio): pelo menos no registo.
    if resposta.get("evt").and_then(Value::as_str) == Some("ERROR") {
        registo::linha(&format!("discord: recusou a atividade ({})", resposta.get("data").cloned().unwrap_or(Value::Null)));
    }
    Ok(())
}

enum Pedido {
    Definir { actividade: Option<Value>, ligado: mpsc::Sender<bool> },
    Fechar,
}

/// A thread que tem o pipe: guarda a última atividade pedida e despacha-a quando o
/// intervalo deixa (a última ganha: uma pausa seguida de um play não se perde).
fn trabalhar(rx: mpsc::Receiver<Pedido>) {
    let mut pipe: Option<File> = None;
    let mut ultimo_envio: Option<Instant> = None;
    let mut por_enviar: Option<Option<Value>> = None;
    loop {
        let espera = match (&por_enviar, ultimo_envio) {
            (Some(_), Some(t)) => INTERVALO.saturating_sub(t.elapsed()),
            (Some(_), None) => Duration::ZERO,
            (None, _) => Duration::from_secs(3600),
        };
        match rx.recv_timeout(espera) {
            Ok(Pedido::Fechar) => {
                pipe = None;
                ultimo_envio = None;
                por_enviar = None;
                continue;
            }
            Ok(Pedido::Definir { actividade, ligado }) => {
                if pipe.is_none() {
                    pipe = ligar();
                    ultimo_envio = None;
                }
                let _ = ligado.send(pipe.is_some());
                por_enviar = pipe.as_ref().map(|_| actividade);
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {}
            Err(mpsc::RecvTimeoutError::Disconnected) => return,
        }
        let pode = ultimo_envio.map_or(true, |t| t.elapsed() >= INTERVALO);
        if let (true, Some(p)) = (pode, pipe.as_mut()) {
            if let Some(actividade) = por_enviar.take() {
                ultimo_envio = Some(Instant::now());
                if let Err(e) = enviar(p, actividade) {
                    // O Discord fechou: a próxima mudança volta a ligar.
                    registo::linha(&format!("discord: a ligação caiu ({e})"));
                    pipe = None;
                    ultimo_envio = None;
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

#[cfg(test)]
mod testes {
    use super::*;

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
    fn a_atividade_e_sempre_a_ouvir_e_sem_o_join() {
        let a = json!({
            "type": 0, "details": "Song", "state": "Artist",
            "secrets": { "join": "duotone-jam:x" }, "party": { "id": "x", "size": [1, 8] }, "instance": true,
            "buttons": [{ "label": "x", "url": "https://x" }],
        });
        let limpa = atividade_valida(&a).unwrap().unwrap();
        assert_eq!(limpa["type"], 2);
        assert_eq!(limpa["details"], "Song");
        for chave in ["secrets", "party", "instance", "buttons"] {
            assert!(limpa.get(chave).is_none(), "{chave}");
        }
    }

    #[test]
    fn null_limpa_e_lixo_nao_passa() {
        assert_eq!(atividade_valida(&Value::Null), Some(None));
        assert_eq!(atividade_valida(&json!("texto")), None);
        assert_eq!(atividade_valida(&json!({ "state": "sem details" })), None);
        assert_eq!(atividade_valida(&json!({ "details": "x".repeat(MAIOR_ATIVIDADE) })), None);
    }
}
