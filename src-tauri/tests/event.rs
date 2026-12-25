//! Fitur untuk acara: DXV dengan ukuran layar, dan normalisasi volume (diukur ulang dengan
//! `ebur128`). Tiap hasil di-decode penuh.

mod common;

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;

use common::*;
use reel_lib::model::{
    AudioFormat, JobStatus, Loudness, Message, ScreenFit, TrackMode, VideoFormat,
};
use reel_lib::queue::QueueRunner;

struct Samples {
    /// HD tanpa keterangan warna: merah polos, audio pelan.
    red: PathBuf,
    /// Dua trek mono dengan volume berbeda jauh.
    two_tracks: PathBuf,
    /// Audio 5.1 pelan.
    surround: PathBuf,
    /// Audio senyap.
    silent: PathBuf,
}

const RED: [u8; 3] = [200, 30, 30];

fn samples() -> &'static Samples {
    static SAMPLES: OnceLock<Samples> = OnceLock::new();
    SAMPLES.get_or_init(|| {
        let dir = work_dir("acara");
        let s = Samples {
            red: dir.join("merah.mp4"),
            two_tracks: dir.join("dua trek.mkv"),
            surround: dir.join("surround.mkv"),
            silent: dir.join("senyap.mp4"),
        };
        let color = "color=c=0xC81E1E:s=1280x720:r=25:d=6";
        let red = "scale=out_color_matrix=bt709,format=yuv420p,setparams=colorspace=unknown";
        ffmpeg(&[
            "-f",
            "lavfi",
            "-i",
            color,
            "-f",
            "lavfi",
            "-i",
            "anoisesrc=color=pink:r=48000:amplitude=0.05:d=6",
            "-vf",
            red,
            "-c:v",
            "libx264",
            "-qp",
            "0",
            "-c:a",
            "aac",
            &path_string(&s.red),
        ]);
        ffmpeg(&[
            "-f",
            "lavfi",
            "-i",
            "testsrc2=s=320x180:r=25:d=6",
            "-f",
            "lavfi",
            "-i",
            "sine=f=300:r=48000:d=6",
            "-f",
            "lavfi",
            "-i",
            "sine=f=600:r=48000:d=6",
            "-filter:a:0",
            "volume=-25dB",
            "-filter:a:1",
            "volume=-5dB",
            "-map",
            "0",
            "-map",
            "1",
            "-map",
            "2",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-c:a",
            "pcm_s16le",
            &path_string(&s.two_tracks),
        ]);
        ffmpeg(&[
            "-f",
            "lavfi",
            "-i",
            "testsrc2=s=320x180:r=25:d=6",
            "-f",
            "lavfi",
            "-i",
            "anoisesrc=color=pink:r=48000:amplitude=0.04:d=6",
            "-af",
            "pan=5.1|FL=c0|FR=c0|FC=c0|LFE=c0|BL=c0|BR=c0",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-c:a",
            "ac3",
            &path_string(&s.surround),
        ]);
        ffmpeg(&[
            "-f",
            "lavfi",
            "-i",
            "testsrc2=s=320x180:r=25:d=3",
            "-f",
            "lavfi",
            "-i",
            "anullsrc=r=48000:cl=stereo",
            "-t",
            "3",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-c:a",
            "aac",
            &path_string(&s.silent),
        ]);
        s
    })
}

/// Loudness terintegrasi (LUFS) satu trek audio menurut ebur128.
fn loudness_of(path: &Path, track: usize) -> f64 {
    let output = Command::new(&tools().ffmpeg)
        .args(["-hide_banner", "-nostats", "-i", &path_string(path), "-map"])
        .args([&format!("0:a:{track}"), "-af", "ebur128=framelog=quiet"])
        .args(["-f", "null", "-"])
        .output()
        .unwrap();
    let text = String::from_utf8_lossy(&output.stderr).into_owned();
    let summary = &text[text.rfind("Summary:").expect("ringkasan ebur128")..];
    summary
        .lines()
        .find_map(|line| line.trim().strip_prefix("I:"))
        .and_then(|value| value.split_whitespace().next()?.parse().ok())
        .expect("nilai I")
}

fn assert_loudness(path: &Path, track: usize, target: f64) {
    let measured = loudness_of(path, track);
    assert!(
        (measured - target).abs() < 1.0,
        "{}: trek {track} {measured} LUFS, target {target}",
        path.display()
    );
}

/// Warna satu piksel frame pertama.
fn pixel(path: &Path, x: u32, y: u32) -> [u8; 3] {
    let raw = path.with_extension("px");
    ffmpeg(&[
        "-i",
        &path_string(path),
        "-frames:v",
        "1",
        "-vf",
        &format!("format=rgb24,crop=1:1:{x}:{y}"),
        "-f",
        "rawvideo",
        &path_string(&raw),
    ]);
    let bytes = fs::read(&raw).unwrap();
    fs::remove_file(raw).unwrap();
    [bytes[0], bytes[1], bytes[2]]
}

/// DXT1 menyimpan warna 5/6/5 bit, jadi boleh meleset sedikit.
fn close(actual: [u8; 3], expected: [u8; 3]) -> bool {
    actual.iter().zip(expected).all(|(a, e)| a.abs_diff(e) <= 8)
}

#[tokio::test]
async fn dxv_di_berbagai_ukuran_layar() {
    let black = [0, 0, 0];
    for (fit, width, height) in [
        (ScreenFit::Source, 1280, 720),
        (ScreenFit::Fit, 1536, 384),
        (ScreenFit::Fill, 3840, 1152),
        (ScreenFit::Stretch, 1000, 500),
        (ScreenFit::Fit, 500, 1000),
        (ScreenFit::Fill, 1282, 722),
        (ScreenFit::Fill, 333, 77),
    ] {
        let mut options = video_options(VideoFormat::Dxv, None);
        options.screen_fit = fit;
        (options.screen_width, options.screen_height) = (width, height);
        let name = format!("dxv {fit:?} {width}x{height}");
        let (done, output) = convert_one(&samples().red, &name, options).await;
        assert_eq!(done.note, None, "{name}");
        assert_eq!(output.extension().unwrap(), "mov");
        let info = inspect(&output);
        let video = stream(&info, "video");
        assert_eq!(video["codec_name"], "dxv", "{name}");
        assert_eq!(
            (video["width"].as_u64(), video["height"].as_u64()),
            (Some(width.into()), Some(height.into())),
            "{name}"
        );
        assert_eq!(stream(&info, "audio")["codec_name"], "pcm_s16le", "{name}");
        assert!((duration(&info) - 6.0).abs() < 0.3, "{name}");
        assert_frames_in_order(&output);

        // Warna sumber HD tanpa tag dibaca sebagai BT.709.
        let center = pixel(&output, width / 2, height / 2);
        assert!(close(center, RED), "{name}: {center:?}");
        // "Fit" memberi garis hitam di tepi; lainnya penuh.
        let corner = pixel(&output, 0, 0);
        let expected = if fit == ScreenFit::Fit { black } else { RED };
        assert!(close(corner, expected), "{name}: sudut {corner:?}");
    }
}

#[tokio::test]
async fn dxv_mengabaikan_batas_resolusi_video_lain() {
    let mut options = video_options(VideoFormat::Dxv, None);
    options.video_resolution = reel_lib::model::VideoResolution::P720;
    options.screen_width = 64;
    let (_, output) = convert_one(&samples().surround, "dxv asli 51", options).await;
    let info = inspect(&output);
    assert_eq!(stream(&info, "video")["width"], 320);
    // 5.1 diturunkan ke stereo agar pasti bisa diputar.
    assert_eq!(stream(&info, "audio")["channels"], 2);
}

#[tokio::test]
async fn volume_audio_tepat_di_target() {
    let source = &samples().red;
    assert!(loudness_of(source, 0) < -30.0, "sampel harus pelan");
    for (format, loudness, target) in [
        (AudioFormat::Mp3, Loudness::Online, -14.0),
        (AudioFormat::M4a, Loudness::Broadcast, -23.0),
        (AudioFormat::Wav, Loudness::Online, -14.0),
        (AudioFormat::Flac, Loudness::Broadcast, -23.0),
    ] {
        let mut options = audio_options(format, None);
        options.loudness = loudness;
        let name = format!("volume {format:?}");
        let (done, output) = convert_one(source, &name, options).await;
        assert_eq!(done.note, None, "{name}");
        assert_loudness(&output, 0, target);
        let audio = stream(&inspect(&output), "audio");
        assert_eq!(audio["sample_rate"], "48000", "{name}");
    }
}

#[tokio::test]
async fn volume_surround_diukur_setelah_diturunkan_ke_stereo() {
    for (name, format, channels) in [
        ("volume 51 mp3", AudioFormat::Mp3, 2),
        ("volume 51 flac", AudioFormat::Flac, 6),
    ] {
        let mut options = audio_options(format, None);
        options.loudness = Loudness::Online;
        let (_, output) = convert_one(&samples().surround, name, options).await;
        assert_eq!(stream(&inspect(&output), "audio")["channels"], channels);
        assert_loudness(&output, 0, -14.0);
    }
}

/// Konversi dua trek dari `two_tracks` dan kembalikan semua file hasil.
async fn convert_two_tracks(
    name: &str,
    mut options: reel_lib::model::ConvertOptions,
) -> Vec<PathBuf> {
    let dir = work_dir(name);
    options.output_dir = Some(path_string(&dir));
    options.loudness = Loudness::Broadcast;
    let mut request = request(&[&samples().two_tracks], options);
    request.items[0].tracks = vec![0, 1];
    let mut last = None;
    QueueRunner::default()
        .run(&tools(), &request, |update| last = Some(update))
        .await
        .unwrap();
    let last = last.unwrap();
    assert_eq!((last.error, last.note), (None, None), "{name}");
    let outputs = files_under(&dir);
    for output in &outputs {
        assert_decodes_cleanly(output);
    }
    outputs
}

#[tokio::test]
async fn volume_trek_digabung_dan_dipisah() {
    let mixed = convert_two_tracks("volume gabung", audio_options(AudioFormat::Wav, None)).await;
    assert_eq!(mixed.len(), 1);
    assert_loudness(&mixed[0], 0, -23.0);

    let mut split = audio_options(AudioFormat::Wav, None);
    split.track_mode = TrackMode::Split;
    let files = convert_two_tracks("volume pisah", split).await;
    assert_eq!(files.len(), 2);
    for file in &files {
        assert_loudness(file, 0, -23.0);
    }

    let mut video = video_options(VideoFormat::H264, None);
    video.track_mode = TrackMode::Split;
    let files = convert_two_tracks("volume mp4 pisah", video).await;
    // Tiap trek diukur sendiri, walau volume sumbernya berbeda jauh.
    assert_loudness(&files[0], 0, -23.0);
    assert_loudness(&files[0], 1, -23.0);

    let files =
        convert_two_tracks("volume mp4 gabung", video_options(VideoFormat::H264, None)).await;
    assert_loudness(&files[0], 0, -23.0);
}

#[tokio::test]
async fn volume_di_video_hasil_edit_dan_layar() {
    for format in [VideoFormat::Prores, VideoFormat::Dxv] {
        let mut options = video_options(format, None);
        options.loudness = Loudness::Online;
        let name = format!("volume {format:?}");
        let (_, output) = convert_one(&samples().red, &name, options).await;
        assert_loudness(&output, 0, -14.0);
    }
}

#[tokio::test]
async fn audio_senyap_dibiarkan_dengan_keterangan() {
    for (name, options) in [
        ("senyap mp3", audio_options(AudioFormat::Mp3, None)),
        ("senyap mp4", video_options(VideoFormat::H264, None)),
    ] {
        let mut options = options;
        options.loudness = Loudness::Online;
        let (done, _) = convert_one(&samples().silent, name, options).await;
        assert_eq!(done.note, Some(Message::LoudnessSkipped), "{name}");
    }
}

#[tokio::test]
async fn mode_salin_tidak_mengubah_volume() {
    let source = &samples().red;
    let mut options = video_options(VideoFormat::Copy, None);
    options.loudness = Loudness::Online;
    let (done, output) = convert_one(source, "volume salin", options).await;
    assert_eq!(done.note, None);
    assert!((loudness_of(&output, 0) - loudness_of(source, 0)).abs() < 0.2);
}

#[tokio::test]
async fn progres_dua_tahap_terus_naik_dan_bisa_dibatalkan() {
    let dir = work_dir("volume panjang");
    let long = dir.join("panjang.mkv");
    ffmpeg(&[
        "-f",
        "lavfi",
        "-i",
        "color=s=160x90:r=5:d=600",
        "-f",
        "lavfi",
        "-i",
        "sine=r=48000:d=600",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-c:a",
        "aac",
        &path_string(&long),
    ]);
    let out = work_dir("volume batal");
    let mut options = audio_options(AudioFormat::Mp3, Some(&out));
    options.loudness = Loudness::Online;

    // Batalkan di tahap ukur, lalu di tahap terapkan.
    for limit in [0.01, 0.6] {
        let runner = QueueRunner::default();
        let mut progress = Vec::new();
        let summary = runner
            .run(&tools(), &request(&[&long], options.clone()), |update| {
                if update.status == JobStatus::Processing {
                    progress.push(update.progress);
                    if update.progress >= limit {
                        runner.cancel();
                    }
                }
            })
            .await
            .unwrap();
        assert_eq!(summary.cancelled, 1, "batas {limit}");
        assert!(files_under(&out).is_empty(), "batas {limit}");
        assert!(progress.windows(2).all(|p| p[1] >= p[0]), "{progress:?}");
    }
}
