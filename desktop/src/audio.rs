//! O áudio do motor só de áudio (F4), servido pela casca em `/audio/<id>`.
//!
//! A página resolve a música (o `ytstream.ts`, igual ao do iPhone) e regista aqui
//! o URL do googlevideo (`audio_registar`). O `<audio>` da página pede
//! `/audio/<id>` ao servidor local, com `Range`, como a qualquer ficheiro. Este
//! módulo vai buscar esses bytes ao googlevideo em bocados pequenos e entrega-os à
//! medida que chegam, por isso o som começa sem esperar por um bocado inteiro. Um
//! salto para a frente é outro `Range`, e o Chromium pede-o sozinho.
//!
//! Porque é o Rust e não a página: a prova PB (21/11) mostrou que o googlevideo
//! recusa `fetch` da página (CORS). E porque há bocados: pedidos grandes sem PO
//! Token levam 403 (25/8, memória `duotone-potoken-mobile-data`).
//!
//! Uma leitura que começa no 0 e vai até ao fim fica guardada em disco
//! (`<pasta>/audio/<id>.<ext>`), e a seguinte toca daí, sem rede. A cache tem um
//! limite e só se poda no arranque, como no iPhone.

use std::{
    collections::HashMap,
    fs,
    io::{self, Read, Seek, SeekFrom, Write},
    path::PathBuf,
    sync::{atomic::{AtomicU64, Ordering}, Arc, Condvar, LazyLock, Mutex},
    time::{Duration, Instant},
};

use serde_json::{json, Value};
use tauri::WebviewWindow;

/// O 1.º bocado é pequeno, para o som começar depressa; os seguintes são de 1 MB.
pub const PRIMEIRO_BOCADO: u64 = 256 * 1024;
pub const BOCADO: u64 = 1_000_000;
pub const MAX_AUDIO: u64 = 256 * 1024 * 1024;
pub const LIMITE_DA_CACHE: u64 = 300 * 1024 * 1024;

#[derive(Clone, Debug)]
pub struct Fonte {
    pub url: String,
    pub tamanho: u64,
    pub mime: String,
    /// O googlevideo recusou este URL (403 a meio, ou já à partida). Até a página
    /// registar outro, o servidor responde 403 logo: sem isto o Chromium voltava a
    /// pedir o mesmo intervalo, e o erro do `<audio>` (que dispara a renovação na
    /// página) demorava.
    pub expirada: bool,
    /// Um episódio de um podcast (9/12, `podcasts.rs`): o mp3 de quem o publica.
    /// Não vai para a cache (um episódio de 1 h pesa como 15 músicas), e o
    /// servidor dele tem de responder 206 a cada bocado.
    pub do_podcast: bool,
}

/// O que servir para um id registado: a fonte, ou o estado HTTP a responder.
pub fn fonte_para_servir(id: &str) -> Result<Fonte, u16> {
    match FONTES.lock().unwrap().get(id) {
        None => Err(404),
        Some(f) if f.expirada => Err(403),
        Some(f) => Ok(f.clone()),
    }
}

/// Os 1.ºs bocados adiantados (21/11): a página pede-os com o rato parado em
/// cima de uma música, e o clique toca daqui sem esperar pelo googlevideo (o
/// 1.º bocado chegou a levar 980 ms só em cabeçalhos). Poucos e em memória: o
/// mais antigo sai primeiro, e cada um serve uma vez, ao mesmo URL.
///
/// A lista tem também os que ainda estão a chegar (6/12): o clique que chega a
/// meio lê o que já cá está e segue o resto, em vez de pedir os mesmos 256 KB
/// outra vez. Os dois pedidos iguais dividiam a rede: no registo, 729 ms até ao
/// som de média, contra 122 com o adiantado já pronto.
const ADIANTADOS_MAX: usize = 6;
/// Quanto o clique espera por bytes novos de um adiantado parado antes de ir à rede.
const PACIENCIA_DO_ADIANTADO: Duration = Duration::from_secs(3);

pub struct Adiantado {
    id: String,
    url: String,
    /// Os bytes pedidos: o 1.º bocado, ou a música toda se for mais curta.
    esperado: u64,
    chegada: Mutex<Chegada>,
    chegou: Condvar,
}

#[derive(Default)]
struct Chegada {
    bytes: Vec<u8>,
    /// O pedido acabou, inteiro ou não: não vem mais nada.
    acabou: bool,
}

impl Adiantado {
    fn juntar(&self, pedaco: &[u8]) {
        self.chegada.lock().unwrap().bytes.extend_from_slice(pedaco);
        self.chegou.notify_all();
    }
    fn acabar(&self) {
        self.chegada.lock().unwrap().acabou = true;
        self.chegou.notify_all();
    }
    /// (KB que já cá estão, se está inteiro)
    fn quanto(&self) -> (usize, bool) {
        let n = self.chegada.lock().unwrap().bytes.len();
        (n / 1024, n as u64 == self.esperado)
    }
    /// Copia para `saida` o que há a partir de `de`, à espera de bytes novos até
    /// `paciencia`. `None`: não vem mais nada (acabou, ou parou).
    fn ler(&self, de: usize, saida: &mut [u8], paciencia: Duration) -> Option<usize> {
        let limite = Instant::now() + paciencia;
        let mut c = self.chegada.lock().unwrap();
        while c.bytes.len() <= de && !c.acabou {
            let agora = Instant::now();
            if agora >= limite {
                return None;
            }
            c = self.chegou.wait_timeout(c, limite - agora).unwrap().0;
        }
        if c.bytes.len() <= de {
            return None;
        }
        let n = (c.bytes.len() - de).min(saida.len());
        saida[..n].copy_from_slice(&c.bytes[de..de + n]);
        Some(n)
    }
}

static ADIANTADOS: LazyLock<Mutex<Vec<Arc<Adiantado>>>> = LazyLock::new(|| Mutex::new(Vec::new()));

/// Um adiantado novo para (id, url), já na lista. `None` se já lá há um, pronto ou a chegar.
fn comecar_adiantado(id: &str, url: &str, esperado: u64) -> Option<Arc<Adiantado>> {
    let mut lista = ADIANTADOS.lock().unwrap();
    if lista.iter().any(|a| a.id == id && a.url == url) {
        return None;
    }
    lista.retain(|a| a.id != id);
    let novo = Arc::new(Adiantado { id: id.to_string(), url: url.to_string(), esperado, chegada: Mutex::default(), chegou: Condvar::new() });
    lista.push(novo.clone());
    while lista.len() > ADIANTADOS_MAX {
        lista.remove(0);
    }
    Some(novo)
}

/// O adiantado de (id, url) com `esperado` bytes, pronto ou a chegar. Serve uma vez.
fn tirar_adiantado(id: &str, url: &str, esperado: u64) -> Option<Arc<Adiantado>> {
    let mut lista = ADIANTADOS.lock().unwrap();
    let i = lista.iter().position(|a| a.id == id && a.url == url && a.esperado == esperado)?;
    Some(lista.remove(i))
}

fn largar_adiantado(a: &Arc<Adiantado>) {
    ADIANTADOS.lock().unwrap().retain(|x| !Arc::ptr_eq(x, a));
}

/// O googlevideo recusou `url`: marca a fonte, se ainda for essa (a página pode já ter renovado).
pub fn marcar_expirada(id: &str, url: &str) {
    if let Some(f) = FONTES.lock().unwrap().get_mut(id) {
        if f.url == url {
            f.expirada = true;
        }
    }
}

static FONTES: LazyLock<Mutex<HashMap<String, Fonte>>> = LazyLock::new(|| Mutex::new(HashMap::new()));
static CLIENTE: LazyLock<reqwest::blocking::Client> = LazyLock::new(|| {
    reqwest::blocking::Client::builder().timeout(Duration::from_secs(30)).build().expect("cliente http")
});
static TEMPORARIOS: AtomicU64 = AtomicU64::new(0);

pub fn id_valido(id: &str) -> bool {
    id.len() == 11 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}
fn extensao(mime: &str) -> &'static str {
    if mime.starts_with("audio/webm") { "webm" } else { "m4a" }
}
fn tipo_da_extensao(ext: &str) -> &'static str {
    if ext == "webm" { "audio/webm" } else { "audio/mp4" }
}

pub fn pasta_da_cache() -> Option<PathBuf> {
    let base = std::env::var_os("LOCALAPPDATA")?;
    let pasta = PathBuf::from(base).join(crate::canal::IDENTIFICADOR).join("audio");
    fs::create_dir_all(&pasta).ok()?;
    Some(pasta)
}
/// Os downloads pedidos (25/11, "ouvir sem rede no PC"): numa pasta ao lado da
/// cache, que a poda do arranque não toca. Tocam pelo mesmo `/audio/<id>`.
pub fn pasta_dos_downloads() -> Option<PathBuf> {
    let base = std::env::var_os("LOCALAPPDATA")?;
    let pasta = PathBuf::from(base).join(crate::canal::IDENTIFICADOR).join("downloads");
    fs::create_dir_all(&pasta).ok()?;
    Some(pasta)
}
fn ficheiro_em(pasta: Option<PathBuf>, id: &str) -> Option<PathBuf> {
    let pasta = pasta?;
    ["webm", "m4a"].iter().map(|e| pasta.join(format!("{id}.{e}"))).find(|p| p.is_file())
}
fn nos_downloads(id: &str) -> Option<PathBuf> {
    ficheiro_em(pasta_dos_downloads(), id)
}
fn so_na_cache(id: &str) -> Option<PathBuf> {
    ficheiro_em(pasta_da_cache(), id)
}
/// Inteira no disco: um download pedido primeiro, depois a cache.
fn na_cache(id: &str) -> Option<PathBuf> {
    nos_downloads(id).or_else(|| so_na_cache(id))
}

/// Os ids que estão inteiros numa pasta (os `.parcial` não contam).
fn ids_em(pasta: Option<PathBuf>) -> Vec<String> {
    let Some(pasta) = pasta else { return Vec::new() };
    let Ok(entradas) = fs::read_dir(&pasta) else { return Vec::new() };
    let mut ids: Vec<String> = entradas
        .flatten()
        .filter_map(|e| {
            let caminho = e.path();
            let ext = caminho.extension()?.to_str()?;
            if ext != "webm" && ext != "m4a" {
                return None;
            }
            let id = caminho.file_stem()?.to_str()?.to_string();
            id_valido(&id).then_some(id)
        })
        .collect();
    ids.sort();
    ids.dedup();
    ids
}

/// Os downloads que a página mandou parar (o "Cancel download"): o ciclo vê-o entre bocados.
static CANCELADOS: LazyLock<Mutex<std::collections::HashSet<String>>> = LazyLock::new(|| Mutex::new(Default::default()));

/// Descarrega `fonte` inteira para a pasta dos downloads, aos bocados de 1 MB (um
/// pedido grande sem PO Token leva 403). Já em disco na cache, só se copia, sem
/// rede. Devolve os bytes do ficheiro.
pub fn descarregar(id: &str, fonte: Option<Fonte>) -> Result<u64, String> {
    if let Some(f) = nos_downloads(id) {
        return Ok(fs::metadata(f).map(|m| m.len()).unwrap_or(0));
    }
    let pasta = pasta_dos_downloads().ok_or("sem pasta dos downloads")?;
    let n = TEMPORARIOS.fetch_add(1, Ordering::Relaxed);
    let temp = pasta.join(format!("{id}.{n}.parcial"));
    CANCELADOS.lock().unwrap().remove(id);
    // Já tocou inteira: copia-se da cache (que a poda pode levar), sem rede.
    if let Some(da_cache) = so_na_cache(id) {
        let ext = da_cache.extension().and_then(|e| e.to_str()).unwrap_or("webm").to_string();
        let bytes = fs::copy(&da_cache, &temp).map_err(|e| e.to_string())?;
        fs::rename(&temp, pasta.join(format!("{id}.{ext}"))).map_err(|e| { let _ = fs::remove_file(&temp); e.to_string() })?;
        let _ = fs::remove_file(da_cache);
        crate::registo::linha(&format!("download: {id} copiado da cache"));
        return Ok(bytes);
    }
    let fonte = fonte.ok_or("sem endereço")?;
    let final_ = pasta.join(format!("{id}.{}", extensao(&fonte.mime)));
    let resultado = (|| -> Result<u64, String> {
        let mut ficheiro = fs::File::create(&temp).map_err(|e| e.to_string())?;
        let fim = fonte.tamanho - 1;
        let mut pos = 0;
        while pos <= fim {
            if CANCELADOS.lock().unwrap().remove(id) {
                return Err("cancelado".into());
            }
            let (a, b) = proximo_bocado(pos, fim, false);
            let r = CLIENTE.get(&fonte.url).header("Range", format!("bytes={a}-{b}")).send().map_err(|e| e.to_string())?;
            let estado = r.status().as_u16();
            if estado != 206 && estado != 200 {
                crate::registo::linha(&format!("download: googlevideo HTTP {estado} no byte {a} de {id}"));
                if (400..500).contains(&estado) {
                    return Err("expirada".into());
                }
                return Err(format!("googlevideo HTTP {estado}"));
            }
            let bytes = r.bytes().map_err(|e| e.to_string())?;
            if bytes.is_empty() {
                return Err("bocado vazio".into());
            }
            ficheiro.write_all(&bytes).map_err(|e| e.to_string())?;
            pos += bytes.len() as u64;
        }
        drop(ficheiro);
        let tamanho = fs::metadata(&temp).map(|m| m.len()).unwrap_or(0);
        if tamanho != fonte.tamanho {
            return Err(format!("ficheiro com {tamanho} de {} bytes", fonte.tamanho));
        }
        fs::rename(&temp, &final_).map_err(|e| e.to_string())?;
        Ok(tamanho)
    })();
    if resultado.is_err() {
        let _ = fs::remove_file(&temp);
    }
    if let Ok(bytes) = &resultado {
        crate::registo::linha(&format!("download: {id} ({} KB)", bytes / 1024));
    }
    resultado
}

/// Tira um download pedido (e pára-o, se estiver a meio).
pub fn tirar_download(id: &str) {
    CANCELADOS.lock().unwrap().insert(id.to_string());
    if let Some(f) = nos_downloads(id) {
        let _ = fs::remove_file(f);
    }
}

/// Valida o que a página regista: um id, um URL https do googlevideo, um tamanho e um tipo de áudio.
pub fn validar(id: &str, url: &str, tamanho: u64, mime: &str) -> Result<Fonte, String> {
    if !id_valido(id) {
        return Err("id inválido".into());
    }
    let u = reqwest::Url::parse(url).map_err(|_| "URL inválido")?;
    let anfitriao = u.host_str().unwrap_or("");
    if u.scheme() != "https" || !anfitriao.ends_with(".googlevideo.com") {
        return Err("só o googlevideo".into());
    }
    if tamanho == 0 || tamanho > MAX_AUDIO {
        return Err("tamanho inválido".into());
    }
    if !(mime.starts_with("audio/webm") || mime.starts_with("audio/mp4")) {
        return Err("tipo inválido".into());
    }
    Ok(Fonte { url: url.to_string(), tamanho, mime: mime.to_string(), expirada: false, do_podcast: false })
}

/// Um episódio pode ser grande (3 h a 320 kbps são 430 MB).
pub const MAX_EPISODIO: u64 = 1024 * 1024 * 1024;

/// Regista o mp3 de um episódio já confirmado no feed do podcast (`podcasts.rs`):
/// o `<audio>` pede-o a `/audio/<id>`, como uma música.
pub fn registar_podcast(id: &str, url: &str, tamanho: u64, mime: &str) -> Result<String, String> {
    if !id_valido(id) {
        return Err("id inválido".into());
    }
    let u = reqwest::Url::parse(url).map_err(|_| "URL inválido")?;
    if u.scheme() != "https" && u.scheme() != "http" {
        return Err("URL inválido".into());
    }
    if tamanho == 0 || tamanho > MAX_EPISODIO {
        return Err("tamanho inválido".into());
    }
    if !mime.starts_with("audio/") {
        return Err("tipo inválido".into());
    }
    let fonte = Fonte { url: url.to_string(), tamanho, mime: mime.to_string(), expirada: false, do_podcast: true };
    FONTES.lock().unwrap().insert(id.to_string(), fonte);
    Ok(format!("/audio/{id}"))
}

/// `Range: bytes=N-` ou `bytes=N-M` contra o tamanho. `None` = sem Range; `Err` = 416.
pub fn intervalo(range: Option<&str>, total: u64) -> Result<Option<(u64, u64)>, ()> {
    let Some(r) = range else { return Ok(None) };
    let r = r.trim().strip_prefix("bytes=").ok_or(())?;
    if r.contains(',') {
        return Err(());
    }
    let (a, b) = r.split_once('-').ok_or(())?;
    let (inicio, fim) = if a.is_empty() {
        let n: u64 = b.parse().map_err(|_| ())?; // os últimos n bytes
        (total.saturating_sub(n), total.saturating_sub(1))
    } else {
        let i: u64 = a.parse().map_err(|_| ())?;
        let f: u64 = if b.is_empty() { total.saturating_sub(1) } else { b.parse::<u64>().map_err(|_| ())?.min(total.saturating_sub(1)) };
        (i, f)
    };
    if total == 0 || inicio > fim || inicio >= total {
        return Err(());
    }
    Ok(Some((inicio, fim)))
}

/// O próximo bocado a pedir ao googlevideo, a partir de `pos` até `fim` (inclusive).
pub fn proximo_bocado(pos: u64, fim: u64, primeiro: bool) -> (u64, u64) {
    let tamanho = if primeiro { PRIMEIRO_BOCADO } else { BOCADO };
    (pos, (pos + tamanho - 1).min(fim))
}

/// Lê do googlevideo aos bocados e, se começou no 0, copia para um ficheiro temporário
/// que passa a cache quando chega ao fim.
struct DoGooglevideo {
    id: String,
    fonte: Fonte,
    /// O próximo byte a entregar.
    pos: u64,
    fim: u64,
    /// O próximo bocado é dos pequenos e entrega-se à medida que chega.
    primeiro: bool,
    bocado: Bocado,
    copia: Option<(fs::File, PathBuf, PathBuf)>,
}

/// De onde vêm os bytes do bocado que se está a entregar.
enum Bocado {
    /// Nenhum: o próximo `read` abre outro, ou acaba.
    Nenhum,
    /// Um bocado de 1 MB, inteiro em memória.
    Memoria { bytes: Vec<u8>, lido: usize },
    /// O 1.º bocado a chegar do googlevideo, entregue à medida que chega.
    Rede(Box<AChegar>),
    /// O 1.º bocado adiantado pelo rato parado, pronto ou ainda a chegar.
    Adiantado(Arc<Adiantado>),
}

/// O 1.º bocado aberto na rede. Até 6/12 esperava-se pelos 256 KB inteiros antes
/// de dar um byte ao `<audio>`, e o som com eles: nas músicas lentas era mais de
/// 1 s entre os cabeçalhos e o "inteiro" (no registo, o som saía sempre depois).
struct AChegar {
    resposta: reqwest::blocking::Response,
    /// O último byte deste bocado.
    ate: u64,
    do_inicio: bool,
    recebidos: u64,
    t0: Instant,
    cabecalhos_ms: u128,
    primeiro_byte_ms: u128,
}

impl DoGooglevideo {
    fn novo(id: &str, fonte: Fonte, inicio: u64, fim: u64) -> Self {
        let copia = if inicio == 0 && fim + 1 == fonte.tamanho && !fonte.do_podcast {
            pasta_da_cache().and_then(|pasta| {
                let final_ = pasta.join(format!("{id}.{}", extensao(&fonte.mime)));
                let n = TEMPORARIOS.fetch_add(1, Ordering::Relaxed);
                let temp = pasta.join(format!("{id}.{n}.parcial"));
                fs::File::create(&temp).ok().map(|f| (f, temp, final_))
            })
        } else {
            None
        };
        Self { id: id.to_string(), fonte, pos: inicio, fim, primeiro: true, bocado: Bocado::Nenhum, copia }
    }

    /// Abre o bocado que começa em `pos`.
    fn abrir(&mut self) -> io::Result<Bocado> {
        let (a, b) = proximo_bocado(self.pos, self.fim, self.primeiro);
        let primeiro = std::mem::replace(&mut self.primeiro, false);
        // O 1.º bocado adiantado (o rato parado em cima da música), mesmo a meio de chegar.
        if a == 0 {
            if let Some(ad) = tirar_adiantado(&self.id, &self.fonte.url, b + 1) {
                let (kb, inteiro) = ad.quanto();
                crate::registo::linha(&if inteiro {
                    format!("áudio: 1.º bocado de {kb} KB da memória (adiantado)")
                } else {
                    format!("áudio: 1.º bocado adiantado ainda a chegar ({kb} KB já cá): segue-se esse")
                });
                return Ok(Bocado::Adiantado(ad));
            }
        }
        let t0 = Instant::now();
        let r = CLIENTE.get(&self.fonte.url).header("Range", format!("bytes={a}-{b}")).send().map_err(io::Error::other)?;
        let cabecalhos_ms = t0.elapsed().as_millis();
        let estado = r.status().as_u16();
        if estado != 206 && estado != 200 {
            crate::registo::linha(&format!("áudio: googlevideo HTTP {estado} no byte {a}"));
            // Um 4xx não passa com outra tentativa ao mesmo URL: a página tem de renovar.
            if (400..500).contains(&estado) {
                marcar_expirada(&self.id, &self.fonte.url);
            }
            return Err(io::Error::other(format!("googlevideo HTTP {estado}")));
        }
        // Um servidor de podcast que ignora o `Range` manda o ficheiro do início:
        // a meio, esses bytes não são os pedidos.
        if self.fonte.do_podcast && estado == 200 && a > 0 {
            crate::registo::linha(&format!("áudio: o servidor do episódio ignorou o Range no byte {a}"));
            return Err(io::Error::other("sem Range"));
        }
        // Só o 1.º à medida que chega: os de 1 MB vêm inteiros, para o googlevideo
        // não ficar à espera quando o `<audio>` pára de ler (já tem o que quer à frente).
        if primeiro {
            return Ok(Bocado::Rede(Box::new(AChegar { resposta: r, ate: b, do_inicio: a == 0, recebidos: 0, t0, cabecalhos_ms, primeiro_byte_ms: 0 })));
        }
        let bytes = r.bytes().map_err(io::Error::other)?.to_vec();
        if bytes.is_empty() {
            return Err(io::Error::other("bocado vazio"));
        }
        Ok(Bocado::Memoria { bytes, lido: 0 })
    }

    /// `n` bytes saíram para o `<audio>`: avança, e vão também para a cópia.
    fn entregue(&mut self, bytes: &[u8]) -> usize {
        self.pos += bytes.len() as u64;
        if let Some((f, _, _)) = self.copia.as_mut() {
            if f.write_all(bytes).is_err() {
                self.copia = None;
            }
        }
        bytes.len()
    }

    /// Chegou ao fim: a cópia inteira passa a cache.
    fn fechar_copia(&mut self) {
        if let Some((f, temp, final_)) = self.copia.take() {
            drop(f);
            if fs::metadata(&temp).map(|m| m.len()).unwrap_or(0) == self.fonte.tamanho && fs::rename(&temp, &final_).is_ok() {
                crate::registo::linha(&format!("áudio: na cache {}", final_.display()));
            } else {
                let _ = fs::remove_file(&temp);
            }
        }
    }
}

impl Read for DoGooglevideo {
    fn read(&mut self, saida: &mut [u8]) -> io::Result<usize> {
        if saida.is_empty() {
            return Ok(0);
        }
        loop {
            match std::mem::replace(&mut self.bocado, Bocado::Nenhum) {
                Bocado::Nenhum => {
                    if self.pos > self.fim {
                        self.fechar_copia();
                        return Ok(0);
                    }
                    self.bocado = self.abrir()?;
                }
                Bocado::Memoria { bytes, lido } => {
                    if lido >= bytes.len() {
                        continue;
                    }
                    let n = (bytes.len() - lido).min(saida.len());
                    saida[..n].copy_from_slice(&bytes[lido..lido + n]);
                    self.bocado = Bocado::Memoria { bytes, lido: lido + n };
                    return Ok(self.entregue(&saida[..n]));
                }
                Bocado::Rede(mut c) => {
                    let falta = (c.ate + 1).saturating_sub(self.pos).min(saida.len() as u64) as usize;
                    if falta == 0 {
                        continue;
                    }
                    let n = c.resposta.read(&mut saida[..falta])?;
                    if n == 0 {
                        if c.recebidos == 0 {
                            return Err(io::Error::other("bocado vazio"));
                        }
                        // Veio curto: o resto pede-se outra vez, também à medida que chega.
                        self.primeiro = true;
                        continue;
                    }
                    if c.recebidos == 0 {
                        c.primeiro_byte_ms = c.t0.elapsed().as_millis();
                    }
                    c.recebidos += n as u64;
                    let n = self.entregue(&saida[..n]);
                    if self.pos > c.ate {
                        // A medida do "resto" do clique ao som (21/11: 200 a 1 578 ms depois de resolver).
                        if c.do_inicio {
                            crate::registo::linha(&format!(
                                "áudio: 1.º bocado de {} KB: cabeçalhos aos {} ms, 1.º byte aos {} ms, inteiro aos {} ms (entregue à medida que chega)",
                                c.recebidos / 1024,
                                c.cabecalhos_ms,
                                c.primeiro_byte_ms,
                                c.t0.elapsed().as_millis()
                            ));
                        }
                        // Ler o fim da resposta devolve a ligação ao cliente, para o bocado seguinte.
                        let _ = c.resposta.read(&mut [0u8; 1]);
                    } else {
                        self.bocado = Bocado::Rede(c);
                    }
                    return Ok(n);
                }
                Bocado::Adiantado(ad) => {
                    let de = self.pos as usize;
                    match ad.ler(de, saida, PACIENCIA_DO_ADIANTADO) {
                        Some(n) => {
                            if ((de + n) as u64) < ad.esperado {
                                self.bocado = Bocado::Adiantado(ad);
                            }
                            return Ok(self.entregue(&saida[..n]));
                        }
                        None => {
                            // Parou ou veio curto: o resto do 1.º bocado vai à rede.
                            if (de as u64) < ad.esperado {
                                crate::registo::linha(&format!("áudio: o adiantado parou aos {} KB; o resto vai à rede", de / 1024));
                                self.primeiro = true;
                            }
                        }
                    }
                }
            }
        }
    }
}

impl Drop for DoGooglevideo {
    fn drop(&mut self) {
        // Interrompida a meio (um salto, outra música): a cópia incompleta sai.
        if let Some((f, temp, _)) = self.copia.take() {
            drop(f);
            let _ = fs::remove_file(temp);
        }
    }
}

/// O que o servidor local responde a `GET /audio/<id>` (com ou sem Range).
pub fn responder(caminho: &str, range: Option<&str>) -> tiny_http::ResponseBox {
    let id = caminho.trim_start_matches("/audio/").split(['?', '/']).next().unwrap_or("");
    let vazio = |estado: u16| tiny_http::Response::empty(estado).boxed();
    if !id_valido(id) {
        return vazio(404);
    }
    let cabecalho = |k: &str, v: &str| tiny_http::Header::from_bytes(k.as_bytes(), v.as_bytes()).unwrap();
    // Da cache, se lá estiver inteira.
    if let Some(ficheiro) = na_cache(id) {
        let Ok(mut f) = fs::File::open(&ficheiro) else { return vazio(500) };
        let total = f.metadata().map(|m| m.len()).unwrap_or(0);
        let tipo = tipo_da_extensao(ficheiro.extension().and_then(|e| e.to_str()).unwrap_or(""));
        return match intervalo(range, total) {
            Err(()) => vazio(416),
            Ok(None) => tiny_http::Response::new(200.into(), vec![cabecalho("Content-Type", tipo), cabecalho("Accept-Ranges", "bytes")], f, Some(total as usize), None).boxed(),
            Ok(Some((a, b))) => {
                if f.seek(SeekFrom::Start(a)).is_err() {
                    return vazio(500);
                }
                let corpo = f.take(b - a + 1);
                tiny_http::Response::new(206.into(), vec![cabecalho("Content-Type", tipo), cabecalho("Accept-Ranges", "bytes"), cabecalho("Content-Range", &format!("bytes {a}-{b}/{total}"))], corpo, Some((b - a + 1) as usize), None).boxed()
            }
        };
    }
    let fonte = match fonte_para_servir(id) {
        Ok(f) => f,
        Err(estado) => return vazio(estado),
    };
    let total = fonte.tamanho;
    let tipo = fonte.mime.split(';').next().unwrap_or("audio/webm").to_string();
    match intervalo(range, total) {
        Err(()) => vazio(416),
        Ok(None) => {
            let leitor = DoGooglevideo::novo(id, fonte, 0, total - 1);
            tiny_http::Response::new(200.into(), vec![cabecalho("Content-Type", &tipo), cabecalho("Accept-Ranges", "bytes")], leitor, Some(total as usize), None).boxed()
        }
        Ok(Some((a, b))) => {
            let leitor = DoGooglevideo::novo(id, fonte, a, b);
            tiny_http::Response::new(206.into(), vec![cabecalho("Content-Type", &tipo), cabecalho("Accept-Ranges", "bytes"), cabecalho("Content-Range", &format!("bytes {a}-{b}/{total}"))], leitor, Some((b - a + 1) as usize), None).boxed()
        }
    }
}

/// No arranque, a cache volta abaixo do limite, saindo primeiro as mais antigas.
/// Só aqui: podar a meio de uma música já fez a app do iPhone cair.
pub fn podar_cache() {
    // Um download a meio quando a app fechou: o bocado que ficou sai (os inteiros ficam todos).
    if let Some(pasta) = pasta_dos_downloads() {
        for e in fs::read_dir(&pasta).into_iter().flatten().flatten() {
            if e.path().extension().and_then(|x| x.to_str()) == Some("parcial") {
                let _ = fs::remove_file(e.path());
            }
        }
    }
    let Some(pasta) = pasta_da_cache() else { return };
    let Ok(entradas) = fs::read_dir(&pasta) else { return };
    let mut ficheiros: Vec<(PathBuf, u64, std::time::SystemTime)> = Vec::new();
    for e in entradas.flatten() {
        let caminho = e.path();
        if caminho.extension().and_then(|x| x.to_str()) == Some("parcial") {
            let _ = fs::remove_file(&caminho);
            continue;
        }
        if let Ok(m) = e.metadata() {
            ficheiros.push((caminho, m.len(), m.modified().unwrap_or(std::time::UNIX_EPOCH)));
        }
    }
    ficheiros.sort_by_key(|f| std::cmp::Reverse(f.2));
    let mut total = 0;
    for (caminho, tamanho, _) in ficheiros {
        total += tamanho;
        if total > LIMITE_DA_CACHE {
            let _ = fs::remove_file(caminho);
        }
    }
}

/// A página regista o URL de uma música que resolveu; devolve o caminho a pôr no `<audio>`.
#[tauri::command]
pub fn audio_registar(janela: WebviewWindow, id: String, url: String, tamanho: u64, mime: String) -> Result<String, String> {
    if janela.label() != "main" {
        return Err("Pedido inválido.".into());
    }
    let fonte = validar(&id, &url, tamanho, &mime)?;
    FONTES.lock().unwrap().insert(id.clone(), fonte);
    Ok(format!("/audio/{id}"))
}

/// O rato parado em cima de uma música já resolvida: regista-a e vai buscar o 1.º
/// bocado em segundo plano. Não espera por nada; uma falha só deixa o clique ir à
/// rede como sempre (e um 4xx marca a fonte, para a renovação).
#[tauri::command]
pub fn audio_adiantar(janela: WebviewWindow, id: String, url: String, tamanho: u64, mime: String) -> Result<(), String> {
    if janela.label() != "main" {
        return Err("Pedido inválido.".into());
    }
    let fonte = validar(&id, &url, tamanho, &mime)?;
    FONTES.lock().unwrap().insert(id.clone(), fonte);
    if na_cache(&id).is_some() {
        return Ok(());
    }
    let esperado = PRIMEIRO_BOCADO.min(tamanho);
    let Some(ad) = comecar_adiantado(&id, &url, esperado) else { return Ok(()) };
    std::thread::spawn(move || {
        let t0 = Instant::now();
        match CLIENTE.get(&url).header("Range", format!("bytes=0-{}", esperado - 1)).send() {
            Ok(mut r) if r.status().as_u16() == 206 || r.status().as_u16() == 200 => {
                // Aos pedaços, para o clique que chegue a meio os ir lendo.
                let mut pedaco = vec![0u8; 16 * 1024];
                let mut recebidos = 0u64;
                while recebidos < esperado {
                    let max = ((esperado - recebidos) as usize).min(pedaco.len());
                    match r.read(&mut pedaco[..max]) {
                        Ok(0) | Err(_) => break,
                        Ok(n) => {
                            ad.juntar(&pedaco[..n]);
                            recebidos += n as u64;
                        }
                    }
                }
                if recebidos == esperado {
                    crate::registo::linha(&format!("áudio: 1.º bocado de {id} adiantado em {} ms", t0.elapsed().as_millis()));
                }
            }
            Ok(r) => {
                let estado = r.status().as_u16();
                crate::registo::linha(&format!("áudio: adiantar {id}: googlevideo HTTP {estado}"));
                if (400..500).contains(&estado) {
                    marcar_expirada(&id, &url);
                }
            }
            Err(_) => {}
        }
        ad.acabar();
        // Um que não chegou inteiro não fica à espera de um clique.
        if !ad.quanto().1 {
            largar_adiantado(&ad);
        }
    });
    Ok(())
}

/// Está inteira no disco? Então toca já, sem resolver nada.
#[tauri::command]
pub fn audio_na_cache(janela: WebviewWindow, id: String) -> Result<Value, String> {
    if janela.label() != "main" || !id_valido(&id) {
        return Err("Pedido inválido.".into());
    }
    Ok(match na_cache(&id) {
        Some(f) => json!({ "caminho": format!("/audio/{id}"), "bytes": fs::metadata(f).map(|m| m.len()).unwrap_or(0) }),
        None => Value::Null,
    })
}

/// "Download" (25/11): a página resolveu a música (ou já está na cache) e a casca
/// guarda-a inteira na pasta dos downloads. Corre fora da thread principal.
#[tauri::command]
pub async fn audio_descarregar(janela: WebviewWindow, id: String, url: Option<String>, tamanho: Option<u64>, mime: Option<String>) -> Result<u64, String> {
    if janela.label() != "main" || !id_valido(&id) {
        return Err("Pedido inválido.".into());
    }
    let fonte = match (url, tamanho, mime) {
        (Some(u), Some(t), Some(m)) => Some(validar(&id, &u, t, &m)?),
        _ => None,
    };
    tauri::async_runtime::spawn_blocking(move || descarregar(&id, fonte)).await.map_err(|e| e.to_string())?
}

/// "Cancel download": o ciclo pára no bocado seguinte.
#[tauri::command]
pub fn audio_cancelar_download(janela: WebviewWindow, id: String) -> Result<(), String> {
    if janela.label() != "main" || !id_valido(&id) {
        return Err("Pedido inválido.".into());
    }
    CANCELADOS.lock().unwrap().insert(id);
    Ok(())
}

/// "Remove download": sai da pasta dos downloads (sem rede, fica de fora a tocar).
#[tauri::command]
pub fn audio_tirar_download(janela: WebviewWindow, id: String) -> Result<(), String> {
    if janela.label() != "main" || !id_valido(&id) {
        return Err("Pedido inválido.".into());
    }
    tirar_download(&id);
    Ok(())
}

/// O que toca sem rede: os downloads pedidos e o que está inteiro na cache.
#[tauri::command]
pub fn audio_no_disco(janela: WebviewWindow) -> Result<Value, String> {
    if janela.label() != "main" {
        return Err("Pedido inválido.".into());
    }
    Ok(json!({ "descarregadas": ids_em(pasta_dos_downloads()), "emCache": ids_em(pasta_da_cache()), "bytesDescarregadas": bytes_em(pasta_dos_downloads()) }))
}

/// Quanto ocupam os ficheiros inteiros de uma pasta (as Definições mostram o dos downloads).
fn bytes_em(pasta: Option<PathBuf>) -> u64 {
    let Some(pasta) = pasta else { return 0 };
    let Ok(entradas) = fs::read_dir(&pasta) else { return 0 };
    entradas
        .flatten()
        .filter(|e| matches!(e.path().extension().and_then(|x| x.to_str()), Some("webm") | Some("m4a")))
        .filter_map(|e| e.metadata().ok().map(|m| m.len()))
        .sum()
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn os_ids_de_uma_pasta() {
        let pasta = std::env::temp_dir().join(format!("duotone-ids-{}", std::process::id()));
        let _ = fs::remove_dir_all(&pasta);
        fs::create_dir_all(&pasta).unwrap();
        for nome in ["dQw4w9WgXcQ.webm", "abcdefghijk.m4a", "abcdefghijk.webm", "curto.webm", "zzzzzzzzzzz.3.parcial", "notas.txt"] {
            fs::write(pasta.join(nome), b"x").unwrap();
        }
        assert_eq!(ids_em(Some(pasta.clone())), vec!["abcdefghijk".to_string(), "dQw4w9WgXcQ".to_string()], "só os inteiros, sem repetir, sem o .parcial");
        assert!(ids_em(None).is_empty());
        let _ = fs::remove_dir_all(&pasta);
    }

    #[test]
    fn os_intervalos() {
        assert_eq!(intervalo(None, 100), Ok(None));
        assert_eq!(intervalo(Some("bytes=0-"), 100), Ok(Some((0, 99))));
        assert_eq!(intervalo(Some("bytes=10-19"), 100), Ok(Some((10, 19))));
        assert_eq!(intervalo(Some("bytes=90-500"), 100), Ok(Some((90, 99))), "o fim encolhe ao tamanho");
        assert_eq!(intervalo(Some("bytes=-10"), 100), Ok(Some((90, 99))), "os últimos 10");
        assert_eq!(intervalo(Some("bytes=100-"), 100), Err(()), "depois do fim");
        assert_eq!(intervalo(Some("bytes=5-1"), 100), Err(()));
        assert_eq!(intervalo(Some("bytes=0-1,5-6"), 100), Err(()), "vários intervalos não");
        assert_eq!(intervalo(Some("items=0-1"), 100), Err(()));
    }

    #[test]
    fn os_bocados() {
        assert_eq!(proximo_bocado(0, 10_000_000, true), (0, PRIMEIRO_BOCADO - 1), "o 1.º é pequeno");
        assert_eq!(proximo_bocado(PRIMEIRO_BOCADO, 10_000_000, false), (PRIMEIRO_BOCADO, PRIMEIRO_BOCADO + BOCADO - 1));
        assert_eq!(proximo_bocado(3_000_000, 3_433_754, false), (3_000_000, 3_433_754), "o último encolhe");
    }

    #[test]
    fn o_que_se_regista() {
        let bom = "https://rr1---sn-abc.googlevideo.com/videoplayback?id=1";
        assert!(validar("dQw4w9WgXcQ", bom, 3_433_755, "audio/webm; codecs=\"opus\"").is_ok());
        assert!(validar("dQw4w9WgXcQ", bom, 3_433_755, "audio/mp4; codecs=\"mp4a.40.2\"").is_ok());
        assert!(validar("curto", bom, 10, "audio/webm").is_err());
        assert!(validar("dQw4w9WgXcQ", "http://rr1---sn-abc.googlevideo.com/x", 10, "audio/webm").is_err(), "só https");
        assert!(validar("dQw4w9WgXcQ", "https://evil.com/googlevideo.com", 10, "audio/webm").is_err());
        assert!(validar("dQw4w9WgXcQ", "https://googlevideo.com.evil.com/x", 10, "audio/webm").is_err());
        assert!(validar("dQw4w9WgXcQ", bom, 0, "audio/webm").is_err());
        assert!(validar("dQw4w9WgXcQ", bom, MAX_AUDIO + 1, "audio/webm").is_err());
        assert!(validar("dQw4w9WgXcQ", bom, 10, "video/mp4").is_err(), "só áudio");
    }

    #[test]
    fn o_episodio_que_se_regista() {
        let mp3 = "https://cdn.example.com/show/ep142.mp3";
        assert_eq!(registar_podcast("3c5aNxOgNH8", mp3, 54_000_000, "audio/mpeg").unwrap(), "/audio/3c5aNxOgNH8");
        assert!(fonte_para_servir("3c5aNxOgNH8").unwrap().do_podcast, "sem cópia para a cache");
        assert!(registar_podcast("curto", mp3, 10, "audio/mpeg").is_err());
        assert!(registar_podcast("3c5aNxOgNH8", "file:///c:/x.mp3", 10, "audio/mpeg").is_err());
        assert!(registar_podcast("3c5aNxOgNH8", mp3, 0, "audio/mpeg").is_err());
        assert!(registar_podcast("3c5aNxOgNH8", mp3, MAX_EPISODIO + 1, "audio/mpeg").is_err());
        assert!(registar_podcast("3c5aNxOgNH8", mp3, 10, "text/html").is_err(), "só áudio");
    }

    /// Um adiantado já inteiro, como o deixaria a thread do `audio_adiantar`.
    fn adiantado_inteiro(id: &str, url: &str, bytes: &[u8]) {
        let a = comecar_adiantado(id, url, bytes.len() as u64).expect("novo");
        a.juntar(bytes);
        a.acabar();
    }
    fn tudo(a: &Adiantado) -> Vec<u8> {
        a.chegada.lock().unwrap().bytes.clone()
    }

    #[test]
    fn os_adiantados_servem_uma_vez_ao_mesmo_url() {
        let (url, outro) = ("https://rr1---sn-a.googlevideo.com/v?a=1", "https://rr1---sn-a.googlevideo.com/v?a=2");
        adiantado_inteiro("adiantadoA1", url, &[1, 2, 3]);
        assert!(comecar_adiantado("adiantadoA1", url, 3).is_none(), "o mesmo não se pede duas vezes");
        assert!(tirar_adiantado("adiantadoA1", outro, 3).is_none(), "outro URL (renovado) não serve");
        assert!(tirar_adiantado("adiantadoA1", url, 9).is_none(), "outro tamanho de bocado não serve");
        assert_eq!(tirar_adiantado("adiantadoA1", url, 3).map(|a| tudo(&a)), Some(vec![1, 2, 3]));
        assert!(tirar_adiantado("adiantadoA1", url, 3).is_none(), "só uma vez");
        // Só os últimos ADIANTADOS_MAX ficam.
        for i in 0..ADIANTADOS_MAX + 2 {
            adiantado_inteiro(&format!("adiantadoB{i}"), url, &[i as u8]);
        }
        assert!(tirar_adiantado("adiantadoB0", url, 1).is_none(), "o mais antigo saiu");
        assert!(tirar_adiantado(&format!("adiantadoB{}", ADIANTADOS_MAX + 1), url, 1).is_some());
    }

    #[test]
    fn o_clique_segue_o_adiantado_que_ainda_esta_a_chegar() {
        let url = "https://rr1---sn-a.googlevideo.com/v?a=chegar";
        let a = comecar_adiantado("aChegarAbc", url, 6).expect("novo");
        a.juntar(&[1, 2]);
        // O clique chega agora: tira-o a meio, lê o que já cá está.
        let lido = tirar_adiantado("aChegarAbc", url, 6).expect("a meio também serve");
        let mut saida = [0u8; 8];
        assert_eq!(lido.ler(0, &mut saida, Duration::from_millis(10)), Some(2));
        assert_eq!(&saida[..2], &[1, 2]);
        // O resto chega depois, de outra thread, e o clique espera por ele.
        let thread = {
            let a = a.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(30));
                a.juntar(&[3, 4, 5, 6]);
                a.acabar();
            })
        };
        assert_eq!(lido.ler(2, &mut saida, Duration::from_secs(5)), Some(4));
        assert_eq!(&saida[..4], &[3, 4, 5, 6]);
        thread.join().unwrap();
        assert_eq!(lido.ler(6, &mut saida, Duration::from_secs(5)), None, "acabou: não vem mais nada");
    }

    /// Um "googlevideo" local que dá 16 KB já e o resto só quando o teste o soltar
    /// (ou ao fim de 5 s, para um leitor que espere pelo bocado inteiro falhar em vez de pendurar).
    struct Devagar {
        dados: Vec<u8>,
        pos: usize,
        espera: Option<std::sync::mpsc::Receiver<()>>,
    }
    impl Read for Devagar {
        fn read(&mut self, s: &mut [u8]) -> io::Result<usize> {
            const JA: usize = 16 * 1024;
            if self.pos == JA {
                if let Some(e) = self.espera.take() {
                    let _ = e.recv_timeout(Duration::from_secs(5));
                }
            }
            let limite = if self.pos < JA { JA } else { self.dados.len() };
            let n = (limite - self.pos).min(s.len());
            s[..n].copy_from_slice(&self.dados[self.pos..self.pos + n]);
            self.pos += n;
            Ok(n)
        }
    }

    #[test]
    fn o_primeiro_bocado_sai_antes_de_chegar_inteiro() {
        let dados: Vec<u8> = (0..PRIMEIRO_BOCADO).map(|i| (i % 251) as u8).collect();
        let servidor = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let porta = servidor.server_addr().to_ip().unwrap().port();
        let (soltar, espera) = std::sync::mpsc::channel::<()>();
        let enviados = dados.clone();
        let googlevideo = std::thread::spawn(move || {
            let pedido = servidor.recv().unwrap();
            let corpo = Devagar { dados: enviados, pos: 0, espera: Some(espera) };
            let _ = pedido.respond(tiny_http::Response::new(206.into(), vec![], corpo, Some(PRIMEIRO_BOCADO as usize), None));
        });
        // A partir de 1 MB: sem cópia para a cache e sem linha no registo, só o 1.º bocado.
        let inicio = 1_000_000;
        let fonte = Fonte { url: format!("http://127.0.0.1:{porta}/videoplayback"), tamanho: 4_000_000, mime: "audio/webm".into(), expirada: false, do_podcast: false };
        let mut leitor = DoGooglevideo::novo("aoChegarAbc", fonte, inicio, inicio + PRIMEIRO_BOCADO - 1);
        let mut saida = vec![0u8; 64 * 1024];
        let t0 = Instant::now();
        let n = leitor.read(&mut saida).unwrap();
        assert!(n > 0 && t0.elapsed() < Duration::from_secs(3), "os 1.ºs bytes saem antes do bocado inteiro ({n} bytes aos {:?})", t0.elapsed());
        let mut lidos = saida[..n].to_vec();
        soltar.send(()).unwrap();
        loop {
            let n = leitor.read(&mut saida).unwrap();
            if n == 0 {
                break;
            }
            lidos.extend_from_slice(&saida[..n]);
        }
        assert_eq!(lidos.len(), dados.len());
        assert!(lidos == dados, "os mesmos bytes, pela mesma ordem");
        googlevideo.join().unwrap();
    }

    #[test]
    fn um_adiantado_parado_desiste_ao_fim_da_paciencia() {
        let a = comecar_adiantado("paradoAbcde", "https://rr1---sn-a.googlevideo.com/v?a=parado", 6).expect("novo");
        a.juntar(&[9]);
        let mut saida = [0u8; 4];
        let t0 = Instant::now();
        assert_eq!(a.ler(1, &mut saida, Duration::from_millis(50)), None, "sem bytes novos: vai à rede");
        assert!(t0.elapsed() >= Duration::from_millis(50));
        // Acabou curto: também não vem mais nada, e não espera.
        a.acabar();
        assert_eq!(a.ler(1, &mut saida, Duration::from_secs(5)), None);
        assert_eq!(a.quanto(), (0, false));
        largar_adiantado(&a);
        assert!(tirar_adiantado("paradoAbcde", "https://rr1---sn-a.googlevideo.com/v?a=parado", 6).is_none(), "largado");
    }

    #[test]
    fn a_fonte_recusada_responde_403_ate_se_renovar() {
        let id = "expiradaXyZ";
        let velho = "https://rr1---sn-abc.googlevideo.com/videoplayback?id=velho";
        let novo = "https://rr2---sn-abc.googlevideo.com/videoplayback?id=novo";
        assert_eq!(fonte_para_servir(id).err(), Some(404));
        FONTES.lock().unwrap().insert(id.into(), validar(id, velho, 1000, "audio/webm").unwrap());
        assert!(fonte_para_servir(id).is_ok());
        marcar_expirada(id, velho);
        assert_eq!(fonte_para_servir(id).err(), Some(403), "recusada: 403 logo");
        // A renovação regista outro URL: volta a servir-se.
        FONTES.lock().unwrap().insert(id.into(), validar(id, novo, 1000, "audio/webm").unwrap());
        assert!(fonte_para_servir(id).is_ok());
        // Um 403 atrasado do URL antigo não estraga o novo.
        marcar_expirada(id, velho);
        assert!(fonte_para_servir(id).is_ok());
    }
}
