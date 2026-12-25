//! Aturan konversi dari `shared/rules.json`, sumber yang sama dengan yang dipakai UI
//! untuk perkiraan. Logikanya dijaga sama lewat `shared/rules.cases.json`.

use std::collections::HashMap;
use std::sync::LazyLock;

use serde::Deserialize;

use crate::model::{
    AudioFormat, AudioStreamInfo, Loudness, VideoFormat, VideoQuality, VideoResolution,
    VideoStreamInfo, WavDepth,
};
use crate::paths::extension_of;

pub static RULES: LazyLock<Rules> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../shared/rules.json"))
        .expect("shared/rules.json tidak valid")
});

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rules {
    pub video_extensions: Vec<String>,
    pub max_items: usize,
    pub audio: AudioRules,
    pub video: VideoRules,
    /// Target tiap pilihan normalisasi; `Off` tidak punya.
    pub loudness: HashMap<Loudness, LoudnessTarget>,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoudnessTarget {
    /// LUFS.
    pub integrated: f64,
    /// dBTP.
    pub true_peak: f64,
    /// LU.
    pub range: f64,
}

/// Batas lebar dan tinggi ukuran layar (DXV).
#[derive(Deserialize)]
pub struct ScreenRules {
    pub min: u32,
    pub max: u32,
}

#[derive(Deserialize)]
pub struct AudioRules {
    pub extensions: HashMap<AudioFormat, String>,
    pub bitrates: Vec<u32>,
    pub wav: WavRules,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WavRules {
    pub max_channels: u32,
    pub max_sample_rate: u32,
    /// Di atas ini header WAV biasa rusak (batas 4 GiB), jadi ditulis sebagai RF64.
    pub rf64_threshold_bytes: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoRules {
    pub extension: String,
    /// Wadah format editing (ProRes, DNxHR).
    pub editing_extension: String,
    pub audio_bitrate_kbps: u32,
    pub resolution_limit: HashMap<VideoResolution, Option<u32>>,
    pub crf: HashMap<VideoFormat, HashMap<VideoQuality, u32>>,
    pub copyable: HashMap<String, Vec<String>>,
    pub copy_safe_containers: Vec<String>,
    pub screen: ScreenRules,
}

impl Rules {
    pub fn audio_extension(&self, format: AudioFormat) -> &str {
        &self.audio.extensions[&format]
    }

    /// Bentuk audio WAV hasil: maks. stereo dan 48 kHz agar terbaca semua software.
    /// 88,2/176,4 kHz turun ke 44,1 kHz; 96/192 kHz ke 48 kHz.
    pub fn wav_target(&self, source: AudioStreamInfo) -> AudioStreamInfo {
        let wav = &self.audio.wav;
        let sample_rate = if source.sample_rate <= wav.max_sample_rate {
            source.sample_rate
        } else if source.sample_rate.is_multiple_of(44_100) {
            44_100
        } else {
            48_000
        };
        AudioStreamInfo {
            channels: source.channels.min(wav.max_channels),
            sample_rate,
        }
    }

    pub fn wav_data_bytes(
        &self,
        target: AudioStreamInfo,
        duration_sec: f64,
        depth: WavDepth,
    ) -> f64 {
        let bytes_per_sample = match depth {
            WavDepth::Pcm16 => 2,
            WavDepth::Pcm24 => 3,
        };
        f64::from(target.sample_rate * target.channels * bytes_per_sample) * duration_sec.max(0.0)
    }

    /// Aman disalin ke MP4 tanpa encode ulang: codec + pixel format yang diputar semua
    /// perangkat, dan wadah sumber yang menyimpan waktu frame dengan benar (AVI tidak).
    pub fn can_copy_video(&self, video: Option<&VideoStreamInfo>, input_path: &str) -> bool {
        let Some(video) = video else { return false };
        let safe_pixels = self
            .video
            .copyable
            .get(&video.codec)
            .is_some_and(|formats| formats.contains(&video.pixel_format));
        safe_pixels
            && self
                .video
                .copy_safe_containers
                .contains(&extension_of(input_path))
    }
}
