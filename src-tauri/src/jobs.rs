//! Konversi satu item antrian: memilih jalur audio/video, trek audio, dan fallback
//! (salin → encode, GPU → CPU).

use std::fs::{self, OpenOptions};
use std::path::{Path, PathBuf};

use tokio_util::sync::CancellationToken;

use crate::error::{AppError, Result};
use crate::media::audio::{self, AudioJob};
use crate::media::convert::{self, Conversion};
use crate::media::gpu;
use crate::media::probe::{self, MediaInfo};
use crate::media::tools::Tools;
use crate::media::tracks::SelectedTrack;
use crate::media::video::{self, EncodeOptions, GpuEncoder, VideoJob};
use crate::model::{
    AudioStreamInfo, ConvertOptions, Message, OutputKind, TrackMode, VideoDepth, VideoFormat,
    VideoQuality, VideoResolution,
};
use crate::paths::resolve_output_path;
use crate::rules::RULES;

/// Frame rate yang punya timecode standar; di luar ini muxer MP4/MOV bisa menolak.
const TIMECODE_RATES: [f64; 8] = [23.976, 24.0, 25.0, 29.97, 30.0, 50.0, 59.94, 60.0];

pub struct JobResult {
    /// Lebih dari satu jika trek audio dipisah.
    pub output_paths: Vec<PathBuf>,
    pub note: Option<Message>,
}

impl JobResult {
    fn single(output_path: PathBuf, note: Option<Message>) -> Self {
        Self {
            output_paths: vec![output_path],
            note,
        }
    }
}

/// Konteks satu konversi, supaya fungsi di bawah tidak saling mengoper banyak argumen.
pub struct Job<'a> {
    pub tools: &'a Tools,
    /// Potongan pertama (atau satu-satunya) rekaman.
    pub input: &'a Path,
    /// Potongan lanjutan yang disambung.
    pub parts: &'a [PathBuf],
    /// Durasi sudah termasuk semua potongan.
    pub info: &'a MediaInfo,
    /// Trek audio pilihan pengguna; kosong = trek pertama.
    pub tracks: &'a [SelectedTrack],
    pub options: &'a ConvertOptions,
    pub cancel: &'a CancellationToken,
}

impl Job<'_> {
    pub async fn run(&self, on_progress: &mut (dyn FnMut(f64) + Send)) -> Result<JobResult> {
        match self.options.kind {
            OutputKind::Audio => self.to_audio(on_progress).await,
            OutputKind::Video => self.to_video(on_progress).await,
        }
    }

    /// Argumen `-i`. Potongan MPEG-TS dari satu rekaman disambung byte demi byte, sama seperti
    /// kamera memotongnya.
    fn input_string(&self) -> String {
        let first = self.input.to_string_lossy();
        if self.parts.is_empty() {
            return first.into_owned();
        }
        let mut url = format!("concat:{first}");
        for part in self.parts {
            url.push('|');
            url.push_str(&part.to_string_lossy());
        }
        url
    }

    fn output_path(&self, suffix: &str, extension: &str) -> PathBuf {
        resolve_output_path(
            self.input,
            suffix,
            extension,
            self.options.output_dir.as_deref(),
        )
    }

    /// Bentuk audio yang akan ditulis, untuk memilih header WAV yang aman.
    fn audio_shape(&self, tracks: &[SelectedTrack]) -> Option<AudioStreamInfo> {
        let Some(first) = tracks.first() else {
            return self.info.audio;
        };
        let shape = probe::shape(&self.info.audio_tracks[first.index as usize])?;
        Some(AudioStreamInfo {
            // Trek yang digabung selalu stereo.
            channels: if tracks.len() > 1 { 2 } else { shape.channels },
            sample_rate: shape.sample_rate,
        })
    }

    async fn audio_file(
        &self,
        tracks: &[SelectedTrack],
        suffix: &str,
        on_progress: &mut (dyn FnMut(f64) + Send),
    ) -> Result<PathBuf> {
        let format = self.options.format;
        let conversion = Conversion {
            output: self.output_path(suffix, RULES.audio_extension(format)),
            duration_sec: self.info.duration,
            verify_against: None,
        };
        let build = |output_path| {
            audio::args(&AudioJob {
                input_path: self.input_string(),
                output_path,
                format,
                bitrate: self.options.bitrate,
                duration_sec: self.info.duration,
                audio: self.audio_shape(tracks),
                tracks: tracks.to_vec(),
                wav_depth: self.options.wav_depth,
            })
        };
        convert::run(self.tools, conversion, build, self.cancel, on_progress).await
    }

    async fn to_audio(&self, on_progress: &mut (dyn FnMut(f64) + Send)) -> Result<JobResult> {
        if !self.info.has_audio {
            return Err(Message::NoAudioTrack.into());
        }
        if self.options.track_mode == TrackMode::Mix || self.tracks.len() < 2 {
            let output_path = self.audio_file(self.tracks, "", on_progress).await?;
            return Ok(JobResult::single(output_path, None));
        }

        // Satu file per trek.
        let count = self.tracks.len() as f64;
        let mut output_paths = Vec::new();
        for (done, track) in self.tracks.iter().enumerate() {
            let mut progress = |fraction: f64| on_progress((done as f64 + fraction) / count);
            let suffix = format!(" - track {}", track.index + 1);
            let single = std::slice::from_ref(track);
            match self.audio_file(single, &suffix, &mut progress).await {
                Ok(path) => output_paths.push(path),
                Err(err) => {
                    // Semua atau tidak sama sekali; yang dihapus hanya file buatan job ini.
                    for path in &output_paths {
                        let _ = fs::remove_file(path);
                    }
                    return Err(err);
                }
            }
        }
        Ok(JobResult {
            output_paths,
            note: None,
        })
    }

    async fn to_video(&self, on_progress: &mut (dyn FnMut(f64) + Send)) -> Result<JobResult> {
        let Some(source) = &self.info.video else {
            return Err(Message::NoVideoTrack.into());
        };
        let options = self.options;
        if options.video_format != VideoFormat::Copy {
            let encode = EncodeOptions {
                codec: options.video_format,
                quality: options.video_quality,
                resolution: options.video_resolution,
                depth: options.video_depth,
                double_rate: options.double_rate,
                gpu: None,
            };
            return self.encode(encode, on_progress).await;
        }

        if RULES.can_copy_video(Some(source), &self.input.to_string_lossy()) {
            match self.video_file(None, on_progress).await {
                Ok(output_path) => return Ok(JobResult::single(output_path, None)),
                Err(AppError::Cancelled) => return Err(AppError::Cancelled),
                // Salin gagal (mis. timestamp rusak di file kamera): ulangi dengan encode.
                Err(_) => {}
            }
        }
        let fallback = EncodeOptions {
            codec: VideoFormat::H264,
            quality: VideoQuality::Balanced,
            resolution: VideoResolution::Source,
            depth: VideoDepth::Bit8,
            double_rate: false,
            gpu: None,
        };
        let output_path = self.video_file(Some(fallback), on_progress).await?;
        let note = Message::CopyFallback {
            codec: source.codec.clone(),
        };
        Ok(JobResult::single(output_path, Some(note)))
    }

    /// Encode, lewat GPU jika diminta dan bisa. Gagal di GPU diulang di CPU.
    async fn encode(
        &self,
        options: EncodeOptions,
        on_progress: &mut (dyn FnMut(f64) + Send),
    ) -> Result<JobResult> {
        let gpu_capable = match options.codec {
            VideoFormat::H264 => true,
            VideoFormat::H265 => options.depth == VideoDepth::Bit8,
            _ => false,
        };
        let mut note = None;
        if self.options.use_gpu && gpu_capable {
            let encoder: Option<GpuEncoder> =
                gpu::detect(self.tools, options.codec, self.cancel).await;
            if let Some(gpu) = encoder {
                let with_gpu = EncodeOptions {
                    gpu: Some(gpu),
                    ..options
                };
                match self.video_file(Some(with_gpu), on_progress).await {
                    Ok(output_path) => return Ok(JobResult::single(output_path, None)),
                    Err(AppError::Cancelled) => return Err(AppError::Cancelled),
                    Err(_) => {}
                }
            }
            note = Some(Message::GpuFallback);
        }
        let output_path = self.video_file(Some(options), on_progress).await?;
        Ok(JobResult::single(output_path, note))
    }

    fn timecode(&self) -> Option<String> {
        let fps = self.info.video.as_ref()?.fps;
        TIMECODE_RATES
            .iter()
            .any(|rate| (rate - fps).abs() < 0.01)
            .then(|| self.info.timecode.clone())
            .flatten()
    }

    /// Hasilkan file video: `None` = salin, `Some` = encode.
    async fn video_file(
        &self,
        encode: Option<EncodeOptions>,
        on_progress: &mut (dyn FnMut(f64) + Send),
    ) -> Result<PathBuf> {
        let editing = encode.is_some_and(|options| video::is_editing(options.codec));
        let extension = if editing {
            &RULES.video.editing_extension
        } else {
            &RULES.video.extension
        };
        let conversion = Conversion {
            output: self.output_path("", extension),
            duration_sec: self.info.duration,
            verify_against: Some(self.info),
        };
        let build = |output_path| {
            let job = VideoJob {
                input_path: self.input_string(),
                output_path,
                has_audio: self.info.has_audio,
                audio: self.info.audio,
                audio_codec: self
                    .info
                    .audio_tracks
                    .first()
                    .map(|track| track.codec.clone()),
                video: self.info.video.clone(),
                tracks: self.tracks.to_vec(),
                mix: self.options.track_mode == TrackMode::Mix,
                timecode: self.timecode(),
            };
            match encode {
                Some(options) => video::encode_args(&job, options),
                None => video::copy_args(&job),
            }
        };
        let output = convert::run(self.tools, conversion, build, self.cancel, on_progress).await?;
        keep_recording_date(self.input, &output);
        Ok(output)
    }
}

/// Tanggal file hasil = tanggal rekaman sumber, supaya urutan di folder dan editor tetap benar.
/// Gagal mengaturnya (mis. di drive jaringan) tidak membuat konversi gagal.
fn keep_recording_date(source: &Path, output: &Path) {
    let Ok(modified) = fs::metadata(source).and_then(|meta| meta.modified()) else {
        return;
    };
    if let Ok(file) = OpenOptions::new().write(true).open(output) {
        let _ = file.set_modified(modified);
    }
}
