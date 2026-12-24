//! Konversi satu item antrian: memilih jalur audio/video dan fallback salin → encode.

use std::path::{Path, PathBuf};

use tokio_util::sync::CancellationToken;

use crate::error::{AppError, Result};
use crate::media::audio::{self, AudioJob};
use crate::media::convert::{self, Conversion};
use crate::media::probe::MediaInfo;
use crate::media::tools::Tools;
use crate::media::video::{self, EncodeOptions, VideoJob};
use crate::model::{
    ConvertOptions, Message, OutputKind, VideoFormat, VideoQuality, VideoResolution,
};
use crate::paths::resolve_output_path;
use crate::rules::RULES;

pub struct JobResult {
    pub output_path: PathBuf,
    pub note: Option<Message>,
}

/// Konteks satu konversi, supaya fungsi di bawah tidak saling mengoper banyak argumen.
pub struct Job<'a> {
    pub tools: &'a Tools,
    pub input: &'a Path,
    pub info: &'a MediaInfo,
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

    fn input_string(&self) -> String {
        self.input.to_string_lossy().into_owned()
    }

    fn output_path(&self, extension: &str) -> PathBuf {
        resolve_output_path(self.input, extension, self.options.output_dir.as_deref())
    }

    async fn to_audio(&self, on_progress: &mut (dyn FnMut(f64) + Send)) -> Result<JobResult> {
        if !self.info.has_audio {
            return Err(Message::NoAudioTrack.into());
        }
        let format = self.options.format;
        let conversion = Conversion {
            output: self.output_path(RULES.audio_extension(format)),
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
                audio: self.info.audio,
            })
        };
        let output_path =
            convert::run(self.tools, conversion, build, self.cancel, on_progress).await?;
        Ok(JobResult {
            output_path,
            note: None,
        })
    }

    async fn to_video(&self, on_progress: &mut (dyn FnMut(f64) + Send)) -> Result<JobResult> {
        let Some(source) = &self.info.video else {
            return Err(Message::NoVideoTrack.into());
        };
        if self.options.video_format != VideoFormat::Copy {
            let encode = EncodeOptions {
                codec: self.options.video_format,
                quality: self.options.video_quality,
                resolution: self.options.video_resolution,
            };
            let output_path = self.mp4(Some(encode), on_progress).await?;
            return Ok(JobResult {
                output_path,
                note: None,
            });
        }

        if RULES.can_copy_video(Some(source), &self.input_string()) {
            match self.mp4(None, on_progress).await {
                Ok(output_path) => {
                    return Ok(JobResult {
                        output_path,
                        note: None,
                    });
                }
                Err(AppError::Cancelled) => return Err(AppError::Cancelled),
                // Salin gagal (mis. timestamp rusak di file kamera): ulangi dengan encode.
                Err(_) => {}
            }
        }
        let fallback = EncodeOptions {
            codec: VideoFormat::H264,
            quality: VideoQuality::Balanced,
            resolution: VideoResolution::Source,
        };
        let output_path = self.mp4(Some(fallback), on_progress).await?;
        let note = Message::CopyFallback {
            codec: source.codec.clone(),
        };
        Ok(JobResult {
            output_path,
            note: Some(note),
        })
    }

    /// Hasilkan MP4: `None` = salin, `Some` = encode.
    async fn mp4(
        &self,
        encode: Option<EncodeOptions>,
        on_progress: &mut (dyn FnMut(f64) + Send),
    ) -> Result<PathBuf> {
        let conversion = Conversion {
            output: self.output_path(&RULES.video.extension),
            duration_sec: self.info.duration,
            verify_against: Some(self.info),
        };
        let build = |output_path| {
            let job = VideoJob {
                input_path: self.input_string(),
                output_path,
                has_audio: self.info.has_audio,
                audio: self.info.audio,
                audio_codec: self.info.audio_codec.clone(),
                video: self.info.video.clone(),
            };
            match encode {
                Some(options) => video::encode_args(&job, options),
                None => video::copy_args(&job),
            }
        };
        convert::run(self.tools, conversion, build, self.cancel, on_progress).await
    }
}
