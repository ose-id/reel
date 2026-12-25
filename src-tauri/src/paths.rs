//! Nama file output: tidak pernah menimpa file yang sudah ada.

use std::path::{Path, PathBuf};

/// Ekstensi huruf kecil dengan titik (`.mts`), atau string kosong.
pub fn extension_of(path: &str) -> String {
    Path::new(path)
        .extension()
        .map(|ext| format!(".{}", ext.to_string_lossy().to_lowercase()))
        .unwrap_or_default()
}

/// `nama.mp3`, lalu `nama (1).mp3`, `nama (2).mp3`, dst. sampai belum ada yang memakai.
pub fn unique_output_path(dir: &Path, base_name: &str, extension: &str) -> PathBuf {
    let mut candidate = dir.join(format!("{base_name}{extension}"));
    let mut index = 1;
    while candidate.exists() {
        candidate = dir.join(format!("{base_name} ({index}){extension}"));
        index += 1;
    }
    candidate
}

/// Nama sama dengan input (plus `suffix`), ekstensi baru, di `output_dir` atau folder file asli.
pub fn resolve_output_path(
    input: &Path,
    suffix: &str,
    extension: &str,
    output_dir: Option<&str>,
) -> PathBuf {
    let mut base = input
        .file_stem()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    base.push_str(suffix);
    let dir = match output_dir {
        Some(dir) => PathBuf::from(dir),
        None => input.parent().map(Path::to_path_buf).unwrap_or_default(),
    };
    unique_output_path(&dir, &base, extension)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn suffix_tanpa_menimpa() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(
            unique_output_path(dir.path(), "lagu", ".mp3"),
            dir.path().join("lagu.mp3")
        );
        std::fs::write(dir.path().join("lagu.mp3"), "x").unwrap();
        std::fs::write(dir.path().join("lagu (1).mp3"), "x").unwrap();
        assert_eq!(
            unique_output_path(dir.path(), "lagu", ".mp3"),
            dir.path().join("lagu (2).mp3")
        );
    }

    #[test]
    fn ekstensi_huruf_kecil() {
        assert_eq!(extension_of(r"C:\a\VIDEO.MTS"), ".mts");
        assert_eq!(extension_of(r"C:\folder.mp4\tanpa"), "");
    }
}
