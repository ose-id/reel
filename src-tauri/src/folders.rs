//! Membuka folder yang diseret menjadi daftar file video di dalamnya.

use std::fs;
use std::path::{Path, PathBuf};

use crate::model::ExpandResult;
use crate::paths::extension_of;
use crate::rules::RULES;

/// Cukup untuk struktur kartu kamera (`PRIVATE/AVCHD/BDMV/STREAM`) tanpa menjelajah tanpa batas.
const MAX_DEPTH: u32 = 8;

fn is_video(path: &Path) -> bool {
    RULES
        .video_extensions
        .contains(&extension_of(&path.to_string_lossy()))
}

/// Tautan simbolik dan junction dilewati agar tidak berputar-putar.
fn collect(dir: &Path, depth: u32, limit: usize, found: &mut Vec<PathBuf>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    let mut entries: Vec<_> = entries.flatten().collect();
    entries.sort_by_key(|entry| entry.file_name());
    for entry in entries {
        if found.len() > limit {
            return;
        }
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        let path = entry.path();
        if kind.is_dir() && depth < MAX_DEPTH {
            collect(&path, depth + 1, limit, found);
        } else if kind.is_file() && is_video(&path) {
            found.push(path);
        }
    }
}

/// File dan folder yang diberikan lewat baris perintah ("Open with", atau diseret ke exe).
/// Argumen pertama (nama program) dan yang bukan file atau folder diabaikan.
pub fn from_args(args: &[String], cwd: &Path) -> Vec<String> {
    args.iter()
        .skip(1)
        .map(|arg| cwd.join(arg))
        .filter(|path| path.is_absolute() && path.exists())
        .map(|path| path.to_string_lossy().into_owned())
        .collect()
}

/// File diteruskan apa adanya (yang tidak didukung ditolak saat diperiksa, dengan alasannya);
/// folder diganti isinya yang berupa video.
pub fn expand(paths: &[String]) -> ExpandResult {
    let limit = RULES.max_items;
    let mut result = ExpandResult::default();
    for path in paths {
        let dir = Path::new(path);
        if dir.is_absolute() && dir.is_dir() {
            let mut found = Vec::new();
            collect(dir, 0, limit, &mut found);
            result.empty_folder |= found.is_empty();
            result.files.extend(
                found
                    .into_iter()
                    .map(|file| file.to_string_lossy().into_owned()),
            );
        } else {
            result.files.push(path.clone());
        }
    }
    result.truncated = result.files.len() > limit;
    result.files.truncate(limit);
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn argumen_baris_perintah() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("a.mts"), "x").unwrap();
        let args = ["reel.exe", "--flag", "a.mts", "hilang.mp4"].map(String::from);
        let found = from_args(&args, dir.path());
        assert_eq!(
            found,
            [dir.path().join("a.mts").to_string_lossy().into_owned()]
        );
    }

    #[test]
    fn folder_kartu_kamera_dibuka_rekursif() {
        let dir = tempfile::tempdir().unwrap();
        let stream = dir.path().join("PRIVATE/AVCHD/BDMV/STREAM");
        fs::create_dir_all(&stream).unwrap();
        for name in ["00001.MTS", "00000.MTS", "catatan.txt"] {
            fs::write(stream.join(name), "x").unwrap();
        }
        let empty = tempfile::tempdir().unwrap();
        let loose = r"C:\tidak-ada\lagu.mp3".to_string();

        let result = expand(&[
            dir.path().to_string_lossy().into_owned(),
            loose.clone(),
            empty.path().to_string_lossy().into_owned(),
        ]);

        let names: Vec<_> = result
            .files
            .iter()
            .map(|f| {
                Path::new(f)
                    .file_name()
                    .unwrap()
                    .to_string_lossy()
                    .into_owned()
            })
            .collect();
        assert_eq!(names, ["00000.MTS", "00001.MTS", "lagu.mp3"]);
        assert!(result.empty_folder && !result.truncated);
    }
}
