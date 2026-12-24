//! Argumen ffmpeg untuk menghasilkan MP4.

use serde::Deserialize;

use crate::model::{AudioStreamInfo, VideoFormat, VideoQuality, VideoResolution, VideoStreamInfo};
use crate::rules::RULES;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoJob {
    pub input_path: String,
    /// File sementara milik aplikasi (lihat convert), jadi `-y` tidak pernah menimpa file pengguna.
    pub output_path: String,
    pub has_audio: bool,
    pub audio: Option<AudioStreamInfo>,
    pub audio_codec: Option<String>,
    pub video: Option<VideoStreamInfo>,
}

#[derive(Debug, Clone, Copy, Deserialize)]
pub struct EncodeOptions {
    /// H.264 atau H.265 (`Copy` diperlakukan sebagai H.264).
    pub codec: VideoFormat,
    pub quality: VideoQuality,
    pub resolution: VideoResolution,
}

/// Pengganti "tanpa batas" di rumus scale; lebih besar dari resolusi video mana pun.
const NO_LIMIT: u32 = 100_000;

/// HDR → SDR: linear → BT.709 lalu tonemap Hable, agar warna tidak pucat di layar biasa.
const HDR_TO_SDR: &str = "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,\
tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv";

fn strings(items: &[&str]) -> Vec<String> {
    items.iter().map(|item| (*item).to_string()).collect()
}

/// Piksel persegi (DV/DVD anamorfik dilebarkan), sisi pendek ≤ batas, dimensi genap, tidak
/// memperbesar. Ekspresi ffmpeg (bukan angka dari probe) karena rotasi video HP baru
/// diterapkan ffmpeg sebelum filter. Rumusnya sama dengan `outputDimensions` di TypeScript.
pub fn scale_filter(resolution: VideoResolution) -> String {
    let limit = RULES.video.resolution_limit[&resolution].unwrap_or(NO_LIMIT);
    let landscape = "gte(iw*sar,ih)";
    let width = format!(
        "if({landscape},trunc(min({limit},ih)*iw*sar/ih/2)*2,trunc(min({limit},iw*sar)/2)*2)"
    );
    let height = format!(
        "if({landscape},trunc(min({limit},ih)/2)*2,trunc(min({limit},iw*sar)*ih/(iw*sar)/2)*2)"
    );
    format!("scale=w='{width}':h='{height}',setsar=1")
}

/// Deinterlace → ukuran → HDR ke SDR → 8-bit 4:2:0 (diputar semua perangkat).
fn filters(video: Option<&VideoStreamInfo>, resolution: VideoResolution) -> String {
    // Deinterlace selalu ada: `interlaced` mengikuti tanda per frame dari decoder (frame
    // progresif dilewatkan), `all` jika probe yakin interlaced. send_frame: 50i → 25p.
    let deint = if video.is_some_and(|v| v.interlaced) {
        "all"
    } else {
        "interlaced"
    };
    let mut chain = vec![format!("bwdif=mode=send_frame:parity=auto:deint={deint}")];
    // Skala dulu agar tonemap (berat, floating point) bekerja di gambar yang sudah kecil.
    chain.push(scale_filter(resolution));
    if video.is_some_and(|v| v.hdr) {
        chain.push(HDR_TO_SDR.into());
    }
    chain.push("format=yuv420p".into());
    chain.join(",")
}

fn encoder_args(options: EncodeOptions, video: Option<&VideoStreamInfo>) -> Vec<String> {
    let codec = if options.codec == VideoFormat::H265 {
        VideoFormat::H265
    } else {
        VideoFormat::H264
    };
    let crf = RULES.video.crf[&codec][&options.quality].to_string();
    let mut args = if codec == VideoFormat::H265 {
        strings(&[
            "-c:v",
            "libx265",
            "-preset",
            "fast",
            "-crf",
            &crf,
            "-tag:v",
            "hvc1",
            "-x265-params",
            "log-level=error",
        ])
    } else {
        strings(&[
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            &crf,
            "-profile:v",
            "high",
        ])
    };
    if video.is_some_and(|v| v.hdr) {
        args.extend(strings(&[
            "-color_primaries",
            "bt709",
            "-color_trc",
            "bt709",
            "-colorspace",
            "bt709",
        ]));
    }
    args
}

/// AAC stereo (5.1 di-downmix) agar suaranya keluar di semua perangkat.
fn aac_args(audio: Option<AudioStreamInfo>) -> Vec<String> {
    let bitrate = format!("{}k", RULES.video.audio_bitrate_kbps);
    let mut args = strings(&["-c:a", "aac", "-b:a", &bitrate]);
    if audio.is_some_and(|a| a.channels > 2) {
        args.extend(strings(&["-ac", "2"]));
    }
    args
}

fn input_args(job: &VideoJob) -> Vec<String> {
    let mut args = strings(&[
        "-hide_banner",
        "-nostdin",
        "-v",
        "error",
        "-i",
        &job.input_path,
        "-map",
        "0:v:0",
    ]);
    if job.has_audio {
        args.extend(strings(&["-map", "0:a:0"]));
    }
    args
}

/// `max_muxing_queue_size`: rekaman kamera sering punya audio yang mulai lebih lambat dari
/// video; tanpa ini ffmpeg bisa gagal "Too many packets buffered".
fn output_args(job: &VideoJob) -> Vec<String> {
    strings(&[
        "-movflags",
        "+faststart",
        "-max_muxing_queue_size",
        "9999",
        "-f",
        "mp4",
        "-progress",
        "pipe:1",
        "-nostats",
        "-y",
        &job.output_path,
    ])
}

/// Encode ulang ke MP4 (H.264/H.265 + AAC).
pub fn encode_args(job: &VideoJob, options: EncodeOptions) -> Vec<String> {
    let mut args = input_args(job);
    args.extend([
        "-vf".into(),
        filters(job.video.as_ref(), options.resolution),
    ]);
    args.extend(encoder_args(options, job.video.as_ref()));
    if job.has_audio {
        args.extend(aac_args(job.audio));
    }
    args.extend(output_args(job));
    args
}

/// Salin video apa adanya ke MP4. Audio AAC ikut disalin; lainnya (AC-3 camcorder, PCM)
/// di-encode ke AAC karena tidak semua perangkat bisa memutarnya di MP4.
pub fn copy_args(job: &VideoJob) -> Vec<String> {
    let mut args = input_args(job);
    args.extend(strings(&["-c:v", "copy"]));
    // Tag hvc1 agar HEVC terbaca di perangkat Apple dan Windows.
    if job.video.as_ref().is_some_and(|v| v.codec == "hevc") {
        args.extend(strings(&["-tag:v", "hvc1"]));
    }
    if job.has_audio {
        if job.audio_codec.as_deref() == Some("aac") {
            args.extend(strings(&["-c:a", "copy"]));
        } else {
            args.extend(aac_args(job.audio));
        }
    }
    args.extend(output_args(job));
    args
}
