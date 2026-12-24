//! Membaca info file dengan ffprobe.

use std::path::Path;

use serde::Deserialize;
use tokio_util::sync::CancellationToken;

use super::process;
use super::tools::Tools;
use crate::error::{AppError, Result};
use crate::model::Message;
use crate::model::{AudioStreamInfo, VideoStreamInfo};

#[derive(Debug, Clone, Default)]
pub struct MediaInfo {
    pub duration: f64,
    pub has_audio: bool,
    /// Trek audio pertama (yang dikonversi); `None` jika channel/sample rate tidak terbaca.
    pub audio: Option<AudioStreamInfo>,
    pub audio_codec: Option<String>,
    /// Trek video pertama (bukan cover art).
    pub video: Option<VideoStreamInfo>,
}

#[derive(Deserialize)]
struct ProbeOutput {
    format: Option<ProbeFormat>,
    #[serde(default)]
    streams: Vec<ProbeStream>,
}

#[derive(Deserialize)]
struct ProbeFormat {
    duration: Option<String>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct ProbeStream {
    codec_type: String,
    codec_name: Option<String>,
    channels: Option<u32>,
    sample_rate: Option<String>,
    width: Option<u32>,
    height: Option<u32>,
    sample_aspect_ratio: Option<String>,
    avg_frame_rate: Option<String>,
    r_frame_rate: Option<String>,
    field_order: Option<String>,
    color_transfer: Option<String>,
    pix_fmt: Option<String>,
    disposition: Option<Disposition>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Disposition {
    attached_pic: u8,
}

const ENTRIES: &str = "format=duration:stream=codec_type,codec_name,channels,sample_rate,width,height,\
sample_aspect_ratio,avg_frame_rate,r_frame_rate,field_order,color_transfer,pix_fmt:stream_disposition=attached_pic";

const INTERLACED_FIELD_ORDERS: [&str; 4] = ["tt", "bb", "tb", "bt"];
/// PQ (HDR10, Dolby Vision) dan HLG (iPhone, kamera HP).
const HDR_TRANSFERS: [&str; 2] = ["smpte2084", "arib-std-b67"];

fn positive(value: Option<f64>) -> f64 {
    value.filter(|n| n.is_finite() && *n > 0.0).unwrap_or(0.0)
}

/// "30000/1001" → 29,97; "0/0" atau kosong → 0.
fn parse_ratio(value: Option<&str>, separator: char) -> f64 {
    let ratio = value
        .and_then(|v| v.split_once(separator))
        .and_then(|(num, den)| Some((num.parse::<f64>().ok()?, den.parse::<f64>().ok()?)))
        .filter(|(_, den)| *den > 0.0)
        .map(|(num, den)| num / den);
    positive(ratio)
}

fn video_info(stream: &ProbeStream) -> Option<VideoStreamInfo> {
    let width = stream.width.filter(|w| *w > 0)?;
    let height = stream.height.filter(|h| *h > 0)?;
    let field_order = stream.field_order.as_deref().unwrap_or_default();
    let sample_aspect = parse_ratio(stream.sample_aspect_ratio.as_deref(), ':');
    let average_fps = parse_ratio(stream.avg_frame_rate.as_deref(), '/');
    Some(VideoStreamInfo {
        codec: stream.codec_name.clone().unwrap_or_default(),
        width,
        height,
        sample_aspect: if sample_aspect > 0.0 {
            sample_aspect
        } else {
            1.0
        },
        fps: if average_fps > 0.0 {
            average_fps
        } else {
            parse_ratio(stream.r_frame_rate.as_deref(), '/')
        },
        interlaced: INTERLACED_FIELD_ORDERS.contains(&field_order),
        progressive: field_order == "progressive",
        hdr: stream
            .color_transfer
            .as_deref()
            .is_some_and(|t| HDR_TRANSFERS.contains(&t)),
        pixel_format: stream.pix_fmt.clone().unwrap_or_default(),
    })
}

pub fn parse(json: &str) -> Result<MediaInfo> {
    let data: ProbeOutput =
        serde_json::from_str(json).map_err(|_| AppError::from(Message::CorruptMedia))?;
    let audio_stream = data.streams.iter().find(|s| s.codec_type == "audio");
    // Cover art (mis. di MP4/MKV) tercatat sebagai stream video; bukan video sungguhan.
    let video_stream = data.streams.iter().find(|s| {
        s.codec_type == "video" && s.disposition.as_ref().is_none_or(|d| d.attached_pic != 1)
    });

    let channels = audio_stream.and_then(|s| s.channels).filter(|c| *c > 0);
    let sample_rate = audio_stream
        .and_then(|s| s.sample_rate.as_deref()?.parse::<u32>().ok())
        .filter(|rate| *rate > 0);

    Ok(MediaInfo {
        duration: positive(data.format.and_then(|f| f.duration?.parse().ok())),
        has_audio: audio_stream.is_some(),
        audio: channels
            .zip(sample_rate)
            .map(|(channels, sample_rate)| AudioStreamInfo {
                channels,
                sample_rate,
            }),
        audio_codec: audio_stream.and_then(|s| s.codec_name.clone()),
        video: video_stream.and_then(video_info),
    })
}

pub async fn probe(tools: &Tools, path: &Path, cancel: &CancellationToken) -> Result<MediaInfo> {
    let args: Vec<String> = ["-v", "error", "-show_entries", ENTRIES, "-of", "json"]
        .into_iter()
        .map(String::from)
        .chain([path.to_string_lossy().into_owned()])
        .collect();
    parse(&process::capture(&tools.ffprobe, &args, cancel).await?)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn streams(streams: &str) -> MediaInfo {
        parse(&format!(
            r#"{{"format":{{"duration":"12.5"}},"streams":{streams}}}"#
        ))
        .unwrap()
    }

    #[test]
    fn durasi_dan_trek_audio_pertama() {
        let info = streams(
            r#"[{"codec_type":"video"},
                {"codec_type":"audio","channels":6,"sample_rate":"48000"},
                {"codec_type":"audio","channels":2,"sample_rate":"44100"}]"#,
        );
        assert_eq!(info.duration, 12.5);
        assert!(info.has_audio);
        assert_eq!(
            info.audio,
            Some(AudioStreamInfo {
                channels: 6,
                sample_rate: 48_000
            })
        );

        let silent = streams(r#"[{"codec_type":"video"}]"#);
        assert!(!silent.has_audio && silent.audio.is_none());
        let unreadable = streams(r#"[{"codec_type":"audio","sample_rate":"0"}]"#);
        assert!(unreadable.has_audio && unreadable.audio.is_none());
    }

    #[test]
    fn info_video_kamera_dan_cover_art_diabaikan() {
        let info = streams(
            r#"[{"codec_type":"video","codec_name":"mjpeg","width":600,"height":600,"disposition":{"attached_pic":1}},
                {"codec_type":"video","codec_name":"h264","width":1920,"height":1080,"sample_aspect_ratio":"4:3",
                 "avg_frame_rate":"30000/1001","field_order":"tt","color_transfer":"arib-std-b67","pix_fmt":"yuv420p"}]"#,
        );
        let video = info.video.unwrap();
        assert_eq!(
            (video.codec.as_str(), video.width, video.height),
            ("h264", 1920, 1080)
        );
        assert!(video.interlaced && video.hdr && !video.progressive);
        assert!((video.fps - 29.97).abs() < 0.01 && (video.sample_aspect - 4.0 / 3.0).abs() < 1e-9);
        assert_eq!(video.pixel_format, "yuv420p");
    }

    #[test]
    fn fps_cadangan_dan_sar_tidak_diketahui() {
        let info = streams(
            r#"[{"codec_type":"video","width":2,"height":2,"avg_frame_rate":"0/0","r_frame_rate":"25/1",
                 "sample_aspect_ratio":"0:1"}]"#,
        );
        let video = info.video.unwrap();
        assert_eq!(
            (video.fps, video.sample_aspect, video.progressive),
            (25.0, 1.0, false)
        );
    }
}
