//! Os podcasts (9/12, `src/lib/podcasts.ts`): a lista pública do Apple Podcasts
//! (a Search API do iTunes, sem chave), o feed RSS de cada podcast e o mp3 de
//! cada episódio. A página não pode pedir nenhum dos três (CORS), e o `<audio>`
//! tem de tocar do servidor local para o equalizador o ouvir.
//!
//! A regra do `rede.rs` vale aqui também: a página nunca dá o endereço. Dá o
//! termo da pesquisa, o id do podcast (o feed vem da lista da Apple, por ele) e o
//! mp3 de um episódio, que só se aceita se estiver no feed desse podcast.

use std::{
    collections::{HashMap, HashSet},
    sync::{LazyLock, Mutex},
    time::Duration,
};

use regex::Regex;
use serde_json::{json, Value};
use tauri::WebviewWindow;

use crate::rede::CLIENTE;

/// Um feed maior do que isto não é um feed (os grandes, com 1000 episódios, têm 5 MB).
const MAX_FEED: usize = 16 * 1024 * 1024;
/// Quantos podcasts guardam os seus mp3 em memória (o feed lido há menos tempo sai).
const PODCASTS_EM_MEMORIA: usize = 60;

static ID_DO_PODCAST: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[0-9]{1,15}$").unwrap());
static ENCLOSURE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#"(?is)<enclosure\b[^>]*?\burl\s*=\s*["']([^"']+)["']"#).unwrap());

/// O feed de cada podcast (pelo id da lista), de pesquisas e de `lookup`s.
static FEEDS: LazyLock<Mutex<HashMap<String, String>>> = LazyLock::new(|| Mutex::new(HashMap::new()));
/// Os mp3 de um feed lido: o id do podcast e os endereços.
type MpsDoFeed = (String, HashSet<String>);
/// Os mp3 de cada feed lido, pela ordem em que se leram.
static EPISODIOS: LazyLock<Mutex<Vec<MpsDoFeed>>> = LazyLock::new(|| Mutex::new(Vec::new()));

fn da_janela_principal(janela: &WebviewWindow) -> Result<(), String> {
    if janela.label() == "main" { Ok(()) } else { Err("Pedido invalido.".into()) }
}

fn endereco_valido(url: &str) -> bool {
    reqwest::Url::parse(url).map(|u| (u.scheme() == "https" || u.scheme() == "http") && u.host_str().is_some()).unwrap_or(false)
}

/// Guarda o feed de cada podcast de uma resposta da lista (pesquisa ou `lookup`).
fn guardar_feeds(resposta: &Value) {
    let Some(lista) = resposta.get("results").and_then(Value::as_array) else { return };
    let mut feeds = FEEDS.lock().unwrap();
    for r in lista {
        let id = match r.get("collectionId") {
            Some(Value::Number(n)) => n.to_string(),
            _ => continue,
        };
        if let Some(feed) = r.get("feedUrl").and_then(Value::as_str).filter(|f| endereco_valido(f)) {
            feeds.insert(id, feed.to_string());
        }
    }
}

/// Os mp3 de um feed, com as entidades do XML desfeitas.
pub fn mp3_do_feed(xml: &str) -> HashSet<String> {
    ENCLOSURE.captures_iter(xml).map(|c| c[1].replace("&amp;", "&").replace("&#38;", "&").trim().to_string()).collect()
}

fn guardar_episodios(id: &str, urls: HashSet<String>) {
    let mut lista = EPISODIOS.lock().unwrap();
    lista.retain(|(p, _)| p != id);
    lista.push((id.to_string(), urls));
    if lista.len() > PODCASTS_EM_MEMORIA {
        lista.remove(0);
    }
}

fn conhecido(id: &str, url: &str) -> bool {
    EPISODIOS.lock().unwrap().iter().any(|(p, urls)| p == id && urls.contains(url))
}

async fn json_da_lista(url: &str) -> Result<Value, String> {
    let r = CLIENTE.get(url).timeout(Duration::from_secs(12)).send().await.map_err(|e| e.to_string())?;
    if !r.status().is_success() {
        return Err(format!("lista HTTP {}", r.status().as_u16()));
    }
    r.json::<Value>().await.map_err(|e| e.to_string())
}

/// O feed de um podcast pelo id: o guardado, ou o que a lista diz (`lookup`).
async fn feed_do_podcast(id: &str) -> Result<String, String> {
    if let Some(f) = FEEDS.lock().unwrap().get(id).cloned() {
        return Ok(f);
    }
    let resposta = json_da_lista(&format!("https://itunes.apple.com/lookup?id={id}&entity=podcast")).await?;
    guardar_feeds(&resposta);
    FEEDS.lock().unwrap().get(id).cloned().ok_or_else(|| "Podcast sem feed.".to_string())
}

/// O texto do feed, com teto, e os mp3 dele guardados para o `podcast_registar`.
async fn ler_feed(id: &str) -> Result<String, String> {
    let feed = feed_do_podcast(id).await?;
    let mut r = CLIENTE.get(&feed).timeout(Duration::from_secs(25)).send().await.map_err(|e| e.to_string())?;
    if !r.status().is_success() {
        return Err(format!("feed HTTP {}", r.status().as_u16()));
    }
    if r.content_length().is_some_and(|n| n as usize > MAX_FEED) {
        return Err("Feed grande demais.".into());
    }
    let mut bytes = Vec::new();
    while let Some(pedaco) = r.chunk().await.map_err(|e| e.to_string())? {
        bytes.extend_from_slice(&pedaco);
        if bytes.len() > MAX_FEED {
            return Err("Feed grande demais.".into());
        }
    }
    let texto = String::from_utf8_lossy(&bytes).into_owned();
    guardar_episodios(id, mp3_do_feed(&texto));
    Ok(texto)
}

/// O tipo de um mp3 pelo que o servidor diz, ou pela extensão (há CDNs que dizem
/// `application/octet-stream`).
pub fn tipo_do_episodio(cabecalho: Option<&str>, url: &str) -> String {
    let c = cabecalho.unwrap_or("").split(';').next().unwrap_or("").trim().to_ascii_lowercase();
    if c.starts_with("audio/") {
        return if c == "audio/x-m4a" || c == "audio/m4a" { "audio/mp4".into() } else if c == "audio/mp3" { "audio/mpeg".into() } else { c };
    }
    let caminho = reqwest::Url::parse(url).map(|u| u.path().to_ascii_lowercase()).unwrap_or_default();
    if caminho.ends_with(".m4a") || caminho.ends_with(".mp4") || caminho.ends_with(".aac") { "audio/mp4".into() } else { "audio/mpeg".into() }
}

/// O total de um `Content-Range: bytes 0-1/54000000`.
pub fn total_do_intervalo(cabecalho: Option<&str>) -> Option<u64> {
    cabecalho?.rsplit('/').next()?.trim().parse().ok()
}

/// `podcast_pesquisa`: os podcasts da lista para um termo (a resposta inteira, que
/// a página lê com `lerPesquisaDePodcasts`).
#[tauri::command]
pub async fn podcast_pesquisa(janela: WebviewWindow, termo: String) -> Result<Value, String> {
    da_janela_principal(&janela)?;
    let termo = termo.trim();
    if termo.is_empty() || termo.chars().count() > 200 {
        return Err("Pesquisa invalida.".into());
    }
    let url = reqwest::Url::parse_with_params(
        "https://itunes.apple.com/search",
        &[("media", "podcast"), ("entity", "podcast"), ("limit", "25"), ("term", termo)],
    )
    .map_err(|e| e.to_string())?;
    let resposta = json_da_lista(url.as_str()).await?;
    guardar_feeds(&resposta);
    Ok(resposta)
}

/// `podcast_feed`: o texto do feed de um podcast, pelo id dele.
#[tauri::command]
pub async fn podcast_feed(janela: WebviewWindow, id: String) -> Result<Value, String> {
    da_janela_principal(&janela)?;
    if !ID_DO_PODCAST.is_match(&id) {
        return Err("Podcast invalido.".into());
    }
    Ok(json!(ler_feed(&id).await?))
}

/// `podcast_registar`: o mp3 de um episódio, para o `<audio>` o pedir ao servidor
/// local. Só um mp3 que está no feed do podcast; o tamanho e o tipo vêm de um
/// pedido dos 2 primeiros bytes (que também confirma que o servidor aceita `Range`).
#[tauri::command]
pub async fn podcast_registar(janela: WebviewWindow, id: String, podcast: String, url: String) -> Result<String, String> {
    da_janela_principal(&janela)?;
    if !crate::audio::id_valido(&id) || !ID_DO_PODCAST.is_match(&podcast) || !endereco_valido(&url) {
        return Err("Episodio invalido.".into());
    }
    if !conhecido(&podcast, &url) {
        ler_feed(&podcast).await?;
        if !conhecido(&podcast, &url) {
            return Err("Episodio fora do feed.".into());
        }
    }
    let r = CLIENTE.get(&url).header("Range", "bytes=0-1").timeout(Duration::from_secs(15)).send().await.map_err(|e| e.to_string())?;
    let estado = r.status().as_u16();
    if estado != 206 {
        crate::registo::linha(&format!("podcast: {id} HTTP {estado} ao pedir o início"));
        return Err(if estado == 200 { "O servidor do episodio nao aceita Range.".into() } else { format!("episodio HTTP {estado}") });
    }
    let cabecalho = |nome: &str| r.headers().get(nome).and_then(|v| v.to_str().ok()).map(str::to_string);
    let total = total_do_intervalo(cabecalho("content-range").as_deref()).ok_or("Tamanho desconhecido.")?;
    let tipo = tipo_do_episodio(cabecalho("content-type").as_deref(), &url);
    crate::audio::registar_podcast(&id, &url, total, &tipo)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn os_mp3_de_um_feed() {
        let xml = r#"<rss><channel><item><enclosure url="https://cdn.example.com/a.mp3?x=1&amp;y=2" length="10" type="audio/mpeg"/></item>
            <item><enclosure type='audio/mpeg' url='https://cdn.example.com/b.mp3'/></item></channel></rss>"#;
        let urls = mp3_do_feed(xml);
        assert!(urls.contains("https://cdn.example.com/a.mp3?x=1&y=2"));
        assert!(urls.contains("https://cdn.example.com/b.mp3"));
        assert_eq!(urls.len(), 2);
    }

    #[test]
    fn so_os_mp3_do_feed_lido() {
        guardar_episodios("123", HashSet::from(["https://cdn.example.com/a.mp3".to_string()]));
        assert!(conhecido("123", "https://cdn.example.com/a.mp3"));
        assert!(!conhecido("123", "https://evil.example.com/a.mp3"));
        assert!(!conhecido("456", "https://cdn.example.com/a.mp3"), "o mp3 é de um podcast");
        for n in 0..PODCASTS_EM_MEMORIA + 2 {
            guardar_episodios(&format!("9{n}"), HashSet::new());
        }
        assert!(!conhecido("123", "https://cdn.example.com/a.mp3"), "o mais antigo sai");
    }

    #[test]
    fn o_tipo_e_o_tamanho() {
        assert_eq!(tipo_do_episodio(Some("audio/mpeg"), "https://x/a"), "audio/mpeg");
        assert_eq!(tipo_do_episodio(Some("audio/x-m4a"), "https://x/a"), "audio/mp4");
        assert_eq!(tipo_do_episodio(Some("application/octet-stream"), "https://x/ep.m4a?t=1"), "audio/mp4");
        assert_eq!(tipo_do_episodio(None, "https://x/ep.mp3"), "audio/mpeg");
        assert_eq!(total_do_intervalo(Some("bytes 0-1/54000000")), Some(54_000_000));
        assert_eq!(total_do_intervalo(Some("bytes 0-1/*")), None);
        assert_eq!(total_do_intervalo(None), None);
    }

    #[test]
    fn os_feeds_da_lista() {
        guardar_feeds(&json!({ "results": [
            { "collectionId": 1200361736, "feedUrl": "https://feeds.example.com/show.xml" },
            { "collectionId": 42, "feedUrl": "javascript:alert(1)" },
            { "collectionName": "sem id", "feedUrl": "https://feeds.example.com/x.xml" },
        ] }));
        assert_eq!(FEEDS.lock().unwrap().get("1200361736").map(String::as_str), Some("https://feeds.example.com/show.xml"));
        assert!(FEEDS.lock().unwrap().get("42").is_none(), "só http(s)");
        assert!(ID_DO_PODCAST.is_match("1200361736") && !ID_DO_PODCAST.is_match("12a"));
    }
}
