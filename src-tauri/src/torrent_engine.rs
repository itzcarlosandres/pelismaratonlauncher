use librqbit::{
    AddTorrent, AddTorrentOptions, AddTorrentResponse, Session, SessionOptions, TorrentStatsState,
    api::TorrentIdOrHash,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::io::Read;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::Mutex;

#[derive(Clone, Serialize)]
pub struct ActiveTorrentTransfer {
    pub id: usize,
    pub name: String,
    pub progress_pct: f64,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub download_speed_bps: u64,
    pub upload_speed_bps: u64,
    pub peers: usize,
    pub state: String,
    pub error: Option<String>,
    pub output_path: String,
    pub poster_url: Option<String>,
}

#[derive(Clone, Serialize, Deserialize)]
struct TorrentMeta {
    display_name: String,
    output_path: String,
    poster_url: Option<String>,
}

pub struct TorrentEngine {
    session: Mutex<Option<Arc<Session>>>,
    meta: Mutex<HashMap<usize, TorrentMeta>>,
}

impl TorrentEngine {
    pub fn new() -> Self {
        Self {
            session: Mutex::new(None),
            meta: Mutex::new(Self::load_meta()),
        }
    }

    fn meta_file_path() -> PathBuf {
        Self::session_persistence_dir().join("meta.json")
    }

    fn load_meta() -> HashMap<usize, TorrentMeta> {
        let path = Self::meta_file_path();
        fs::read_to_string(&path)
            .ok()
            .and_then(|raw| serde_json::from_str(&raw).ok())
            .unwrap_or_default()
    }

    fn save_meta(map: &HashMap<usize, TorrentMeta>) {
        let dir = Self::session_persistence_dir();
        let _ = fs::create_dir_all(&dir);
        if let Ok(json) = serde_json::to_string(map) {
            let _ = fs::write(Self::meta_file_path(), json);
        }
    }

    pub fn default_download_dir() -> PathBuf {
        std::env::var_os("USERPROFILE")
            .map(|p| PathBuf::from(p).join("Downloads").join("PelisMaraton"))
            .unwrap_or_else(|| std::env::temp_dir().join("PelisMaraton"))
    }

    fn session_persistence_dir() -> PathBuf {
        std::env::var_os("LOCALAPPDATA")
            .map(|p| PathBuf::from(p).join("PelisMaraton").join("torrent-session"))
            .unwrap_or_else(|| std::env::temp_dir().join("PelisMaratonSession"))
    }

    async fn get_session(&self) -> Result<Arc<Session>, String> {
        let mut guard = self.session.lock().await;
        if let Some(ref s) = *guard {
            return Ok(s.clone());
        }

        let default_dir = Self::default_download_dir();
        let _ = fs::create_dir_all(&default_dir);

        let persistence_dir = Self::session_persistence_dir();
        let _ = fs::create_dir_all(&persistence_dir);

        let opts = SessionOptions {
            persistence: Some(librqbit::SessionPersistenceConfig::Json {
                folder: Some(persistence_dir),
            }),
            ..Default::default()
        };

        let session = Session::new_with_opts(default_dir, opts)
            .await
            .map_err(|e| format!("No se pudo iniciar el motor BitTorrent: {e}"))?;

        *guard = Some(session.clone());
        Ok(session)
    }

    pub async fn start_download(
        &self,
        source: String,
        title: String,
        output_dir: Option<String>,
        poster_url: Option<String>,
    ) -> Result<usize, String> {
        let session = self.get_session().await?;

        let target_dir = output_dir
            .map(|d| d.trim().to_string())
            .filter(|d| !d.is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(Self::default_download_dir);

        fs::create_dir_all(&target_dir)
            .map_err(|e| format!("No se pudo acceder a la carpeta de descargas: {e}"))?;

        let trimmed = source.trim().to_string();
        let add_torrent = if trimmed.starts_with("magnet:") {
            AddTorrent::from_url(trimmed)
        } else if trimmed.starts_with("https://") || trimmed.starts_with("http://") {
            let bytes = tokio::task::spawn_blocking(move || -> Result<Vec<u8>, String> {
                let agent = ureq::AgentBuilder::new()
                    .timeout(Duration::from_secs(20))
                    .build();
                let resp = agent
                    .get(&trimmed)
                    .call()
                    .map_err(|e| format!("Error al obtener el .torrent: {e}"))?;
                if resp.status() >= 400 {
                    return Err(format!("Error HTTP {} al descargar el .torrent.", resp.status()));
                }
                let mut buf = Vec::new();
                resp.into_reader()
                    .take(15 * 1024 * 1024)
                    .read_to_end(&mut buf)
                    .map_err(|e| format!("Error leyendo el .torrent: {e}"))?;
                if buf.first() != Some(&b'd') {
                    return Err("El archivo descargado no es un torrent válido.".to_string());
                }
                Ok(buf)
            })
            .await
            .map_err(|e| format!("Error interno al descargar .torrent: {e}"))??;

            AddTorrent::from_bytes(bytes)
        } else {
            return Err("Fuente de descarga no válida.".to_string());
        };

        let opts = AddTorrentOptions {
            output_folder: Some(target_dir.to_string_lossy().to_string()),
            overwrite: true,
            ..Default::default()
        };

        let response = session
            .add_torrent(add_torrent, Some(opts))
            .await
            .map_err(|e| format!("No se pudo añadir el torrent: {e}"))?;

        let (id, handle) = match response {
            AddTorrentResponse::Added(id, handle) => (id, handle),
            AddTorrentResponse::AlreadyManaged(id, handle) => (id, handle),
            AddTorrentResponse::ListOnly(_) => {
                return Err("El torrent se abrió en modo solo lectura.".to_string());
            }
        };

        let mut meta_guard = self.meta.lock().await;
        meta_guard.insert(
            id,
            TorrentMeta {
                display_name: if title.trim().is_empty() {
                    handle
                        .name()
                        .unwrap_or_else(|| format!("Torrent #{id}"))
                } else {
                    title
                },
                output_path: target_dir.to_string_lossy().to_string(),
                poster_url,
            },
        );
        Self::save_meta(&meta_guard);

        Ok(id)
    }

    pub async fn list_transfers(&self) -> Vec<ActiveTorrentTransfer> {
        let session = {
            let guard = self.session.lock().await;
            match *guard {
                Some(ref s) => s.clone(),
                None => return Vec::new(),
            }
        };

        let meta_map = self.meta.lock().await;

        let mut list = session.with_torrents(|iter| {
            iter.map(|(id, handle)| {
                let stats = handle.stats();
                let total = stats.total_bytes;
                let downloaded = stats.progress_bytes;
                let pct = if total > 0 {
                    ((downloaded as f64 / total as f64) * 100.0).min(100.0)
                } else if stats.finished {
                    100.0
                } else {
                    0.0
                };

                let (down_bps, up_bps, peers) = if let Some(ref live) = stats.live {
                    let d_bps = (live.download_speed.mbps * 1_000_000.0 / 8.0) as u64;
                    let u_bps = (live.upload_speed.mbps * 1_000_000.0 / 8.0) as u64;
                    (d_bps, u_bps, live.snapshot.peer_stats.live)
                } else {
                    (0, 0, 0)
                };

                let state = if stats.error.is_some() {
                    "error"
                } else if stats.finished {
                    "completed"
                } else {
                    match stats.state {
                        TorrentStatsState::Paused => "paused",
                        TorrentStatsState::Error => "error",
                        _ => "downloading",
                    }
                };

                let meta = meta_map.get(&id);
                let name = meta
                    .map(|m| m.display_name.clone())
                    .or_else(|| handle.name())
                    .unwrap_or_else(|| format!("Descarga #{id}"));

                let output_path = meta
                    .map(|m| m.output_path.clone())
                    .unwrap_or_else(|| Self::default_download_dir().to_string_lossy().to_string());

                ActiveTorrentTransfer {
                    id,
                    name,
                    progress_pct: pct,
                    downloaded_bytes: downloaded,
                    total_bytes: total,
                    download_speed_bps: down_bps,
                    upload_speed_bps: up_bps,
                    peers: peers as usize,
                    state: state.to_string(),
                    error: stats.error,
                    output_path,
                    poster_url: meta.and_then(|m| m.poster_url.clone()),
                }
            })
            .collect::<Vec<_>>()
        });

        list.sort_by(|a, b| b.id.cmp(&a.id));
        list
    }

    pub async fn pause(&self, id: usize) -> Result<(), String> {
        let session = self.get_session().await?;
        let handle = session
            .get(TorrentIdOrHash::Id(id))
            .ok_or_else(|| "Descarga no encontrada.".to_string())?;
        session
            .pause(&handle)
            .await
            .map_err(|e| format!("No se pudo pausar: {e}"))
    }

    pub async fn resume(&self, id: usize) -> Result<(), String> {
        let session = self.get_session().await?;
        let handle = session
            .get(TorrentIdOrHash::Id(id))
            .ok_or_else(|| "Descarga no encontrada.".to_string())?;
        session
            .unpause(&handle)
            .await
            .map_err(|e| format!("No se pudo reanudar: {e}"))
    }

    pub async fn remove(&self, id: usize, delete_files: bool) -> Result<(), String> {
        let session = self.get_session().await?;
        session
            .delete(TorrentIdOrHash::Id(id), delete_files)
            .await
            .map_err(|e| format!("No se pudo eliminar la descarga: {e}"))?;
        let mut meta_guard = self.meta.lock().await;
        meta_guard.remove(&id);
        Self::save_meta(&meta_guard);
        Ok(())
    }
}
