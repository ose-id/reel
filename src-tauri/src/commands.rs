//! Command yang bisa dipanggil webview. Tipis: validasi ada di modul yang dipanggil.

use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use tokio::sync::OnceCell;

use crate::error::{AppError, Result};
use crate::media::tools::Tools;
use crate::model::{JobUpdate, Message, ProbeResult, QueueSummary, StartQueueRequest};
use crate::queue::{self, QueueRunner};
use crate::validate;

#[derive(Default)]
pub struct AppState {
    pub runner: QueueRunner,
    tools: OnceCell<Tools>,
}

/// FFmpeg yang siap dipakai. Pada rilis portable, panggilan pertama mengekstraknya.
pub async fn tools(app: &AppHandle) -> Result<Tools> {
    let state = app.state::<AppState>();
    let data_dir = app.path().app_local_data_dir().map_err(|err| {
        AppError::from(Message::ToolsUnavailable {
            detail: err.to_string(),
        })
    })?;
    let tools = state
        .tools
        .get_or_try_init(|| async {
            tokio::task::spawn_blocking(move || Tools::prepare(&data_dir))
                .await
                .map_err(|err| {
                    AppError::from(Message::ToolsUnavailable {
                        detail: err.to_string(),
                    })
                })?
        })
        .await?;
    Ok(tools.clone())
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
    let summary = state
        .runner
        .run(&tools, &request, |update| {
            // Gagal mengirim hanya terjadi jika jendela sudah ditutup.
            let _ = on_update.send(update);
        })
        .await?;
    // Notifikasi tambahan saja; hasil antrian tetap dikembalikan walau gagal ditampilkan.
    let (title, body) = summary.notification(request.locale);
    let _ = app.notification().builder().title(title).body(body).show();
    Ok(summary)
}

#[tauri::command]
pub fn cancel_queue(state: State<'_, AppState>) {
    state.runner.cancel();
}

#[tauri::command]
pub fn open_folder(app: AppHandle, dir: String) -> Result<()> {
    validate::output_directory(&dir)?;
    app.opener().open_path(dir, None::<&str>).map_err(|err| {
        AppError::from(Message::OpenFolderFailed {
            detail: err.to_string(),
        })
    })
}
