//! Reel: merakit plugin, state, dan command Tauri. Logika ada di modul masing-masing.

#[cfg(windows)]
mod child_guard;
mod commands;
mod error;
mod jobs;
mod notification;
mod paths;
mod validate;
mod window;

pub mod media;
pub mod model;
pub mod queue;
pub mod rules;

use tauri::{Manager, RunEvent};

use crate::commands::AppState;

pub fn run() {
    // Gagal hanya membuat ffmpeg tidak ikut mati jika aplikasi dimatikan paksa; tetap jalan.
    #[cfg(windows)]
    let _ = child_guard::kill_children_on_exit();

    let app = tauri::Builder::default()
        // Harus plugin pertama: https://v2.tauri.app/plugin/single-instance/
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window(window::MAIN_WINDOW) {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::probe_files,
            commands::start_queue,
            commands::cancel_queue,
            commands::open_folder,
        ])
        .setup(|app| {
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
