//! Jendela utama: ukuran awal ±75% layar tempat kursor berada (bukan fullscreen).

use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Url, WebviewUrl, WebviewWindowBuilder};

pub const MAIN_WINDOW: &str = "main";
const MIN_WIDTH: f64 = 760.0;
const MIN_HEIGHT: f64 = 520.0;

/// Cukup besar, tetapi tidak terlalu kecil di laptop atau terlalu lebar di monitor besar.
fn initial_size(app: &AppHandle) -> (f64, f64) {
    let monitor = app
        .cursor_position()
        .ok()
        .and_then(|cursor| app.monitor_from_point(cursor.x, cursor.y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    let Some(monitor) = monitor else {
        return (1200.0, 800.0);
    };
    let area = monitor
        .work_area()
        .size
        .to_logical::<f64>(monitor.scale_factor());
    (
        (area.width * 0.75)
            .round()
            .clamp(960.0, 1600.0)
            .min(area.width),
        (area.height * 0.8)
            .round()
            .clamp(640.0, 1040.0)
            .min(area.height),
    )
}

/// Webview hanya boleh menampilkan halaman aplikasi sendiri (dev server hanya saat debug).
fn is_app_url(url: &Url) -> bool {
    url.scheme() == "tauri"
        || url.host_str() == Some("tauri.localhost")
        || (cfg!(debug_assertions) && url.host_str() == Some("localhost"))
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let (width, height) = initial_size(app);
    WebviewWindowBuilder::new(app, MAIN_WINDOW, WebviewUrl::default())
        .title("Reel")
        .inner_size(width, height)
        .min_inner_size(MIN_WIDTH, MIN_HEIGHT)
        .center()
        // Ctrl + / - / 0, untuk layar 4K atau penglihatan yang butuh teks lebih besar.
        .zoom_hotkeys_enabled(true)
        // Ditampilkan setelah halaman dimuat agar tidak berkedip putih.
        .visible(false)
        .on_navigation(is_app_url)
        .on_page_load(|window, payload| {
            if payload.event() == PageLoadEvent::Finished {
                let _ = window.show();
            }
        })
        .build()?;
    Ok(())
}
