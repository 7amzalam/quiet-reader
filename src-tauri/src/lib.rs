//! Quiet Reader — واجهة Tauri v2
//! ================================
//! أوامر JS المتاحة من الواجهة (ui/index.html):
//!   open_dialog / read_paths / save_dialog / pick_folder / write_file /
//!   write_bytes / read_file_base64 / get_recents / note_open /
//!   get_state / save_state / data_get / data_set / set_title
//! + بروتوكول `quietfile://` لبثّ ملفات PDF إلى العارض بكفاءة.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use base64::Engine as _;
use serde::Serialize;
use tauri::Manager;

const RECENTS_MAX: usize = 30;
const TEXT_MD_EXT: [&str; 5] = ["md", "markdown", "mdx", "mkd", "mdown"];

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
    let tmp = path.with_extension("json.tmp");
    if let Ok(raw) = serde_json::to_string(value) {
        if let Ok(mut f) = fs::File::create(&tmp) {
            if f.write_all(raw.as_bytes()).is_ok() {
                drop(f);
                return fs::rename(&tmp, path).is_ok();
            }
        }
    }
    false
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
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
fn write_file(path: String, content: String) -> bool {
    let p = PathBuf::from(&path);
    if ensure_parent(&p).is_err() {
        return false;
    }
    fs::write(&p, content.as_bytes()).is_ok()
}

#[tauri::command]
fn write_bytes(path: String, base64_data: String) -> bool {
    let p = PathBuf::from(&path);
    if ensure_parent(&p).is_err() {
        return false;
    }
    match base64::engine::general_purpose::STANDARD.decode(base64_data.trim()) {
        Ok(bytes) => fs::write(&p, bytes).is_ok(),
        Err(_) => false,
    }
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
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(ConfigDirs(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![
            open_dialog,
            read_paths,
            save_dialog,
            pick_folder,
            write_file,
            write_bytes,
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
            delete_path
        ])
        .register_uri_scheme_protocol("quietfile", quietfile_handler)
        .run(tauri::generate_context!())
        .expect("خطأ أثناء تشغيل تطبيق Quiet Reader");
}
