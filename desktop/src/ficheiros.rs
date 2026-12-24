//! Os ficheiros da pessoa ("Your files", 24/12, `src/state/ficheirosLocais.ts`): as músicas
//! importadas neste PC, e as que vêm do iPhone pelo servidor dos ficheiros
//! (`servidor/ficheiros/worker.js`). Ficam numa pasta ao lado dos downloads, que nenhuma
//! limpeza toca (o original de quem importou só existe aqui), e tocam pelo mesmo
//! `/audio/<id>`.
//!
//! A regra do `rede.rs` vale aqui também: a página nunca dá o endereço. Dá o id, a extensão
//! e a sessão de quem pede; o servidor é o `SERVIDOR` daqui.
//!
//! Os bytes de um ficheiro importado entram por um `POST /ficheiros/entrada/<senha>` ao
//! servidor local, com uma senha de uma só vez que só a ponte dá: outra página do browser
//! não a sabe.

use std::{
    collections::HashMap,
    fs,
    io::{self, Read, Write},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU64, Ordering},
        LazyLock, Mutex,
    },
    time::Duration,
};

use serde_json::{json, Value};
use tauri::{Manager, WebviewWindow};

use crate::audio::id_valido;

/// O endereço do servidor dos ficheiros. Igual ao `SERVIDOR_DOS_FICHEIROS` de
/// `src/lib/ficheirosLocais.ts` (o `test-ficheiros-locais.ts` compara os dois).
pub const SERVIDOR: &str = "";

pub const EXTENSOES: [&str; 7] = ["mp3", "m4a", "aac", "flac", "wav", "ogg", "opus"];
const MAXIMO_DE_BYTES: u64 = 20_000_000;
const MAXIMO_DA_CAPA: u64 = 200_000;
/// Um envio de 20 MB numa ligação fraca.
const PRAZO: Duration = Duration::from_secs(600);

static CLIENTE: LazyLock<reqwest::blocking::Client> = LazyLock::new(|| {
    reqwest::blocking::Client::builder().connect_timeout(Duration::from_secs(15)).timeout(PRAZO).build().expect("cliente http")
});

fn da_janela_principal(janela: &WebviewWindow) -> Result<(), String> {
    if janela.label() == "main" { Ok(()) } else { Err("Pedido invalido.".into()) }
}

pub fn pasta() -> Option<PathBuf> {
    let base = std::env::var_os("LOCALAPPDATA")?;
    let pasta = PathBuf::from(base).join(crate::canal::IDENTIFICADOR).join("ficheiros");
    fs::create_dir_all(&pasta).ok()?;
    Some(pasta)
}

fn audio_em(pasta: &Path, id: &str) -> Option<PathBuf> {
    EXTENSOES.iter().map(|e| pasta.join(format!("{id}.{e}"))).find(|p| p.is_file())
}
/// O áudio de um ficheiro desta pasta, se cá estiver inteiro.
pub fn audio(id: &str) -> Option<PathBuf> {
    audio_em(&pasta()?, id)
}

// --- Importar --------------------------------------------------------------------------

/// O que a senha deixa entrar: o id, a extensão, e quantos bytes são da capa e do áudio.
struct Entrada {
    id: String,
    extensao: String,
    capa: u64,
    bytes: u64,
}
static ENTRADAS: LazyLock<Mutex<HashMap<String, Entrada>>> = LazyLock::new(|| Mutex::new(HashMap::new()));
static CONTADOR: AtomicU64 = AtomicU64::new(0);

/// Uma senha que não se adivinha: o `RandomState` do Rust nasce do gerador do sistema.
fn senha() -> String {
    use std::hash::{BuildHasher, Hasher};
    let mut s = String::new();
    for _ in 0..4 {
        let mut h = std::collections::hash_map::RandomState::new().build_hasher();
        h.write_u64(CONTADOR.fetch_add(1, Ordering::Relaxed));
        s += &format!("{:016x}", h.finish());
    }
    s
}

fn copiar_exato(de: &mut dyn Read, para: &Path, bytes: u64) -> io::Result<()> {
    let parcial = para.with_extension(format!("{}.parcial", CONTADOR.fetch_add(1, Ordering::Relaxed)));
    let resultado = (|| {
        let mut f = fs::File::create(&parcial)?;
        if io::copy(&mut de.take(bytes), &mut f)? != bytes {
            return Err(io::Error::from(io::ErrorKind::UnexpectedEof));
        }
        f.flush()?;
        drop(f);
        fs::rename(&parcial, para)
    })();
    if resultado.is_err() {
        let _ = fs::remove_file(&parcial);
    }
    resultado
}

/// O corpo é a capa (JPEG) e logo a seguir o áudio, como no envio para o servidor.
fn receber(pasta: &Path, e: &Entrada, tamanho: Option<usize>, corpo: &mut dyn Read) -> u16 {
    if tamanho.map(|n| n as u64) != Some(e.capa + e.bytes) {
        return 400;
    }
    let feito = (|| {
        if e.capa > 0 {
            copiar_exato(corpo, &pasta.join(format!("{}.jpg", e.id)), e.capa)?;
        }
        copiar_exato(corpo, &pasta.join(format!("{}.{}", e.id, e.extensao)), e.bytes)
    })();
    match feito {
        Ok(()) => 200,
        Err(erro) => {
            crate::registo::linha(&format!("ficheiros: guardar {} falhou ({:?})", e.id, erro.kind()));
            500
        }
    }
}

/// `POST /ficheiros/entrada/<senha>` e `GET /ficheiros/capa/<id>` (servidor.rs).
pub fn atender(mut pedido: tiny_http::Request) {
    let caminho = pedido.url().split('?').next().unwrap_or("").to_string();
    let Some(pasta) = pasta() else {
        let _ = pedido.respond(tiny_http::Response::empty(500));
        return;
    };
    if let Some(chave) = caminho.strip_prefix("/ficheiros/entrada/") {
        let entrada = ENTRADAS.lock().unwrap().remove(chave);
        let estado = match entrada {
            Some(e) if *pedido.method() == tiny_http::Method::Post => {
                let tamanho = pedido.body_length();
                receber(&pasta, &e, tamanho, pedido.as_reader())
            }
            _ => 404,
        };
        let _ = pedido.respond(tiny_http::Response::empty(estado));
        return;
    }
    let id = caminho.strip_prefix("/ficheiros/capa/").unwrap_or("");
    let imagem = if id_valido(id) { fs::read(pasta.join(format!("{id}.jpg"))).ok() } else { None };
    let cabecalho = |k: &str, v: &str| tiny_http::Header::from_bytes(k.as_bytes(), v.as_bytes()).unwrap();
    let _ = match imagem {
        // O id sai do conteúdo do ficheiro: a capa de um id não muda.
        Some(b) => pedido.respond(
            tiny_http::Response::from_data(b)
                .with_header(cabecalho("Content-Type", "image/jpeg"))
                .with_header(cabecalho("Cache-Control", "private, max-age=86400")),
        ),
        None => pedido.respond(tiny_http::Response::empty(404).with_header(cabecalho("Cache-Control", "no-store"))),
    };
}

/// Prepara a entrada de um ficheiro: devolve o caminho para onde a página manda os bytes.
#[tauri::command]
pub fn ficheiro_entrada(janela: WebviewWindow, id: String, extensao: String, capa: u64, bytes: u64) -> Result<String, String> {
    da_janela_principal(&janela)?;
    if !id_valido(&id) || !EXTENSOES.contains(&extensao.as_str()) || capa > MAXIMO_DA_CAPA || bytes == 0 || bytes > MAXIMO_DE_BYTES {
        return Err("Ficheiro invalido.".into());
    }
    let chave = senha();
    let mut entradas = ENTRADAS.lock().unwrap();
    // As que ninguém usou (a página recarregou a meio) não se juntam.
    if entradas.len() > 50 {
        entradas.clear();
    }
    entradas.insert(chave.clone(), Entrada { id, extensao, capa, bytes });
    Ok(format!("/ficheiros/entrada/{chave}"))
}

/// O que há na pasta: os ids com áudio e os ids com capa.
fn no_disco(pasta: &Path) -> Value {
    let (mut audios, mut capas) = (Vec::new(), Vec::new());
    for e in fs::read_dir(pasta).into_iter().flatten().flatten() {
        let caminho = e.path();
        let ext = caminho.extension().and_then(|x| x.to_str()).unwrap_or("").to_string();
        if ext == "parcial" {
            continue;
        }
        let Some(id) = caminho.file_stem().and_then(|x| x.to_str()).filter(|i| id_valido(i)).map(str::to_string) else { continue };
        if ext == "jpg" { capas.push(id) } else if EXTENSOES.contains(&ext.as_str()) { audios.push(id) }
    }
    json!({ "audios": audios, "capas": capas })
}
#[tauri::command]
pub fn ficheiros_no_disco(janela: WebviewWindow) -> Result<Value, String> {
    da_janela_principal(&janela)?;
    Ok(no_disco(&pasta().ok_or("sem pasta dos ficheiros")?))
}

/// No arranque: o que ficou a meio quando a app fechou.
pub fn limpar_parciais() {
    let Some(pasta) = pasta() else { return };
    for e in fs::read_dir(pasta).into_iter().flatten().flatten() {
        if e.path().extension().and_then(|x| x.to_str()) == Some("parcial") {
            let _ = fs::remove_file(e.path());
        }
    }
}

/// Tira o áudio deste PC; com `tudo`, a capa também (a música foi apagada da conta).
#[tauri::command]
pub fn ficheiro_tirar(janela: WebviewWindow, id: String, tudo: bool) -> Result<(), String> {
    da_janela_principal(&janela)?;
    if !id_valido(&id) {
        return Err("Pedido invalido.".into());
    }
    let pasta = pasta().ok_or("sem pasta dos ficheiros")?;
    if let Some(f) = audio_em(&pasta, &id) {
        fs::remove_file(f).map_err(|e| format!("{:?}", e.kind()))?;
    }
    if tudo {
        let _ = fs::remove_file(pasta.join(format!("{id}.jpg")));
    }
    Ok(())
}

// --- O servidor ------------------------------------------------------------------------

/// A sessão de quem pede, com a versão e o aparelho (a base recusa versões antigas).
struct Sessao {
    token: String,
    versao: String,
    aparelho: String,
}
impl Sessao {
    fn de(v: &Value) -> Result<Self, String> {
        let campo = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or("").to_string();
        let s = Sessao { token: campo("token"), versao: campo("versao"), aparelho: campo("aparelho") };
        if s.valida() { Ok(s) } else { Err("Sessao invalida.".into()) }
    }
    fn valida(&self) -> bool {
        let limpo = |s: &str, max: usize| !s.is_empty() && s.len() <= max && s.chars().all(|c| c.is_ascii_alphanumeric() || "._-+".contains(c));
        limpo(&self.token, 8192) && limpo(&self.versao, 32) && limpo(&self.aparelho, 64)
    }
    fn em(&self, p: reqwest::blocking::RequestBuilder) -> reqwest::blocking::RequestBuilder {
        p.bearer_auth(&self.token).header("x-duotone-versao", &self.versao).header("x-duotone-aparelho", &self.aparelho)
    }
}

/// O que a página recebe: o estado HTTP (0 sem rede), o código do erro e a espera pedida.
fn resposta(r: reqwest::blocking::Response) -> Value {
    let estado = r.status().as_u16();
    let espera = r.headers().get("retry-after").and_then(|v| v.to_str().ok()).and_then(|v| v.parse::<u64>().ok());
    let corpo = r.json::<Value>().unwrap_or(Value::Null);
    json!({ "estado": estado, "erro": corpo.get("erro").and_then(Value::as_str), "espera": espera })
}
fn sem_rede() -> Value {
    json!({ "estado": 0, "erro": "rede", "espera": null })
}

/// Um leitor que conta o que já passou, e só avisa quando a percentagem muda.
struct AContar<R, F: FnMut(u8)> {
    de: R,
    total: u64,
    lidos: u64,
    ultima: u8,
    avisar: F,
}
impl<R: Read, F: FnMut(u8)> Read for AContar<R, F> {
    fn read(&mut self, saida: &mut [u8]) -> io::Result<usize> {
        let n = self.de.read(saida)?;
        self.lidos += n as u64;
        let pct = (self.lidos * 100 / self.total.max(1)).min(100) as u8;
        if pct != self.ultima {
            self.ultima = pct;
            (self.avisar)(pct);
        }
        Ok(n)
    }
}

fn enviar(servidor: &str, pasta: &Path, id: &str, com_capa: bool, sessao: &Sessao, avisar: impl FnMut(u8) + Send + 'static) -> Result<Value, String> {
    let caminho = audio_em(pasta, id).ok_or("nao esta neste PC")?;
    let ficheiro = fs::File::open(&caminho).map_err(|e| format!("{:?}", e.kind()))?;
    let bytes = ficheiro.metadata().map_err(|e| format!("{:?}", e.kind()))?.len();
    let capa = if com_capa { fs::read(pasta.join(format!("{id}.jpg"))).unwrap_or_default() } else { Vec::new() };
    let (da_capa, total) = (capa.len(), capa.len() as u64 + bytes);
    let corpo = AContar { de: io::Cursor::new(capa).chain(ficheiro), total, lidos: 0, ultima: 0, avisar };
    let pedido = sessao.em(CLIENTE.post(format!("{servidor}/ficheiros/{id}"))).header("x-capa", da_capa.to_string());
    Ok(pedido.body(reqwest::blocking::Body::sized(corpo, total)).send().map(resposta).unwrap_or_else(|_| sem_rede()))
}

/// `extensao == "jpg"`: a capa. `bytes`: o tamanho do áudio que está na base (0 numa capa).
fn baixar(servidor: &str, pasta: &Path, id: &str, extensao: &str, bytes: u64, sessao: &Sessao, avisar: impl FnMut(u8)) -> Result<Value, String> {
    let a_capa = extensao == "jpg";
    let url = format!("{servidor}/ficheiros/{id}{}", if a_capa { "/capa" } else { "" });
    let Ok(r) = sessao.em(CLIENTE.get(url)).send() else { return Ok(sem_rede()) };
    if r.status().as_u16() != 200 {
        return Ok(resposta(r));
    }
    let para = pasta.join(format!("{id}.{extensao}"));
    let escrito = if a_capa {
        let mut imagem = Vec::new();
        r.take(MAXIMO_DA_CAPA * 5).read_to_end(&mut imagem).and_then(|n| copiar_exato(&mut imagem.as_slice(), &para, n as u64))
    } else {
        copiar_exato(&mut AContar { de: r, total: bytes, lidos: 0, ultima: 0, avisar }, &para, bytes)
    };
    match escrito {
        Ok(()) => Ok(json!({ "estado": 200, "erro": null, "espera": null })),
        // Cortado a meio, ou o disco: o parcial já saiu, e a página tenta outra vez.
        Err(e) if e.kind() == io::ErrorKind::StorageFull => Err("disco cheio".into()),
        Err(_) => Ok(sem_rede()),
    }
}

fn confirmar(janela: &WebviewWindow, id: &str, sessao: &Value) -> Result<(PathBuf, Sessao), String> {
    da_janela_principal(janela)?;
    if SERVIDOR.is_empty() || !id_valido(id) {
        return Err("Pedido invalido.".into());
    }
    Ok((pasta().ok_or("sem pasta dos ficheiros")?, Sessao::de(sessao)?))
}
/// O avanço de um envio ou de um download, para a linha da música.
fn quem_avisa(janela: &WebviewWindow, id: &str) -> impl FnMut(u8) + Send + 'static {
    let (app, id) = (janela.app_handle().clone(), id.to_string());
    move |pct| {
        if let Some(j) = app.get_webview_window("main") {
            crate::ponte::entregar(&j, "ficheiro:avanco", json!({ "id": id, "pct": pct }));
        }
    }
}
/// O cliente é o bloqueante (o corpo conta os bytes que saem): fora da thread do Tauri.
async fn a_parte<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn ficheiro_enviar(janela: WebviewWindow, id: String, capa: bool, sessao: Value) -> Result<Value, String> {
    let (pasta, sessao) = confirmar(&janela, &id, &sessao)?;
    let avisar = quem_avisa(&janela, &id);
    a_parte(move || enviar(SERVIDOR, &pasta, &id, capa, &sessao, avisar)).await
}

#[tauri::command]
pub async fn ficheiro_baixar(janela: WebviewWindow, id: String, extensao: String, bytes: u64, sessao: Value) -> Result<Value, String> {
    let (pasta, sessao) = confirmar(&janela, &id, &sessao)?;
    if extensao != "jpg" && (!EXTENSOES.contains(&extensao.as_str()) || bytes == 0 || bytes > MAXIMO_DE_BYTES) {
        return Err("Pedido invalido.".into());
    }
    let avisar = quem_avisa(&janela, &id);
    a_parte(move || baixar(SERVIDOR, &pasta, &id, &extensao, bytes, &sessao, avisar)).await
}

/// Apaga da conta, em todos os aparelhos. O ficheiro daqui tira-o a página a seguir.
#[tauri::command]
pub async fn ficheiro_apagar(janela: WebviewWindow, id: String, sessao: Value) -> Result<Value, String> {
    let (_, sessao) = confirmar(&janela, &id, &sessao)?;
    a_parte(move || Ok(sessao.em(CLIENTE.delete(format!("{SERVIDOR}/ficheiros/{id}"))).send().map(resposta).unwrap_or_else(|_| sem_rede()))).await
}

#[cfg(test)]
mod testes {
    use super::*;
    const ID: &str = "abcDEF123_-";

    fn pasta_de_ensaio(nome: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!("duotone-ficheiros-{nome}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&p);
        fs::create_dir_all(&p).unwrap();
        p
    }
    fn sessao() -> Sessao {
        Sessao { token: "a.b.c".into(), versao: "9.3.0".into(), aparelho: "pc-1".into() }
    }

    #[test]
    fn a_entrada_guarda_a_capa_e_o_audio() {
        let p = pasta_de_ensaio("entrada");
        let e = Entrada { id: ID.into(), extensao: "mp3".into(), capa: 3, bytes: 5 };
        assert_eq!(receber(&p, &e, Some(8), &mut &b"capAUDIO"[..]), 200);
        assert_eq!(fs::read(p.join(format!("{ID}.jpg"))).unwrap(), b"cap");
        assert_eq!(fs::read(audio_em(&p, ID).unwrap()).unwrap(), b"AUDIO");
        assert_eq!(no_disco(&p), json!({ "audios": [ID], "capas": [ID] }));
        // Um corpo com outro tamanho não entra, e um cortado não deixa nada a meio.
        assert_eq!(receber(&p, &e, Some(9), &mut &b"capAUDIOx"[..]), 400);
        assert_eq!(receber(&p, &e, None, &mut &b"capAUDIO"[..]), 400);
        let outro = Entrada { id: "outroID1234".into(), extensao: "flac".into(), capa: 0, bytes: 9 };
        assert_eq!(receber(&p, &outro, Some(9), &mut &b"curto"[..]), 500);
        assert_eq!(fs::read_dir(&p).unwrap().count(), 2);
        let _ = fs::remove_dir_all(p);
    }

    #[test]
    fn as_senhas_nao_se_repetem() {
        let (a, b) = (senha(), senha());
        assert_eq!(a.len(), 64);
        assert_ne!(a, b);
    }

    #[test]
    fn a_sessao_so_leva_o_que_cabe_num_cabecalho() {
        assert!(sessao().valida());
        for mau in ["", "a b", "a\r\nx: y"] {
            assert!(!Sessao { token: mau.into(), ..sessao() }.valida());
            assert!(!Sessao { aparelho: mau.into(), ..sessao() }.valida());
        }
    }

    /// Um servidor de ensaio: responde a cada pedido e guarda o que recebeu.
    type Resposta = (u16, Vec<u8>, Option<&'static str>);
    type Pedidos = std::thread::JoinHandle<Vec<(String, Vec<u8>)>>;
    fn ensaio(respostas: Vec<Resposta>) -> (String, Pedidos) {
        let s = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let base = format!("http://{}", s.server_addr());
        let fio = std::thread::spawn(move || {
            respostas
                .into_iter()
                .map(|(estado, corpo, espera)| {
                    let mut p = s.recv().unwrap();
                    let mut recebido = Vec::new();
                    p.as_reader().read_to_end(&mut recebido).unwrap();
                    let valor = |n: &'static str| p.headers().iter().find(|h| h.field.equiv(n)).map(|h| h.value.to_string()).unwrap_or_default();
                    let linha = format!("{} {} {} {} {}", p.method(), p.url(), valor("Authorization"), valor("x-capa"), valor("x-duotone-aparelho"));
                    let mut r = tiny_http::Response::from_data(corpo).with_status_code(estado);
                    if let Some(e) = espera {
                        r = r.with_header(tiny_http::Header::from_bytes("retry-after", e).unwrap());
                    }
                    p.respond(r).unwrap();
                    (linha, recebido)
                })
                .collect()
        });
        (base, fio)
    }

    #[test]
    fn enviar_e_baixar() {
        let p = pasta_de_ensaio("rede");
        fs::write(p.join(format!("{ID}.jpg")), b"cap").unwrap();
        fs::write(p.join(format!("{ID}.mp3")), b"AUDIO").unwrap();
        let (base, fio) = ensaio(vec![
            (200, br#"{"ok":true}"#.to_vec(), None),
            (429, br#"{"erro":"espera"}"#.to_vec(), Some("12")),
            (200, b"SOM".to_vec(), None),
            (200, b"SO".to_vec(), None),
            (200, b"imagem".to_vec(), None),
            (404, br#"{"erro":"por-enviar"}"#.to_vec(), None),
        ]);
        let vistos = std::sync::Arc::new(Mutex::new(Vec::new()));
        let v = vistos.clone();
        assert_eq!(enviar(&base, &p, ID, true, &sessao(), move |x| v.lock().unwrap().push(x)).unwrap()["estado"], 200);
        assert_eq!(vistos.lock().unwrap().last(), Some(&100));
        assert_eq!(enviar(&base, &p, ID, false, &sessao(), |_| {}).unwrap(), json!({ "estado": 429, "erro": "espera", "espera": 12 }));
        let novo = "novoID12345";
        assert_eq!(baixar(&base, &p, novo, "flac", 3, &sessao(), |_| {}).unwrap()["estado"], 200);
        assert_eq!(fs::read(audio_em(&p, novo).unwrap()).unwrap(), b"SOM");
        // Mais curto do que o que a base diz: não fica.
        assert_eq!(baixar(&base, &p, "curtoID1234", "mp3", 3, &sessao(), |_| {}).unwrap()["estado"], 0);
        assert!(audio_em(&p, "curtoID1234").is_none());
        assert_eq!(baixar(&base, &p, novo, "jpg", 0, &sessao(), |_| {}).unwrap()["estado"], 200);
        assert_eq!(fs::read(p.join(format!("{novo}.jpg"))).unwrap(), b"imagem");
        assert_eq!(baixar(&base, &p, "porEnviar12", "mp3", 3, &sessao(), |_| {}).unwrap()["erro"], "por-enviar");
        let pedidos = fio.join().unwrap();
        assert_eq!(pedidos[0], (format!("POST /ficheiros/{ID} Bearer a.b.c 3 pc-1"), b"capAUDIO".to_vec()));
        assert_eq!(pedidos[1].1, b"AUDIO");
        assert!(pedidos[4].0.starts_with(&format!("GET /ficheiros/{novo}/capa ")));
        // Sem ninguém do outro lado: sem rede, e não um erro.
        assert_eq!(baixar("http://127.0.0.1:9", &p, novo, "mp3", 3, &sessao(), |_| {}).unwrap()["estado"], 0);
        let _ = fs::remove_dir_all(p);
    }
}
