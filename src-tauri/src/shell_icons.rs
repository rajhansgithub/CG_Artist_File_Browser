//! Windows keeps its own cache of program icons, so a desktop or Start menu shortcut can go on showing an old
//! icon after an update has replaced the exe. On the first start of each new version the app asks Windows to
//! refresh that cache once (the same thing `ie4uinit.exe -show` does by hand). A small file in the app data
//! folder remembers which version last did it.

use std::path::Path;

const MARKER: &str = "icon-cache-version.txt";

/// Refresh the shell icon cache when this version has not done it yet. Run off the UI thread.
pub fn refresh_after_update(data_dir: &Path) {
    let current = env!("CARGO_PKG_VERSION");
    let marker = data_dir.join(MARKER);
    if std::fs::read_to_string(&marker).map(|v| v.trim() == current).unwrap_or(false) {
        return;
    }
    refresh();
    let _ = std::fs::create_dir_all(data_dir);
    let _ = std::fs::write(&marker, current);
}

#[cfg(windows)]
fn refresh() {
    use std::ffi::c_void;
    use std::os::windows::process::CommandExt;

    #[link(name = "shell32")]
    unsafe extern "system" {
        fn SHChangeNotify(event_id: i32, flags: u32, item1: *const c_void, item2: *const c_void);
    }
    const SHCNE_ASSOCCHANGED: i32 = 0x0800_0000;
    const SHCNF_IDLIST: u32 = 0;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    // Windows 10 and 11: rebuild this user's icon cache. No window; if it is missing or fails nothing changes.
    let _ = std::process::Command::new("ie4uinit.exe")
        .arg("-show")
        .creation_flags(CREATE_NO_WINDOW)
        .status();
    // Then tell Explorer that icons changed, so open windows and the desktop redraw them
    unsafe { SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, std::ptr::null(), std::ptr::null()) };
}

#[cfg(not(windows))]
fn refresh() {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn marker_is_written_once_per_version() {
        let dir = std::env::temp_dir().join(format!("cgab-icons-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        refresh_after_update(&dir);
        let saved = std::fs::read_to_string(dir.join(MARKER)).unwrap();
        assert_eq!(saved, env!("CARGO_PKG_VERSION"));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
