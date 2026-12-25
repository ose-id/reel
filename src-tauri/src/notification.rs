//! Teks notifikasi Windows dan dialog tutup. Satu-satunya kalimat yang disusun di Rust:
//! keduanya ditampilkan sistem, di luar webview, jadi tidak bisa memakai kamus `src/i18n`.

use crate::model::{Locale, QueueSummary};

pub struct CloseDialog {
    pub title: &'static str,
    pub body: &'static str,
    pub stop: &'static str,
    pub keep: &'static str,
}

/// Konfirmasi saat jendela ditutup di tengah konversi.
pub fn close_dialog(locale: Locale) -> CloseDialog {
    match locale {
        Locale::En => CloseDialog {
            title: "Conversion is running",
            body: "Closing now stops the conversion. Finished files are kept.",
            stop: "Stop and close",
            keep: "Keep converting",
        },
        Locale::Id => CloseDialog {
            title: "Konversi sedang berjalan",
            body: "Menutup sekarang menghentikan konversi. File yang sudah selesai tetap ada.",
            stop: "Hentikan dan tutup",
            keep: "Lanjutkan konversi",
        },
    }
}

/// Judul dan isi notifikasi, mis. "3 succeeded, 1 failed, 1 cancelled".
pub fn text(summary: &QueueSummary, locale: Locale) -> (&'static str, String) {
    let (title, succeeded, failed, cancelled) = match locale {
        Locale::En => ("Conversion finished", "succeeded", "failed", "cancelled"),
        Locale::Id => ("Konversi selesai", "berhasil", "gagal", "dibatalkan"),
    };
    let mut body = format!(
        "{} {succeeded}, {} {failed}",
        summary.succeeded, summary.failed
    );
    if summary.cancelled > 0 {
        body.push_str(&format!(", {} {cancelled}", summary.cancelled));
    }
    (title, body)
}
