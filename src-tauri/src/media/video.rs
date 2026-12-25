//! Argumen ffmpeg untuk menghasilkan MP4, atau MOV untuk format editing dan DXV.

use super::tracks::{self, SelectedTrack};
use super::{input_prefix, output_suffix, strings};
use serde::Deserialize;

use crate::model::{
    AudioStreamInfo, ScreenFit, VideoDepth, VideoFormat, VideoQuality, VideoResolution,
    VideoStreamInfo,
};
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
    /// Kosong = trek audio pertama.
    #[serde(default)]
    pub tracks: Vec<SelectedTrack>,
    /// Gabungkan beberapa trek jadi satu stereo.
    #[serde(default)]
    pub mix: bool,
    #[serde(default)]
    pub timecode: Option<String>,
    /// Sumber tanpa keterangan matriks warna yang harus dibaca sebagai BT.709.
    #[serde(default)]
    pub assume_bt709: bool,
    /// Filter normalisasi volume per trek hasil (lihat `loudness`).
    #[serde(default)]
    pub normalize: Vec<Option<String>>,
}

/// Ukuran layar acara untuk hasil DXV.
#[derive(Debug, Clone, Copy, Deserialize)]
pub struct Screen {
    pub width: u32,
    pub height: u32,
    pub fit: ScreenFit,
}

/// Encoder video di GPU.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum GpuEncoder {
    Nvenc,
    Qsv,
    Amf,
}

impl GpuEncoder {
    pub const ALL: [Self; 3] = [Self::Nvenc, Self::Qsv, Self::Amf];

    /// Nama encoder ffmpeg, mis. "h264_nvenc".
    pub fn encoder(self, codec: VideoFormat) -> String {
        let family = if codec == VideoFormat::H265 {
            "hevc"
        } else {
            "h264"
        };
        let vendor = match self {
            Self::Nvenc => "nvenc",
            Self::Qsv => "qsv",
            Self::Amf => "amf",
        };
        format!("{family}_{vendor}")
    }
}

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EncodeOptions {
    /// H.264, H.265, ProRes, DNxHR, atau DXV (`Copy` diperlakukan sebagai H.264).
    pub codec: VideoFormat,
    pub quality: VideoQuality,
    pub resolution: VideoResolution,
    #[serde(default)]
    pub depth: VideoDepth,
    #[serde(default)]
    pub double_rate: bool,
    /// `None` = encoder CPU.
    #[serde(default)]
    pub gpu: Option<GpuEncoder>,
    /// Hanya DXV; `None` = ukuran sumber.
    #[serde(default)]
    pub screen: Option<Screen>,
}

/// ProRes dan DNxHR: file besar, warna 4:2:2, audio PCM, untuk diedit lagi.
pub fn is_editing(codec: VideoFormat) -> bool {
    matches!(codec, VideoFormat::Prores | VideoFormat::Dnxhr)
}

/// Format yang ditulis ke MOV dengan audio PCM.
pub fn is_mov(codec: VideoFormat) -> bool {
    is_editing(codec) || codec == VideoFormat::Dxv
}

/// Pengganti "tanpa batas" di rumus scale; lebih besar dari resolusi video mana pun.
const NO_LIMIT: u32 = 100_000;

/// HDR → SDR: linear → BT.709 lalu tonemap Hable, agar warna tidak pucat di layar biasa.
const HDR_TO_SDR: &str = "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,\
tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv";

/// Piksel persegi (DV/DVD anamorfik dilebarkan), sisi pendek ≤ batas, dimensi genap, tidak
/// memperbesar. Ekspresi ffmpeg (bukan angka dari probe) karena rotasi video HP baru
/// diterapkan ffmpeg sebelum filter. Rumusnya sama dengan `outputDimensions` di TypeScript.
fn scale_filter(resolution: VideoResolution) -> String {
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

/// H.264/H.265 standar 8-bit 4:2:0; H.265 boleh 10-bit; format editing 4:2:2.
fn pixel_format(options: EncodeOptions) -> &'static str {
    match options.codec {
        VideoFormat::Prores => "yuv422p10le",
        VideoFormat::Dnxhr if options.quality == VideoQuality::High => "yuv422p10le",
        VideoFormat::Dnxhr => "yuv422p",
        // Encoder DXV hanya menerima RGB.
        VideoFormat::Dxv => "rgba",
        VideoFormat::H265 if options.depth == VideoDepth::Bit10 => "yuv420p10le",
        _ => "yuv420p",
    }
}

/// Menempatkan gambar (sudah berpiksel persegi) ke ukuran layar.
fn screen_filter(screen: Screen) -> Option<String> {
    let Screen { width, height, fit } = screen;
    let filled = |mode| format!("scale={width}:{height}:force_original_aspect_ratio={mode}");
    match fit {
        ScreenFit::Source => None,
        ScreenFit::Fit => Some(format!(
            "{},pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:black,setsar=1",
            filled("decrease")
        )),
        ScreenFit::Fill => Some(format!(
            "{},crop={width}:{height},setsar=1",
            filled("increase")
        )),
        ScreenFit::Stretch => Some(format!("scale={width}:{height},setsar=1")),
    }
}

/// Deinterlace → ukuran → HDR ke SDR → format piksel → ukuran layar.
fn filters(job: &VideoJob, options: EncodeOptions) -> String {
    let video = job.video.as_ref();
    let interlaced = video.is_some_and(|v| v.interlaced);
    let deinterlace = if interlaced && options.double_rate {
        // Satu frame per field: 50i → 50p, gerak tetap mulus.
        "bwdif=mode=send_field:parity=auto:deint=all".to_string()
    } else {
        // Selalu ada: `interlaced` mengikuti tanda per frame dari decoder (frame progresif
        // dilewatkan), `all` jika probe yakin interlaced. send_frame: 50i → 25p.
        let deint = if interlaced { "all" } else { "interlaced" };
        format!("bwdif=mode=send_frame:parity=auto:deint={deint}")
    };
    // Skala dulu agar tonemap (berat, floating point) bekerja di gambar yang sudah kecil.
    let mut chain = vec![deinterlace, scale_filter(options.resolution)];
    if video.is_some_and(|v| v.hdr) {
        chain.push(HDR_TO_SDR.into());
    }
    if options.codec == VideoFormat::Dxv && job.assume_bt709 {
        chain.push("scale=in_color_matrix=bt709".into());
    }
    chain.push(format!("format={}", pixel_format(options)));
    // Sesudah format: di RGB, pad dan crop tidak terikat dimensi genap.
    chain.extend(options.screen.and_then(screen_filter));
    chain.join(",")
}

fn gpu_args(gpu: GpuEncoder, codec: VideoFormat, crf: &str) -> Vec<String> {
    let encoder = gpu.encoder(codec);
    let mut args = strings(&["-c:v", &encoder]);
    args.extend(match gpu {
        GpuEncoder::Nvenc => strings(&["-preset", "p5", "-rc", "vbr", "-cq", crf, "-b:v", "0"]),
        GpuEncoder::Qsv => strings(&["-preset", "medium", "-global_quality", crf]),
        GpuEncoder::Amf => strings(&["-rc", "cqp", "-qp_i", crf, "-qp_p", crf]),
    });
    args.extend(if codec == VideoFormat::H265 {
        strings(&["-tag:v", "hvc1"])
    } else {
        strings(&["-profile:v", "high"])
    });
    args
}

fn codec_args(options: EncodeOptions) -> Vec<String> {
    match options.codec {
        VideoFormat::Prores => {
            // 0 = Proxy, 2 = 422, 3 = 422 HQ.
            let profile = match options.quality {
                VideoQuality::Small => "0",
                VideoQuality::Balanced => "2",
                VideoQuality::High => "3",
            };
            strings(&[
                "-c:v",
                "prores_ks",
                "-profile:v",
                profile,
                "-vendor",
                "apl0",
            ])
        }
        VideoFormat::Dnxhr => {
            let profile = match options.quality {
                VideoQuality::Small => "dnxhr_lb",
                VideoQuality::Balanced => "dnxhr_sq",
                VideoQuality::High => "dnxhr_hqx",
            };
            strings(&["-c:v", "dnxhd", "-profile:v", profile])
        }
        // DXT1 ("Normal Quality, No Alpha") adalah satu-satunya varian di ffmpeg.
        VideoFormat::Dxv => strings(&["-c:v", "dxv", "-format", "dxt1"]),
        codec => {
            let codec = if codec == VideoFormat::H265 {
                VideoFormat::H265
            } else {
                VideoFormat::H264
            };
            let crf = RULES.video.crf[&codec][&options.quality].to_string();
            if let Some(gpu) = options.gpu {
                return gpu_args(gpu, codec, &crf);
            }
            if codec == VideoFormat::H265 {
                let mut args = strings(&[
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
                ]);
                if options.depth == VideoDepth::Bit10 {
                    args.extend(strings(&["-profile:v", "main10"]));
                }
                args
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
            }
        }
    }
}

fn encoder_args(options: EncodeOptions, video: Option<&VideoStreamInfo>) -> Vec<String> {
    let mut args = codec_args(options);
    // DXV berisi RGB; tag matriks YUV tidak berlaku.
    if video.is_some_and(|v| v.hdr) && options.codec != VideoFormat::Dxv {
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

/// Satu trek audio di file hasil: jumlah channel dan codec sumbernya.
struct OutputAudio {
    channels: u32,
    codec: String,
}

fn output_audio(job: &VideoJob) -> Vec<OutputAudio> {
    if job.mix && job.tracks.len() > 1 {
        // Hasil campuran sudah stereo dan selalu di-encode.
        return vec![OutputAudio {
            channels: 2,
            codec: String::new(),
        }];
    }
    if job.tracks.is_empty() {
        return vec![OutputAudio {
            channels: job.audio.map_or(0, |a| a.channels),
            codec: job.audio_codec.clone().unwrap_or_default(),
        }];
    }
    job.tracks
        .iter()
        .map(|track| OutputAudio {
            channels: track.channels,
            codec: track.codec.clone(),
        })
        .collect()
}

/// Argumen audio MP4: AAC stereo (5.1 di-downmix) agar keluar di semua perangkat. `copy` =
/// trek yang sudah AAC disalin apa adanya.
fn aac_args(job: &VideoJob, copy: bool) -> Vec<String> {
    let bitrate = format!("{}k", RULES.video.audio_bitrate_kbps);
    let outputs = output_audio(job);
    let mut args = Vec::new();
    for (index, audio) in outputs.iter().enumerate() {
        // Dengan satu trek, penunjuk trek tidak perlu.
        let spec = if outputs.len() == 1 {
            String::new()
        } else {
            format!(":{index}")
        };
        if copy && audio.codec == "aac" {
            args.extend([format!("-c:a{spec}"), "copy".into()]);
            continue;
        }
        args.extend([format!("-c:a{spec}"), "aac".into()]);
        args.extend([format!("-b:a{spec}"), bitrate.clone()]);
        if audio.channels > 2 {
            args.extend([
                format!("-ac{}{spec}", if spec.is_empty() { "" } else { ":a" }),
                "2".into(),
            ]);
        }
    }
    args
}

fn input_args(job: &VideoJob) -> Vec<String> {
    let mut args = input_prefix(&job.input_path);
    args.extend(strings(&["-map", "0:v:0"]));
    if job.has_audio {
        args.extend(tracks::map_args(&job.tracks, job.mix, &job.normalize));
    }
    args
}

/// PCM 16-bit, maksimal stereo: yang pasti diputar aplikasi pemutar layar.
fn playback_pcm_args(job: &VideoJob) -> Vec<String> {
    let mut args = strings(&["-c:a", "pcm_s16le"]);
    for (index, audio) in output_audio(job).iter().enumerate() {
        if audio.channels > 2 {
            args.extend([format!("-ac:a:{index}"), "2".into()]);
        }
    }
    args
}

/// `max_muxing_queue_size`: rekaman kamera sering punya audio yang mulai lebih lambat dari
/// video; tanpa ini ffmpeg bisa gagal "Too many packets buffered".
fn output_args(job: &VideoJob, mov: bool) -> Vec<String> {
    let mut args = Vec::new();
    if let Some(timecode) = &job.timecode {
        args.extend(["-timecode".into(), timecode.clone()]);
    }
    // faststart menulis ulang seluruh file; untuk file MOV yang besar tidak ada gunanya.
    if !mov {
        args.extend(strings(&["-movflags", "+faststart"]));
    }
    let muxer = if mov { "mov" } else { "mp4" };
    args.extend(strings(&["-max_muxing_queue_size", "9999", "-f", muxer]));
    args.extend(output_suffix(&job.output_path));
    args
}

/// Encode ulang: H.264/H.265 + AAC ke MP4, ProRes/DNxHR + PCM 24-bit ke MOV, atau DXV +
/// PCM 16-bit ke MOV.
pub fn encode_args(job: &VideoJob, options: EncodeOptions) -> Vec<String> {
    let mut args = input_args(job);
    args.extend(["-vf".into(), filters(job, options)]);
    args.extend(encoder_args(options, job.video.as_ref()));
    if job.has_audio {
        match options.codec {
            VideoFormat::Dxv => args.extend(playback_pcm_args(job)),
            codec if is_editing(codec) => args.extend(strings(&["-c:a", "pcm_s24le"])),
            _ => args.extend(aac_args(job, false)),
        }
    }
    args.extend(output_args(job, is_mov(options.codec)));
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
        args.extend(aac_args(job, true));
    }
    args.extend(output_args(job, false));
    args
}
