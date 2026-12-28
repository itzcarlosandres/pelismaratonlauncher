mod torrent_engine;

use std::collections::hash_map::DefaultHasher;
use std::fs;
use std::hash::{Hash, Hasher};
use std::io::Read;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, WindowEvent};
use torrent_engine::{ActiveTorrentTransfer, TorrentEngine};

static CLOSE_TO_TRAY: AtomicBool = AtomicBool::new(true);

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[derive(serde::Serialize)]
struct DeviceInfoPayload {
    device_name: String,
    platform: String,
    app_version: String,
}

#[tauri::command]
fn get_device_info() -> DeviceInfoPayload {
    let device_name = std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| "PelisMaraton-PC".to_string());

    DeviceInfoPayload {
        device_name,
        platform: std::env::consts::OS.to_string(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
    }
}

#[tauri::command]
fn set_close_to_tray(enabled: bool) {
    CLOSE_TO_TRAY.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
fn open_external_target(target: String) -> Result<(), String> {
    let trimmed = target.trim();
    if !(trimmed.starts_with("magnet:")
        || trimmed.starts_with("https://")
        || trimmed.starts_with("http://"))
    {
        return Err("Formato de enlace no permitido.".to_string());
    }

    open::that(trimmed).map_err(|e| format!("No se pudo abrir el enlace en el sistema: {e}"))
}

fn cache_notification_image(image_url: &str) -> Option<PathBuf> {
    if !(image_url.starts_with("https://") || image_url.starts_with("http://")) {
        return None;
    }

    let mut hasher = DefaultHasher::new();
    image_url.hash(&mut hasher);
    let file_name = format!("pelismaraton_notif_{}.jpg", hasher.finish());
    let dest = std::env::temp_dir().join(file_name);

    if dest.exists() && fs::metadata(&dest).map(|m| m.len() > 256).unwrap_or(false) {
        return Some(dest);
    }

    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(4))
        .build();

    let resp = agent.get(image_url).call().ok()?;
    if resp.status() >= 400 {
        return None;
    }

    let mut bytes = Vec::new();
    resp.into_reader()
        .take(2 * 1024 * 1024)
        .read_to_end(&mut bytes)
        .ok()?;

    if bytes.len() < 256 {
        return None;
    }

    fs::write(&dest, &bytes).ok()?;
    Some(dest)
}

#[tauri::command]
fn send_windows_notification(
    app: tauri::AppHandle,
    title: String,
    body: String,
    image_url: Option<String>,
) -> Result<(), String> {
    let app_id = app.config().identifier.clone();
    let cached_image = image_url.as_deref().and_then(cache_notification_image);

    #[cfg(target_os = "windows")]
    {
        use tauri_winrt_notification::{Duration as ToastDuration, Toast};

        let mut toast = Toast::new(&app_id)
            .title(&title)
            .text1(&body)
            .duration(ToastDuration::Short);

        if let Some(ref img_path) = cached_image {
            toast = toast.image(img_path, "Carátula");
        }

        if toast.show().is_ok() {
            return Ok(());
        }
    }

    use tauri_plugin_notification::NotificationExt;
    app.notification()
        .builder()
        .title(&title)
        .body(&body)
        .show()
        .map_err(|e| format!("No se pudo mostrar la notificación: {e}"))
}

#[tauri::command]
fn download_and_open_torrent(url: String, filename: String) -> Result<String, String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return Err("URL de torrent no válida.".to_string());
    }

    let safe_name: String = filename
        .replace("..", "_")
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' || c == ' ' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed_name = safe_name.trim().trim_start_matches('.');
    let base_name = if trimmed_name.is_empty() {
        "descarga"
    } else {
        trimmed_name
    };
    let final_name = if base_name.to_lowercase().ends_with(".torrent") {
        base_name.to_string()
    } else {
        format!("{base_name}.torrent")
    };

    let base_dir = std::env::var_os("USERPROFILE")
        .map(|p| PathBuf::from(p).join("Downloads").join("PelisMaraton"))
        .unwrap_or_else(|| std::env::temp_dir().join("PelisMaraton"));

    fs::create_dir_all(&base_dir)
        .map_err(|e| format!("No se pudo crear la carpeta de descargas: {e}"))?;

    let dest = base_dir.join(final_name);

    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(20))
        .build();
    let resp = agent
        .get(trimmed)
        .call()
        .map_err(|e| format!("No se pudo descargar el archivo .torrent: {e}"))?;

    if resp.status() >= 400 {
        return Err(format!("Error HTTP {} al descargar el .torrent.", resp.status()));
    }

    let mut bytes = Vec::new();
    resp.into_reader()
        .take(15 * 1024 * 1024)
        .read_to_end(&mut bytes)
        .map_err(|e| format!("Error leyendo el archivo .torrent: {e}"))?;

    if bytes.first() != Some(&b'd') {
        return Err("El archivo descargado no es un torrent válido.".to_string());
    }

    fs::write(&dest, &bytes)
        .map_err(|e| format!("No se pudo guardar el archivo .torrent: {e}"))?;

    let _ = open::that(&dest);

    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
fn reveal_in_folder(path: String) -> Result<(), String> {
    let p = PathBuf::from(path.trim());
    if !p.exists() {
        return Err("El archivo ya no existe en disco.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(format!("/select,{}", p.to_string_lossy()))
            .spawn()
            .map_err(|e| format!("No se pudo abrir la carpeta: {e}"))?;
        return Ok(());
    }

    #[cfg(not(target_os = "windows"))]
    {
        if let Some(parent) = p.parent() {
            open::that(parent).map_err(|e| format!("No se pudo abrir la carpeta: {e}"))?;
        }
        Ok(())
    }
}

#[tauri::command]
fn get_default_download_dir() -> String {
    TorrentEngine::default_download_dir()
        .to_string_lossy()
        .to_string()
}

#[tauri::command]
async fn start_torrent_download(
    engine: tauri::State<'_, TorrentEngine>,
    source: String,
    title: String,
    output_dir: Option<String>,
    poster_url: Option<String>,
) -> Result<usize, String> {
    engine
        .start_download(source, title, output_dir, poster_url)
        .await
}

#[tauri::command]
async fn list_active_torrents(
    engine: tauri::State<'_, TorrentEngine>,
) -> Result<Vec<ActiveTorrentTransfer>, String> {
    Ok(engine.list_transfers().await)
}

#[tauri::command]
async fn pause_torrent(engine: tauri::State<'_, TorrentEngine>, id: usize) -> Result<(), String> {
    engine.pause(id).await
}

#[tauri::command]
async fn resume_torrent(engine: tauri::State<'_, TorrentEngine>, id: usize) -> Result<(), String> {
    engine.resume(id).await
}

#[tauri::command]
async fn remove_torrent(
    engine: tauri::State<'_, TorrentEngine>,
    id: usize,
    delete_files: bool,
) -> Result<(), String> {
    engine.remove(id, delete_files).await
}

#[tauri::command]
fn open_folder_path(path: String) -> Result<(), String> {
    let p = PathBuf::from(path.trim());
    if !p.is_dir() {
        return Err("La carpeta indicada no existe en disco.".to_string());
    }
    open::that(&p).map_err(|e| format!("No se pudo abrir la carpeta: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(TorrentEngine::new())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let show_item = MenuItem::with_id(app, "show", "Abrir PelisMaratón", true, None::<&str>)?;
            let check_item =
                MenuItem::with_id(app, "check", "Buscar estrenos ahora", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &check_item, &quit_item])?;

            let mut builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("PelisMaratón Launcher")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.unminimize();
                            let _ = win.set_focus();
                        }
                    }
                    "check" => {
                        let _ = app.emit("launcher://check-releases", ());
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.unminimize();
                            let _ = win.set_focus();
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                builder = builder.icon(icon.clone());
            }

            builder.build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if CLOSE_TO_TRAY.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            set_close_to_tray,
            open_external_target,
            send_windows_notification,
            download_and_open_torrent,
            reveal_in_folder,
            get_default_download_dir,
            start_torrent_download,
            list_active_torrents,
            pause_torrent,
            resume_torrent,
            remove_torrent,
            open_folder_path,
            get_device_info
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
