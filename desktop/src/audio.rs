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
//! Um bocado que falha (14/12) volta a pedir-se daqui, no mesmo byte, com a resposta
//! ao `<audio>` aberta: um soluço da rede ou um URL recusado a meio não se ouvem. Só
//! quando não há mais nada a tentar é que a resposta acaba, e acaba ÀS CLARAS: curta
//! e fechada, com a fonte marcada, para o `<audio>` pedir o resto, levar um 403 e dar
//! o erro que a página sabe tratar. Antes a resposta ficava aberta e muda, o
//! `<audio>` não dava erro nenhum, e a música parava para sempre.
//!
//! Uma leitura que começa no 0 e vai até ao fim fica guardada em disco
//! (`<pasta>/audio/<id>.<ext>`), e a seguinte toca daí, sem rede. A cache tem um
//! limite e só se poda no arranque, como no iPhone.

use std::{
    collections::HashMap,
    fs,
    io::{self, Read, Seek, SeekFrom, Write},
    path::PathBuf,
    sync::{atomic::{AtomicU64, Ordering}, Arc, Condvar, LazyLock, Mutex, OnceLock},
    time::{Duration, Instant},
};

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, WebviewWindow};

/// O 1.º bocado é pequeno, para o som começar depressa; os seguintes são de 1 MB.
pub const PRIMEIRO_BOCADO: u64 = 256 * 1024;
pub const BOCADO: u64 = 1_000_000;
pub const MAX_AUDIO: u64 = 256 * 1024 * 1024;
pub const LIMITE_DA_CACHE: u64 = 300 * 1024 * 1024;

/// As pausas entre tentativas ao mesmo byte, quando a rede falha (a última repete-se).
const PAUSAS_MS: [u64; 5] = [300, 800, 1500, 3000, 5000];
/// Quanto se insiste num byte sem avançar nada, com a música já a tocar: um Wi-Fi que
/// cai uns minutos volta sozinho (e sem rede as tentativas nem saem do PC).
const INSISTIR: Duration = Duration::from_secs(5 * 60);
/// O mesmo antes do primeiro byte desta leitura: aí há uma pessoa à espera do som.
const INSISTIR_NO_INICIO: Duration = Duration::from_secs(20);
/// Quantos 5xx seguidos no mesmo byte.
const ERROS_DO_SERVIDOR: u32 = 6;
/// Quanto se espera que a página arranje outro URL, depois de um 4xx.
const ESPERA_PELO_URL: Duration = Duration::from_secs(25);
/// Um bocado de 1 MB entrega-se inteiro; a demorar mais do que isto, entrega-se o que já veio.
const ENTREGAR_JA: Duration = Duration::from_secs(1);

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
    /// Recusada há pouco, com a página a arranjar outro URL: um pedido novo espera por
    /// ele até aqui, em vez de levar já o 403.
    pub a_espera_ate: Option<Instant>,
    /// Um episódio de um podcast (9/12, `podcasts.rs`): o mp3 de quem o publica.
    /// Não vai para a cache (um episódio de 1 h pesa como 15 músicas), e o
    /// servidor dele tem de responder 206 a cada bocado.
    pub do_podcast: bool,
}

/// O que servir para um id registado: a fonte, ou o estado HTTP a responder. Uma
/// acabada de recusar espera pelo URL novo (`a_espera_ate`).
pub fn fonte_para_servir(id: &str) -> Result<Fonte, u16> {
    let mut fontes = FONTES.lock().unwrap();
    loop {
        let falta = match fontes.get(id) {
            None => return Err(404),
            Some(f) if !f.expirada => return Ok(f.clone()),
            Some(f) => f.a_espera_ate.map(|ate| ate.saturating_duration_since(Instant::now())).unwrap_or_default(),
        };
        if falta.is_zero() {
            return Err(403);
        }
        fontes = FONTE_NOVA.wait_timeout(fontes, falta).unwrap().0;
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

/// `url` morreu: marca a fonte, se ainda for essa (a página pode já ter renovado).
/// `a_espera`: a página foi avisada e vem aí outro.
fn marcar(id: &str, url: &str, a_espera: Option<Duration>) {
    if let Some(f) = FONTES.lock().unwrap().get_mut(id) {
        if f.url == url {
            f.expirada = true;
            f.a_espera_ate = a_espera.map(|d| Instant::now() + d);
        }
    }
    FONTE_NOVA.notify_all();
}
/// Sem nada a esperar: os pedidos seguintes levam 403 logo.
pub fn marcar_expirada(id: &str, url: &str) {
    marcar(id, url, None);
}
/// Regista (ou troca) a fonte de um id, e acorda quem espera por ela.
fn registar_fonte(id: &str, fonte: Fonte) {
    FONTES.lock().unwrap().insert(id.to_string(), fonte);
    FONTE_NOVA.notify_all();
}

static APP: OnceLock<AppHandle> = OnceLock::new();
/// No arranque: a janela a quem se avisa que um URL foi recusado.
pub fn ligar(app: &AppHandle) {
    let _ = APP.set(app.clone());
}
/// O googlevideo recusou o URL desta música: a página arranja outro e regista-o
/// (o `urlNovo` do motor), com a música a tocar do que já cá está.
fn avisar_recusado(id: &str) {
    if let Some(j) = APP.get().and_then(|a| a.get_webview_window("main")) {
        crate::ponte::entregar(&j, "audio:recusado", json!(id));
    }
}

static FONTES: LazyLock<Mutex<HashMap<String, Fonte>>> = LazyLock::new(|| Mutex::new(HashMap::new()));
/// Alguma fonte mudou (um URL novo, ou uma que morreu). Anda com o `FONTES`.
static FONTE_NOVA: Condvar = Condvar::new();
/// O prazo é de cada operação (ligar e cabeçalhos, e cada leitura do corpo), não do
/// bocado todo. 15 s: uma ligação morta (o Wi-Fi que trocou, o PC que acordou) não dá
/// erro, só silêncio.
static CLIENTE: LazyLock<reqwest::blocking::Client> = LazyLock::new(|| {
    reqwest::blocking::Client::builder().timeout(Duration::from_secs(15)).build().expect("cliente http")
});
/// O das tentativas a seguir a uma falha: sempre com uma ligação nova (a que falhou
/// podia voltar a sair da reserva do outro), e com mais algum tempo.
static CLIENTE_DE_RECURSO: LazyLock<reqwest::blocking::Client> = LazyLock::new(|| {
    reqwest::blocking::Client::builder().timeout(Duration::from_secs(20)).pool_max_idle_per_host(0).build().expect("cliente http")
});
static TEMPORARIOS: AtomicU64 = AtomicU64::new(0);

pub fn id_valido(id: &str) -> bool {
    id.len() == 11 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}
fn extensao(mime: &str) -> &'static str {
    if mime.starts_with("audio/webm") { "webm" } else { "m4a" }
}
fn tipo_da_extensao(ext: &str) -> &'static str {
    match ext {
        "webm" => "audio/webm",
        // Os ficheiros importados (ficheiros.rs).
        "mp3" => "audio/mpeg",
        "aac" => "audio/aac",
        "flac" => "audio/flac",
        "wav" => "audio/wav",
        "ogg" | "opus" => "audio/ogg",
        _ => "audio/mp4",
    }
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
/// Inteira no disco: um download pedido primeiro, depois a cache, e os ficheiros da pessoa.
fn na_cache(id: &str) -> Option<PathBuf> {
    nos_downloads(id).or_else(|| so_na_cache(id)).or_else(|| crate::ficheiros::audio(id))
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
            // Lido aos poucos: o prazo é de cada leitura, e numa rede lenta 1 MB inteiro passava-o.
            let mut r = r;
            let mut bytes = Vec::new();
            r.read_to_end(&mut bytes).map_err(|e| e.to_string())?;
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
    Ok(Fonte { url: url.to_string(), tamanho, mime: mime.to_string(), expirada: false, a_espera_ate: None, do_podcast: false })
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
    let fonte = Fonte { url: url.to_string(), tamanho, mime: mime.to_string(), expirada: false, a_espera_ate: None, do_podcast: true };
    registar_fonte(id, fonte);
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
    /// Já saiu algum byte desta leitura para o `<audio>`.
    entregou: bool,
    /// Tentativas falhadas no mesmo byte, e desde quando.
    falhas: u32,
    a_falhar_desde: Option<Instant>,
    /// O URL mudou a meio: o total do ficheiro confere-se no bocado seguinte.
    trocou_de_url: bool,
    /// Não há mais nada a tentar: a resposta acabou curta.
    desistiu: bool,
}

/// Um bocado que não veio, e o que se faz a seguir (`remediar`).
enum Falha {
    /// O googlevideo recusou o URL (4xx): só com outro, que a página vai buscar.
    Recusado,
    /// Um 5xx: é do servidor, e insiste-se pouco.
    Servidor(u16),
    /// A ligação caiu, não respondeu, ou a resposta veio curta.
    Rede(String),
    /// Nada a tentar: um servidor de podcast sem `Range`, outro ficheiro no mesmo id.
    SemRemedio(&'static str),
}

/// De onde vêm os bytes do bocado que se está a entregar.
enum Bocado {
    /// Nenhum: o próximo `read` abre outro, ou acaba.
    Nenhum,
    /// Um bocado de 1 MB em memória, inteiro ou, numa rede lenta, o que já veio dele
    /// (e o `resto` ainda a chegar).
    Memoria { bytes: Vec<u8>, lido: usize, resto: Option<Box<AChegar>> },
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
        Self {
            id: id.to_string(), fonte, pos: inicio, fim, primeiro: true, bocado: Bocado::Nenhum, copia,
            entregou: false, falhas: 0, a_falhar_desde: None, trocou_de_url: false, desistiu: false,
        }
    }

    /// Abre o bocado que começa em `pos`.
    fn abrir(&mut self) -> Result<Bocado, Falha> {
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
        let cliente = if self.falhas == 0 { &*CLIENTE } else { &*CLIENTE_DE_RECURSO };
        let r = cliente.get(&self.fonte.url).header("Range", format!("bytes={a}-{b}")).send().map_err(|e| Falha::Rede(motivo(&e)))?;
        let cabecalhos_ms = t0.elapsed().as_millis();
        let estado = r.status().as_u16();
        if estado != 206 && estado != 200 {
            crate::registo::linha(&format!("áudio: googlevideo HTTP {estado} no byte {a}"));
            // Um 4xx não passa com outra tentativa ao mesmo URL: a página tem de renovar.
            return Err(if (400..500).contains(&estado) { Falha::Recusado } else { Falha::Servidor(estado) });
        }
        // Um servidor que ignora o `Range` manda o ficheiro do início: a meio, esses
        // bytes não são os pedidos (acontece em podcasts).
        if estado == 200 && a > 0 {
            return Err(Falha::SemRemedio("o servidor ignorou o Range"));
        }
        // Com outro URL, tem de ser o MESMO ficheiro: o resto cola-se ao que já tocou.
        if self.trocou_de_url {
            let total = r.headers().get("content-range").and_then(|v| v.to_str().ok()).and_then(|v| v.rsplit_once('/')).and_then(|(_, t)| t.parse::<u64>().ok());
            if total.is_some_and(|t| t != self.fonte.tamanho) {
                return Err(Falha::SemRemedio("o URL novo é de outro ficheiro"));
            }
            self.trocou_de_url = false;
        }
        let aberto = Box::new(AChegar { resposta: r, ate: b, do_inicio: a == 0, recebidos: 0, t0, cabecalhos_ms, primeiro_byte_ms: 0 });
        // Só o 1.º à medida que chega: os de 1 MB vêm inteiros, para o googlevideo
        // não ficar à espera quando o `<audio>` pára de ler (já tem o que quer à frente).
        if primeiro {
            return Ok(Bocado::Rede(aberto));
        }
        self.encher(aberto)
    }

    /// Junta em memória o que falta de um bocado de 1 MB, inteiro ou, ao fim de
    /// `ENTREGAR_JA`, o que já veio: numa rede lenta 1 MB leva mais de um minuto, e a
    /// música parava à espera dele com metade já cá. O que veio antes de uma falha
    /// também serve; o resto volta a pedir-se no byte certo.
    fn encher(&self, mut c: Box<AChegar>) -> Result<Bocado, Falha> {
        let t0 = Instant::now();
        let mut bytes: Vec<u8> = Vec::new();
        let mut pedaco = vec![0u8; 64 * 1024];
        loop {
            let falta = (c.ate + 1).saturating_sub(self.pos + bytes.len() as u64);
            if falta == 0 {
                // Ler o fim da resposta devolve a ligação ao cliente, para o bocado seguinte.
                let _ = c.resposta.read(&mut [0u8; 1]);
                return Ok(Bocado::Memoria { bytes, lido: 0, resto: None });
            }
            if !bytes.is_empty() && t0.elapsed() >= ENTREGAR_JA {
                return Ok(Bocado::Memoria { bytes, lido: 0, resto: Some(c) });
            }
            let max = falta.min(pedaco.len() as u64) as usize;
            match c.resposta.read(&mut pedaco[..max]) {
                Ok(n) if n > 0 => bytes.extend_from_slice(&pedaco[..n]),
                _ if !bytes.is_empty() => return Ok(Bocado::Memoria { bytes, lido: 0, resto: None }),
                Ok(_) => return Err(Falha::Rede("a resposta veio curta".into())),
                Err(e) => return Err(Falha::Rede(motivo(&e))),
            }
        }
    }

    /// O bocado falhou: espera-se e volta-se a tentar (`true`), ou acaba-se aqui (`false`).
    fn remediar(&mut self, falha: Falha) -> bool {
        let desde = *self.a_falhar_desde.get_or_insert_with(Instant::now);
        // Quem está à espera do som recebe o bocado seguinte à medida que chega.
        self.primeiro = true;
        self.falhas += 1;
        let pausa = Duration::from_millis(PAUSAS_MS[(self.falhas as usize - 1).min(PAUSAS_MS.len() - 1)]);
        let insistir = if self.entregou { INSISTIR } else { INSISTIR_NO_INICIO };
        let porque = match falha {
            Falha::Recusado if self.fonte.do_podcast => "o servidor do episódio recusou".to_string(),
            Falha::Recusado => {
                marcar(&self.id, &self.fonte.url, Some(ESPERA_PELO_URL));
                avisar_recusado(&self.id);
                if self.esperar_por_outro_url(ESPERA_PELO_URL) {
                    crate::registo::linha(&format!("áudio: {} continua com o URL novo no byte {}", self.id, self.pos));
                    return true;
                }
                "recusado, e sem URL novo".to_string()
            }
            Falha::SemRemedio(p) => p.to_string(),
            Falha::Servidor(estado) if self.falhas >= ERROS_DO_SERVIDOR => format!("HTTP {estado}, {} vezes", self.falhas),
            Falha::Rede(p) if desde.elapsed() >= insistir => p,
            passageira => {
                if self.falhas == 1 {
                    let p = match &passageira { Falha::Rede(p) => p.clone(), Falha::Servidor(e) => format!("HTTP {e}"), _ => String::new() };
                    crate::registo::linha(&format!("áudio: {} falhou no byte {} ({p}); a tentar outra vez", self.id, self.pos));
                }
                // Se entretanto a página registou outro URL, é com esse.
                self.esperar_por_outro_url(pausa);
                return true;
            }
        };
        crate::registo::linha(&format!("áudio: {} acaba no byte {} ao fim de {} s ({porque})", self.id, self.pos, desde.elapsed().as_secs()));
        marcar_expirada(&self.id, &self.fonte.url);
        false
    }

    /// Espera até `prazo` que a página registe outro URL para esta música, e passa a usá-lo.
    fn esperar_por_outro_url(&mut self, prazo: Duration) -> bool {
        let limite = Instant::now() + prazo;
        let mut fontes = FONTES.lock().unwrap();
        loop {
            if let Some(f) = fontes.get(&self.id) {
                if !f.expirada && f.url != self.fonte.url && f.tamanho == self.fonte.tamanho {
                    self.fonte = f.clone();
                    self.trocou_de_url = true;
                    self.falhas = 0;
                    return true;
                }
            }
            let falta = limite.saturating_duration_since(Instant::now());
            if falta.is_zero() {
                return false;
            }
            fontes = FONTE_NOVA.wait_timeout(fontes, falta).unwrap().0;
        }
    }

    /// `n` bytes saíram para o `<audio>`: avança, e vão também para a cópia.
    fn entregue(&mut self, bytes: &[u8]) -> usize {
        self.pos += bytes.len() as u64;
        self.entregou = true;
        self.falhas = 0;
        if let Some(desde) = self.a_falhar_desde.take() {
            crate::registo::linha(&format!("áudio: {} voltou ao fim de {} ms", self.id, desde.elapsed().as_millis()));
        }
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

/// O erro com a causa de baixo, sem o URL (que leva a identidade do pedido).
fn motivo(e: &dyn std::error::Error) -> String {
    let mut fundo: &dyn std::error::Error = e;
    while let Some(s) = fundo.source() {
        fundo = s;
    }
    fundo.to_string().split(" for url").next().unwrap_or_default().chars().take(120).collect()
}

impl Read for DoGooglevideo {
    /// Nunca dá erro: um erro aqui deixava a resposta aberta e muda (o `tiny_http` não
    /// despeja o que tem escrito nem fecha a ligação), e o `<audio>` esperava para
    /// sempre. Desistir é um `Ok(0)` antes do fim.
    fn read(&mut self, saida: &mut [u8]) -> io::Result<usize> {
        if saida.is_empty() || self.desistiu {
            return Ok(0);
        }
        loop {
            match self.ler_um_bocado(saida) {
                Ok(n) => return Ok(n),
                Err(falha) => {
                    if !self.remediar(falha) {
                        self.desistiu = true;
                        return Ok(0);
                    }
                }
            }
        }
    }
}

impl DoGooglevideo {
    fn ler_um_bocado(&mut self, saida: &mut [u8]) -> Result<usize, Falha> {
        loop {
            match std::mem::replace(&mut self.bocado, Bocado::Nenhum) {
                Bocado::Nenhum => {
                    if self.pos > self.fim {
                        self.fechar_copia();
                        return Ok(0);
                    }
                    self.bocado = self.abrir()?;
                }
                Bocado::Memoria { bytes, lido, resto } => {
                    if lido >= bytes.len() {
                        if let Some(c) = resto {
                            self.bocado = self.encher(c)?;
                        }
                        continue;
                    }
                    let n = (bytes.len() - lido).min(saida.len());
                    saida[..n].copy_from_slice(&bytes[lido..lido + n]);
                    self.bocado = Bocado::Memoria { bytes, lido: lido + n, resto };
                    return Ok(self.entregue(&saida[..n]));
                }
                Bocado::Rede(mut c) => {
                    let falta = (c.ate + 1).saturating_sub(self.pos).min(saida.len() as u64) as usize;
                    if falta == 0 {
                        continue;
                    }
                    let n = c.resposta.read(&mut saida[..falta]).map_err(|e| Falha::Rede(motivo(&e)))?;
                    if n == 0 {
                        // Veio curto: o resto pede-se outra vez, também à medida que chega.
                        return Err(Falha::Rede("a resposta veio curta".into()));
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

/// Os bytes que uma resposta inteira devia ter: quem a lê com `fetch` (o ritmo do
/// AutoMix) sabe assim que veio curta.
const TOTAL: &str = "X-Duotone-Total";

/// O que o servidor local responde a `GET /audio/<id>` (com ou sem Range). O que vem
/// da rede vai sem `Content-Length` (aos pedaços, `chunked`): uma resposta que acaba
/// curta fecha-se na mesma, em vez de ficar à espera dos bytes que prometeu.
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
            tiny_http::Response::new(200.into(), vec![cabecalho("Content-Type", &tipo), cabecalho("Accept-Ranges", "bytes"), cabecalho(TOTAL, &total.to_string())], leitor, None, None).boxed()
        }
        Ok(Some((a, b))) => {
            let leitor = DoGooglevideo::novo(id, fonte, a, b);
            tiny_http::Response::new(206.into(), vec![cabecalho("Content-Type", &tipo), cabecalho("Accept-Ranges", "bytes"), cabecalho("Content-Range", &format!("bytes {a}-{b}/{total}"))], leitor, None, None).boxed()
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
    registar_fonte(&id, fonte);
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
    registar_fonte(&id, fonte);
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
        let fonte = Fonte { url: format!("http://127.0.0.1:{porta}/videoplayback"), tamanho: 4_000_000, mime: "audio/webm".into(), expirada: false, a_espera_ate: None, do_podcast: false };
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

    /// Um "googlevideo" local que faz a cada pedido o que `o_que_faz(url, inicio)` mandar.
    #[derive(Clone, Copy)]
    enum Faz {
        Serve,
        /// Fecha a ligação sem responder.
        Cai,
        /// Promete o bocado todo e fecha a meio.
        CortaAMeio,
        Estado(u16),
        /// Serve, e diz no `Content-Range` que o ficheiro tem outro tamanho.
        OutroFicheiro,
    }
    fn googlevideo(dados: Vec<u8>, o_que_faz: impl Fn(&str, u64) -> Faz + Send + Sync + 'static) -> String {
        use std::io::{BufRead, BufReader};
        let escuta = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let porta = escuta.local_addr().unwrap().port();
        let comum = Arc::new((dados, o_que_faz));
        std::thread::spawn(move || {
            for mut s in escuta.incoming().flatten() {
                let comum = comum.clone();
                std::thread::spawn(move || {
                    let (dados, o_que_faz) = &*comum;
                    let mut l = BufReader::new(s.try_clone().unwrap());
                    loop {
                        let (mut url, mut a, mut b) = (String::new(), 0u64, dados.len() as u64 - 1);
                        loop {
                            let mut linha = String::new();
                            if l.read_line(&mut linha).unwrap_or(0) == 0 {
                                return;
                            }
                            let linha = linha.trim();
                            if let Some(r) = linha.strip_prefix("GET ") {
                                url = r.split(' ').next().unwrap().to_string();
                            }
                            if let Some(r) = linha.to_ascii_lowercase().strip_prefix("range: bytes=") {
                                let (x, y) = r.split_once('-').unwrap();
                                a = x.parse().unwrap();
                                b = y.parse::<u64>().unwrap().min(b);
                            }
                            if linha.is_empty() {
                                break;
                            }
                        }
                        let corpo = &dados[a as usize..=b as usize];
                        let faz = o_que_faz(&url, a);
                        let total = if matches!(faz, Faz::OutroFicheiro) { dados.len() + 1 } else { dados.len() };
                        match faz {
                            Faz::Cai => return,
                            Faz::Estado(e) => {
                                let _ = write!(s, "HTTP/1.1 {e} X\r\nContent-Length: 0\r\n\r\n");
                                continue;
                            }
                            _ => {
                                let _ = write!(s, "HTTP/1.1 206 P\r\nContent-Length: {}\r\nContent-Range: bytes {a}-{b}/{total}\r\n\r\n", corpo.len());
                            }
                        }
                        if matches!(faz, Faz::CortaAMeio) {
                            let _ = s.write_all(&corpo[..corpo.len() / 2]);
                            return;
                        }
                        if s.write_all(corpo).is_err() {
                            return;
                        }
                    }
                });
            }
        });
        format!("http://127.0.0.1:{porta}")
    }
    fn musica(n: usize) -> Vec<u8> {
        (0..n).map(|i| (i % 251) as u8).collect()
    }
    fn fonte_em(url: &str, tamanho: usize) -> Fonte {
        // `do_podcast`: sem cópia para a cache de quem corre os testes. Onde o 4xx conta, muda-se.
        Fonte { url: url.into(), tamanho: tamanho as u64, mime: "audio/webm".into(), expirada: false, a_espera_ate: None, do_podcast: true }
    }
    fn ler_tudo(mut l: DoGooglevideo) -> Vec<u8> {
        let mut v = Vec::new();
        l.read_to_end(&mut v).expect("nunca dá erro: acaba curta");
        v
    }

    /// 14/12: um único pedido falhado parava a música para sempre.
    #[test]
    fn um_bocado_que_falha_volta_a_pedir_se_no_mesmo_byte() {
        for falha in [Faz::Cai, Faz::CortaAMeio, Faz::Estado(503)] {
            let dados = musica(2_600_000);
            let vezes = AtomicU64::new(0);
            let base = googlevideo(dados.clone(), move |_, a| {
                // O 2.º bocado falha duas vezes; os outros vêm bem.
                if (PRIMEIRO_BOCADO..1_000_000).contains(&a) && vezes.fetch_add(1, Ordering::SeqCst) < 2 { falha } else { Faz::Serve }
            });
            let fonte = fonte_em(&format!("{base}/v"), dados.len());
            let lidos = ler_tudo(DoGooglevideo::novo("falhaMeioAb", fonte, 0, dados.len() as u64 - 1));
            assert!(lidos == dados, "os mesmos bytes, sem buracos nem repetidos ({} de {})", lidos.len(), dados.len());
        }
    }

    #[test]
    fn um_url_recusado_espera_pelo_novo_e_continua() {
        let dados = musica(2_600_000);
        let base = googlevideo(dados.clone(), |url, a| if url == "/velho" && a > 1 { Faz::Estado(403) } else { Faz::Serve });
        let id = "recusadaAbc";
        let fonte = Fonte { do_podcast: false, ..fonte_em(&format!("{base}/velho"), dados.len()) };
        registar_fonte(id, fonte.clone());
        // A página, avisada, regista outro URL um pouco depois.
        let novo = Fonte { url: format!("{base}/novo"), ..fonte.clone() };
        let pagina = std::thread::spawn(move || {
            while !FONTES.lock().unwrap().get(id).unwrap().expirada {
                std::thread::sleep(Duration::from_millis(10));
            }
            // Um salto a meio da espera não leva um 403: fica também à espera do URL novo.
            let salto = std::thread::spawn(move || fonte_para_servir(id).map(|f| f.url));
            std::thread::sleep(Duration::from_millis(150));
            registar_fonte(id, novo.clone());
            assert_eq!(salto.join().unwrap(), Ok(novo.url));
        });
        // A partir do byte 1: sem cópia para a cache.
        let lidos = ler_tudo(DoGooglevideo::novo(id, fonte, 1, dados.len() as u64 - 1));
        pagina.join().unwrap();
        assert!(lidos == dados[1..], "continua no mesmo byte com o URL novo ({} de {})", lidos.len(), dados.len() - 1);
    }

    #[test]
    fn um_url_novo_de_outro_ficheiro_nao_se_cola() {
        let dados = musica(1_500_000);
        let base = googlevideo(dados.clone(), |url, _| if url == "/velho" { Faz::Estado(403) } else { Faz::OutroFicheiro });
        let id = "outroFichAb";
        let fonte = Fonte { do_podcast: false, ..fonte_em(&format!("{base}/novo"), dados.len()) };
        registar_fonte(id, fonte.clone());
        let velho = Fonte { url: format!("{base}/velho"), ..fonte };
        assert!(ler_tudo(DoGooglevideo::novo(id, velho, 1, dados.len() as u64 - 1)).is_empty());
        assert_eq!(fonte_para_servir(id).err(), Some(403), "e a página fica a saber");
    }

    /// O que o `<audio>` vê quando não há nada a fazer: a resposta ACABA (curta), e o
    /// pedido seguinte leva 403. Antes ficava aberta e muda, sem erro nenhum.
    #[test]
    fn desistir_fecha_a_resposta_e_o_pedido_seguinte_leva_403() {
        let dados = musica(900_000);
        let base = googlevideo(dados.clone(), |_, a| if a > 0 { Faz::Estado(404) } else { Faz::Serve });
        let id = "desisteAbcd";
        registar_fonte(id, fonte_em(&format!("{base}/ep.mp3"), dados.len()));
        let servidor = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let porta = servidor.server_addr().to_ip().unwrap().port();
        std::thread::spawn(move || {
            for pedido in servidor.incoming_requests() {
                let range = pedido.headers().iter().find(|h| h.field.equiv("Range")).map(|h| h.value.as_str().to_string());
                let resposta = responder(pedido.url(), range.as_deref());
                let _ = pedido.respond(resposta);
            }
        });
        let cliente = reqwest::blocking::Client::builder().timeout(Duration::from_secs(5)).build().unwrap();
        let pedir = |range: &str| cliente.get(format!("http://127.0.0.1:{porta}/audio/{id}")).header("Range", range).send().unwrap();
        let r = pedir("bytes=0-");
        assert_eq!(r.status().as_u16(), 206);
        assert_eq!(r.headers()["content-range"], format!("bytes 0-{}/{}", dados.len() - 1, dados.len()).as_str());
        assert_eq!(r.headers().get("content-length"), None, "não promete bytes que podem não vir");
        assert_eq!(r.bytes().expect("a resposta acaba").len() as u64, PRIMEIRO_BOCADO);
        assert_eq!(pedir(&format!("bytes={PRIMEIRO_BOCADO}-")).status().as_u16(), 403);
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
