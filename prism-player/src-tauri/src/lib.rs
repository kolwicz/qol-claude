use serde::Serialize;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use walkdir::WalkDir;

const AUDIO_EXTS: &[&str] = &["mp3", "flac", "wav", "m4a", "aac", "ogg", "opus"];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ScannedFile {
    path: String,
    size: u64,
    modified: u64,
    /// A sibling `.lrc` file with the same base name, if one exists.
    lrc_path: Option<String>,
}

fn find_lrc(path: &Path) -> Option<String> {
    let lrc: PathBuf = path.with_extension("lrc");
    if lrc.is_file() {
        return Some(lrc.to_string_lossy().into_owned());
    }
    let upper = path.with_extension("LRC");
    if upper.is_file() {
        return Some(upper.to_string_lossy().into_owned());
    }
    None
}

/// Recursively scan a folder for supported audio files.
#[tauri::command]
async fn scan_folder(path: String) -> Result<Vec<ScannedFile>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut out = Vec::new();
        for entry in WalkDir::new(&path).follow_links(true).into_iter().filter_map(Result::ok) {
            if !entry.file_type().is_file() {
                continue;
            }
            let p = entry.path();
            let ext = p
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.to_ascii_lowercase())
                .unwrap_or_default();
            if !AUDIO_EXTS.contains(&ext.as_str()) {
                continue;
            }
            let meta = entry.metadata().ok();
            let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
            let modified = meta
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            out.push(ScannedFile {
                path: p.to_string_lossy().into_owned(),
                size,
                modified,
                lrc_path: find_lrc(p),
            });
        }
        out
    })
    .await
    .map_err(|e| e.to_string())
}

/// Read a small text file (used for .lrc lyrics).
#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    // Strip UTF-8 BOM and decode lossily so odd encodings never crash.
    let bytes = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(&bytes);
    Ok(String::from_utf8_lossy(bytes).into_owned())
}

#[tauri::command]
fn path_exists(path: String) -> bool {
    Path::new(&path).exists()
}

/// Look up lyrics on LRCLIB (free, open lyrics database). Returns the raw JSON body
/// of the best match, or null when nothing was found.
#[tauri::command]
async fn fetch_lyrics(
    artist: String,
    title: String,
    album: String,
    duration: f64,
) -> Result<Option<serde_json::Value>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let agent = ureq::AgentBuilder::new()
            .timeout(std::time::Duration::from_secs(8))
            .user_agent("Prism Music Player/1.0")
            .build();

        // 1) exact match endpoint
        let url = format!(
            "https://lrclib.net/api/get?artist_name={}&track_name={}&album_name={}&duration={}",
            urlencoding::encode(&artist),
            urlencoding::encode(&title),
            urlencoding::encode(&album),
            duration.round() as i64
        );
        if let Ok(resp) = agent.get(&url).call() {
            if let Ok(v) = resp.into_json::<serde_json::Value>() {
                return Ok(Some(v));
            }
        }

        // 2) fuzzy search fallback
        let url = format!(
            "https://lrclib.net/api/search?artist_name={}&track_name={}",
            urlencoding::encode(&artist),
            urlencoding::encode(&title)
        );
        match agent.get(&url).call() {
            Ok(resp) => {
                let v: serde_json::Value = resp.into_json().map_err(|e| e.to_string())?;
                if let Some(arr) = v.as_array() {
                    // Prefer synced results whose duration is close.
                    let mut best: Option<&serde_json::Value> = None;
                    let mut best_score = f64::MAX;
                    for item in arr {
                        let d = item.get("duration").and_then(|d| d.as_f64()).unwrap_or(0.0);
                        let synced = item.get("syncedLyrics").map(|s| !s.is_null()).unwrap_or(false);
                        let score = (d - duration).abs() + if synced { 0.0 } else { 30.0 };
                        if score < best_score {
                            best_score = score;
                            best = Some(item);
                        }
                    }
                    return Ok(best.cloned());
                }
                Ok(None)
            }
            Err(ureq::Error::Status(404, _)) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            scan_folder,
            read_text_file,
            path_exists,
            fetch_lyrics
        ])
        .run(tauri::generate_context!())
        .expect("error while running Prism");
}
