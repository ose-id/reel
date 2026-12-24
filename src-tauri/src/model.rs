//! Data yang melewati batas frontend ↔ Rust. Ini sumber tunggal tipenya: `cargo test`
//! menghasilkan file TypeScript di `src/bindings/` (jangan diedit manual).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum OutputKind {
    Audio,
    Video,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum AudioFormat {
    Mp3,
    M4a,
    Wav,
    Flac,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum VideoFormat {
    H264,
    H265,
    /// Pindah wadah tanpa encode ulang.
    Copy,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum VideoQuality {
    Small,
    Balanced,
    High,
}

/// Batas sisi pendek gambar hasil.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[ts(export)]
pub enum VideoResolution {
    #[serde(rename = "source")]
    Source,
    #[serde(rename = "1080")]
    P1080,
    #[serde(rename = "720")]
    P720,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ConvertOptions {
    pub kind: OutputKind,
    pub format: AudioFormat,
    /// kbps; hanya dipakai format audio lossy.
    pub bitrate: u32,
    pub video_format: VideoFormat,
    pub video_quality: VideoQuality,
    pub video_resolution: VideoResolution,
    /// `None` = folder yang sama dengan file asli.
    pub output_dir: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct AudioStreamInfo {
    pub channels: u32,
    pub sample_rate: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct VideoStreamInfo {
    /// Nama codec ffprobe, mis. "h264", "hevc", "mpeg2video", "dvvideo".
    pub codec: String,
    pub width: u32,
    pub height: u32,
    /// Rasio piksel (SAR); 1 = persegi. DV/DVD anamorfik ≠ 1.
    pub sample_aspect: f64,
    /// 0 = tidak diketahui.
    pub fps: f64,
    pub interlaced: bool,
    /// `true` hanya jika ffprobe yakin progresif; `false` = interlaced atau tidak diketahui.
    pub progressive: bool,
    /// HDR (PQ/HLG).
    pub hdr: bool,
    pub pixel_format: String,
}

/// File yang lolos pemeriksaan dan masuk antrian.
#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ProbedFile {
    pub path: String,
    pub name: String,
    #[ts(type = "number")]
    pub size: u64,
    pub duration: f64,
    pub has_audio: bool,
    pub audio: Option<AudioStreamInfo>,
    pub video: Option<VideoStreamInfo>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct RejectedFile {
    pub path: String,
    pub name: String,
    pub reason: Message,
}

#[derive(Debug, Clone, Default, Serialize, TS)]
#[ts(export)]
pub struct ProbeResult {
    pub accepted: Vec<ProbedFile>,
    pub rejected: Vec<RejectedFile>,
}

#[derive(Debug, Clone, Deserialize, TS)]
#[ts(export)]
pub struct QueueItem {
    pub id: String,
    pub path: String,
}

#[derive(Debug, Clone, Deserialize, TS)]
#[ts(export)]
pub struct StartQueueRequest {
    pub items: Vec<QueueItem>,
    pub options: ConvertOptions,
    /// Bahasa UI, untuk notifikasi Windows.
    pub locale: Locale,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum Locale {
    En,
    Id,
}

/// Bagian permintaan yang bermasalah.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum PathField {
    File,
    OutputDir,
}

/// Pesan untuk pengguna berupa kode; teksnya ada di kamus frontend (`src/i18n/`).
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(tag = "code", rename_all = "camelCase")]
#[ts(export)]
pub enum Message {
    Cancelled,
    NoAudioTrack,
    NoVideoTrack,
    NoMediaStreams,
    UnsupportedFile {
        extensions: String,
    },
    FileNotFound,
    InvalidPath {
        field: PathField,
    },
    PathNotAbsolute {
        field: PathField,
    },
    OutputDirNotFound,
    InvalidQueue,
    InvalidItem,
    DuplicateItem,
    InvalidBitrate,
    QueueBusy,
    CorruptMedia,
    PermissionDenied,
    DiskFull,
    FfmpegFailed {
        exit: String,
        detail: String,
    },
    ProcessStart {
        detail: String,
    },
    ResultMissingVideo,
    ResultMissingAudio,
    /// Durasi dalam detik.
    ResultIncomplete {
        output: f64,
        source: f64,
    },
    NoFreeName,
    FileAccess {
        detail: String,
    },
    ToolsCorrupt,
    ToolsUnavailable {
        detail: String,
    },
    OpenFolderFailed {
        detail: String,
    },
    /// Mode salin tidak bisa dipakai, video di-encode ulang.
    CopyFallback {
        codec: String,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum JobStatus {
    Waiting,
    Processing,
    Done,
    Failed,
    Cancelled,
}

#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JobUpdate {
    pub id: String,
    pub status: JobStatus,
    /// 0..1
    pub progress: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub output_path: Option<String>,
    /// Ukuran file hasil (byte), dikirim saat status `done`.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub output_size: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub error: Option<Message>,
    /// Keterangan untuk pengguna, mis. mode salin yang terpaksa encode ulang.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub note: Option<Message>,
}

impl JobUpdate {
    pub fn new(id: impl Into<String>, status: JobStatus, progress: f64) -> Self {
        Self {
            id: id.into(),
            status,
            progress,
            output_path: None,
            output_size: None,
            error: None,
            note: None,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct QueueSummary {
    pub succeeded: u32,
    pub failed: u32,
    pub cancelled: u32,
    /// Folder output terakhir yang berhasil ditulis, untuk tombol "Buka folder output".
    pub last_output_dir: Option<String>,
}

impl QueueSummary {
    /// Judul dan isi notifikasi Windows, mis. "3 succeeded, 1 failed, 1 cancelled".
    pub fn notification(&self, locale: Locale) -> (&'static str, String) {
        let (title, succeeded, failed, cancelled) = match locale {
            Locale::En => ("Conversion finished", "succeeded", "failed", "cancelled"),
            Locale::Id => ("Konversi selesai", "berhasil", "gagal", "dibatalkan"),
        };
        let mut body = format!("{} {succeeded}, {} {failed}", self.succeeded, self.failed);
        if self.cancelled > 0 {
            body.push_str(&format!(", {} {cancelled}", self.cancelled));
        }
        (title, body)
    }
}
