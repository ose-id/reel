//! Semua data dari webview dianggap tidak tepercaya dan diperiksa di sini.

use std::collections::HashSet;
use std::path::PathBuf;

use crate::error::Result;
use crate::model::{Message, PathField, QueueItem, ScreenFit, StartQueueRequest};
use crate::paths::extension_of;
use crate::rules::RULES;

const MAX_PATH_LENGTH: usize = 32_767;
const MAX_ID_LENGTH: usize = 100;
const MAX_PARTS: usize = 500;
const MAX_TRACKS: usize = 64;
/// Hanya aliran MPEG-TS yang aman disambung byte demi byte.
const PART_EXTENSIONS: [&str; 3] = [".mts", ".m2ts", ".ts"];

fn absolute_path(value: &str, field: PathField) -> Result<PathBuf> {
    if value.is_empty() || value.len() > MAX_PATH_LENGTH || value.contains('\0') {
        return Err(Message::InvalidPath { field }.into());
    }
    let path = PathBuf::from(value);
    if !path.is_absolute() {
        return Err(Message::PathNotAbsolute { field }.into());
    }
    Ok(path)
}

pub fn path_list(paths: &[String]) -> Result<()> {
    if paths.len() > RULES.max_items {
        return Err(Message::InvalidQueue.into());
    }
    Ok(())
}

/// Path file input: absolut, berekstensi video yang didukung, dan ada.
pub fn input_file(value: &str) -> Result<PathBuf> {
    let path = absolute_path(value, PathField::File)?;
    if !RULES.video_extensions.contains(&extension_of(value)) {
        let extensions = RULES.video_extensions.join(", ");
        return Err(Message::UnsupportedFile { extensions }.into());
    }
    if !path.is_file() {
        return Err(Message::FileNotFound.into());
    }
    Ok(path)
}

pub fn output_directory(value: &str) -> Result<()> {
    let path = absolute_path(value, PathField::OutputDir)?;
    if !path.is_dir() {
        return Err(Message::OutputDirNotFound.into());
    }
    Ok(())
}

/// Potongan lanjutan dan nomor trek satu item.
fn item_extras(item: &QueueItem) -> Result<()> {
    if item.parts.len() > MAX_PARTS || item.tracks.len() > MAX_TRACKS {
        return Err(Message::InvalidItem.into());
    }
    for part in std::iter::once(&item.path).chain(&item.parts) {
        absolute_path(part, PathField::File)?;
        if !item.parts.is_empty() && !PART_EXTENSIONS.contains(&extension_of(part).as_str()) {
            return Err(Message::InvalidItem.into());
        }
    }
    let unique: HashSet<u32> = item.tracks.iter().copied().collect();
    if unique.len() != item.tracks.len() {
        return Err(Message::InvalidItem.into());
    }
    Ok(())
}

/// Keberadaan tiap file dicek lagi saat diproses, supaya satu file yang hilang
/// tidak menggagalkan seluruh antrian.
pub fn start_request(request: &StartQueueRequest) -> Result<()> {
    if request.items.is_empty() || request.items.len() > RULES.max_items {
        return Err(Message::InvalidQueue.into());
    }
    let mut ids = HashSet::new();
    for item in &request.items {
        if item.id.is_empty() || item.id.len() > MAX_ID_LENGTH {
            return Err(Message::InvalidItem.into());
        }
        if !ids.insert(item.id.as_str()) {
            return Err(Message::DuplicateItem.into());
        }
        item_extras(item)?;
    }
    if !RULES.audio.bitrates.contains(&request.options.bitrate) {
        return Err(Message::InvalidBitrate.into());
    }
    let options = &request.options;
    let screen = RULES.video.screen.min..=RULES.video.screen.max;
    if options.screen_fit != ScreenFit::Source
        && !(screen.contains(&options.screen_width) && screen.contains(&options.screen_height))
    {
        return Err(Message::InvalidScreenSize.into());
    }
    if let Some(dir) = &request.options.output_dir {
        output_directory(dir)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{
        AudioFormat, ConvertOptions, Locale, OutputKind, VideoFormat, VideoQuality, VideoResolution,
    };

    fn request(
        items: &[(&str, &str)],
        bitrate: u32,
        output_dir: Option<&str>,
    ) -> StartQueueRequest {
        StartQueueRequest {
            items: items
                .iter()
                .map(|(id, path)| QueueItem {
                    id: (*id).into(),
                    path: (*path).into(),
                    parts: Vec::new(),
                    tracks: Vec::new(),
                })
                .collect(),
            options: ConvertOptions {
                kind: OutputKind::Audio,
                format: AudioFormat::Mp3,
                bitrate,
                video_format: VideoFormat::H264,
                video_quality: VideoQuality::Balanced,
                video_resolution: VideoResolution::Source,
                wav_depth: Default::default(),
                track_mode: Default::default(),
                video_depth: Default::default(),
                double_rate: false,
                screen_fit: Default::default(),
                screen_width: 0,
                screen_height: 0,
                loudness: Default::default(),
                use_gpu: false,
                save_report: false,
                output_dir: output_dir.map(Into::into),
            },
            locale: Locale::En,
        }
    }

    fn message(result: Result<()>) -> Message {
        result.unwrap_err().message()
    }

    #[test]
    fn permintaan_antrian() {
        assert!(start_request(&request(&[("a", r"C:\x.mp4")], 192, None)).is_ok());
        let one = [("a", r"C:\x.mp4")];
        assert_eq!(
            message(start_request(&request(&[], 192, None))),
            Message::InvalidQueue
        );
        assert_eq!(
            message(start_request(&request(&[("a", "relatif.mp4")], 192, None))),
            Message::PathNotAbsolute {
                field: PathField::File
            }
        );
        let twice = [("a", r"C:\x.mp4"), ("a", r"C:\y.mp4")];
        assert_eq!(
            message(start_request(&request(&twice, 192, None))),
            Message::DuplicateItem
        );
        assert_eq!(
            message(start_request(&request(&one, 999, None))),
            Message::InvalidBitrate
        );
        assert_eq!(
            message(start_request(&request(&one, 192, Some(r"Z:\tidak\ada")))),
            Message::OutputDirNotFound
        );

        // Ukuran layar hanya diperiksa jika dipakai.
        let mut screen = request(&one, 192, None);
        screen.options.screen_fit = ScreenFit::Fit;
        assert_eq!(message(start_request(&screen)), Message::InvalidScreenSize);
        (screen.options.screen_width, screen.options.screen_height) = (1536, 384);
        assert!(start_request(&screen).is_ok());
    }

    #[test]
    fn opsi_tidak_dikenal_ditolak_saat_deserialisasi() {
        let json = r#"{"kind":"gambar","format":"mp3","bitrate":192,"videoFormat":"h264",
            "videoQuality":"balanced","videoResolution":"source","outputDir":null}"#;
        assert!(serde_json::from_str::<ConvertOptions>(json).is_err());
    }

    #[test]
    fn hanya_ekstensi_video() {
        assert!(matches!(
            input_file(r"C:\lagu.mp3").unwrap_err().message(),
            Message::UnsupportedFile { .. }
        ));
        // Ekstensi kamera dikenali (huruf besar/kecil), lalu ditolak karena file tidak ada.
        for ext in [
            "MTS", "m2ts", "MOD", "tod", "mxf", "dv", "vob", "3gp", "wmv",
        ] {
            let error = input_file(&format!(r"C:\tidak-ada.{ext}")).unwrap_err();
            assert_eq!(error.message(), Message::FileNotFound);
        }
    }
}
