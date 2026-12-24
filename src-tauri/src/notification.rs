//! Teks notifikasi Windows. Satu-satunya kalimat yang disusun di Rust: toast ditampilkan
//! sistem, di luar webview, jadi tidak bisa memakai kamus `src/i18n`.

use crate::model::{Locale, QueueSummary};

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
