//! Semua yang berhubungan dengan FFmpeg. Tidak bergantung pada Tauri, jadi bisa dites langsung.

pub mod audio;
pub(crate) mod convert;
pub(crate) mod gpu;
pub(crate) mod loudness;
pub(crate) mod probe;
pub(crate) mod process;
pub(crate) mod progress;
pub mod tools;
pub mod tracks;
pub mod video;

fn strings(items: &[&str]) -> Vec<String> {
    items.iter().map(|item| (*item).to_string()).collect()
}

/// Awal setiap perintah konversi: tanpa banner, tanpa membaca stdin, hanya pesan error.
fn input_prefix(input: &str) -> Vec<String> {
    strings(&["-hide_banner", "-nostdin", "-v", "error", "-i", input])
}

/// Akhir setiap perintah konversi: progres lewat stdout (dibaca `progress`), lalu file hasil.
fn output_suffix(output: &str) -> Vec<String> {
    strings(&["-progress", "pipe:1", "-nostats", "-y", output])
}
