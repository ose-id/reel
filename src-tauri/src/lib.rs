//! Reel: merakit plugin, state, dan command Tauri. Logika ada di modul masing-masing.

#[cfg(windows)]
mod child_guard;
mod commands;
mod error;
pub mod folders;
mod jobs;
mod notification;
mod paths;
mod validate;
mod window;

pub mod media;
pub mod model;
pub mod queue;
mod report;
pub mod rules;

use std::path::Path;
use std::sync::atomic::Ordering;

use tauri::{Emitter, Manager, RunEvent, Window, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

use crate::commands::AppState;
use crate::model::Locale;

/// Memberi tahu UI ada file baru dari baris perintah; UI mengambilnya lewat command.
const OPENED_EVENT: &str = "paths-opened";

fn remember_opened(app: &tauri::AppHandle, args: &[String], cwd: &Path) {
    let paths = folders::from_args(args, cwd);
    if paths.is_empty() {
        return;
    }
    let state = app.state::<AppState>();
    state.opened.lock().expect("lock opened").extend(paths);
    let _ = app.emit(OPENED_EVENT, ());
}

/// Ditutup saat konversi berjalan: tanya dulu, supaya tidak batal karena salah klik.
fn confirm_close(window: &Window) {
    let app = window.app_handle().clone();
    let state = app.state::<AppState>();
    if state.confirming_close.swap(true, Ordering::SeqCst) {
        return;
    }
    let locale = state
        .locale
        .lock()
        .expect("lock locale")
        .unwrap_or(Locale::En);
    let text = notification::close_dialog(locale);
    app.dialog()
        .message(text.body)
        .title(text.title)
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(
            text.stop.into(),
            text.keep.into(),
        ))
        .parent(window)
        .show({
            let app = app.clone();
            move |stop| {
                app.state::<AppState>()
                    .confirming_close
                    .store(false, Ordering::SeqCst);
                if stop {
                    app.exit(0);
                }
            }
        });
}

pub fn run() {
    // Gagal hanya membuat ffmpeg tidak ikut mati jika aplikasi dimatikan paksa; tetap jalan.
    #[cfg(windows)]
    let _ = child_guard::kill_children_on_exit();

    let app = tauri::Builder::default()
        // Harus plugin pertama: https://v2.tauri.app/plugin/single-instance/
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            if let Some(window) = app.get_webview_window(window::MAIN_WINDOW) {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
            remember_opened(app, &args, Path::new(&cwd));
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event
                && window.state::<AppState>().runner.is_running()
            {
                api.prevent_close();
                confirm_close(window);
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::expand_paths,
            commands::take_opened_paths,
            commands::open_result,
            commands::reveal_result,
            commands::probe_files,
            commands::start_queue,
            commands::cancel_queue,
            commands::open_folder,
        ])
        .setup(|app| {
            let args: Vec<String> = std::env::args_os()
                .map(|arg| arg.to_string_lossy().into_owned())
                .collect();
            let cwd = std::env::current_dir().unwrap_or_default();
            remember_opened(app.handle(), &args, &cwd);
            window::create(app.handle())?;
            // Siapkan FFmpeg di latar, supaya file pertama langsung terbaca.
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                // Kegagalan dilaporkan lagi (ke pengguna) saat command pertama memanggilnya.
                let _ = commands::tools(&handle).await;
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("gagal menjalankan aplikasi");

    app.run(|app, event| {
        // Ditutup di tengah konversi: hentikan ffmpeg dan tunggu `.part` terhapus, baru keluar.
        if let RunEvent::ExitRequested { api, .. } = event
            && app.state::<AppState>().runner.is_running()
        {
            api.prevent_exit();
            let handle = app.clone();
            tauri::async_runtime::spawn(async move {
                let state = handle.state::<AppState>();
                state.runner.cancel();
                state.runner.wait_idle().await;
                handle.exit(0);
            });
        }
    });
}
