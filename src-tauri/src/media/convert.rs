//! Satu konversi: tulis ke `<output>.part` → (verifikasi) → beri nama akhir tanpa menimpa.
//! File bernama normal selalu lengkap; yang bisa tertinggal saat crash hanya `.part`.

use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use tempfile::TempPath;
use tokio_util::sync::CancellationToken;

use super::probe::{self, MediaInfo};
use super::tools::Tools;
use super::{process, progress};
use crate::error::Result;
use crate::model::Message;
use crate::paths::unique_output_path;

const MAX_NAME_ATTEMPTS: usize = 100;

pub struct Conversion<'a> {
    /// Nama yang diinginkan (dari `unique_output_path`).
    pub output: PathBuf,
    /// Untuk progress; 0 = tidak diketahui.
    pub duration_sec: f64,
    /// Untuk video: info sumber, agar hasil diperiksa sebelum diberi nama akhir.
    pub verify_against: Option<&'a MediaInfo>,
}

/// Jalankan ffmpeg dengan argumen dari `build_args(path .part)` dan kembalikan path akhir.
pub async fn run(
    tools: &Tools,
    conversion: Conversion<'_>,
    build_args: impl FnOnce(String) -> Vec<String> + Send,
    cancel: &CancellationToken,
    mut on_progress: impl FnMut(f64) + Send,
) -> Result<PathBuf> {
    let mut part_name = conversion.output.clone().into_os_string();
    part_name.push(".part");
    let part_name = PathBuf::from(part_name);
    let args = build_args(part_name.to_string_lossy().into_owned());
    // TempPath menghapus file ini otomatis jika gagal atau dibatalkan (kapan pun fungsi keluar).
    let part = TempPath::try_from_path(part_name)?;

    let duration = conversion.duration_sec;
    process::run_lines(&tools.ffmpeg, &args, cancel, |line| {
        if let Some(fraction) = progress::fraction(line, duration) {
            on_progress(fraction);
        }
    })
    .await?;

    if let Some(source) = conversion.verify_against {
        verify_video(tools, &part, source, cancel).await?;
    }
    commit(part, conversion.output)
}

/// Menangkap hasil "sukses" yang sebenarnya tidak utuh: harus ada video, audio jika sumber
/// punya, dan durasinya tidak terpotong.
async fn verify_video(
    tools: &Tools,
    part: &Path,
    source: &MediaInfo,
    cancel: &CancellationToken,
) -> Result<()> {
    let output = probe::probe(tools, part, cancel).await?;
    if output.video.is_none() {
        return Err(Message::ResultMissingVideo.into());
    }
    if source.has_audio && !output.has_audio {
        return Err(Message::ResultMissingAudio.into());
    }
    if source.duration > 0.0 && output.duration < source.duration * 0.9 - 1.0 {
        return Err(Message::ResultIncomplete {
            output: output.duration,
            source: source.duration,
        }
        .into());
    }
    Ok(())
}

/// Pindahkan `.part` ke nama akhir secara atomik tanpa pernah menimpa (juga di FAT32/exFAT).
/// Jika nama keburu dipakai, cari nama bebas berikutnya.
fn commit(mut part: TempPath, mut target: PathBuf) -> Result<PathBuf> {
    for _ in 0..MAX_NAME_ATTEMPTS {
        match part.persist_noclobber(&target) {
            Ok(()) => return Ok(target),
            Err(failed) if failed.error.kind() == ErrorKind::AlreadyExists => {
                part = failed.path;
                target = next_free_name(&target);
            }
            Err(failed) => return Err(failed.error.into()),
        }
    }
    Err(Message::NoFreeName.into())
}

fn next_free_name(taken: &Path) -> PathBuf {
    let dir = taken.parent().unwrap_or_else(|| Path::new(""));
    let base = taken.file_stem().unwrap_or_default().to_string_lossy();
    let extension = taken
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    unique_output_path(dir, &base, &extension)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn part_with(dir: &Path, content: &str) -> TempPath {
        let path = dir.join("lagu.mp3.part");
        std::fs::write(&path, content).unwrap();
        TempPath::try_from_path(path).unwrap()
    }

    #[test]
    fn commit_tidak_menimpa_file_yang_muncul_belakangan() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("lagu.mp3");
        std::fs::write(&target, "milik pengguna").unwrap();

        let result = commit(part_with(dir.path(), "hasil"), target.clone()).unwrap();

        assert_eq!(result, dir.path().join("lagu (1).mp3"));
        assert_eq!(std::fs::read_to_string(&target).unwrap(), "milik pengguna");
        assert_eq!(std::fs::read_to_string(&result).unwrap(), "hasil");
        assert!(!dir.path().join("lagu.mp3.part").exists());
    }

    #[test]
    fn part_dihapus_jika_tidak_jadi_disimpan() {
        let dir = tempfile::tempdir().unwrap();
        drop(part_with(dir.path(), "setengah"));
        assert!(!dir.path().join("lagu.mp3.part").exists());
    }
}
