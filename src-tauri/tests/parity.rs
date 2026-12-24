//! Argumen ffmpeg harus identik dengan implementasi v0.1.0 (TypeScript) yang sudah teruji,
//! dan aturan yang dipakai UI (TypeScript) harus sama dengan yang dipakai konversi (Rust).

use reel_lib::media::audio::{self, AudioJob};
use reel_lib::media::video::{self, EncodeOptions, VideoJob};
use reel_lib::model::{AudioStreamInfo, VideoStreamInfo};
use reel_lib::rules::RULES;
use serde::Deserialize;
use serde_json::Value;

#[derive(Deserialize)]
struct ArgsCase {
    name: String,
    kind: String,
    job: Value,
    options: Option<EncodeOptions>,
    args: Vec<String>,
}

#[test]
fn argumen_ffmpeg_sama_dengan_fixture() {
    let cases: Vec<ArgsCase> =
        serde_json::from_str(include_str!("fixtures/ffmpeg_args.json")).unwrap();
    assert!(cases.len() > 60);
    for case in cases {
        let actual = match case.kind.as_str() {
            "audio" => audio::args(&serde_json::from_value::<AudioJob>(case.job).unwrap()),
            "encode" => {
                let job = serde_json::from_value::<VideoJob>(case.job).unwrap();
                video::encode_args(&job, case.options.unwrap())
            }
            "copy" => video::copy_args(&serde_json::from_value::<VideoJob>(case.job).unwrap()),
            other => panic!("jenis tidak dikenal: {other}"),
        };
        assert_eq!(actual, case.args, "{}", case.name);
    }
}

#[derive(Deserialize)]
struct RuleCases {
    #[serde(rename = "wavTarget")]
    wav_target: Vec<WavCase>,
    #[serde(rename = "canCopyVideo")]
    can_copy_video: Vec<CopyCase>,
}

#[derive(Deserialize)]
struct WavCase {
    source: AudioStreamInfo,
    expected: AudioStreamInfo,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CopyCase {
    codec: String,
    pixel_format: String,
    path: String,
    expected: bool,
}

#[test]
fn aturan_sama_dengan_ui() {
    let cases: RuleCases =
        serde_json::from_str(include_str!("../../shared/rules.cases.json")).unwrap();
    for case in cases.wav_target {
        assert_eq!(
            RULES.wav_target(case.source),
            case.expected,
            "{:?}",
            case.source
        );
    }
    for case in cases.can_copy_video {
        let video = VideoStreamInfo {
            codec: case.codec.clone(),
            width: 1920,
            height: 1080,
            sample_aspect: 1.0,
            fps: 30.0,
            interlaced: false,
            progressive: true,
            hdr: false,
            pixel_format: case.pixel_format.clone(),
        };
        let actual = RULES.can_copy_video(Some(&video), &case.path);
        assert_eq!(
            actual, case.expected,
            "{} {} {}",
            case.codec, case.pixel_format, case.path
        );
    }
}
