//! Command yang bisa dipanggil webview. Tipis: validasi ada di modul yang dipanggil.

use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::AtomicBool;

use tauri::ipc::Channel;
use tauri::window::{ProgressBarState, ProgressBarStatus};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use tokio::sync::OnceCell;

use crate::error::{AppError, Result};
use crate::folders;
use crate::media::tools::Tools;
use crate::model::{
    ExpandResult, JobStatus, JobUpdate, Locale, Message, ProbeResult, QueueSummary,
    StartQueueRequest,
};
use crate::notification;
use crate::queue::{self, QueueRunner};
use crate::validate;
use crate::window::MAIN_WINDOW;

#[derive(Default)]
pub struct AppState {
    pub runner: QueueRunner,
    tools: OnceCell<Tools>,
    /// Bahasa antrian terakhir, untuk dialog tutup.
    pub locale: Mutex<Option<Locale>>,
    /// Dialog tutup sedang tampil.
    pub confirming_close: AtomicBool,
    /// File dari baris perintah yang belum diambil UI.
    pub opened: Mutex<Vec<String>>,
    /// Hasil yang dibuat aplikasi ini; hanya ini yang boleh dibuka atas permintaan webview.
    results: Mutex<HashSet<PathBuf>>,
}

fn tools_unavailable(err: impl std::fmt::Display) -> AppError {
    AppError::from(Message::ToolsUnavailable {
        detail: err.to_string(),
    })
}

/// FFmpeg yang siap dipakai. Pada rilis portable, panggilan pertama mengekstraknya.
pub async fn tools(app: &AppHandle) -> Result<Tools> {
    let state = app.state::<AppState>();
    let data_dir = app.path().app_local_data_dir().map_err(tools_unavailable)?;
    let tools = state
        .tools
        .get_or_try_init(|| async {
            tokio::task::spawn_blocking(move || Tools::prepare(&data_dir))
                .await
                .map_err(tools_unavailable)?
        })
        .await?;
    Ok(tools.clone())
}

#[tauri::command]
pub async fn expand_paths(paths: Vec<String>) -> Result<ExpandResult> {
    validate::path_list(&paths)?;
    // Kartu kamera berisi banyak folder; jangan menahan thread utama.
    tokio::task::spawn_blocking(move || folders::expand(&paths))
        .await
        .map_err(tools_unavailable)
}

#[tauri::command]
pub fn take_opened_paths(state: State<'_, AppState>) -> Vec<String> {
    std::mem::take(&mut state.opened.lock().expect("lock opened"))
}

#[tauri::command]
pub async fn probe_files(app: AppHandle, paths: Vec<String>) -> Result<ProbeResult> {
    queue::probe_files(&tools(&app).await?, &paths).await
}

#[tauri::command]
pub async fn start_queue(
    app: AppHandle,
    state: State<'_, AppState>,
    request: StartQueueRequest,
    on_update: Channel<JobUpdate>,
) -> Result<QueueSummary> {
    let tools = tools(&app).await?;
    *state.locale.lock().expect("lock locale") = Some(request.locale);
    let mut taskbar = Taskbar::new(&app, request.items.len());
    let summary = state
        .runner
        .run(&tools, &request, |update| {
            if let Some(path) = &update.output_path {
                state.remember_result(path);
            }
            taskbar.update(&update);
            // Gagal mengirim hanya terjadi jika jendela sudah ditutup.
            let _ = on_update.send(update);
        })
        .await;
    taskbar.clear();
    let summary = summary?;
    if let Some(path) = &summary.report_path {
        state.remember_result(path);
    }
    // Notifikasi tambahan saja; hasil antrian tetap dikembalikan walau gagal ditampilkan.
    let (title, body) = notification::text(&summary, request.locale);
    let _ = app.notification().builder().title(title).body(body).show();
    Ok(summary)
}

#[tauri::command]
pub fn cancel_queue(state: State<'_, AppState>) {
    state.runner.cancel();
}

/// Progress seluruh antrian di ikon taskbar, supaya terlihat walau jendela diperkecil.
struct Taskbar {
    window: Option<tauri::WebviewWindow>,
    total: usize,
    finished: usize,
    percent: u64,
}

impl Taskbar {
    fn new(app: &AppHandle, total: usize) -> Self {
        Self {
            window: app.get_webview_window(MAIN_WINDOW),
            total: total.max(1),
            finished: 0,
            percent: u64::MAX,
        }
    }

    fn update(&mut self, update: &JobUpdate) {
        let current = match update.status {
            JobStatus::Processing => update.progress,
            JobStatus::Waiting => 0.0,
            _ => {
                self.finished += 1;
                0.0
            }
        };
        let percent = ((self.finished as f64 + current) * 100.0 / self.total as f64) as u64;
        if percent != self.percent {
            self.percent = percent;
            self.set(ProgressBarStatus::Normal, percent.min(100));
        }
    }

    fn clear(&self) {
        self.set(ProgressBarStatus::None, 0);
    }

    fn set(&self, status: ProgressBarStatus, progress: u64) {
        if let Some(window) = &self.window {
            let _ = window.set_progress_bar(ProgressBarState {
                status: Some(status),
                progress: Some(progress),
            });
        }
    }
}

impl AppState {
    fn remember_result(&self, path: &str) {
        self.results
            .lock()
            .expect("lock results")
            .insert(PathBuf::from(path));
    }

    /// Membuka path sembarang dari webview bisa menjalankan program, jadi hanya hasil
    /// konversi sesi ini yang diterima.
    fn result(&self, path: &str) -> Result<PathBuf> {
        let path = PathBuf::from(path);
        let known = self.results.lock().expect("lock results").contains(&path);
        if !known || !path.is_file() {
            return Err(Message::FileNotFound.into());
        }
        Ok(path)
    }
}

fn open_failed(err: impl std::fmt::Display) -> AppError {
    AppError::from(Message::OpenFolderFailed {
        detail: err.to_string(),
    })
}

/// Putar hasil dengan aplikasi bawaan Windows.
#[tauri::command]
pub fn open_result(app: AppHandle, state: State<'_, AppState>, path: String) -> Result<()> {
    let path = state.result(&path)?;
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(open_failed)
}

/// Buka folder dengan file hasil terpilih.
#[tauri::command]
pub fn reveal_result(app: AppHandle, state: State<'_, AppState>, path: String) -> Result<()> {
    let path = state.result(&path)?;
    app.opener().reveal_item_in_dir(path).map_err(open_failed)
}

#[tauri::command]
pub fn open_folder(app: AppHandle, dir: String) -> Result<()> {
    validate::output_directory(&dir)?;
    app.opener()
        .open_path(dir, None::<&str>)
        .map_err(open_failed)
}
