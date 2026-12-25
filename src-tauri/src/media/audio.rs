//! Argumen ffmpeg untuk mengambil audio.

use serde::Deserialize;

use super::tracks::{self, SelectedTrack};
use super::{input_prefix, output_suffix, strings};
use crate::model::{AudioFormat, AudioStreamInfo, WavDepth};
use crate::rules::RULES;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioJob {
    pub input_path: String,
    /// File sementara milik aplikasi (lihat convert), jadi `-y` tidak pernah menimpa file pengguna.
    pub output_path: String,
    pub format: AudioFormat,
    pub bitrate: u32,
    /// 0 = tidak diketahui.
    pub duration_sec: f64,
    /// Bentuk audio yang akan ditulis (trek terpilih, sesudah digabung).
    pub audio: Option<AudioStreamInfo>,
    /// Kosong = trek pertama; lebih dari satu = digabung ke stereo.
    #[serde(default)]
    pub tracks: Vec<SelectedTrack>,
    #[serde(default)]
    pub wav_depth: WavDepth,
    /// Filter normalisasi volume (lihat `loudness`).
    #[serde(default)]
    pub normalize: Option<String>,
}

/// WAV standar: PCM 16-bit (atau 24-bit jika diminta), maks. stereo 48 kHz, tanpa metadata.
fn wav_args(job: &AudioJob) -> Vec<String> {
    let codec = match job.wav_depth {
        WavDepth::Pcm16 => "pcm_s16le",
        WavDepth::Pcm24 => "pcm_s24le",
    };
    let mut args = strings(&["-c:a", codec]);
    let target = job.audio.map(|source| RULES.wav_target(source));
    if let (Some(source), Some(target)) = (job.audio, target) {
        if target.channels != source.channels {
            args.extend(["-ac".into(), target.channels.to_string()]);
        }
        if target.sample_rate != source.sample_rate {
            args.extend(["-ar".into(), target.sample_rate.to_string()]);
        }
    }
    // Ukuran tidak bisa dihitung → pilih aman: RF64 jika ternyata lebih dari 4 GiB.
    let bytes = match target {
        Some(target) if job.duration_sec > 0.0 => {
            RULES.wav_data_bytes(target, job.duration_sec, job.wav_depth)
        }
        _ => f64::INFINITY,
    };
    if bytes > RULES.audio.wav.rf64_threshold_bytes {
        args.extend(strings(&["-rf64", "auto"]));
    }
    // Chunk LIST/INFO bisa tampil aneh di sebagian aplikasi; tanpa metadata dan tag encoder,
    // header jadi bentuk standar 44 byte yang dibaca semua software.
    args.extend(strings(&[
        "-map_metadata",
        "-1",
        "-fflags",
        "+bitexact",
        "-f",
        "wav",
    ]));
    args
}

/// Muxer (`-f`) ditulis eksplisit karena ffmpeg menulis ke `.part`.
fn codec_args(job: &AudioJob) -> Vec<String> {
    let bitrate = format!("{}k", job.bitrate);
    match job.format {
        AudioFormat::Mp3 => strings(&["-c:a", "libmp3lame", "-b:a", &bitrate, "-f", "mp3"]),
        AudioFormat::M4a => strings(&[
            "-c:a",
            "aac",
            "-b:a",
            &bitrate,
            "-movflags",
            "+faststart",
            "-f",
            "ipod",
        ]),
        AudioFormat::Wav => wav_args(job),
        AudioFormat::Flac => strings(&["-c:a", "flac", "-f", "flac"]),
    }
}

/// Ambil trek audio terpilih dari video.
pub fn args(job: &AudioJob) -> Vec<String> {
    let mut args = input_prefix(&job.input_path);
    args.extend(tracks::map_args(
        &job.tracks,
        job.tracks.len() > 1,
        std::slice::from_ref(&job.normalize),
    ));
    args.push("-vn".into());
    args.extend(codec_args(job));
    args.extend(output_suffix(&job.output_path));
    args
}
