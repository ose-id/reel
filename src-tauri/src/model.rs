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
    /// Apple ProRes 422 dalam MOV, untuk editing.
    Prores,
    /// Avid DNxHR dalam MOV, untuk editing.
    Dnxhr,
    /// Resolume DXV (DXT1, tanpa alpha) dalam MOV, untuk diputar di layar acara.
    Dxv,
}

/// Cara gambar ditempatkan di ukuran layar (DXV).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum ScreenFit {
    /// Ukuran sumber; lebar dan tinggi layar diabaikan.
    #[default]
    Source,
    /// Seluruh gambar tampil, sisanya hitam.
    Fit,
    /// Layar penuh, bagian yang lewat dipotong.
    Fill,
    /// Layar penuh, perbandingan sisi diubah.
    Stretch,
}

/// Normalisasi volume (angka target di `shared/rules.json`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum Loudness {
    #[default]
    Off,
    /// -14 LUFS, untuk diunggah.
    Online,
    /// -23 LUFS (EBU R128), untuk siaran.
    Broadcast,
}

/// Kedalaman bit WAV hasil.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[ts(export)]
pub enum WavDepth {
    #[default]
    #[serde(rename = "16")]
    Pcm16,
    #[serde(rename = "24")]
    Pcm24,
}

/// Beberapa trek audio terpilih: digabung ke stereo, atau dipertahankan terpisah
/// (satu file per trek untuk hasil audio, beberapa trek untuk hasil video).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum TrackMode {
    #[default]
    Mix,
    Split,
}

/// Kedalaman bit H.265. H.264 selalu 8-bit agar diputar semua perangkat.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[ts(export)]
pub enum VideoDepth {
    #[default]
    #[serde(rename = "8")]
    Bit8,
    #[serde(rename = "10")]
    Bit10,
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
    pub wav_depth: WavDepth,
    pub track_mode: TrackMode,
    pub video_depth: VideoDepth,
    /// Ukuran layar hasil DXV.
    pub screen_fit: ScreenFit,
    pub screen_width: u32,
    pub screen_height: u32,
    pub loudness: Loudness,
    /// Sumber interlaced jadi 50p/60p (satu frame per field), bukan 25p/30p.
    pub double_rate: bool,
    /// Encode H.264/H.265 lewat GPU jika tersedia.
    pub use_gpu: bool,
    /// Tulis laporan CSV setelah antrian selesai.
    pub save_report: bool,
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

/// Satu trek audio di file sumber.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct AudioTrackInfo {
    /// 0 = tidak diketahui.
    pub channels: u32,
    /// 0 = tidak diketahui.
    pub sample_rate: u32,
    pub codec: String,
    /// Judul atau bahasa dari metadata, jika ada.
    pub label: Option<String>,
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
    /// Trek audio pertama, untuk perkiraan.
    pub audio: Option<AudioStreamInfo>,
    pub audio_tracks: Vec<AudioTrackInfo>,
    pub video: Option<VideoStreamInfo>,
    /// Waktu mulai dalam aliran (detik); dipakai mengenali potongan rekaman yang bersambung.
    pub start_time: f64,
}

/// Hasil membuka folder yang diseret menjadi daftar file.
#[derive(Debug, Clone, Default, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ExpandResult {
    pub files: Vec<String>,
    /// Ada folder yang tidak berisi video sama sekali.
    pub empty_folder: bool,
    /// Daftar dipotong karena melebihi batas antrian.
    pub truncated: bool,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct RejectedFile {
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
    /// Potongan lanjutan dari rekaman yang sama, disambung setelah `path`.
    #[serde(default)]
    pub parts: Vec<String>,
    /// Nomor trek audio (0 = pertama) yang diambil; kosong = trek pertama saja.
    #[serde(default)]
    pub tracks: Vec<u32>,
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
    InvalidScreenSize,
    TrackNotFound,
    /// Encode GPU gagal, dipakai encoder CPU.
    GpuFallback,
    /// Audio senyap atau terlalu pendek untuk diukur; volumenya dibiarkan.
    LoudnessSkipped,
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
    /// Jumlah file hasil jika lebih dari satu (trek dipisah).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub output_count: Option<u32>,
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
            output_count: None,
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
    /// Laporan CSV yang ditulis, jika diminta.
    pub report_path: Option<String>,
}
