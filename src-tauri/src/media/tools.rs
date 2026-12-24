//! Lokasi ffmpeg & ffprobe.
//!
//! - Dev & test: `src-tauri/binaries/` (disiapkan `bun run prepare:ffmpeg`).
//! - Rilis portable (fitur `portable`): tertanam di exe sebagai satu arsip zstd, diekstrak
//!   sekali per versi ke folder data aplikasi dan diverifikasi SHA-256.

use std::path::{Path, PathBuf};

use crate::error::Result;

#[derive(Debug, Clone)]
pub struct Tools {
    pub ffmpeg: PathBuf,
    pub ffprobe: PathBuf,
}

impl Tools {
    fn in_dir(dir: &Path) -> Self {
        Self {
            ffmpeg: dir.join("ffmpeg.exe"),
            ffprobe: dir.join("ffprobe.exe"),
        }
    }

    /// Binary untuk dev dan test.
    pub fn local() -> Self {
        Self::in_dir(&Path::new(env!("CARGO_MANIFEST_DIR")).join("binaries"))
    }

    /// Binary yang siap dipakai aplikasi. `data_dir` = folder data lokal aplikasi.
    #[cfg(not(feature = "portable"))]
    pub fn prepare(_data_dir: &Path) -> Result<Self> {
        Ok(Self::local())
    }

    /// Binary yang siap dipakai aplikasi. `data_dir` = folder data lokal aplikasi.
    #[cfg(feature = "portable")]
    pub fn prepare(data_dir: &Path) -> Result<Self> {
        embedded::extract(data_dir)
    }
}

#[cfg(feature = "portable")]
mod embedded {
    use std::fs::{self, File};
    use std::io::{Read, Write};
    use std::path::Path;

    use serde::Deserialize;
    use sha2::{Digest, Sha256};

    use super::Tools;
    use crate::error::Result;

    /// ffmpeg.exe diikuti ffprobe.exe dalam satu aliran zstd (isinya sebagian besar sama,
    /// jadi digabung jauh lebih kecil). Dibuat oleh `scripts/prepare-ffmpeg.mjs`.
    const BUNDLE: &[u8] = include_bytes!("../../binaries/ffmpeg.bundle.zst");
    const MANIFEST: &str = include_str!("../../binaries/manifest.json");
    /// Sama dengan jendela kompresi di skrip (2^27 = 128 MB).
    const WINDOW_LOG: u32 = 27;

    #[derive(Deserialize)]
    struct Manifest {
        version: String,
        ffmpeg: Entry,
        ffprobe: Entry,
    }

    #[derive(Deserialize)]
    struct Entry {
        size: u64,
        sha256: String,
    }

    pub fn extract(data_dir: &Path) -> Result<Tools> {
        let manifest: Manifest = serde_json::from_str(MANIFEST).expect("manifest.json tidak valid");
        let root = data_dir.join("ffmpeg");
        let dir = root.join(format!(
            "{}-{}",
            manifest.version,
            &manifest.ffmpeg.sha256[..12]
        ));
        let tools = Tools::in_dir(&dir);
        if is_complete(&tools.ffmpeg, &manifest.ffmpeg)
            && is_complete(&tools.ffprobe, &manifest.ffprobe)
        {
            return Ok(tools);
        }

        fs::create_dir_all(&dir)?;
        let mut decoder = zstd::stream::read::Decoder::new(BUNDLE)?;
        decoder.window_log_max(WINDOW_LOG)?;
        write_verified(&mut decoder, &tools.ffmpeg, &manifest.ffmpeg)?;
        write_verified(&mut decoder, &tools.ffprobe, &manifest.ffprobe)?;
        remove_other_versions(&root, &dir);
        Ok(tools)
    }

    /// File hanya diberi nama akhir setelah hash-nya cocok, jadi ukuran yang pas cukup
    /// sebagai tanda lengkap tanpa menghitung ulang hash 100 MB setiap aplikasi dibuka.
    fn is_complete(path: &Path, entry: &Entry) -> bool {
        fs::metadata(path).is_ok_and(|meta| meta.len() == entry.size)
    }

    fn write_verified(source: &mut impl Read, target: &Path, entry: &Entry) -> Result<()> {
        let part = target.with_extension("part");
        let mut file = File::create(&part)?;
        let mut hasher = Sha256::new();
        let mut reader = source.take(entry.size);
        let mut chunk = vec![0_u8; 1 << 20];
        loop {
            let read = reader.read(&mut chunk)?;
            if read == 0 {
                break;
            }
            hasher.update(&chunk[..read]);
            file.write_all(&chunk[..read])?;
        }
        drop(file);

        let digest: String = hasher
            .finalize()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect();
        if digest != entry.sha256 {
            let _ = fs::remove_file(&part);
            return Err(crate::model::Message::ToolsCorrupt.into());
        }
        // Instance sebelumnya yang terpotong mungkin meninggalkan file; itu boleh diganti.
        if let Err(err) = fs::rename(&part, target)
            && !is_complete(target, entry)
        {
            return Err(err.into());
        }
        Ok(())
    }

    /// Versi lama tidak dipakai lagi; gagal menghapus (mis. masih dipakai) tidak masalah.
    fn remove_other_versions(root: &Path, keep: &Path) {
        let Ok(entries) = fs::read_dir(root) else {
            return;
        };
        for path in entries.flatten().map(|entry| entry.path()) {
            if path != keep && path.is_dir() {
                let _ = fs::remove_dir_all(path);
            }
        }
    }
}
