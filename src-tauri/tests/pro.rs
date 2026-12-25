//! Fitur profesional: trek audio ganda, WAV 24-bit, format editing, 10-bit, 50p, GPU,
//! potongan rekaman bersambung, tanggal/timecode, dan laporan. Tiap hasil di-decode penuh.

mod common;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use common::*;
use reel_lib::model::{
    AudioFormat, ConvertOptions, JobStatus, Message, TrackMode, VideoDepth, VideoFormat,
    VideoQuality, WavDepth,
};
use reel_lib::queue::{self, QueueRunner};
use serde_json::Value;

struct Samples {
    /// Kamera pro: MXF MPEG-2 4:2:2 dengan 4 trek mono (nada berbeda) dan timecode.
    mxf: PathBuf,
    /// Dua potongan MPEG-TS dari satu rekaman H.264 1080i50 + AC-3.
    part1: PathBuf,
    part2: PathBuf,
}

/// Trek ke-n berisi nada 300 × n Hz, supaya bisa dibuktikan trek mana yang terambil.
const TONES: [u32; 4] = [300, 600, 900, 1200];

fn samples() -> &'static Samples {
    static SAMPLES: OnceLock<Samples> = OnceLock::new();
    SAMPLES.get_or_init(|| {
        let dir = work_dir("pro ñ");
        let s = Samples {
            mxf: dir.join("C0001 4trek.mxf"),
            part1: dir.join("00000.MTS"),
            part2: dir.join("00001.MTS"),
        };

        let mut args: Vec<String> = ["-f", "lavfi", "-i", "testsrc2=s=640x360:r=25:d=3"]
            .map(String::from)
            .to_vec();
        for tone in TONES {
            args.extend(["-f".into(), "lavfi".into(), "-i".into()]);
            args.push(format!("sine=f={tone}:r=48000:d=3"));
        }
        for index in 0..=TONES.len() {
            args.extend(["-map".into(), index.to_string()]);
        }
        args.extend(
            [
                "-c:v",
                "mpeg2video",
                "-pix_fmt",
                "yuv422p",
                "-b:v",
                "10M",
                "-c:a",
                "pcm_s24le",
                "-timecode",
                "10:20:30:00",
                "-f",
                "mxf",
            ]
            .map(String::from),
        );
        args.push(path_string(&s.mxf));
        ffmpeg(&args.iter().map(String::as_str).collect::<Vec<_>>());

        // Satu rekaman 6 detik dipotong dua tanpa encode ulang, waktu frame tetap bersambung.
        let whole = dir.join("utuh.ts");
        ffmpeg(&[
            "-f",
            "lavfi",
            "-i",
            "testsrc2=s=640x360:r=50:d=6,tinterlace=mode=interleave_top,setfield=tff",
            "-f",
            "lavfi",
            "-i",
            "sine=f=440:r=48000:d=6",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-flags",
            "+ilme+ildct",
            "-x264-params",
            "tff=1:keyint=25:min-keyint=25:scenecut=0",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "ac3",
            "-f",
            "mpegts",
            &path_string(&whole),
        ]);
        let pattern = path_string(&dir.join("%05d.MTS"));
        ffmpeg(&[
            "-i",
            &path_string(&whole),
            "-map",
            "0",
            "-c",
            "copy",
            "-f",
            "segment",
            "-segment_time",
            "3",
            "-segment_format",
            "mpegts",
            &pattern,
        ]);
        fs::remove_file(whole).unwrap();
        s
    })
}

fn streams(info: &Value, kind: &str) -> Vec<Value> {
    info["streams"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|s| s["codec_type"] == kind)
        .cloned()
        .collect()
}

/// Frekuensi dominan kasar satu channel, dari jumlah perpindahan tanda.
fn tone_of(path: &Path, stream: usize, channel: usize) -> f64 {
    let map = format!("0:a:{stream}");
    let pan = format!("pan=mono|c0=c{channel}");
    let raw = path.with_extension(format!("{stream}-{channel}.raw"));
    ffmpeg(&[
        "-i",
        &path_string(path),
        "-map",
        &map,
        "-af",
        &pan,
        "-ar",
        "48000",
        "-f",
        "s16le",
        &path_string(&raw),
    ]);
    let bytes = fs::read(&raw).unwrap();
    fs::remove_file(raw).unwrap();
    let samples: Vec<i16> = bytes
        .as_chunks::<2>()
        .0
        .iter()
        .map(|b| i16::from_le_bytes(*b))
        .collect();
    let crossings = samples.windows(2).filter(|w| w[0] < 0 && w[1] >= 0).count();
    crossings as f64 * 48_000.0 / samples.len() as f64
}

fn near(actual: f64, expected: u32) -> bool {
    (actual - f64::from(expected)).abs() < 30.0
}

struct Done {
    outputs: Vec<PathBuf>,
    note: Option<Message>,
}

/// Konversi satu item dengan trek dan potongan tertentu ke folder baru.
async fn convert(
    input: &Path,
    parts: &[&Path],
    tracks: &[u32],
    name: &str,
    mut options: ConvertOptions,
) -> Done {
    let dir = work_dir(name);
    options.output_dir = Some(path_string(&dir));
    let mut request = request(&[input], options);
    request.items[0].parts = parts.iter().map(|p| path_string(p)).collect();
    request.items[0].tracks = tracks.to_vec();
    let before = sha256(input);
    let mut last = None;
    QueueRunner::default()
        .run(&tools(), &request, |update| last = Some(update))
        .await
        .unwrap();
    let last = last.unwrap();
    assert_eq!(
        (last.status, &last.error),
        (JobStatus::Done, &None),
        "{name}"
    );
    let outputs = files_under(&dir);
    assert_eq!(
        outputs.len() as u32,
        last.output_count.unwrap_or(1),
        "{name}: {outputs:?}"
    );
    for output in &outputs {
        assert_decodes_cleanly(output);
    }
    assert_eq!(sha256(input), before, "sumber berubah");
    Done {
        outputs,
        note: last.note,
    }
}

#[tokio::test]
async fn probe_membaca_semua_trek_audio() {
    let path = path_string(&samples().mxf);
    let result = queue::probe_files(&tools(), &[path]).await.unwrap();
    let file = &result.accepted[0];
    assert_eq!(file.audio_tracks.len(), 4);
    assert!(
        file.audio_tracks
            .iter()
            .all(|t| t.channels == 1 && t.sample_rate == 48_000)
    );
}

#[tokio::test]
async fn wav_satu_trek_pilihan_24_bit() {
    let mut options = audio_options(AudioFormat::Wav, None);
    options.wav_depth = WavDepth::Pcm24;
    let done = convert(&samples().mxf, &[], &[2], "wav24 trek3", options).await;
    let audio = stream(&inspect(&done.outputs[0]), "audio");
    assert_eq!(audio["codec_name"], "pcm_s24le");
    assert_eq!(audio["channels"], 1);
    assert!(near(tone_of(&done.outputs[0], 0, 0), TONES[2]));
}

#[tokio::test]
async fn dua_trek_mono_digabung_jadi_kiri_dan_kanan() {
    let done = convert(
        &samples().mxf,
        &[],
        &[0, 1],
        "gabung stereo",
        audio_options(AudioFormat::Wav, None),
    )
    .await;
    let output = &done.outputs[0];
    assert_eq!(stream(&inspect(output), "audio")["channels"], 2);
    assert!(near(tone_of(output, 0, 0), TONES[0]));
    assert!(near(tone_of(output, 0, 1), TONES[1]));
}

#[tokio::test]
async fn trek_dipisah_jadi_satu_file_per_trek() {
    let mut options = audio_options(AudioFormat::Flac, None);
    options.track_mode = TrackMode::Split;
    let done = convert(&samples().mxf, &[], &[1, 3], "pisah", options).await;
    let names: Vec<_> = done
        .outputs
        .iter()
        .map(|p| p.file_name().unwrap().to_string_lossy().into_owned())
        .collect();
    assert_eq!(
        names,
        ["C0001 4trek - track 2.flac", "C0001 4trek - track 4.flac"]
    );
    assert!(near(tone_of(&done.outputs[0], 0, 0), TONES[1]));
    assert!(near(tone_of(&done.outputs[1], 0, 0), TONES[3]));
}

#[tokio::test]
async fn video_menyimpan_trek_terpisah_atau_digabung() {
    let mut split = video_options(VideoFormat::H264, None);
    split.track_mode = TrackMode::Split;
    let done = convert(&samples().mxf, &[], &[0, 1, 2, 3], "mp4 4 trek", split).await;
    assert_eq!(streams(&inspect(&done.outputs[0]), "audio").len(), 4);
    for (index, tone) in TONES.iter().enumerate() {
        assert!(
            near(tone_of(&done.outputs[0], index, 0), *tone),
            "trek {index}"
        );
    }

    let mixed = convert(
        &samples().mxf,
        &[],
        &[0, 1, 2, 3],
        "mp4 campur",
        video_options(VideoFormat::H264, None),
    )
    .await;
    let audio = streams(&inspect(&mixed.outputs[0]), "audio");
    assert_eq!((audio.len(), audio[0]["channels"].as_u64()), (1, Some(2)));
}

#[tokio::test]
async fn trek_yang_tidak_ada_ditolak() {
    let dir = work_dir("trek salah");
    let mut request = request(
        &[&samples().mxf],
        audio_options(AudioFormat::Mp3, Some(&dir)),
    );
    request.items[0].tracks = vec![9];
    let mut last = None;
    QueueRunner::default()
        .run(&tools(), &request, |update| last = Some(update))
        .await
        .unwrap();
    assert_eq!(last.unwrap().error, Some(Message::TrackNotFound));
    assert!(files_under(&dir).is_empty());
}

#[tokio::test]
async fn prores_dan_dnxhr_untuk_editing() {
    for (format, quality, codec, pixels) in [
        (
            VideoFormat::Prores,
            VideoQuality::Balanced,
            "prores",
            "yuv422p10le",
        ),
        (
            VideoFormat::Dnxhr,
            VideoQuality::Balanced,
            "dnxhd",
            "yuv422p",
        ),
        (
            VideoFormat::Dnxhr,
            VideoQuality::High,
            "dnxhd",
            "yuv422p10le",
        ),
    ] {
        let mut options = video_options(format, None);
        options.video_quality = quality;
        options.track_mode = TrackMode::Split;
        let name = format!("{format:?} {quality:?}");
        let done = convert(&samples().mxf, &[], &[0, 1], &name, options).await;
        let output = &done.outputs[0];
        assert_eq!(output.extension().unwrap(), "mov");
        let info = inspect(output);
        let video = stream(&info, "video");
        assert_eq!(
            (video["codec_name"].as_str(), video["pix_fmt"].as_str()),
            (Some(codec), Some(pixels))
        );
        let audio = streams(&info, "audio");
        assert_eq!(audio.len(), 2);
        assert!(audio.iter().all(|a| a["codec_name"] == "pcm_s24le"));
        assert_frames_in_order(output);
    }
}

#[tokio::test]
async fn h265_10_bit() {
    let mut options = video_options(VideoFormat::H265, None);
    options.video_depth = VideoDepth::Bit10;
    let done = convert(&samples().mxf, &[], &[], "h265 10bit", options).await;
    let video = stream(&inspect(&done.outputs[0]), "video");
    assert_eq!(video["pix_fmt"], "yuv420p10le");
    assert_eq!(video["profile"], "Main 10");
}

#[tokio::test]
async fn interlaced_jadi_50p_jika_diminta() {
    let fps = |done: &Done| stream(&inspect(&done.outputs[0]), "video")["avg_frame_rate"].clone();
    let normal = convert(
        &samples().part1,
        &[],
        &[],
        "25p",
        video_options(VideoFormat::H264, None),
    )
    .await;
    assert_eq!(fps(&normal), "25/1");
    let mut options = video_options(VideoFormat::H264, None);
    options.double_rate = true;
    let double = convert(&samples().part1, &[], &[], "50p", options).await;
    assert_eq!(fps(&double), "50/1");
    assert_frames_in_order(&double.outputs[0]);
}

#[tokio::test]
async fn potongan_rekaman_disambung() {
    let s = samples();
    for (name, format) in [
        ("sambung encode", VideoFormat::H264),
        ("sambung salin", VideoFormat::Copy),
    ] {
        let done = convert(
            &s.part1,
            &[&s.part2],
            &[],
            name,
            video_options(format, None),
        )
        .await;
        let output = &done.outputs[0];
        assert_eq!(done.note, None, "{name}");
        assert!(
            (duration(&inspect(output)) - 6.0).abs() < 0.3,
            "{name}: {}",
            duration(&inspect(output))
        );
        assert_frames_in_order(output);
    }
    let done = convert(
        &s.part1,
        &[&s.part2],
        &[],
        "sambung audio",
        audio_options(AudioFormat::Wav, None),
    )
    .await;
    assert!((duration(&inspect(&done.outputs[0])) - 6.0).abs() < 0.3);
}

#[tokio::test]
async fn potongan_bersambung_dikenali_dari_waktu_mulai() {
    let s = samples();
    let paths = [path_string(&s.part1), path_string(&s.part2)];
    let result = queue::probe_files(&tools(), &paths).await.unwrap();
    let [first, second] = &result.accepted[..] else {
        panic!("{:?}", result.rejected)
    };
    assert!(second.start_time > first.start_time);
    assert!((second.start_time - first.start_time - first.duration).abs() < 0.5);
}

#[tokio::test]
async fn tanggal_rekam_dan_timecode_ikut_terbawa() {
    let source = &samples().mxf;
    let done = convert(
        source,
        &[],
        &[],
        "metadata",
        video_options(VideoFormat::H264, None),
    )
    .await;
    let modified = |path: &Path| fs::metadata(path).unwrap().modified().unwrap();
    assert_eq!(modified(&done.outputs[0]), modified(source));
    let info = inspect(&done.outputs[0]);
    let timecode = info["streams"]
        .as_array()
        .unwrap()
        .iter()
        .find_map(|s| s["tags"]["timecode"].as_str());
    assert_eq!(timecode, Some("10:20:30:00"));
}

#[tokio::test]
async fn gpu_menghasilkan_video_utuh_atau_jatuh_ke_cpu() {
    for (name, format) in [
        ("gpu h264", VideoFormat::H264),
        ("gpu h265", VideoFormat::H265),
    ] {
        let mut options = video_options(format, None);
        options.use_gpu = true;
        let done = convert(&samples().part1, &[], &[], name, options).await;
        assert_frames_in_order(&done.outputs[0]);
        // Di komputer tanpa GPU yang cocok, hasilnya tetap ada dengan keterangan.
        assert!(
            matches!(done.note, None | Some(Message::GpuFallback)),
            "{:?}",
            done.note
        );
        println!(
            "{name}: {}",
            if done.note.is_none() { "GPU" } else { "CPU" }
        );
    }
}

#[tokio::test]
async fn laporan_csv_ditulis_jika_diminta() {
    let dir = work_dir("laporan");
    let mut options = audio_options(AudioFormat::Mp3, Some(&dir));
    options.save_report = true;
    let missing = dir.join("tidak ada.mp4");
    let (summary, _) = run_queue(&[&samples().mxf, &missing], options).await;
    let report = PathBuf::from(summary.report_path.unwrap());
    let text = fs::read_to_string(&report).unwrap();
    assert_eq!(text.lines().count(), 3);
    assert!(text.contains("\"done\"") && text.contains("\"fileNotFound\""));
}
