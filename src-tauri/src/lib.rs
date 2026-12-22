//! Quiet Reader — واجهة Tauri v2
//! ================================
//! أوامر JS المتاحة من الواجهة (ui/index.html):
//!   open_dialog / read_paths / save_dialog / pick_folder / write_file /
//!   write_bytes / read_file_base64 / get_recents / note_open /
//!   get_state / save_state / data_get / data_set / set_title /
//!   list_dir / create_dir / rename_path / delete_path / delete_tree /
//!   last_error / take_launch_files / take_external_files
//! + بروتوكول `quietfile://` لبثّ ملفات PDF إلى العارض بكفاءة.
//!
//! الكتابة الذرية: write_file/write_bytes يكتبان في ملف مؤقت بنفس المجلد
//! ثم fsync ثم استبدال ذري (fs::rename يستبدل الموجود على POSIX وWindows
//! عبر MoveFileEx مع MOVEFILE_REPLACE_EXISTING، ومع احتياط إزالة الهدف
//! عند رفض الاستبدال) — فشل في أي مرحلة يترك الملف الأصلي سليمًا، وسبب
//! الفشل يُقرأ عبر last_error.
//!
//! فتح ملفات النظام: مسارات argv عند الإقلاع تُجمَّع وتمرَّر عبر
//! take_launch_files؛ والنسخة الثانية (نقرة مدير ملفات والبرنامج يعمل)
//! تسلّم مساراتها عبر مقبس محلي (127.0.0.1:51745) للنسخة الأولى التي
//! تضعها في طابور يقرؤه take_external_files من الواجهة.

use std::fs;
use std::io::Write;
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use base64::Engine as _;
use serde::Serialize;
use tauri::Manager;

const RECENTS_MAX: usize = 30;
const TEXT_MD_EXT: [&str; 5] = ["md", "markdown", "mdx", "mkd", "mdown"];
/// منفذ التسليم بين النسخ — نفسه المستخدم في غلاف pywebview (app.py)
const HANDOFF_PORT: u16 = 51745;

/* ------------------------------------------------------------------ */
/* آخر خطأ كتابة + الملفات الواردة من نظام التشغيل                      */
/* ------------------------------------------------------------------ */
static LAST_WRITE_ERROR: Mutex<Option<String>> = Mutex::new(None);
static LAUNCH_FILES: Mutex<Vec<String>> = Mutex::new(Vec::new());
static EXTERNAL_FILES: Mutex<Vec<String>> = Mutex::new(Vec::new());

fn is_allowed_open_ext(ext: &str) -> bool {
    TEXT_MD_EXT.contains(&ext)
        || matches!(
            ext,
            "txt" | "text"
                | "log"
                | "csv"
                | "tsv"
                | "json"
                | "xml"
                | "yaml"
                | "yml"
                | "ini"
                | "cfg"
                | "conf"
                | "rst"
                | "adoc"
                | "tex"
                | "py"
                | "js"
                | "ts"
                | "css"
                | "html"
                | "htm"
                | "srt"
                | "vtt"
                | "lrc"
                | "pdf"
        )
}

/// سبب فشل الكتابة بلغة واضحة — تُقرأ من الواجهة عبر last_error
fn friendly_io_error(e: &std::io::Error) -> String {
    match e.kind() {
        std::io::ErrorKind::PermissionDenied => "صلاحية الكتابة مرفوضة (Permission denied)".into(),
        std::io::ErrorKind::StorageFull => "لا توجد مساحة كافية على القرص (No space left)".into(),
        std::io::ErrorKind::NotFound => "المسار غير موجود (No such file or directory)".into(),
        std::io::ErrorKind::AlreadyExists => "المسار مشغول بعنصر آخر (File exists)".into(),
        std::io::ErrorKind::InvalidInput | std::io::ErrorKind::InvalidData => {
            "مسار أو بيانات غير صالحة (Invalid argument)".into()
        }
        _ => e.to_string(),
    }
}

fn set_last_error(msg: &str) {
    *LAST_WRITE_ERROR.lock().unwrap() = Some(msg.to_string());
}

/* ------------------------------------------------------------------ */
/* إدارة المسارات (مجلد الإعدادات لكل مستخدم)                          */
/* ------------------------------------------------------------------ */
struct ConfigDirs(Mutex<Option<PathBuf>>);

impl ConfigDirs {
    fn get(&self, app: &tauri::AppHandle) -> PathBuf {
        let mut guard = self.0.lock().unwrap();
        if let Some(p) = guard.as_ref() {
            return p.clone();
        }
        let dir = app
            .path()
            .app_config_dir()
            .unwrap_or_else(|_| std::env::temp_dir().join("quiet-reader"));
        let _ = fs::create_dir_all(&dir);
        *guard = Some(dir.clone());
        dir
    }
}

fn state_file(app: &tauri::AppHandle, dirs: &ConfigDirs) -> PathBuf {
    dirs.get(app).join("state.json")
}

fn recents_file(app: &tauri::AppHandle, dirs: &ConfigDirs) -> PathBuf {
    dirs.get(app).join("recents.json")
}

fn sanitize_key(key: &str) -> String {
    let cleaned: String = key
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.' { c } else { '_' })
        .take(120)
        .collect();
    if cleaned.is_empty() { "key".into() } else { cleaned }
}

fn data_file(app: &tauri::AppHandle, dirs: &ConfigDirs, key: &str) -> PathBuf {
    let base = dirs.get(app);
    let data_dir = base.join("data");
    let _ = fs::create_dir_all(&data_dir);
    data_dir.join(sanitize_key(key) + ".json")
}

/* ------------------------------------------------------------------ */
/* JSON helpers                                                        */
/* ------------------------------------------------------------------ */
fn load_json_map(path: &Path) -> serde_json::Map<String, serde_json::Value> {
    match fs::read_to_string(path) {
        Ok(raw) => match serde_json::from_str::<serde_json::Value>(&raw) {
            Ok(serde_json::Value::Object(map)) => map,
            _ => serde_json::Map::new(),
        },
        Err(_) => serde_json::Map::new(),
    }
}

fn save_json(path: &Path, value: &serde_json::Value) -> bool {
    match serde_json::to_string(value) {
        Ok(raw) => atomic_write(path, raw.as_bytes()).is_ok(),
        Err(_) => false,
    }
}

/* ------------------------------------------------------------------ */
/* فحص ثنائي + فك الترميزات (مطابق لمنطق app.py)                       */
/* ------------------------------------------------------------------ */
fn looks_binary(b: &[u8]) -> bool {
    let n = b.len().min(8000);
    if n == 0 {
        return false;
    }
    let mut ctrl = 0usize;
    for &x in &b[..n] {
        if x == 0 {
            return true;
        }
        if x < 7 || (13 < x && x < 27) {
            ctrl += 1;
        }
    }
    (ctrl as f32 / n as f32) > 0.06
}

fn decode_bytes(b: &[u8]) -> Option<(String, &'static str)> {
    if b.is_empty() {
        return Some((String::new(), "utf-8"));
    }
    if b.starts_with(&[0xEF, 0xBB, 0xBF]) {
        let (cow, _, _) = encoding_rs::UTF_8.decode(&b[3..]);
        return Some((cow.into_owned(), "utf-8"));
    }
    if b.starts_with(&[0xFF, 0xFE]) {
        // BOM: UTF-16LE — ترميز الرمزين منفصلان في encoding_rs (لا يوجد UTF_16 عام)
        let (cow, _, _) = encoding_rs::UTF_16LE.decode(b);
        return Some((cow.into_owned(), "utf-16"));
    }
    if b.starts_with(&[0xFE, 0xFF]) {
        // BOM: UTF-16BE
        let (cow, _, _) = encoding_rs::UTF_16BE.decode(b);
        return Some((cow.into_owned(), "utf-16"));
    }
    if looks_binary(b) {
        return None;
    }
    if let Ok(s) = std::str::from_utf8(b) {
        return Some((s.to_string(), "utf-8"));
    }
    // ترميزات قديمة: عربي Windows-1256 أو أوروبي Windows-1252
    let n = b.len().min(4096);
    let high = b[..n].iter().filter(|&&x| (0xC0..=0xFF).contains(&x)).count();
    let enc: &'static encoding_rs::Encoding =
        if (high as f32 / n as f32) > 0.12 { encoding_rs::WINDOWS_1256 } else { encoding_rs::WINDOWS_1252 };
    let (cow, _, _) = enc.decode(b);
    Some((cow.into_owned(), "utf-8-legacy"))
}

/* ------------------------------------------------------------------ */
/* سجلات الملفات المعادة إلى JS                                        */
/* ------------------------------------------------------------------ */
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct FileRec {
    ok: bool,
    path: String,
    name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    text: Option<String>,
    md: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    size: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    encoding: Option<String>,
    is_pdf: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

impl FileRec {
    fn err(path: &str, msg: &str) -> Self {
        FileRec {
            ok: false,
            path: path.into(),
            name: Path::new(path)
                .file_name()
                .map(|s| s.to_string_lossy().into_owned())
                .unwrap_or_default(),
            text: None,
            md: false,
            size: None,
            encoding: None,
            is_pdf: false,
            error: Some(msg.into()),
        }
    }
}

fn read_record(path: &str) -> FileRec {
    let path_buf = PathBuf::from(path);
    let abs = fs::canonicalize(&path_buf).unwrap_or(path_buf.clone());
    let path_str = abs.to_string_lossy().into_owned();
    let name = abs
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    let ext = abs
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();

    if ext == "pdf" {
        let size = fs::metadata(&abs).map(|m| m.len()).ok();
        return FileRec {
            ok: false,
            path: path_str,
            name,
            text: None,
            md: false,
            size,
            encoding: None,
            is_pdf: true,
            error: None,
        };
    }

    match fs::read(&abs) {
        Ok(bytes) => match decode_bytes(&bytes) {
            None => FileRec::err(&path_str, "ملف ثنائي غير قابل للقراءة كنص"),
            Some((text, enc)) => FileRec {
                ok: true,
                path: path_str,
                name,
                text: Some(text),
                md: TEXT_MD_EXT.contains(&ext.as_str()),
                size: Some(bytes.len() as u64),
                encoding: Some(enc.into()),
                is_pdf: false,
                error: None,
            },
        },
        Err(e) => FileRec::err(&path_str, &format!("تعذّر قراءة الملف: {e}")),
    }
}

fn path_vec_to_strings(items: &[tauri_plugin_dialog::FilePath]) -> Vec<String> {
    items
        .iter()
        .filter_map(|fp| fp.clone().into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

/* ------------------------------------------------------------------ */
/* الأوامر                                                             */
/* ملاحظة حرجة: أوامر الحوار يجب أن تكون async — الأوامر المتزامنة     */
/* تُنفَّذ على الخيط الرئيسي، و blocking_* في tauri-plugin-dialog        */
/* تصدر panic من الخيط الرئيسي → الخروج المفاجئ من التطبيق.            */
/* ------------------------------------------------------------------ */
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
async fn open_dialog(app: tauri::AppHandle, mode: Option<String>) -> Vec<FileRec> {
    let _mode = mode.unwrap_or_else(|| "any".into());
    let exts: Vec<&str> = TEXT_MD_EXT.iter().copied()
        .chain([
            "txt", "text", "log", "csv", "tsv", "json", "xml", "yaml", "yml",
            "ini", "cfg", "conf", "rst", "adoc", "tex", "py", "js", "ts",
            "css", "html", "htm", "srt", "vtt", "lrc", "pdf",
        ])
        .collect();

    let picked = app
        .dialog()
        .file()
        .add_filter("Text & PDF files", &exts)
        .add_filter("All files", &["*"])
        .blocking_pick_files();

    match picked {
        Some(items) => path_vec_to_strings(&items)
            .iter()
            .map(|p| read_record(p))
            .collect(),
        None => Vec::new(),
    }
}

#[tauri::command]
fn read_paths(paths: Vec<String>) -> Vec<FileRec> {
    paths.iter().map(|p| read_record(p)).collect()
}

#[tauri::command]
async fn save_dialog(
    app: tauri::AppHandle,
    suggested_name: Option<String>,
    ext: Option<String>,
) -> Option<String> {
    let ext_l = ext.unwrap_or_else(|| ".md".into()).to_lowercase();
    let name = suggested_name.unwrap_or_else(|| format!("untitled{}", ext_l));

    let mut dialog = app.dialog().file().set_file_name(&name);
    dialog = match ext_l.as_str() {
        ".pdf" => dialog.add_filter("PDF", &["pdf"]),
        ".txt" => dialog.add_filter("Text", &["txt"]),
        _ => dialog
            .add_filter("Markdown", &["md", "markdown"])
            .add_filter("Text", &["txt"]),
    };
    dialog.blocking_save_file().and_then(|fp| fp.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command]
async fn pick_folder(app: tauri::AppHandle) -> Option<String> {
    app.dialog()
        .file()
        .blocking_pick_folder()
        .and_then(|fp| fp.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
}

fn ensure_parent(path: &Path) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            fs::create_dir_all(parent).map_err(|e| friendly_io_error(&e))?;
        }
    }
    Ok(())
}

/// الكتابة الذرية الموحّدة (نص أو ثنائي): ملف مؤقت بنفس المجلد ← كتابة كاملة
/// ومسح للمخزن ← استبدال ذري. أي فشل يترك الملف الأصلي سليمًا ولا يترك مؤقتًا.
fn atomic_write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    ensure_parent(path)?;
    let parent_dir = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."));
    let file_name = path
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "file".into());
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let tmp = parent_dir.join(format!(
        ".{}.qr-{}-{}.tmp",
        file_name,
        std::process::id(),
        nanos
    ));

    let result = (|| -> std::io::Result<()> {
        let mut f = fs::OpenOptions::new().create_new(true).write(true).open(&tmp)?;
        #[cfg(unix)]
        if let Ok(meta) = fs::metadata(path) {
            f.set_permissions(meta.permissions())?;
        }
        f.write_all(bytes)?;
        f.sync_all()?;
        drop(f);
        // Never unlink the original if replacement fails.
        fs::rename(&tmp, path)?;
        #[cfg(unix)]
        {
            /* تثبيت الاستبدال نفسه في المجلد (POSIX) — أفضل جهد */
            if let Ok(df) = fs::File::open(&parent_dir) {
                let _ = df.sync_all();
            }
        }
        Ok(())
    })();

    match result {
        Ok(()) => Ok(()),
        Err(e) => {
            let _ = fs::remove_file(&tmp);
            Err(friendly_io_error(&e))
        }
    }
}

#[tauri::command]
fn write_checked(path: String, content: String, expected: Option<String>) -> bool {
    let target = Path::new(&path);
    if let Some(old) = expected {
        let bytes = match fs::read(target) {
            Ok(b) => b,
            Err(e) => { set_last_error(&friendly_io_error(&e)); return false; }
        };
        if target.is_symlink() || decode_bytes(&bytes).map(|p| p.0) != Some(old) {
            set_last_error("QR_CONFLICT");
            return false;
        }
        let mut data = Vec::new();
        if bytes.starts_with(&[0xFF,0xFE]) || bytes.starts_with(&[0xFE,0xFF]) {
            data.extend_from_slice(&bytes[..2]);
            for unit in content.encode_utf16() {
                data.extend(if bytes[0] == 0xFF { unit.to_le_bytes() } else { unit.to_be_bytes() });
            }
        } else {
            if bytes.starts_with(&[0xEF,0xBB,0xBF]) { data.extend_from_slice(&bytes[..3]); }
            if std::str::from_utf8(&bytes).is_err() { set_last_error("QR_ENCODING"); return false; }
            data.extend_from_slice(content.as_bytes());
        }
        match atomic_write(target, &data) {
            Ok(()) => true,
            Err(e) => { set_last_error(&e); false }
        }
    } else {
        // Only used to create an empty document. Never truncate a name collision.
        match fs::OpenOptions::new().write(true).create_new(true).open(target) {
            Ok(_) => true,
            Err(e) => { set_last_error(&friendly_io_error(&e)); false }
        }
    }
}

#[tauri::command]
fn write_file(path: String, content: String) -> bool {
    let p = PathBuf::from(&path);
    match atomic_write(&p, content.as_bytes()) {
        Ok(()) => true,
        Err(m) => {
            set_last_error(&m);
            false
        }
    }
}

#[tauri::command]
fn write_bytes(path: String, base64_data: String) -> bool {
    let p = PathBuf::from(&path);
    match base64::engine::general_purpose::STANDARD.decode(base64_data.trim()) {
        Ok(bytes) => match atomic_write(&p, &bytes) {
            Ok(()) => true,
            Err(m) => {
                set_last_error(&m);
                false
            }
        },
        Err(_) => {
            set_last_error("بيانات base64 غير صالحة (Invalid base64 data)");
            false
        }
    }
}

#[tauri::command]
fn last_error() -> Option<String> {
    LAST_WRITE_ERROR.lock().unwrap().take()
}

/* ------------------------------------------------------------------ */
/* ملفات نظام التشغيل: الإقلاع (argv) + التسليم من نسخة ثانية           */
/* ------------------------------------------------------------------ */
fn collect_launch_files() -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for arg in std::env::args().skip(1) {
        if arg.starts_with('-') {
            continue;
        }
        let p = PathBuf::from(&arg);
        if !p.is_file() {
            continue;
        }
        let ext_ok = p
            .extension()
            .map(|e| is_allowed_open_ext(&e.to_string_lossy().to_lowercase()))
            .unwrap_or(false);
        if !ext_ok {
            continue;
        }
        let abs = fs::canonicalize(&p).unwrap_or(p);
        let s = abs.to_string_lossy().into_owned();
        if !out.contains(&s) {
            out.push(s);
        }
    }
    out
}

/// نسخة ثانية: أرسل مساراتها للنسخة العاملة موجدًا عبر المقبس المحلي
fn try_handoff_send(paths: &[String]) -> bool {
    use std::io::Read;
    use std::net::SocketAddr;
    let payload = match serde_json::to_string(paths) {
        Ok(s) => s,
        Err(_) => return false,
    };
    let addr = SocketAddr::from(([127, 0, 0, 1], HANDOFF_PORT));
    let mut stream =
        match TcpStream::connect_timeout(&addr, std::time::Duration::from_millis(900)) {
            Ok(s) => s,
            Err(_) => return false,
        };
    let _ = stream.set_read_timeout(Some(std::time::Duration::from_millis(500)));
    if stream.write_all(payload.as_bytes()).is_err() {
        return false;
    }
    let _ = stream.shutdown(std::net::Shutdown::Write);
    let mut sink = [0u8; 64];
    let _ = stream.read(&mut sink);
    true
}

/// النسخة الأولى: استقبل مسارات النسخ الثانية وورّدها إلى طابور الفتح الخارجي
fn spawn_handoff_listener() {
    std::thread::spawn(move || {
        let listener = match TcpListener::bind(("127.0.0.1", HANDOFF_PORT)) {
            Ok(l) => l,
            Err(_) => return, /* المنفذ لبرنامج آخر — تشغيل مستقل بلا تسليم */
        };
        for stream in listener.incoming().flatten() {
            let mut stream = stream;
            let _ = stream.set_read_timeout(Some(std::time::Duration::from_millis(1500)));
            let mut buf: Vec<u8> = Vec::new();
            let mut chunk = [0u8; 4096];
            loop {
                match std::io::Read::read(&mut stream, &mut chunk) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        buf.extend_from_slice(&chunk[..n]);
                        if buf.len() > 65536 {
                            break;
                        }
                    }
                }
            }
            if let Ok(paths) = serde_json::from_slice::<Vec<String>>(&buf) {
                let mut q = EXTERNAL_FILES.lock().unwrap();
                for p in paths {
                    let pb = PathBuf::from(&p);
                    let ext_ok = pb
                        .extension()
                        .map(|e| is_allowed_open_ext(&e.to_string_lossy().to_lowercase()))
                        .unwrap_or(false);
                    if pb.is_file() && ext_ok && !q.contains(&p) {
                        q.push(p);
                    }
                }
            }
        }
    });
}

#[tauri::command]
fn take_launch_files() -> Vec<String> {
    std::mem::take(&mut *LAUNCH_FILES.lock().unwrap())
}

#[tauri::command]
fn take_external_files() -> Vec<String> {
    std::mem::take(&mut *EXTERNAL_FILES.lock().unwrap())
}

#[tauri::command]
fn read_file_base64(path: String) -> Option<String> {
    fs::read(&path)
        .ok()
        .map(|b| base64::engine::general_purpose::STANDARD.encode(b))
}

#[tauri::command]
fn get_recents(app: tauri::AppHandle, dirs: tauri::State<ConfigDirs>) -> Vec<serde_json::Value> {
    let map = load_json_map(&recents_file(&app, &dirs));
    match map.get("items") {
        Some(serde_json::Value::Array(items)) => items.clone(),
        _ => Vec::new(),
    }
}

#[tauri::command]
fn note_open(app: tauri::AppHandle, dirs: tauri::State<ConfigDirs>, path: String) -> bool {
    let file = recents_file(&app, &dirs);
    let mut map = load_json_map(&file);
    let abs = fs::canonicalize(&path)
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or(path.clone());
    let name = Path::new(&abs)
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();

    let mut items: Vec<serde_json::Value> = match map.get("items") {
        Some(serde_json::Value::Array(a)) => a
            .iter()
            .filter(|it| it.get("path").and_then(|p| p.as_str()) != Some(abs.as_str()))
            .cloned()
            .collect(),
        _ => Vec::new(),
    };
    items.insert(
        0,
        serde_json::json!({ "path": abs, "name": name }),
    );
    items.truncate(RECENTS_MAX);
    map.insert("items".into(), serde_json::Value::Array(items));
    save_json(&file, &serde_json::Value::Object(map))
}

#[tauri::command]
fn get_state(app: tauri::AppHandle, dirs: tauri::State<ConfigDirs>) -> String {
    let map = load_json_map(&state_file(&app, &dirs));
    map.get("raw")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string()
}

#[tauri::command]
fn save_state(app: tauri::AppHandle, dirs: tauri::State<ConfigDirs>, raw: String) -> bool {
    let value = serde_json::json!({ "raw": raw });
    save_json(&state_file(&app, &dirs), &value)
}

#[tauri::command]
fn data_get(app: tauri::AppHandle, dirs: tauri::State<ConfigDirs>, key: String) -> Option<String> {
    let map = load_json_map(&data_file(&app, &dirs, &key));
    map.get("value").and_then(|v| v.as_str()).map(|s| s.to_string())
}

#[tauri::command]
fn data_set(app: tauri::AppHandle, dirs: tauri::State<ConfigDirs>, key: String, value: String) -> bool {
    let value = serde_json::json!({ "value": value });
    save_json(&data_file(&app, &dirs, &key), &value)
}

#[tauri::command]
fn set_title(window: tauri::WebviewWindow, title: String) -> bool {
    let clean = title.trim();
    let full = if clean.is_empty() {
        "Quiet Reader".to_string()
    } else {
        format!("{clean} — Quiet")
    };
    window.set_title(&full).is_ok()
}

/* ------------------------------------------------------------------ */
/* إدارة المجلدات (قسم "مجلدي" في القائمة الجانبية)                     */
/* ------------------------------------------------------------------ */
#[derive(Serialize)]
struct DirEntryRec {
    name: String,
    #[serde(rename = "isDir")]
    is_dir: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    size: Option<u64>,
}

#[tauri::command]
fn list_dir(path: String) -> Vec<DirEntryRec> {
    let mut out: Vec<DirEntryRec> = Vec::new();
    if let Ok(rd) = fs::read_dir(&path) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            let md = e.metadata().ok();
            let is_dir = md.as_ref().map(|m| m.is_dir()).unwrap_or(false);
            let size = if is_dir { None } else { md.as_ref().map(|m| m.len()) };
            out.push(DirEntryRec { name, is_dir, size });
        }
    }
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    out
}

#[tauri::command]
fn create_dir(path: String) -> bool {
    fs::create_dir_all(&path).is_ok()
}

#[tauri::command]
fn rename_path(old_path: String, new_path: String) -> bool {
    if Path::new(&new_path).exists() {
        return false;
    }
    fs::rename(&old_path, &new_path).is_ok()
}

#[tauri::command]
fn delete_path(path: String) -> bool {
    let p = PathBuf::from(&path);
    if p.is_dir() {
        fs::remove_dir(&p).is_ok()
    } else {
        fs::remove_file(&p).is_ok()
    }
}

/// حذف متكرر: مجلد بكل محتوياته أو ملف مفرد — لحذف المجلدات غير الفارغة بوضوح
#[tauri::command]
fn delete_tree(path: String) -> bool {
    let p = PathBuf::from(&path);
    if p.is_dir() {
        fs::remove_dir_all(&p).is_ok()
    } else if p.exists() {
        fs::remove_file(&p).is_ok()
    } else {
        false
    }
}

/* ------------------------------------------------------------------ */
/* بروتوكول quietfile:// لبثّ الملفات المحلية إلى العارض                */
/* ------------------------------------------------------------------ */
fn quietfile_handler(
    _ctx: tauri::UriSchemeContext<'_, tauri::Wry>,
    request: tauri::http::Request<Vec<u8>>,
) -> tauri::http::Response<std::borrow::Cow<'static, [u8]>> {
    use percent_encoding::percent_decode_str;

    let uri = request.uri();
    let raw_path = uri.path().trim_start_matches('/');
    let decoded = percent_decode_str(raw_path).decode_utf8_lossy().into_owned();

    let respond = |status: u16, body: &'static [u8]| {
        tauri::http::Response::builder()
            .status(status)
            .header("Content-Type", "text/plain; charset=utf-8")
            .header("Access-Control-Allow-Origin", "*")
            .body(std::borrow::Cow::Borrowed(body))
            .unwrap()
    };

    if decoded.is_empty() {
        return respond(400, b"missing path");
    }

    let path = PathBuf::from(&decoded);
    match fs::read(&path) {
        Ok(data) => {
            let mime = mime_guess::from_path(&path)
                .first_or_octet_stream()
                .to_string();
            tauri::http::Response::builder()
                .header("Content-Type", mime)
                .header("Access-Control-Allow-Origin", "*")
                .header("Cache-Control", "no-store")
                .body(std::borrow::Cow::Owned(data))
                .unwrap()
        }
        Err(_) => respond(404, b"file not found"),
    }
}

/* ------------------------------------------------------------------ */
/* الإقلاع                                                             */
/* ------------------------------------------------------------------ */
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    /* ملفات النظام عند الإقلاع: إن كانت هناك نسخة عاملة موجدًا سلّمها المسارات
       ثم اخرج — وإلا فنحن الأولى، نخزّنها للواجهة ونمتلك منفذ التسليم */
    let launch = collect_launch_files();
    if !launch.is_empty() && try_handoff_send(&launch) {
        std::process::exit(0);
    }
    *LAUNCH_FILES.lock().unwrap() = launch;

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(ConfigDirs(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![
            open_dialog,
            read_paths,
            save_dialog,
            pick_folder,
            write_checked,
            write_file,
            write_bytes,
            last_error,
            take_launch_files,
            take_external_files,
            read_file_base64,
            get_recents,
            note_open,
            get_state,
            save_state,
            data_get,
            data_set,
            set_title,
            list_dir,
            create_dir,
            rename_path,
            delete_path,
            delete_tree
        ])
        .register_uri_scheme_protocol("quietfile", quietfile_handler)
        .setup(|_app| {
            spawn_handoff_listener();
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("خطأ أثناء تشغيل تطبيق Quiet Reader");
}
