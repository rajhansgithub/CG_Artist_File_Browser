// Whether the mpv video engine can run: the full video viewer plays through libmpv when both DLLs sit in the
// `lib` folder next to the exe (the installer puts them there; `npm run mpv:setup` fetches them for builds).
// The portable exe has no `lib` folder, so it answers "not available" and the viewer keeps the built-in <video>.
// mpv itself is driven by tauri-plugin-libmpv; see docs/MPV.md for licences and how the video is drawn.
use serde::Serialize;
use std::path::PathBuf;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MpvStatus {
    pub available: bool,
    pub missing: Vec<String>,
}

#[cfg(target_os = "windows")]
const NEEDED: [&str; 2] = ["libmpv-wrapper.dll", "libmpv-2.dll"];

// The folders the plugin looks in for the wrapper: the exe's folder and its `lib` subfolder.
fn search_dirs() -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            dirs.push(dir.join("lib"));
            dirs.push(dir.to_path_buf());
        }
    }
    dirs
}

#[tauri::command]
pub fn mpv_status() -> MpvStatus {
    #[cfg(target_os = "windows")]
    {
        let dirs = search_dirs();
        let missing: Vec<String> = NEEDED
            .iter()
            .filter(|name| !dirs.iter().any(|d| d.join(name).is_file()))
            .map(|name| name.to_string())
            .collect();
        MpvStatus { available: missing.is_empty(), missing }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = search_dirs();
        // Embedding into the window only works on Windows for now (the plugin's Linux mode cannot embed)
        MpvStatus { available: false, missing: vec!["windows-only".to_string()] }
    }
}
